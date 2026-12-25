// Every database call the app makes, behind one small interface.
// (The dev-only mock in src/dev/mock implements the same interface with fake data.)
//
// Rules from 04_DATABASE_GUIDE.md and 09_UPDATE_V2.md §1:
//   - never send status, missing_fields, uploaded_at, owner_id, created_at,
//     updated_at, updated_by, updated_by_name (items) or role_id, author_* (comments)
//   - content_targets: never send role_id, target_total, set_by, updated_at (the DB sets them)
//   - pic_id: staff can't set it (the DB uses them); Admin sends it only where a choice is needed
//   - always use the row the database returns
// Update v3 (07_DATABASE_V3.md):
//   - names and photos of everyone come from the `people` view (no emails)
//   - a photo changes only through set_profile_avatar(); files live at avatars/<profile_id>/<file>
//   - projects: never send status-derived or name columns (completed_*, created_*, updated_*)
// Update v4 (09_DATABASE_V4.md):
//   - never send status; send links / self_posted, and review_state only to trigger a review step
//   - never read or write instagram_url (kept only so old app versions don't break)
//   - note pictures live at note-images/<role_id>/<item_id>/<file> (≤ 3 per item, ≤ 2 MB each)
//   - banners belong to people: user_banners + user-banners/<profile_id>/<file>
//   - site_maintenance is readable by everyone (even signed out); it changes only through the RPCs
// Update v6 (08_DATABASE_V6.md):
//   - never send revision_count or last_resubmitted_at (the database keeps them)
//   - nudges are written only through send_nudge() and mark_nudge_seen(); the recipient reads
//     their own, admins read all (for "Seen")
// Update v8 (07_DATABASE_V8.md):
//   - design_requests: admins read; every change goes through a function (status, notes,
//     delete, create project, open/close the form). Everything in a request is untrusted text.
//   - leaderboard: get_leaderboard() / mark_leaderboard_seen() only; never build a longer list
//     from content_items (the answer holds the top 3, the caller's own numbers and team totals)
// Update v7 (03_DATABASE_V7.md): access is per BRAND
//   - brand_members (profile_id, brand_id): read your own rows (admins: all); never written
//     directly, only through set_person_access()
//   - people.brand_ids: everyone's brands (PIC choosers, lanes, Targets, People)
//   - profiles.role_id is only a staff member's main tracker now: never use it to decide access
import { supabase } from '../lib/supabase.js';

const ITEM_SELECT = '*, comments(count)';
const PERSON_SELECT = 'id, email, display_name, role_id, is_active, created_at';
const TARGET_SELECT =
  'id, month, role_id, brand_id, profile_id, target_reels, target_feed, target_total, note, set_by, updated_at';
const USER_BANNER_SELECT = 'profile_id, image_path, position_y, updated_at';
const USER_BANNERS = 'user-banners';
const NOTE_IMAGES = 'note-images';
const MAINTENANCE_SELECT = 'site, is_on, starts_at, ends_at, set_by_name, ended_reason, updated_at';
const PEOPLE_SELECT = 'id, display_name, avatar_path, avatar_updated_at, role_id, role_name, is_admin, is_active, brand_ids';
const AVATARS = 'avatars';
const PROJECT_SELECT = '*, project_assignees(profile_id)';
// update v8 (03 §2): named columns (the internal client_token and notified_at are left out)
const DESIGN_REQUEST_SELECT =
  'id, code, requester_name, division, design_type, design_type_other, title, detail, size_unit, size_length, size_width, size_height, reference_links, deadline, submitted_on, status, rejected_reason, admin_notes, project_id, status_changed_at, status_changed_by_name, created_at, updated_at';
const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' };

/**
 * Flatten `comments: [{ count }]` into `comment_count`. Rows without the embed
 * (realtime payloads, already-normalized rows) keep their own or the previous count.
 * Safe to call more than once.
 */
export function normalizeItem(row, prev) {
  if (!row) return row;
  const { comments, ...rest } = row;
  const count = Array.isArray(comments) ? comments[0]?.count ?? 0 : rest.comment_count ?? prev?.comment_count ?? 0;
  return { ...rest, comment_count: count };
}

/**
 * Flatten `project_assignees: [{ profile_id }]` into `assignees: [id]`. Rows without the
 * embed (realtime payloads, already-normalized rows) keep their own or the previous list.
 */
export function normalizeProject(row, prev) {
  if (!row) return row;
  const { project_assignees, ...rest } = row;
  const assignees = Array.isArray(project_assignees) ? project_assignees.map((a) => a.profile_id) : rest.assignees ?? prev?.assignees ?? [];
  return { ...rest, assignees };
}

const notAllowed = (message) => ({ data: null, error: { message } });

async function one(query) {
  const result = await query;
  return { data: result.data ? normalizeItem(result.data) : null, error: result.error };
}

/** "dated in this month, or not dated yet" as a PostgREST filter */
const monthOrUndated = (startIso, endIso) => `publish_date.is.null,and(publish_date.gte.${startIso},publish_date.lte.${endIso})`;

const newId = () =>
  globalThis.crypto?.randomUUID ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;

export const supabaseApi = {
  // ------------------------------------------------------------ setup data
  listRoles: () => supabase.from('roles').select('id, name, is_admin, layout, sort_order').order('sort_order'),
  listBrands: () => supabase.from('brands').select('id, name, instagram_handle, sort_order').order('sort_order'),
  listRoleBrands: () => supabase.from('role_brands').select('role_id, brand_id'),
  listPillars: () => supabase.from('brand_pillars').select('brand_id, name, sort_order').order('sort_order'),
  /** Everyone's name, photo, main tracker and brands (the `people` view: every signed-in person may read it; no emails). */
  listProfiles: () => supabase.from('people').select(PEOPLE_SELECT).order('display_name'),

  // ------------------------------------------------------------ brand access (v7)
  /** The brands one person handles → { data: [brand_id] }. Staff can read only their own; admins anyone's. */
  async listMyBrands(profileId) {
    const { data, error } = await supabase.from('brand_members').select('brand_id').eq('profile_id', profileId);
    return { data: data ? data.map((r) => r.brand_id) : null, error };
  },

  /** Every membership the person may read (Admin: all) → [{ profile_id, brand_id }]. */
  listBrandMembers: () => supabase.from('brand_members').select('profile_id, brand_id'),

  /**
   * Admin only: Admin / Stakeholder / Staff (+ at least one brand) / No access, in one step.
   * The database refuses your own row and explains every refusal in words.
   */
  setPersonAccess: (profileId, access, brandIds = []) =>
    supabase.rpc('set_person_access', { p_profile_id: profileId, p_access: access, p_brand_ids: access === 'staff' ? brandIds : [] }),

  /** Admin: a person's unfinished content (anything not Uploaded) in these brands: the warning before removing a brand. */
  listUnfinishedFor: (profileId, brandIds) =>
    brandIds.length
      ? supabase.from('content_items').select('id, role_id, brand_id, status').eq('pic_id', profileId).in('brand_id', brandIds).neq('status', 'uploaded')
      : Promise.resolve({ data: [], error: null }),

  /**
   * Live brand changes. Each person receives their own rows (admins: everyone's); DELETE events
   * carry only the key (profile_id, brand_id). onChange(event, row); returns an unsubscribe.
   */
  subscribeBrandMembers(onChange) {
    const channel = supabase
      .channel(`brand-members-${Math.random().toString(36).slice(2, 8)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'brand_members' }, (p) =>
        onChange(p.eventType, p.eventType === 'DELETE' ? p.old : p.new),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  },

  // ------------------------------------------------------------ profile photos (private bucket `avatars`)
  /** Signed URLs (1 hour) for many photos in one request → { data: { [path]: url } }. */
  async avatarUrls(paths) {
    if (!paths.length) return { data: {}, error: null };
    const { data, error } = await supabase.storage.from(AVATARS).createSignedUrls(paths, 3600);
    if (error) return { data: null, error };
    const urls = {};
    for (const row of data ?? []) if (row.signedUrl && !row.error) urls[row.path] = row.signedUrl;
    return { data: urls, error: null };
  },

  /** Upload to avatars/<profileId>/<uuid>.<ext>; returns { data: { path } }. */
  async uploadAvatar(profileId, blob, ext = 'webp') {
    const path = `${profileId}/${newId()}.${ext}`;
    const { error } = await supabase.storage
      .from(AVATARS)
      .upload(path, blob, { contentType: blob.type, upsert: false, cacheControl: '3600' });
    return { data: error ? null : { path }, error };
  },

  /** The only way to set (path) or remove (null) a photo: yourself, or Admin for anyone. */
  setAvatar: (profileId, path) => supabase.rpc('set_profile_avatar', { p_profile_id: profileId, p_path: path }),

  removeAvatarFile: (path) => supabase.storage.from(AVATARS).remove([path]),

  /** The stored photo as a Blob (for "Adjust": no cross-origin canvas trouble). */
  async downloadAvatar(path) {
    const { data, error } = await supabase.storage.from(AVATARS).download(path);
    return { data: data ?? null, error };
  },

  // ------------------------------------------------------------ projects
  /** Projects this person may see (staff: the ones they're assigned to; Admin: all), with assignees. */
  async listProjects() {
    const result = await supabase.from('projects').select(PROJECT_SELECT).order('due_date').order('created_at');
    return { data: result.data?.map((row) => normalizeProject(row)) ?? null, error: result.error };
  },

  /** Admin only (RLS). Assignees are added separately with addProjectAssignees. */
  async createProject({ name, description, dueDate }) {
    const result = await supabase
      .from('projects')
      .insert({ name, description: description || null, due_date: dueDate })
      .select(PROJECT_SELECT)
      .single();
    return { data: result.data ? normalizeProject(result.data) : null, error: result.error };
  },

  /**
   * Admin: name, description, due_date and status. Assigned staff: status only (the
   * database silently keeps everything else). RLS turns a refused update into "0 rows".
   */
  async updateProject(id, patch) {
    const { data, error } = await supabase.from('projects').update(patch).eq('id', id).select(PROJECT_SELECT);
    if (error) return { data: null, error };
    if (!data?.length) return notAllowed('This project is no longer available to you.');
    return { data: normalizeProject(data[0]), error: null };
  },

  async deleteProject(id) {
    const { data, error } = await supabase.from('projects').delete().eq('id', id).select('id');
    if (error) return { data: null, error };
    if (!data?.length) return notAllowed('Only Admin can do this.');
    return { data: data[0], error: null };
  },

  /** Admin only. Only active staff can be assigned (the database says so in words). */
  async addProjectAssignees(projectId, profileIds) {
    if (!profileIds.length) return { data: [], error: null };
    return supabase
      .from('project_assignees')
      .insert(profileIds.map((id) => ({ project_id: projectId, profile_id: id })))
      .select('profile_id');
  },

  async removeProjectAssignees(projectId, profileIds) {
    if (!profileIds.length) return { data: [], error: null };
    return supabase.from('project_assignees').delete().eq('project_id', projectId).in('profile_id', profileIds).select('profile_id');
  },

  /** A project's history (activity_log, role_id 'projects'): Admin can read it. */
  listProjectHistory: (projectId) =>
    supabase
      .from('activity_log')
      .select('*')
      .eq('role_id', 'projects')
      .eq('changes->>project_id', projectId)
      .order('created_at', { ascending: false })
      .limit(100),

  /**
   * Live updates for projects and their assignees (no filter: RLS decides what arrives).
   * `onChange(table, event, row)`; returns an unsubscribe function.
   */
  subscribeProjects(onChange) {
    const channel = supabase.channel(`projects-${Math.random().toString(36).slice(2, 8)}`);
    for (const table of ['projects', 'project_assignees']) {
      channel.on('postgres_changes', { event: '*', schema: 'public', table }, (p) =>
        onChange(table, p.eventType, p.eventType === 'DELETE' ? p.old : p.new),
      );
    }
    channel.subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  },

  // ------------------------------------------------------------ items
  async listItems(roleId) {
    const result = await supabase
      .from('content_items')
      .select(ITEM_SELECT)
      .eq('role_id', roleId)
      .order('publish_date', { ascending: true, nullsFirst: false })
      .order('created_at', { ascending: true });
    return { data: result.data?.map((row) => normalizeItem(row)) ?? null, error: result.error };
  },

  /** Admin dashboard: every tracker's items dated in the month, plus the undated ones. */
  async listItemsForMonth(startIso, endIso) {
    const result = await supabase
      .from('content_items')
      .select(ITEM_SELECT)
      .or(monthOrUndated(startIso, endIso))
      .order('publish_date', { ascending: true, nullsFirst: false })
      .order('created_at', { ascending: true });
    return { data: result.data?.map((row) => normalizeItem(row)) ?? null, error: result.error };
  },

  /**
   * Content Control (v6, file 01), every tracker, any month: everything waiting for review
   * (Done), in Revision, or overdue (dated before `todayIso` and Not started or Planned).
   */
  async listAttentionItems(todayIso) {
    const result = await supabase
      .from('content_items')
      .select(ITEM_SELECT)
      .or(`status.in.(done,revision),and(publish_date.lt.${todayIso},status.in.(not_started,planned))`)
      .order('publish_date', { ascending: true, nullsFirst: false })
      .order('created_at', { ascending: true });
    return { data: result.data?.map((row) => normalizeItem(row)) ?? null, error: result.error };
  },

  /** Comment counts for one tracker, or (roleId null) for a month across trackers. */
  listCommentCounts(roleId, range) {
    let query = supabase.from('content_items').select('id, comments(count)');
    if (roleId) query = query.eq('role_id', roleId);
    else if (range) query = query.or(monthOrUndated(range.start, range.end));
    return query;
  },

  /** pic_id only when Admin must choose one (a brand with several staff, v7); otherwise the database decides. */
  createItem: ({ roleId, brandId, publishDate = null, picId = null }) =>
    one(
      supabase
        .from('content_items')
        .insert({ role_id: roleId, brand_id: brandId, content: '', publish_date: publishDate, ...(picId ? { pic_id: picId } : {}) })
        .select(ITEM_SELECT)
        .single(),
    ),

  updateItem: (id, patch) =>
    one(supabase.from('content_items').update(patch).eq('id', id).select(ITEM_SELECT).single()),

  async deleteItem(id) {
    // RLS turns a refused delete into "0 rows", so ask for the deleted row back.
    const { data, error } = await supabase.from('content_items').delete().eq('id', id).select('id');
    if (error) return { data: null, error };
    if (!data?.length) return notAllowed('Only the person who created this item, its PIC or Admin can delete it.');
    return { data: data[0], error: null };
  },

  // ------------------------------------------------------------ targets (content_targets)
  listTargets: (roleId) => supabase.from('content_targets').select(TARGET_SELECT).eq('role_id', roleId),
  /** Admin: every tracker's targets. */
  listAllTargets: () => supabase.from('content_targets').select(TARGET_SELECT),
  listTargetsForMonths: (monthStarts) => supabase.from('content_targets').select(TARGET_SELECT).in('month', monthStarts),

  /** Admin only (RLS). Set or change one person × brand × month. `note` is left alone when undefined. */
  saveTarget: ({ month, brandId, profileId, reels, feed, note }) =>
    supabase
      .from('content_targets')
      .upsert(
        {
          month,
          brand_id: brandId,
          profile_id: profileId,
          target_reels: reels,
          target_feed: feed,
          ...(note !== undefined ? { note } : {}),
        },
        { onConflict: 'month,brand_id,profile_id' },
      )
      .select(TARGET_SELECT)
      .single(),

  /** Admin only: several rows at once (Copy from last month). Reels and Feed only, never notes. */
  saveTargets: (rows) =>
    supabase
      .from('content_targets')
      .upsert(
        rows.map((r) => ({
          month: r.month,
          brand_id: r.brandId,
          profile_id: r.profileId,
          target_reels: r.reels,
          target_feed: r.feed,
        })),
        { onConflict: 'month,brand_id,profile_id' },
      )
      .select(TARGET_SELECT),

  /** Admin only: just the "Status & notes" text. */
  updateTargetNote: (id, note) =>
    supabase.from('content_targets').update({ note }).eq('id', id).select(TARGET_SELECT).single(),

  async deleteTarget(id) {
    const { data, error } = await supabase.from('content_targets').delete().eq('id', id).select('id');
    if (error) return { data: null, error };
    if (!data?.length) return notAllowed('Only Admin can change targets.');
    return { data: data[0], error: null };
  },

  // ------------------------------------------------------------ Notes pictures (v4, private bucket note-images)
  /** Signed URLs (1 hour) for many pictures in one request → { data: { [path]: url } }. */
  async noteImageUrls(paths) {
    if (!paths.length) return { data: {}, error: null };
    const { data, error } = await supabase.storage.from(NOTE_IMAGES).createSignedUrls(paths, 3600);
    if (error) return { data: null, error };
    const urls = {};
    for (const row of data ?? []) if (row.signedUrl && !row.error) urls[row.path] = row.signedUrl;
    return { data: urls, error: null };
  },

  /** Upload as-is (never compressed: the owner's decision) to note-images/<roleId>/<itemId>/<uuid>.<ext>. */
  async uploadNoteImage(roleId, itemId, file) {
    const path = `${roleId}/${itemId}/${newId()}.${EXT[file.type] ?? 'jpg'}`;
    const { error } = await supabase.storage
      .from(NOTE_IMAGES)
      .upload(path, file, { contentType: file.type, upsert: false, cacheControl: '3600' });
    return { data: error ? null : { path }, error };
  },

  removeNoteImages: (paths) =>
    paths?.length ? supabase.storage.from(NOTE_IMAGES).remove(paths) : Promise.resolve({ data: [], error: null }),

  // ------------------------------------------------------------ banners (v4: one per person, user_banners)
  getUserBanner: (profileId) =>
    supabase.from('user_banners').select(USER_BANNER_SELECT).eq('profile_id', profileId).maybeSingle(),

  /** Upload to user-banners/<profileId>/<uuid>.<ext>; returns { data: { path } }. */
  async uploadUserBannerFile(profileId, blob, ext) {
    const path = `${profileId}/${newId()}.${ext}`;
    const { error } = await supabase.storage
      .from(USER_BANNERS)
      .upload(path, blob, { contentType: blob.type, upsert: false, cacheControl: '3600' });
    return { data: error ? null : { path }, error };
  },

  saveUserBanner: ({ profileId, imagePath, positionY = 50 }) =>
    supabase
      .from('user_banners')
      .upsert({ profile_id: profileId, image_path: imagePath, position_y: positionY }, { onConflict: 'profile_id' })
      .select(USER_BANNER_SELECT)
      .single(),

  setUserBannerPosition: (profileId, positionY) =>
    supabase.from('user_banners').update({ position_y: positionY }).eq('profile_id', profileId).select(USER_BANNER_SELECT).single(),

  /** Your own banner, or (Admin) anyone's. */
  async deleteUserBanner(profileId) {
    const { data, error } = await supabase.from('user_banners').delete().eq('profile_id', profileId).select('profile_id');
    if (error) return { data: null, error };
    if (!data?.length) return notAllowed("You can't remove this banner.");
    return { data: data[0], error: null };
  },

  removeUserBannerFile: (path) => supabase.storage.from(USER_BANNERS).remove([path]),

  /** A private banner file's URL for one hour. */
  async userBannerUrl(path) {
    const { data, error } = await supabase.storage.from(USER_BANNERS).createSignedUrl(path, 3600);
    return { data: data?.signedUrl ?? null, error };
  },

  /** Live banner changes (anyone signed in may read them). onChange(event, row); DELETE rows carry only profile_id. */
  subscribeUserBanners(onChange) {
    const channel = supabase
      .channel(`user-banners-${Math.random().toString(36).slice(2, 8)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'user_banners' }, (p) =>
        onChange(p.eventType, p.eventType === 'DELETE' ? p.old : p.new),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  },

  // ------------------------------------------------------------ comments
  listComments: (itemId) => supabase.from('comments').select('*').eq('item_id', itemId).order('created_at'),
  addComment: (itemId, body) => supabase.from('comments').insert({ item_id: itemId, body }).select().single(),
  async deleteComment(id) {
    const { data, error } = await supabase.from('comments').delete().eq('id', id).select('id');
    if (error) return { data: null, error };
    if (!data?.length) return notAllowed('Only the author, or Admin, can delete this comment.');
    return { data: data[0], error: null };
  },

  // ------------------------------------------------------------ history
  listHistory: (itemId) =>
    supabase.from('activity_log').select('*').eq('item_id', itemId).order('created_at', { ascending: false }).limit(300),

  /** Activity Logs (v4, file 05): newest first, 100 at a time; `before` = the last row's created_at. */
  searchActivity: ({ query = null, brand = null, category = null, before = null, limit = 100 } = {}) =>
    supabase.rpc('search_activity', {
      p_query: query || null,
      p_brand: brand || null,
      p_category: category || null,
      p_before: before || null,
      p_limit: limit,
    }),

  // ------------------------------------------------------------ nudges (v6, file 01)
  /** Admin: send a nudge to the item's PIC (overdue or Revision; once per hour per item; note optional, ≤ 500). */
  sendNudge: (itemId, note = null) => supabase.rpc('send_nudge', { p_item_id: itemId, p_note: note || null }),

  /** The recipient: "Got it" / "Open content". */
  markNudgeSeen: (nudgeId) => supabase.rpc('mark_nudge_seen', { p_nudge_id: nudgeId }),

  /** Your own nudges that you haven't seen yet, oldest first (the popup shows them one by one). */
  listUnseenNudges: (profileId) =>
    supabase.from('nudges').select('*').eq('recipient_id', profileId).is('seen_at', null).order('created_at'),

  /** Admin: the nudges of these items, newest first (Content Control shows the latest per item). */
  async listNudgesFor(itemIds) {
    const ids = [...new Set(itemIds)].filter(Boolean);
    if (!ids.length) return { data: [], error: null };
    const rows = [];
    // long lists go in batches (the ids travel in the address)
    for (let i = 0; i < ids.length; i += 80) {
      const { data, error } = await supabase
        .from('nudges')
        .select('*')
        .in('item_id', ids.slice(i, i + 80))
        .order('created_at', { ascending: false });
      if (error) return { data: null, error };
      rows.push(...(data ?? []));
    }
    return { data: rows, error: null };
  },

  /**
   * Live nudges. With `recipientId`: only that person's (the popup); without: every nudge the
   * person may read (admins: all, for "Seen"). onChange(event, row); returns an unsubscribe.
   */
  subscribeNudges(recipientId, onChange) {
    const filter = recipientId ? { filter: `recipient_id=eq.${recipientId}` } : {};
    const channel = supabase.channel(`nudges-${recipientId ?? 'all'}-${Math.random().toString(36).slice(2, 8)}`);
    for (const event of ['INSERT', 'UPDATE']) {
      channel.on('postgres_changes', { event, schema: 'public', table: 'nudges', ...filter }, (p) => onChange(event, p.new));
    }
    channel.subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  },

  // ------------------------------------------------------------ push notifications (v4, file 06)
  savePushSubscription: ({ endpoint, p256dh, auth, userAgent = null }) =>
    supabase.rpc('save_push_subscription', { p_endpoint: endpoint, p_p256dh: p256dh, p_auth: auth, p_user_agent: userAgent }),

  removePushSubscription: (endpoint) => supabase.rpc('remove_push_subscription', { p_endpoint: endpoint }),

  // ------------------------------------------------------------ maintenance (v4, file 10)
  /** Both rows of site_maintenance ('dashboard', 'tracker'): readable by everyone, even signed out. */
  getMaintenance: () => supabase.from('site_maintenance').select(MAINTENANCE_SELECT),

  /** Live changes to either row; onChange(row). Returns an unsubscribe function. */
  subscribeMaintenance(onChange) {
    const channel = supabase
      .channel(`maintenance-${Math.random().toString(36).slice(2, 8)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'site_maintenance' }, (p) =>
        onChange(p.new && Object.keys(p.new).length ? p.new : p.old),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  },

  /** True only for the Admin Beyondcy account (stored by account id). Signed-in only. */
  isMaintenanceExempt: () => supabase.rpc('is_maintenance_exempt'),
  startMaintenance: (site, minutes) => supabase.rpc('start_maintenance', { p_site: site, p_minutes: minutes }),
  extendMaintenance: (site, minutes) => supabase.rpc('extend_maintenance', { p_site: site, p_minutes: minutes }),
  endMaintenance: (site) => supabase.rpc('end_maintenance', { p_site: site }),

  // ------------------------------------------------------------ design requests (update v8, files 03 and 07)
  // Admins only: the table is readable by admins (RLS) and every change goes through a function
  // that checks the Admin role. Never write to design_requests directly.
  /** Every request, soonest deadline first (requests are few: all of them are loaded). */
  listDesignRequests: () => supabase.from('design_requests').select(DESIGN_REQUEST_SELECT).order('deadline', { ascending: true }),

  /** Live INSERT / UPDATE / DELETE (admins only; RLS sends nothing to anyone else). onChange(event, row). */
  subscribeDesignRequests(onChange) {
    const channel = supabase
      .channel(`design-requests-${Math.random().toString(36).slice(2, 8)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'design_requests' }, (p) =>
        onChange(p.eventType, p.eventType === 'DELETE' ? p.old : p.new),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  },

  /** 'new' | 'in_progress' | 'done' | 'rejected'; the reason only for 'rejected'. → the updated row */
  setDesignRequestStatus: (id, status, reason = null) =>
    supabase.rpc('set_design_request_status', { p_id: id, p_status: status, p_reason: status === 'rejected' ? reason : null }),

  /** Internal notes (empty text clears them). → the updated row */
  setDesignRequestNotes: (id, notes) => supabase.rpc('set_design_request_notes', { p_id: id, p_notes: notes }),

  /** A full copy goes to the Activity Logs. */
  deleteDesignRequest: (id) => supabase.rpc('delete_design_request', { p_id: id }),

  /** Creates the project, assigns the people and links the request, all or nothing. → the new project's id */
  createProjectFromDesignRequest: ({ requestId, name, description, dueDate, assigneeIds }) =>
    supabase.rpc('create_project_from_design_request', {
      p_request_id: requestId,
      p_name: name,
      p_description: description,
      p_due_date: dueDate,
      p_assignee_ids: assigneeIds ?? [],
    }),

  /** { open, today, min_deadline, max_deadline } */
  designRequestFormInfo: () => supabase.rpc('design_request_form_info'),
  setDesignRequestFormOpen: (open) => supabase.rpc('set_design_request_form_open', { p_open: open }),

  // ------------------------------------------------------------ leaderboard (update v8, file 05)
  /** Everything the Leaderboard page shows: the top 3, the caller's own numbers and team totals. */
  getLeaderboard: () => supabase.rpc('get_leaderboard'),
  /** Remember the podium order this person has just watched (for the one-time takeover). */
  markLeaderboardSeen: (order) => supabase.rpc('mark_leaderboard_seen', { p_order: order }),
  /**
   * Update v9 (file 05): one year of activity, a square per day. scope 'me' (the caller's own steps)
   * or 'team' (everybody's, added up, no names); admins always get the team.
   */
  getActivityCalendar: (scope = 'me') => supabase.rpc('get_activity_calendar', { p_scope: scope }),

  // ------------------------------------------------------------ Backoffice (update v10, admins only)
  boAccounts: (month) => supabase.rpc('bo_accounts', { p_month: `${month}-01` }),
  boStatus: (brandId, month) => supabase.rpc('bo_status', { p_brand: brandId, p_month: `${month}-01` }),
  boRows: ({ brandId, section, platform = '', from, to }) =>
    supabase.rpc('bo_rows', { p_brand: brandId, p_section: section, p_platform: platform, p_from: from, p_to: to }),
  boPublish: ({ brandId, section, platform = '', rows, publish = false, source = 'file', fileName = null, fileHash = null, account = null, check = null }) =>
    supabase.rpc('bo_publish', {
      p_brand: brandId, p_section: section, p_platform: platform, p_rows: rows, p_publish: publish, p_source: source,
      p_file_name: fileName, p_file_hash: fileHash, p_account: account, p_check: check,
    }),
  boUndo: (uploadId) => supabase.rpc('bo_undo', { p_upload: uploadId }),
  boHistory: (brandId = null, before = null, limit = 50) => supabase.rpc('bo_history', { p_brand: brandId, p_before: before, p_limit: limit }),
  boAccess: () => supabase.rpc('bo_access'),
  boSetAccess: ({ rule, all, brandIds }) => supabase.rpc('bo_set_access', { p_rule: rule, p_all: all, p_brands: brandIds }),
  boDeleteAccess: (rule) => supabase.rpc('bo_delete_access', { p_rule: rule }),

  // ------------------------------------------------------------ people (Admin)
  listPeople: () => supabase.from('profiles').select(PERSON_SELECT).order('display_name'),
  async updatePerson(id, patch) {
    const { data, error } = await supabase.from('profiles').update(patch).eq('id', id).select(PERSON_SELECT);
    if (error) return { data: null, error };
    if (!data?.length) return notAllowed('Only Admin can change people.');
    return { data: data[0], error: null };
  },

  // ------------------------------------------------------------ realtime
  /**
   * Live updates for one tracker (roleId), or for every tracker (roleId null: the Admin
   * dashboard). RLS applies, so only rows this person may read arrive. DELETE events can't
   * be filtered (they carry only the primary key), so they are subscribed unfiltered and
   * matched locally.
   * handlers: { onItem, onComment, onTarget, onStatus } — each (event, row)
   * Returns an unsubscribe function.
   */
  subscribeTracker(roleId, handlers) {
    const filter = roleId ? `role_id=eq.${roleId}` : null;
    const spec = (table, event) => ({ event, schema: 'public', table, ...(filter && event !== 'DELETE' ? { filter } : {}) });
    const name = `tracker-${roleId ?? 'all'}-${Math.random().toString(36).slice(2, 8)}`;
    const channel = supabase.channel(name);
    const watch = (table, handler) => {
      for (const event of ['INSERT', 'UPDATE', 'DELETE']) {
        channel.on('postgres_changes', spec(table, event), (p) => handler?.(event, event === 'DELETE' ? p.old : p.new));
      }
    };
    watch('content_items', handlers.onItem);
    watch('content_targets', handlers.onTarget);
    channel
      .on('postgres_changes', spec('comments', 'INSERT'), (p) => handlers.onComment?.('INSERT', p.new))
      .on('postgres_changes', spec('comments', 'DELETE'), (p) => handlers.onComment?.('DELETE', p.old));
    channel.subscribe((status) => handlers.onStatus?.(status));
    return () => {
      supabase.removeChannel(channel);
    };
  },
};
