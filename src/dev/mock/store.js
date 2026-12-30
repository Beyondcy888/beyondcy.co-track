// DEV ONLY: fake data for `npm run mock`. Mirrors the seed (02_seed.sql), the v2 rules
// (04_update_v2.sql: PIC, content_targets), v3 (06_update_v3.sql: photos, the people view,
// projects) and v4 (07_update_v4.sql: statuses, links, review, note pictures, user banners,
// activity log columns; 09_maintenance.sql: maintenance) closely enough for visual and
// interaction QA. computeItem() is a line-by-line port of content_items_before_write() (v4).
// Update v7 (12_update_v7.sql): brand-level access. brand_members says who handles which brand;
// the test people match the owner's list (Dika = Beefix + Homy8, Ilyas = only Corvel, Arum = all
// of Behomy, Zaki = Homy8 + ARKI + Athero + Everue), and ARKI, Athero and Everue are new trackers.
import { addDays, currentMonthWIB, daysInMonth, monthStart, shiftMonth, todayWIB } from '../../lib/time.js';
import { weekRange } from '../../lib/week.js';
import { seedDesignRequests } from './v8.js';
import { seedV9 } from './v9.js';
import { seedV10 } from './v10.js';

export const ROLES = [
  { id: 'admin', name: 'Admin', is_admin: true, layout: null, sort_order: 0 },
  { id: 'lahap_makmoer', name: 'Lahap & Kedai Makmoer 88', is_admin: false, layout: 'multi_brand', sort_order: 10 },
  { id: 'beefix', name: 'Beefix', is_admin: false, layout: 'single', sort_order: 20 },
  { id: 'homy8', name: 'Homy8', is_admin: false, layout: 'single', sort_order: 30 },
  { id: 'behomy', name: 'Behomy', is_admin: false, layout: 'team', sort_order: 40 },
  // update v7: three new brands, each with its own tracker
  { id: 'arki', name: 'ARKI', is_admin: false, layout: 'single', sort_order: 50 },
  { id: 'athero', name: 'Athero', is_admin: false, layout: 'single', sort_order: 60 },
  { id: 'everue', name: 'Everue', is_admin: false, layout: 'single', sort_order: 70 },
  // update v9: Beyondcy's own Instagram, a tracker like Everue's (nobody has it until People gives it)
  { id: 'beyondcy', name: 'Beyondcy', is_admin: false, layout: 'single', sort_order: 80 },
  // update v11: three new clients, each with its own tracker (nobody has them until People gives them)
  { id: 'artisanerie', name: 'Artisanerie', is_admin: false, layout: 'single', sort_order: 82 },
  { id: 'gihon', name: 'Gihon', is_admin: false, layout: 'single', sort_order: 84 },
  { id: 'sheriff_ranch', name: 'Sheriff Ranch', is_admin: false, layout: 'single', sort_order: 86 },
  // update v5: clients who only see the Beyond 360° Dashboard (10_update_v5.sql)
  { id: 'stakeholder', name: 'Stakeholder', is_admin: false, layout: null, sort_order: 90 },
];

export const BRANDS = [
  { id: 'lahap', name: 'Lahap', instagram_handle: 'eatlahap', sort_order: 10 },
  { id: 'kedai_makmoer_88', name: 'Kedai Makmoer 88', instagram_handle: 'kedaimakmoer88', sort_order: 20 },
  { id: 'beefix', name: 'Beefix', instagram_handle: 'beefix.id', sort_order: 30 },
  { id: 'homy8', name: 'Homy8', instagram_handle: 'homyeight', sort_order: 40 },
  { id: 'behomy', name: 'Behomy', instagram_handle: 'behomyid', sort_order: 50 },
  { id: 'behomy_group', name: 'Behomy Group', instagram_handle: 'behomygroup', sort_order: 51 },
  { id: 'corvel', name: 'Corvel', instagram_handle: 'corvel.bybehomy', sort_order: 52 },
  { id: 'hoteru', name: 'Hoteru', instagram_handle: 'hote_ru', sort_order: 53 },
  { id: 'purnava', name: 'Purnava', instagram_handle: 'purnava.bybehomy', sort_order: 54 },
  { id: 'arki', name: 'ARKI', instagram_handle: 'asosiasikost', sort_order: 60 },
  { id: 'athero', name: 'Athero', instagram_handle: 'atheroarena', sort_order: 61 },
  { id: 'everue', name: 'Everue', instagram_handle: 'everue.co', sort_order: 62 },
  { id: 'beyondcy', name: 'Beyondcy', instagram_handle: 'beyondcy.co', sort_order: 63 },
  { id: 'artisanerie', name: 'Artisanerie', instagram_handle: 'artisanerie_indonesia', sort_order: 64 },
  { id: 'gihon', name: 'Gihon', instagram_handle: 'gihonkaryapersada', sort_order: 65 },
  { id: 'sheriff_ranch', name: 'Sheriff Ranch', instagram_handle: 'sheriffranch', sort_order: 66 },
];

export const ROLE_BRANDS = [
  ['lahap_makmoer', 'lahap'],
  ['lahap_makmoer', 'kedai_makmoer_88'],
  ['beefix', 'beefix'],
  ['homy8', 'homy8'],
  ['behomy', 'behomy'],
  ['behomy', 'behomy_group'],
  ['behomy', 'corvel'],
  ['behomy', 'hoteru'],
  ['behomy', 'purnava'],
  ['arki', 'arki'],
  ['athero', 'athero'],
  ['everue', 'everue'],
  ['beyondcy', 'beyondcy'],
  ['artisanerie', 'artisanerie'],
  ['gihon', 'gihon'],
  ['sheriff_ranch', 'sheriff_ranch'],
].map(([role_id, brand_id]) => ({ role_id, brand_id }));

export const PILLARS = ['Design', 'Education', 'Portfolio', 'Interview', 'Comedy'].map((name, i) => ({
  brand_id: 'homy8',
  name,
  sort_order: i + 1,
}));

// Fake addresses only. "Admin Beyondcy" is the maintenance-exempt account (the real one is
// stored by account id in the database); "Admin Ops" is a second Admin who gets locked out.
export const PEOPLE = [
  { id: 'u-admin', email: 'admin@beyondcy.co', display_name: 'Admin Beyondcy', role_id: 'admin', is_active: true },
  { id: 'u-admin2', email: 'ops@beyondcy.co', display_name: 'Admin Ops', role_id: 'admin', is_active: true },
  { id: 'u-excel', email: 'excel@beyondcy.co', display_name: 'Excel', role_id: 'lahap_makmoer', is_active: true },
  { id: 'u-dika', email: 'dika@beyondcy.co', display_name: 'Dika', role_id: 'beefix', is_active: true },
  { id: 'u-zaki', email: 'zaki@beyondcy.co', display_name: 'Zaki', role_id: 'homy8', is_active: true },
  { id: 'u-arum', email: 'arum@beyondcy.co', display_name: 'Arum', role_id: 'behomy', is_active: true },
  { id: 'u-ilyas', email: 'ilyas@beyondcy.co', display_name: 'Ilyas', role_id: 'behomy', is_active: true },
  { id: 'u-anne', email: 'anne@beyondcy.co', display_name: 'Anne', role_id: 'behomy', is_active: true },
  { id: 'u-rina', email: 'rina.new@beyondcy.co', display_name: 'rina.new', role_id: null, is_active: true },
  { id: 'u-bagas', email: 'bagas@beyondcy.co', display_name: 'Bagas', role_id: 'beefix', is_active: false },
  { id: 'u-client', email: 'client@example.com', display_name: 'Nadia', role_id: 'stakeholder', is_active: true },
  // update v10: stakeholders whose email decides which accounts they see (Nadia and Bram: no rule yet)
  { id: 'u-sari', email: 'sari@beefix.co', display_name: 'Sari', role_id: 'stakeholder', is_active: true },
  { id: 'u-contoh', email: 'contoh@behomy.co', display_name: 'Contoh', role_id: 'stakeholder', is_active: true },
  { id: 'u-tomi', email: 'tomi@behomy.co', display_name: 'Tomi', role_id: 'stakeholder', is_active: true },
  { id: 'u-maya', email: 'maya@stakeholder.co', display_name: 'Maya', role_id: 'stakeholder', is_active: true },
  { id: 'u-bram', email: 'bram@unknown.co', display_name: 'Bram', role_id: 'stakeholder', is_active: true },
].map((p) => ({ ...p, avatar_path: null, avatar_updated_at: null, created_at: '2026-10-01T02:00:00Z' }));

export const EXEMPT = ['u-admin'];

const BEHOMY = ['behomy', 'behomy_group', 'corvel', 'hoteru', 'purnava'];
/** brand_members (v7): who handles which brand. Admins, stakeholders and new accounts: none. */
export const MEMBERS = {
  'u-excel': ['lahap', 'kedai_makmoer_88'],
  'u-dika': ['beefix', 'homy8'],
  'u-zaki': ['homy8', 'arki', 'athero', 'everue'],
  'u-arum': BEHOMY,
  'u-ilyas': ['corvel'],
  'u-anne': BEHOMY,
  'u-bagas': ['beefix'],
};

/** The brands a person handles (brand_members). */
export const brandsOf = (store, personId) => store.brandMembers.filter((m) => m.profile_id === personId).map((m) => m.brand_id).sort();

/** has_brand(): an active staff member (not admin or stakeholder) who handles the brand. */
export function hasBrand(store, person, brandId) {
  if (!person?.is_active || ['admin', 'stakeholder'].includes(person.role_id ?? '')) return false;
  return store.brandMembers.some((m) => m.profile_id === person.id && m.brand_id === brandId);
}

/** brand_single_member(): the only active staff member of a brand, or null when there are several. */
export function brandSingleMember(store, brandId) {
  const ids = store.brandMembers
    .filter((m) => m.brand_id === brandId)
    .map((m) => store.people.find((p) => p.id === m.profile_id))
    .filter((p) => p?.is_active && !['admin', 'stakeholder'].includes(p.role_id ?? ''))
    .map((p) => p.id);
  return ids.length === 1 ? ids[0] : null;
}

/** May this active person be the PIC of content in this brand? */
const handlesActive = (store, personId, brandId) =>
  store.people.some((p) => p.id === personId && p.is_active) && store.brandMembers.some((m) => m.profile_id === personId && m.brand_id === brandId);

const TITLES = [
  'Promo bundling akhir bulan',
  'Behind the scene dapur',
  'Menu baru: nasi bakar cakalang',
  'Tips merawat sofa kulit',
  'Before–after renovasi dapur mungil di Bintaro',
  'Testimoni pelanggan setia',
  'Giveaway 10.000 followers',
  'Resep sambal matah ala rumah',
  'Kolaborasi dengan kreator lokal',
  'Q&A bareng arsitek interior',
  'Tur showroom baru',
  'Highlight event weekend',
  'Interview tukang kayu senior',
  'Meme Senin pagi',
  'Carousel 5 ide ruang kerja',
  'Reels proses produksi',
  'Hari Pahlawan: cerita tim',
  'Flash sale 11.11',
  'Daftar menu catering kantor',
  'Video ASMR potong sayur',
];
const BRIEF = 'Fokus ke manfaat utama, tone hangat dan santai. Tampilkan produk di 3 detik pertama.';
const CAPTION =
  'Siapa yang sudah coba? Datang langsung ke outlet terdekat dan rasakan sendiri. Promo berlaku sampai akhir bulan, jangan sampai kelewatan ya! #kulinerjakarta #promoakhirbulan';
const NOTES = 'Shooting Kamis pagi, talent dari tim internal. Cek ulang harga sebelum posting.';
const REFERENCE = 'https://pin.it/3xAmPle\nhttps://maps.app.goo.gl/ContohLokasi';
const LONG_CAPTION = `${CAPTION}\n\n${'Bahan: nasi pulen, cakalang suwir, daun jeruk, sambal roa, kemangi. '.repeat(26)}\n\nCara pesan: DM kami atau klik link di bio. Gratis ongkir untuk area Jakarta Selatan setiap hari Jumat. Stok terbatas, siapa cepat dia dapat! #nasibakar #cakalang #kulinerjakarta #makanenak #jakartafood #promoakhirbulan #foodies #instafood`;
const REVISION_NOTES = [
  'Potong 3 detik pertama, dan logonya kurang kelihatan di akhir video.',
  'Caption terlalu panjang. Tolong ringkas jadi 2 kalimat + hashtag.',
  'Warna fotonya terlalu kuning, coba koreksi white balance-nya ya.',
];

let seq = 0;
export const uid = () => (globalThis.crypto?.randomUUID ? crypto.randomUUID() : `id-${Date.now()}-${(seq += 1)}`);
const nowIso = () => new Date().toISOString();
/** 'YYYY-MM-DD' at hh:mm WIB → ISO timestamp */
const wib = (date, hh = 9, mm = 0) => new Date(`${date}T${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:00+07:00`).toISOString();

const REQUIRED = ['content', 'type', 'brief', 'caption', 'notes', 'publish_date', 'reference'];
const TEXT = ['content', 'brief', 'caption', 'notes', 'reference', 'revision_note'];

export const isAdminPerson = (store, person) =>
  Boolean(person?.is_active && store.roles.find((r) => r.id === person.role_id)?.is_admin);

/** activity_log_before_insert() (07 + 09): source, category and brand for every new log row. */
export function addLog(store, entry, { source } = {}) {
  const action = entry.action ?? '';
  const category = action.startsWith('item_')
    ? 'content'
    : action.startsWith('comment_')
      ? 'comment'
      : action.startsWith('target_')
        ? 'target'
        : action.startsWith('project_')
          ? 'project'
          : action.startsWith('person_')
            ? 'people'
            : action.startsWith('maintenance_')
              ? 'maintenance'
              : action.startsWith('nudge_')
                ? 'nudge' // update v6
                : action.startsWith('design_request_')
                  ? 'design_request' // update v8
                  : action.startsWith('backoffice_')
                    ? 'backoffice' // update v10
                    : 'other';
  const b = entry.changes?.brand_id;
  const brand =
    entry.brand_id ??
    (typeof b === 'string' ? b : b && typeof b === 'object' ? b.new ?? b.old ?? null : null) ??
    entry.changes?.deleted_row?.brand_id ??
    (entry.item_id ? store.items.find((i) => i.id === entry.item_id)?.brand_id ?? null : null);
  const row = {
    id: store.activity.length + 1,
    created_at: nowIso(),
    item_id: null,
    summary: null,
    changes: {},
    ...entry,
    brand_id: brand ?? null,
    category,
    source: source ?? (entry.actor_id ? 'app' : 'supabase'),
  };
  store.activity.push(row);
  return row;
}

/**
 * Mirror of content_items_before_write() (07_update_v4.sql §2), line by line.
 * Returns { row } or { error }. `actor` is the signed-in person (null for fixtures and
 * "direct edits in Supabase", like the SQL editor). `locked` = tracker maintenance lock.
 */
export function computeItem(store, input, old, actor, { locked = false } = {}) {
  const r = { ...input };
  const isAdmin = isAdminPerson(store, actor);
  const priv = isAdmin || !actor; // Admin, or a direct edit in Supabase

  // fields the app may never change
  if (!old) {
    r.owner_id = actor?.id ?? r.owner_id;
    r.created_at = nowIso();
  } else {
    r.id = old.id;
    r.owner_id = old.owner_id;
    r.role_id = old.role_id;
    r.created_at = old.created_at;
  }

  // v7: per brand (can_access_brand)
  if (actor && (locked || !(isAdmin || hasBrand(store, actor, r.brand_id)))) {
    return { error: "You don't have access to this brand." };
  }

  // PIC: staff = themselves; Admin = the brand's only staff member, or chosen (v7)
  if (!old) {
    if (isAdmin) {
      r.pic_id = r.pic_id ?? brandSingleMember(store, r.brand_id);
      if (!r.pic_id) return { error: 'Choose the PIC for this content.' };
    } else if (actor) {
      r.pic_id = actor.id;
    } else if (r.pic_id === undefined) {
      r.pic_id = r.owner_id; // fixtures: an explicit null stays null ("Needs a PIC")
    }
  } else if (actor && !isAdmin) {
    r.pic_id = old.pic_id;
  } else if (isAdmin && r.pic_id == null && old.pic_id != null) {
    return { error: 'Choose the PIC for this content.' };
  }
  if (r.pic_id != null && (!old || r.pic_id !== old.pic_id || r.brand_id !== old.brand_id)) {
    if (!handlesActive(store, r.pic_id, r.brand_id)) return { error: 'The PIC must be an active staff member who handles this brand.' };
  }

  if (!store.roleBrands.some((rb) => rb.role_id === r.role_id && rb.brand_id === r.brand_id)) {
    return { error: `Brand "${r.brand_id}" is not part of this tracker.` };
  }

  // (the instagram_url compatibility block only matters for old app versions)

  // blank text = empty
  for (const f of TEXT) r[f] = r[f] == null ? null : String(r[f]).trim() || null;

  // links: up to 5, any website, no duplicates
  const links = [];
  for (const raw of r.links ?? []) {
    const link = raw == null ? null : String(raw).trim() || null;
    if (link != null && !links.includes(link)) {
      if (!/^https?:\/\/[^\s]+$/i.test(link)) return { error: 'Each link must be a web address starting with http:// or https://' };
      links.push(link);
    }
  }
  if (links.length > 5) return { error: 'You can add up to 5 links.' };
  r.links = links;
  r.instagram_url = links.length ? links[0] : null; // mirror for old app versions

  // note pictures: up to 3, stored in this item's folder
  r.note_images = r.note_images ?? [];
  if (r.note_images.length > 3) return { error: 'A Notes cell can hold up to 3 pictures.' };
  for (const img of r.note_images) {
    if (!String(img).startsWith(`${r.role_id}/${r.id}/`)) return { error: "Note pictures must be stored in this content's folder." };
  }

  // the 7 required fields (+ pillar for Homy8)
  const missing = REQUIRED.filter((f) => (f === 'notes' ? r.notes == null && r.note_images.length === 0 : r[f] == null || r[f] === ''));
  const options = store.pillars.filter((p) => p.brand_id === r.brand_id).map((p) => p.name);
  if (options.length) {
    const unknown = (r.content_pillars ?? []).filter((p) => !options.includes(p));
    if (unknown.length) return { error: `Unknown content pillar(s): ${unknown.join(', ')}` };
    r.content_pillars = options.filter((p) => (r.content_pillars ?? []).includes(p));
    if (!r.content_pillars.length) missing.push('content_pillars');
  } else {
    r.content_pillars = [];
  }
  r.missing_fields = missing;

  // links are locked until every field is filled
  if (r.links.length > 0 && missing.length > 0) {
    if (old && (old.links ?? []).length > 0) {
      return { error: `This content already has links, so every field must stay filled. Missing: ${missing.join(', ')}` };
    }
    return { error: `Fill in every field before adding links. Missing: ${missing.join(', ')}` };
  }

  // only Admin (or Supabase directly) writes the revision note
  if (old && !priv) r.revision_note = old.revision_note ?? null;

  // review flow
  const prev = old ? old.review_state ?? null : null;
  if (r.links.length === 0) {
    r.review_state = null;
    r.self_posted = false;
  } else if (prev == null) {
    r.review_state = 'done'; // links just added -> waiting for Admin
  } else if (r.review_state == null) {
    r.review_state = prev; // not touched by this update
  } else if (r.review_state !== prev) {
    if (r.review_state === 'revision') {
      if (!priv) return { error: 'Only Admin can ask for a revision.' };
      if (prev !== 'done') return { error: 'A revision can only be requested for Done content.' };
      if (r.revision_note == null) return { error: 'Write what needs to change before asking for a revision.' };
      r.revision_requested_at = nowIso();
      r.revision_requested_by_name = actor?.display_name ?? 'Supabase';
    } else if (r.review_state === 'done') {
      if (prev === 'approved' && !priv) return { error: 'Only Admin can move Uploaded content back to Done.' };
    } else if (r.review_state === 'approved') {
      if (!priv) return { error: 'Only Admin can mark content as Uploaded.' };
      r.reviewed_at = nowIso();
      r.reviewed_by_name = actor?.display_name ?? 'Supabase';
    }
  }
  r.self_posted = Boolean(r.self_posted);

  // status
  if (missing.length > 0) r.status = 'not_started';
  else if (r.links.length === 0) r.status = 'planned';
  else if (r.self_posted || r.review_state === 'approved') r.status = 'uploaded';
  else if (r.review_state === 'revision') r.status = 'revision';
  else r.status = 'done';

  if (r.status === 'uploaded') {
    if (!old || old.status !== 'uploaded') r.uploaded_at = nowIso();
  } else {
    r.uploaded_at = null;
  }

  // content_items_review_tracking() (11_update_v6.sql §1): the app can never set these two
  if (!old) {
    r.revision_count = 0;
    r.last_resubmitted_at = null;
  } else {
    r.revision_count = old.revision_count ?? 0;
    r.last_resubmitted_at = old.last_resubmitted_at ?? null;
    if ((r.review_state ?? null) !== (old.review_state ?? null)) {
      if (r.review_state === 'revision') r.revision_count += 1;
      if (old.review_state === 'revision' && r.review_state === 'done') r.last_resubmitted_at = nowIso();
    }
  }

  r.updated_at = nowIso();
  if (actor) {
    r.updated_by = actor.id;
    r.updated_by_name = actor.display_name;
  }
  return { row: r };
}

/** The columns content_items has (so fixtures and inserts carry every v4 field). */
function blankItem() {
  return {
    links: [],
    self_posted: false,
    review_state: null,
    revision_note: null,
    revision_requested_at: null,
    revision_requested_by_name: null,
    reviewed_at: null,
    reviewed_by_name: null,
    note_images: [],
    instagram_url: null,
    revision_count: 0, // v6: kept by the database
    last_resubmitted_at: null,
  };
}
export { blankItem };

/**
 * Mirror of send_nudge() (11_update_v6.sql §2). Returns { row } or { error } with the
 * database's own messages. `actor` is the signed-in person.
 */
export function sendNudge(store, itemId, note, actor, { now = Date.now() } = {}) {
  if (!isAdminPerson(store, actor)) return { error: 'Only admins can send a nudge.' };
  const item = store.items.find((i) => i.id === itemId);
  if (!item) return { error: 'Content not found.' };
  if (!item.pic_id) return { error: 'This content has no PIC to nudge.' };
  const today = todayWIB(now);
  let reason;
  if (item.status === 'revision') reason = 'revision';
  else if (item.publish_date && item.publish_date < today && ['not_started', 'planned'].includes(item.status)) reason = 'overdue';
  else return { error: 'Only overdue content or content in Revision can be nudged.' };
  const days = item.publish_date && item.publish_date < today ? Math.round((Date.parse(today) - Date.parse(item.publish_date)) / 86400000) : 0;
  const last = store.nudges.filter((n) => n.item_id === itemId).reduce((max, n) => Math.max(max, Date.parse(n.created_at)), 0);
  if (last && last > now - 3600000) {
    const at = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(last + 3600000));
    return { error: `This content was nudged less than an hour ago. You can nudge again at ${at} WIB.` };
  }
  const text = note == null ? null : String(note).trim() || null;
  if (text && text.length > 500) return { error: 'Keep the note under 500 characters.' };
  const row = {
    id: uid(),
    item_id: item.id,
    role_id: item.role_id,
    brand_id: item.brand_id,
    item_title: item.content,
    item_type: item.type ?? null,
    publish_date: item.publish_date,
    recipient_id: item.pic_id,
    recipient_name: store.people.find((p) => p.id === item.pic_id)?.display_name ?? null,
    sender_id: actor.id,
    sender_name: actor.display_name,
    reason,
    overdue_days: days,
    note: text,
    created_at: new Date(now).toISOString(),
    seen_at: null,
  };
  store.nudges.push(row);
  addLog(store, {
    role_id: item.role_id,
    item_id: item.id,
    actor_id: actor.id,
    actor_name: actor.display_name,
    action: 'nudge_sent',
    summary: item.content,
    changes: { brand_id: item.brand_id, recipient_id: row.recipient_id, recipient_name: row.recipient_name, reason, overdue_days: days, note: text },
    created_at: row.created_at,
  });
  return { row };
}

const fakePost = () => `https://www.instagram.com/p/C${uid().slice(0, 9)}/`;
const DRIVE = () => `https://drive.google.com/file/d/1${uid().replace(/-/g, '').slice(0, 18)}/view?usp=sharing`;

/**
 * status: not_started · planned · done (links, waiting for Admin) · revision · uploaded
 * (self-posted) · approved (uploaded by Admin's review). `legacy` logs the upload the way
 * v3 did (an Instagram link), as old history rows still look.
 */
function makeItem(store, { role, brand, owner, pic, status, date, type, title, pillars, editedBy, daysAgo = 1, legacy = false, caption = null }) {
  const person = store.people.find((p) => p.id === owner);
  const admin = store.people.find((p) => p.id === 'u-admin');
  const filled = status !== 'not_started';
  const withLinks = ['done', 'revision', 'uploaded', 'approved'].includes(status);
  const input = {
    ...blankItem(),
    id: uid(),
    role_id: role,
    brand_id: brand,
    owner_id: owner,
    pic_id: pic === undefined ? (owner === 'u-admin' ? null : owner) : pic,
    content: title,
    type: type ?? (seq % 3 === 0 ? 'reels' : 'feed'),
    brief: BRIEF,
    caption: caption ?? (filled || seq % 2 ? CAPTION : null),
    notes: filled ? NOTES : null,
    publish_date: date,
    reference: filled ? REFERENCE : null,
    content_pillars: pillars ?? [],
    links: withLinks ? (status === 'uploaded' ? [fakePost()] : [DRIVE(), ...(seq % 2 ? [fakePost()] : [])]) : [],
    self_posted: status === 'uploaded',
  };
  seq += 1;
  let { row, error } = computeItem(store, input, null, null);
  if (error) throw new Error(`mock fixture: ${error}`);
  // review steps after the links were added (as Admin Beyondcy)
  if (status === 'revision') {
    const note = REVISION_NOTES[seq % REVISION_NOTES.length];
    ({ row, error } = computeItem(store, { ...row, review_state: 'revision', revision_note: note }, row, admin));
    if (error) throw new Error(`mock fixture: ${error}`);
  } else if (status === 'approved') {
    ({ row, error } = computeItem(store, { ...row, review_state: 'approved' }, row, admin));
    if (error) throw new Error(`mock fixture: ${error}`);
  }
  const created = date ? addDays(date, -6) : todayWIB();
  row.created_at = wib(created < todayWIB() ? created : todayWIB(), 9, 15);
  const editor = store.people.find((p) => p.id === (editedBy ?? owner));
  const isUp = status === 'uploaded' || status === 'approved';
  const editedTs = new Date(Date.now() - daysAgo * 3600 * 1000 * (isUp ? 20 : 3)).toISOString();
  row.updated_at = editedTs > row.created_at ? editedTs : row.created_at;
  row.updated_by = editor.id;
  row.updated_by_name = editor.display_name;
  if (isUp) row.uploaded_at = row.updated_at;
  if (status === 'revision') row.revision_requested_at = new Date(Date.now() - (2 + (seq % 5)) * 3600 * 1000).toISOString();
  store.items.push(row);
  addLog(store, {
    role_id: role,
    item_id: row.id,
    actor_id: owner,
    actor_name: person.display_name,
    action: 'item_created',
    summary: title,
    changes: { brand_id: brand, pic_id: row.pic_id },
    created_at: row.created_at,
  });
  if (withLinks) {
    const changes = legacy
      ? { instagram_url: { old: null, new: row.links[0] }, status: { old: 'planned', new: 'uploaded' } }
      : {
          links: { old: [], new: row.links },
          ...(status === 'uploaded' ? { self_posted: { old: false, new: true } } : {}),
          review_state: { old: null, new: 'done' },
          status: { old: 'planned', new: status === 'uploaded' ? 'uploaded' : 'done' },
        };
    addLog(store, { role_id: role, item_id: row.id, actor_id: editor.id, actor_name: editor.display_name, action: 'item_updated', summary: title, changes, created_at: row.updated_at });
  }
  if (status === 'revision' || status === 'approved') {
    addLog(store, {
      role_id: role,
      item_id: row.id,
      actor_id: 'u-admin',
      actor_name: 'Admin Beyondcy',
      action: 'item_updated',
      summary: title,
      changes:
        status === 'revision'
          ? { review_state: { old: 'done', new: 'revision' }, revision_note: { old: null, new: row.revision_note }, status: { old: 'done', new: 'revision' } }
          : { review_state: { old: 'done', new: 'approved' }, status: { old: 'done', new: 'uploaded' } },
      created_at: status === 'revision' ? row.revision_requested_at : row.updated_at,
    });
  }
  return row;
}

/**
 * A month of items for one PIC × brand: uploaded Reels/Feed (every third one approved by
 * Admin, the rest posted by staff), Done, Revision, Planned, Not started, undated.
 */
function batch(store, { role, brand, pic, owner = pic, month, today, reels = 0, feed = 0, done = 0, revision = 0, planned = 0, notStarted = 0, noDate = 0, pillars, offset = 0, legacy = false }) {
  const dim = daysInMonth(month);
  const day = (n) => `${month}-${String(Math.min(Math.max(n, 1), dim)).padStart(2, '0')}`;
  const isCurrent = month === today.slice(0, 7);
  const d = isCurrent ? Number(today.slice(8)) : dim;
  let t = offset;
  const next = () => {
    t += 1;
    return TITLES[t % TITLES.length];
  };
  const pillarAt = (i) => (pillars ? [pillars[i % pillars.length], ...(i % 3 === 0 ? [pillars[(i + 2) % pillars.length]] : [])] : undefined);
  const uploads = [...Array(reels).fill('reels'), ...Array(feed).fill('feed')];
  uploads.forEach((type, i) => {
    const span = Math.max(d, 12);
    makeItem(store, {
      role, brand, owner, pic, type, legacy,
      status: !legacy && i % 3 === 2 ? 'approved' : 'uploaded',
      date: day(1 + Math.floor((i * span) / Math.max(uploads.length, 1))),
      title: next(), pillars: pillarAt(i), daysAgo: uploads.length - i,
    });
  });
  for (let i = 0; i < done; i += 1) {
    makeItem(store, { role, brand, owner, pic, status: 'done', type: i % 2 ? 'feed' : 'reels', date: day(d - 1 + i * 2), title: next(), pillars: pillarAt(i + 2), daysAgo: 1 });
  }
  for (let i = 0; i < revision; i += 1) {
    makeItem(store, { role, brand, owner, pic, status: 'revision', type: i % 2 ? 'reels' : 'feed', date: day(d + 1 + i * 2), title: next(), pillars: pillarAt(i + 3), daysAgo: 1 });
  }
  for (let i = 0; i < planned; i += 1) {
    makeItem(store, { role, brand, owner, pic, status: 'planned', type: i % 2 ? 'feed' : 'reels', date: day(d + 2 + i * 3), title: next(), pillars: pillarAt(i + 1), daysAgo: 2 });
  }
  for (let i = 0; i < notStarted; i += 1) {
    makeItem(store, { role, brand, owner, pic, status: 'not_started', date: day(d + 4 + i * 5), title: next(), daysAgo: 1 });
  }
  for (let i = 0; i < noDate; i += 1) {
    makeItem(store, { role, brand, owner, pic, status: 'not_started', date: null, title: next(), daysAgo: 0.2 });
  }
}

function target(store, { profile, brand, month, reels, feed, note = null, log = false }) {
  const roleId = store.roleBrands.find((rb) => rb.brand_id === brand).role_id; // v7: from the brand
  if (!handlesActive(store, profile, brand)) throw new Error(`mock fixture: ${profile} doesn't handle ${brand}`);
  const row = {
    id: uid(),
    month: monthStart(month),
    role_id: roleId,
    brand_id: brand,
    profile_id: profile,
    target_reels: reels,
    target_feed: feed,
    target_total: reels + feed,
    note,
    set_by: 'u-admin',
    updated_at: nowIso(),
  };
  store.targets.push(row);
  if (log) {
    const [y, m] = month.split('-').map(Number);
    const label = `${['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][m - 1]} ${y}`;
    addLog(store, {
      role_id: roleId, actor_id: 'u-admin', actor_name: 'Admin Beyondcy', action: 'target_set', summary: label,
      changes: { brand_id: brand, profile_id: profile, reels: { old: null, new: reels }, feed: { old: null, new: feed }, note: { old: null, new: note } },
      created_at: new Date(Date.now() - 6 * 86400000).toISOString(),
    });
  }
}

/** A 512×512 illustrated portrait as a data URL, so a few people have a "photo" in the mock. */
function demoPortrait({ from, to, skin, hair, shirt, long = false }) {
  const hairShape = long
    ? '<path d="M148 250c-10-96 34-166 108-166s118 70 108 166c-6 52-10 86-4 120h-54c14-60 12-128-50-170-62 42-64 110-50 170h-54c6-34 2-68-4-120z" fill="' + hair + '"/>'
    : '<path d="M156 214c-8-78 36-128 100-128s108 50 100 128c-16-40-48-66-100-70-52 4-84 30-100 70z" fill="' + hair + '"/>';
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="' +
    from +
    '"/><stop offset="1" stop-color="' +
    to +
    '"/></linearGradient></defs><rect width="512" height="512" fill="url(#g)"/><circle cx="400" cy="96" r="150" fill="#fff" opacity=".07"/>' +
    '<path d="M84 512c10-116 82-172 172-172s162 56 172 172z" fill="' +
    shirt +
    '"/><rect x="226" y="286" width="60" height="76" rx="26" fill="' +
    skin +
    '"/><circle cx="256" cy="222" r="92" fill="' +
    skin +
    '"/>' +
    hairShape +
    '</svg>';
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/** A 1500×600 abstract banner (the dot motif), as a data URL: no network, no files. */
function demoBanner(tint = '#9ECD59', glow = '#2a1d3f') {
  const dots = [];
  const colors = [tint, '#FF8A3D', '#8F7CF7', '#4D8DFF'];
  for (let y = 0; y < 13; y += 1) {
    for (let x = 0; x < 32; x += 1) {
      const lit = (x * 7 + y * 13) % 23 === 0;
      const r = lit ? 7 : 2.4;
      const fill = lit ? colors[(x + y) % colors.length] : '#3a3a40';
      dots.push(`<circle cx="${30 + x * 47}" cy="${24 + y * 46}" r="${r}" fill="${fill}"/>`);
    }
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1500" height="600" viewBox="0 0 1500 600"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1d2a14"/><stop offset=".55" stop-color="#17161d"/><stop offset="1" stop-color="${glow}"/></linearGradient><radialGradient id="h" cx=".78" cy=".2" r=".6"><stop offset="0" stop-color="${tint}" stop-opacity=".35"/><stop offset="1" stop-color="${tint}" stop-opacity="0"/></radialGradient></defs><rect width="1500" height="600" fill="url(#g)"/><rect width="1500" height="600" fill="url(#h)"/>${dots.join('')}<path d="M0 470 C 300 400, 600 560, 900 470 S 1300 380, 1500 450 L1500 600 L0 600 Z" fill="#131218" opacity=".55"/></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/** A small "photo" for a Notes picture (a mood swatch), as a data URL. */
function demoNotePicture(a, b, label) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="720" viewBox="0 0 960 720"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="960" height="720" fill="url(#g)"/><circle cx="700" cy="220" r="160" fill="#fff" opacity=".12"/><rect x="120" y="420" width="520" height="180" rx="24" fill="#000" opacity=".18"/><text x="160" y="530" font-family="sans-serif" font-size="64" fill="#fff" opacity=".85">${label}</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function createStore() {
  const store = {
    roles: ROLES,
    brands: BRANDS,
    roleBrands: ROLE_BRANDS,
    pillars: PILLARS,
    people: PEOPLE.map((p) => ({ ...p })),
    // v7: who handles which brand
    brandMembers: Object.entries(MEMBERS).flatMap(([profile_id, brands]) =>
      brands.map((brand_id) => ({ profile_id, brand_id, added_at: '2026-10-01T02:00:00Z' })),
    ),
    items: [],
    targets: [],
    comments: [],
    activity: [],
    userBanners: [], // { profile_id, image_path, position_y, updated_at }
    files: new Map(), // storage path (bucket-prefixed for banners/notes) → URL
    blobs: new Map(), // storage path → Blob (photos uploaded in this session, for "Adjust")
    projects: [],
    projectAssignees: [], // { project_id, profile_id, added_at }
    pushSubs: [], // { profile_id, endpoint, ... }
    nudges: [], // v6: see sendNudge()
    maintenance: [
      { site: 'dashboard', is_on: false, starts_at: null, ends_at: null, set_by_name: null, ended_reason: null, updated_at: nowIso() },
      { site: 'tracker', is_on: false, starts_at: null, ends_at: null, set_by_name: null, ended_reason: null, updated_at: nowIso() },
    ],
    exempt: [...EXEMPT],
    // update v8 (13_update_v8.sql): design requests, the form switch, and the leaderboard's memory
    designRequests: [],
    drSettings: { is_open: true },
    leaderboardSeen: {}, // profile_id → { month, order, seen_at }
  };
  const today = todayWIB();
  const m = currentMonthWIB();
  const p = shiftMonth(m, -1);
  const homyPillars = PILLARS.map((x) => x.name);

  // ---------------------------------------------------------------- targets (this month and last)
  for (const month of [m, p]) {
    const past = month === p;
    const log = !past;
    target(store, { profile: 'u-excel', brand: 'lahap', month, reels: 5, feed: 8, log });
    target(store, { profile: 'u-excel', brand: 'kedai_makmoer_88', month, reels: 4, feed: 8 });
    target(store, { profile: 'u-dika', brand: 'beefix', month, reels: 8, feed: 12, note: past ? null : 'Fokus Reels produk baru minggu ini', log });
    target(store, { profile: 'u-zaki', brand: 'homy8', month, reels: 6, feed: 9 });
    target(store, { profile: 'u-arum', brand: 'behomy', month, reels: 7, feed: 12, note: past ? null : 'Shooting batch 2 tanggal 14', log });
    target(store, { profile: 'u-arum', brand: 'behomy_group', month, reels: 0, feed: 5 });
    target(store, { profile: 'u-arum', brand: 'corvel', month, reels: 3, feed: 3 });
    target(store, { profile: 'u-ilyas', brand: 'corvel', month, reels: 6, feed: 2 });
    target(store, { profile: 'u-dika', brand: 'homy8', month, reels: 3, feed: 3 });
    if (!past) target(store, { profile: 'u-zaki', brand: 'athero', month, reels: 2, feed: 2 });
    if (!past) target(store, { profile: 'u-zaki', brand: 'everue', month, reels: 3, feed: 3 });
    target(store, { profile: 'u-anne', brand: 'purnava', month, reels: 4, feed: 6 });
    target(store, { profile: 'u-anne', brand: 'hoteru', month, reels: 3, feed: 3 });
    if (!past) target(store, { profile: 'u-anne', brand: 'corvel', month, reels: 2, feed: 3 });
  }

  // ---------------------------------------------------------------- last month's items (logged the v3 way)
  batch(store, { role: 'beefix', brand: 'beefix', pic: 'u-dika', month: p, today, reels: 7, feed: 10, planned: 1, offset: 5, legacy: true });
  batch(store, { role: 'homy8', brand: 'homy8', pic: 'u-zaki', month: p, today, reels: 6, feed: 9, pillars: homyPillars, offset: 8, legacy: true });
  batch(store, { role: 'lahap_makmoer', brand: 'lahap', pic: 'u-excel', month: p, today, reels: 5, feed: 6, planned: 1, offset: 2, legacy: true });
  batch(store, { role: 'lahap_makmoer', brand: 'kedai_makmoer_88', pic: 'u-excel', month: p, today, reels: 4, feed: 8, offset: 4, legacy: true });
  batch(store, { role: 'behomy', brand: 'behomy', pic: 'u-arum', month: p, today, reels: 9, feed: 10, offset: 3, legacy: true });
  batch(store, { role: 'behomy', brand: 'behomy_group', pic: 'u-arum', month: p, today, feed: 4, offset: 9, legacy: true });
  batch(store, { role: 'behomy', brand: 'corvel', pic: 'u-arum', month: p, today, reels: 3, feed: 3, offset: 10, legacy: true });
  batch(store, { role: 'behomy', brand: 'corvel', pic: 'u-ilyas', month: p, today, reels: 5, feed: 2, offset: 9, legacy: true });
  batch(store, { role: 'homy8', brand: 'homy8', pic: 'u-dika', month: p, today, reels: 2, feed: 3, pillars: homyPillars, offset: 11, legacy: true });
  batch(store, { role: 'behomy', brand: 'purnava', pic: 'u-anne', month: p, today, reels: 4, feed: 5, planned: 1, offset: 12, legacy: true });
  batch(store, { role: 'behomy', brand: 'hoteru', pic: 'u-anne', month: p, today, reels: 3, feed: 3, offset: 7, legacy: true });

  // ---------------------------------------------------------------- this month's items
  batch(store, { role: 'beefix', brand: 'beefix', pic: 'u-dika', month: m, today, reels: 4, feed: 5, done: 2, revision: 1, planned: 3, notStarted: 3, noDate: 2 });
  batch(store, { role: 'homy8', brand: 'homy8', pic: 'u-zaki', month: m, today, reels: 2, feed: 4, done: 1, planned: 3, notStarted: 2, noDate: 1, pillars: homyPillars, offset: 3 });
  batch(store, { role: 'lahap_makmoer', brand: 'lahap', pic: 'u-excel', month: m, today, reels: 3, feed: 4, done: 1, revision: 1, planned: 3, notStarted: 2, noDate: 1, offset: 1 });
  batch(store, { role: 'lahap_makmoer', brand: 'kedai_makmoer_88', pic: 'u-excel', month: m, today, reels: 1, feed: 4, planned: 2, notStarted: 3, noDate: 1, offset: 7 });
  batch(store, { role: 'behomy', brand: 'behomy', pic: 'u-arum', month: m, today, reels: 3, feed: 4, done: 1, revision: 1, planned: 1, notStarted: 1, noDate: 1, offset: 2 });
  batch(store, { role: 'behomy', brand: 'corvel', pic: 'u-arum', month: m, today, reels: 1, feed: 0, planned: 1, offset: 4 });
  batch(store, { role: 'behomy', brand: 'purnava', pic: 'u-arum', month: m, today, reels: 1, feed: 1, offset: 5 }); // uploads, no target
  batch(store, { role: 'behomy', brand: 'corvel', pic: 'u-ilyas', month: m, today, reels: 2, feed: 3, done: 1, planned: 2, notStarted: 1, noDate: 1, offset: 6 }); // Feed over its target
  // v7: Homy8 has two staff (Zaki + Dika); Zaki also has Athero and Everue (ARKI has nothing yet)
  batch(store, { role: 'homy8', brand: 'homy8', pic: 'u-dika', month: m, today, reels: 1, feed: 1, planned: 1, notStarted: 1, pillars: homyPillars, offset: 9 });
  batch(store, { role: 'athero', brand: 'athero', pic: 'u-zaki', month: m, today, reels: 1, feed: 1, planned: 2, offset: 4 });
  batch(store, { role: 'everue', brand: 'everue', pic: 'u-zaki', month: m, today, feed: 2, planned: 1, notStarted: 1, offset: 12 });
  batch(store, { role: 'behomy', brand: 'hoteru', pic: 'u-anne', month: m, today, reels: 5, feed: 1, planned: 0, notStarted: 1, offset: 11 }); // 6/6 with extra Reels
  batch(store, { role: 'behomy', brand: 'purnava', pic: 'u-anne', month: m, today, reels: 1, feed: 2, offset: 12 });
  // Admin made items in Behomy: one with Arum as PIC, one from before v2 that still needs a PIC
  batch(store, { role: 'behomy', brand: 'behomy', owner: 'u-admin', pic: 'u-arum', month: m, today, feed: 1, offset: 13 });
  batch(store, { role: 'behomy', brand: 'behomy_group', owner: 'u-admin', pic: null, month: m, today, feed: 1, planned: 1, offset: 14 });

  // a very long caption (the table's rows grow to fit, 02 §1)
  makeItem(store, { role: 'beefix', brand: 'beefix', owner: 'u-dika', pic: 'u-dika', status: 'planned', type: 'reels', date: addDays(today, 6) > `${m}-${String(daysInMonth(m)).padStart(2, '0')}` ? today : addDays(today, 6), title: 'Paket hemat nasi bakar (caption panjang)', caption: LONG_CAPTION });

  // a busy day on the Behomy calendar ("+N more")
  const busy = `${m}-${String(Math.min(Number(today.slice(8)) + 5, daysInMonth(m))).padStart(2, '0')}`;
  ['u-arum', 'u-anne', 'u-ilyas', 'u-arum', 'u-anne'].forEach((pic, i) =>
    makeItem(store, { role: 'behomy', brand: ['behomy', 'behomy_group', 'corvel', 'hoteru', 'purnava'][i], owner: pic, pic, status: i % 2 ? 'planned' : 'not_started', type: i % 2 ? 'reels' : 'feed', date: busy, title: TITLES[(i + 4) % TITLES.length] }),
  );

  // a few comments + an Admin edit, so threads and history have something in them
  const arumItem = store.items.find((i) => i.pic_id === 'u-arum' && i.status === 'planned');
  const dikaItem = store.items.find((i) => i.pic_id === 'u-dika' && i.status === 'not_started' && i.publish_date);
  const comment = (item, who, body, hoursAgo) => {
    const person = store.people.find((x) => x.id === who);
    const row = { id: uid(), item_id: item.id, role_id: item.role_id, author_id: who, author_name: person.display_name, body, created_at: new Date(Date.now() - hoursAgo * 3600 * 1000).toISOString() };
    store.comments.push(row);
    addLog(store, { role_id: item.role_id, item_id: item.id, actor_id: who, actor_name: person.display_name, action: 'comment_added', summary: item.content, changes: { comment_id: row.id, body }, created_at: row.created_at });
  };
  if (arumItem) {
    comment(arumItem, 'u-ilyas', 'Fotonya pakai yang di showroom aja, lighting-nya lebih bagus.', 26);
    comment(arumItem, 'u-admin', 'Setuju. Caption sudah oke, tinggal cek hashtag ya.', 3);
    comment(arumItem, 'u-arum', 'Siap, aku update sore ini.', 0.4);
    addLog(store, { role_id: 'behomy', item_id: arumItem.id, actor_id: 'u-admin', actor_name: 'Admin Beyondcy', action: 'item_updated', summary: arumItem.content, changes: { caption: { old: 'Promo lama, berlaku minggu ini saja.', new: arumItem.caption }, pic_id: { old: 'u-ilyas', new: 'u-arum' } }, created_at: new Date(Date.now() - 2 * 3600 * 1000).toISOString() });
  }
  if (dikaItem) comment(dikaItem, 'u-admin', 'Referensinya tolong ditambah ya, minimal 2 link.', 5);

  // ---------------------------------------------------------------- v4: Notes pictures (two on one of Dika's items)
  const pictured = store.items.find((i) => i.pic_id === 'u-dika' && i.status === 'planned');
  if (pictured) {
    const paths = [`${pictured.role_id}/${pictured.id}/demo-1.png`, `${pictured.role_id}/${pictured.id}/demo-2.png`];
    store.files.set(`note-images/${paths[0]}`, demoNotePicture('#7a4b2a', '#2b1d14', 'Moodboard'));
    store.files.set(`note-images/${paths[1]}`, demoNotePicture('#2a5d6b', '#15232b', 'Lokasi'));
    pictured.note_images = paths;
  }

  // ---------------------------------------------------------------- v4: banners belong to people
  for (const [id, tint, glow] of [['u-arum', '#9ECD59', '#2a1d3f'], ['u-dika', '#F2E70E', '#1d2a3f']]) {
    const path = `${id}/demo-banner.svg`;
    store.files.set(`user-banners/${path}`, demoBanner(tint, glow));
    store.userBanners.push({ profile_id: id, image_path: path, position_y: 50, updated_at: nowIso() });
  }

  // ---------------------------------------------------------------- v3: profile photos
  // Some people have a photo, the rest show their initial (both states are worth seeing).
  const portraits = {
    'u-arum': { from: '#7a4b63', to: '#2b2030', skin: '#e8b99a', hair: '#2a1c1a', shirt: '#f1e6d8', long: true },
    'u-dika': { from: '#2f5d62', to: '#182a2e', skin: '#c9966f', hair: '#17110f', shirt: '#e9c46a' },
    'u-excel': { from: '#6b5a2e', to: '#26211a', skin: '#d9a67f', hair: '#231815', shirt: '#2f3a55' },
    'u-anne': { from: '#5b3f7a', to: '#1f1a2b', skin: '#f0c6a8', hair: '#4a2c1c', shirt: '#d98f8f', long: true },
  };
  for (const [id, look] of Object.entries(portraits)) {
    const path = `${id}/demo-photo.svg`;
    store.files.set(path, demoPortrait(look));
    const person = store.people.find((x) => x.id === id);
    person.avatar_path = path;
    person.avatar_updated_at = nowIso();
  }

  // ---------------------------------------------------------------- v3: this week
  // The seeded batches plan ahead only, so add work for today and for earlier this week
  // (still open): the reminder then shows "today", "late" and the list at once.
  const week = weekRange(today);
  const thisWeek = [
    { role: 'beefix', brand: 'beefix', pic: 'u-dika' },
    { role: 'lahap_makmoer', brand: 'lahap', pic: 'u-excel' },
    { role: 'behomy', brand: 'behomy', pic: 'u-arum' },
    { role: 'behomy', brand: 'corvel', pic: 'u-ilyas' },
    { role: 'everue', brand: 'everue', pic: 'u-zaki' },
    { role: 'homy8', brand: 'homy8', pic: 'u-zaki', pillars: [homyPillars[0]] },
  ];
  thisWeek.forEach((x, i) => {
    makeItem(store, { ...x, owner: x.pic, status: 'planned', type: i % 2 ? 'feed' : 'reels', date: today, title: TITLES[(i * 3 + 1) % TITLES.length] });
    if (week.start < today) {
      makeItem(store, { ...x, owner: x.pic, status: 'not_started', date: week.start, title: TITLES[(i * 3 + 2) % TITLES.length], pillars: undefined });
    }
  });

  // ---------------------------------------------------------------- v3: projects
  const proj = ({ name, description = null, due, assignees, done = null, createdDaysAgo = 4 }) => {
    const created = new Date(Date.now() - createdDaysAgo * 86400000).toISOString();
    const row = {
      id: uid(),
      name,
      description,
      due_date: due,
      status: done ? 'done' : 'open',
      completed_at: done ? new Date(Date.now() - done.daysAgo * 86400000).toISOString() : null,
      completed_by: done?.by ?? null,
      completed_by_name: done ? store.people.find((x) => x.id === done.by).display_name : null,
      created_by: 'u-admin',
      created_by_name: 'Admin Beyondcy',
      created_at: created,
      updated_at: created,
      updated_by: 'u-admin',
      updated_by_name: 'Admin Beyondcy',
    };
    store.projects.push(row);
    assignees.forEach((profile_id) => store.projectAssignees.push({ project_id: row.id, profile_id, added_at: created }));
    addLog(store, { role_id: 'projects', item_id: null, actor_id: 'u-admin', actor_name: 'Admin Beyondcy', action: 'project_created', summary: name, changes: { project_id: row.id, due_date: due }, created_at: created });
    if (done) {
      addLog(store, { role_id: 'projects', item_id: null, actor_id: done.by, actor_name: row.completed_by_name, action: 'project_completed', summary: name, changes: { project_id: row.id, status: { old: 'open', new: 'done' } }, created_at: row.completed_at });
    }
    return row;
  };
  proj({
    name: 'Company profile video shoot',
    description:
      'One-day shoot for the new company profile.\n\nCall time 08.00 at the Bintaro showroom. Dika handles the Beefix product scenes, Arum the Behomy interviews.\n\nShot list: https://docs.google.com/document/d/contoh-shotlist\nMoodboard: https://pin.it/3xAmPle\n\nBring both gimbals and the wireless mics.',
    due: addDays(today, 2),
    assignees: ['u-dika', 'u-arum'],
  });
  proj({ name: 'Booth design for the weekend expo', description: 'Final artwork for the 3×3 m booth: backdrop, standing banner and price cards.\nPrint deadline is the same afternoon.', due: today, assignees: ['u-zaki', 'u-excel'], createdDaysAgo: 6 });
  proj({ name: 'Photo session: new showroom', description: 'Wide shots of every corner plus 10 detail shots for the feed.\nReference: https://www.instagram.com/behomyid/', due: addDays(today, -2), assignees: ['u-arum', 'u-anne'], createdDaysAgo: 9 });
  proj({ name: 'Year-end campaign moodboard', description: 'Collect references for the December campaign. One board per brand, then we pick together on Monday.', due: addDays(today, 9), assignees: ['u-excel', 'u-zaki', 'u-ilyas'] });
  proj({ name: 'Content calendar workshop', description: 'Half-day workshop to plan next quarter. Everyone brings last quarter\'s top 3 posts.', due: addDays(today, 23), assignees: ['u-arum', 'u-ilyas', 'u-anne', 'u-dika', 'u-excel'], createdDaysAgo: 2 });
  proj({ name: 'Brand guideline refresh', description: 'Update the logo usage page and the colour codes.', due: addDays(today, -6), assignees: ['u-dika'], done: { by: 'u-dika', daysAgo: 7 }, createdDaysAgo: 15 });

  // ---------------------------------------------------------------- v6: Content Control and Nudge
  // overdue content (dated before today, still Not started / Planned), one item that came back
  // after two revisions ("Revised · round 2"), a late item in Revision, and a few nudges
  const late = (n) => addDays(today, -n);
  const overdueDika = makeItem(store, { role: 'beefix', brand: 'beefix', owner: 'u-dika', pic: 'u-dika', status: 'planned', type: 'reels', date: late(3), title: 'Deep Clean Ep. 2' });
  makeItem(store, { role: 'beefix', brand: 'beefix', owner: 'u-dika', pic: 'u-dika', status: 'not_started', type: 'feed', date: late(1), title: 'Promo akhir bulan' });
  const overdueArum = makeItem(store, { role: 'behomy', brand: 'corvel', owner: 'u-arum', pic: 'u-arum', status: 'planned', type: 'feed', date: late(5), title: 'Corvel: testimoni pelanggan' });
  makeItem(store, { role: 'behomy', brand: 'hoteru', owner: 'u-anne', pic: 'u-anne', status: 'not_started', type: 'reels', date: late(9), title: 'Hoteru room tour' });
  makeItem(store, { role: 'lahap_makmoer', brand: 'lahap', owner: 'u-excel', pic: 'u-excel', status: 'planned', type: 'reels', date: late(2), title: 'Lahap: menu baru minggu ini' });
  const lateRevision = makeItem(store, { role: 'behomy', brand: 'purnava', owner: 'u-arum', pic: 'u-arum', status: 'revision', type: 'reels', date: late(4), title: 'Purnava sunrise walk' });
  lateRevision.revision_count = 1;
  store.items.filter((i) => i.status === 'revision').forEach((i) => (i.revision_count = Math.max(i.revision_count ?? 0, 1)));
  const revised = store.items.find((i) => i.pic_id === 'u-dika' && i.status === 'done');
  if (revised) {
    revised.revision_count = 2;
    revised.last_resubmitted_at = new Date(Date.now() - 26 * 3600 * 1000).toISOString();
  }
  const admin = store.people.find((x) => x.id === 'u-admin');
  const nudge = (item, minutesAgo, { note = null, seenAfter = null } = {}) => {
    const r = sendNudge(store, item.id, note, admin, { now: Date.now() - minutesAgo * 60000 });
    if (r.error) throw new Error(`mock fixture: ${r.error}`);
    if (seenAfter != null) r.row.seen_at = new Date(Date.parse(r.row.created_at) + seenAfter * 60000).toISOString();
    return r.row;
  };
  nudge(overdueDika, 20, { note: 'Please post this today!' }); // Dika: not seen yet
  nudge(lateRevision, 190, { seenAfter: 12 }); // Arum: seen
  nudge(overdueArum, 6, { note: 'Klien sudah menanyakan. Kabari kalau ada kendala ya.' }); // Arum: the popup
  store.nudges.sort((a, b) => (a.created_at < b.created_at ? -1 : 1));

  // ---------------------------------------------------------------- v4: Activity Logs samples
  // a direct edit in Supabase (no person), a role change, a new account, and maintenance
  const edited = store.items.find((i) => i.pic_id === 'u-zaki' && i.status === 'planned');
  if (edited) {
    addLog(store, { role_id: 'homy8', item_id: edited.id, actor_id: null, actor_name: null, action: 'item_updated', summary: edited.content, changes: { publish_date: { old: addDays(edited.publish_date, -1), new: edited.publish_date } }, created_at: new Date(Date.now() - 30 * 3600 * 1000).toISOString() });
  }
  addLog(store, { role_id: 'people', actor_id: null, actor_name: null, action: 'person_created', summary: 'rina.new', changes: { profile_id: 'u-rina', email: 'rina.new@beyondcy.co' }, created_at: new Date(Date.now() - 50 * 3600 * 1000).toISOString() });
  addLog(store, { role_id: 'people', actor_id: 'u-admin', actor_name: 'Admin Beyondcy', action: 'person_updated', summary: 'Zaki', changes: { role_id: { old: 'beefix', new: 'homy8' }, profile_id: 'u-zaki' }, created_at: new Date(Date.now() - 9 * 86400000).toISOString() });
  addLog(store, { role_id: 'people', actor_id: 'u-admin', actor_name: 'Admin Beyondcy', action: 'person_updated', summary: 'Dika', changes: { profile_id: 'u-dika', brands: { old: ['beefix'], new: ['beefix', 'homy8'] } }, created_at: new Date(Date.now() - 3 * 86400000).toISOString() });
  addLog(store, { role_id: 'maintenance', actor_id: 'u-admin', actor_name: 'Admin Beyondcy', action: 'maintenance_started', summary: 'Tracker', changes: { site: 'tracker', minutes: 60, ends_at: new Date(Date.now() - 2 * 86400000).toISOString() }, created_at: new Date(Date.now() - 2 * 86400000 - 3600 * 1000).toISOString() });
  addLog(store, { role_id: 'maintenance', actor_id: null, actor_name: 'Maintenance timer', action: 'maintenance_ended', summary: 'Tracker', changes: { site: 'tracker', reason: 'timer finished' }, created_at: new Date(Date.now() - 2 * 86400000).toISOString() }, { source: 'supabase' });

  // ---------------------------------------------------------------- v8: design requests from the public form
  seedDesignRequests(store, { addLog, uid });

  // ---------------------------------------------------------------- v9: calendar history, "this point last month"
  seedV9(store);

  // ---------------------------------------------------------------- v10: the Backoffice
  seedV10(store, { addLog, uid });

  return store;
}
