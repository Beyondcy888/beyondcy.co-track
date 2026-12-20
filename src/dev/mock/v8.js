// DEV ONLY: update v8 in the mock (`npm run mock`), so the Design Request section and the
// Leaderboard can be checked before 13_update_v8.sql runs on the live project.
// Mirrors 13_update_v8.sql closely enough for visual and interaction QA:
//   - design_requests: admins read (RLS), every change through a function with the database's
//     own messages, the project link (project done → request Done, reopened → In progress),
//     Activity Log rows (category design_request, source 'form' for submissions)
//   - get_leaderboard(): lb_standings() line by line (Uploaded, credited to the PIC, by publish
//     date; ties: whoever got there first), the caller's own numbers, team totals, `seen`
//   - mark_leaderboard_seen(): the order each person last watched
import { addDays, currentMonthWIB, monthStart, shiftMonth, todayWIB } from '../../lib/time.js';

const DR_STATUSES = ['new', 'in_progress', 'done', 'rejected'];
const MAINTENANCE = 'The tracker is under maintenance. Try again later.';
const ONLY_ADMINS = 'Only admins can manage design requests.';
const NOT_FOUND = 'Design request not found.';
// the same pattern as the database: control characters (the notes also allow a line break)
const CONTROL = /[\u0001-\u001F\u007F-\u009F]/;
const CONTROL_NOTES = /[\u0001-\u0009\u000B-\u001F\u007F-\u009F]/;

/** 'YYYY-MM-01' of a 'YYYY-MM' or 'YYYY-MM-DD'. */
const firstOf = (value) => `${String(value).slice(0, 7)}-01`;
/** 00:00 WIB of a 'YYYY-MM-DD' as an ISO timestamp (what `date at time zone 'Asia/Jakarta'` returns). */
const wibMidnight = (iso) => new Date(`${iso}T00:00:00+07:00`).toISOString();
/** ISO day of the week, 1 = Monday … 7 = Sunday */
const isodow = (iso) => ((new Date(`${iso}T00:00:00Z`).getUTCDay() + 6) % 7) + 1;

// ---------------------------------------------------------------------------------- seed
/** A few requests in every state, written the way the form accepts them (Latin letters, plain punctuation). */
export function seedDesignRequests(store, { addLog, uid }) {
  const today = todayWIB();
  let no = 37;
  const row = ({ name, division, type, other = null, title, detail, unit = 'cm', l, w, h = null, links = [], due, status = 'new', reason = null, notes = null, hoursAgo, by = null }) => {
    no += 1;
    const created = new Date(Date.now() - hoursAgo * 3600 * 1000).toISOString();
    const r = {
      id: uid(),
      request_no: no,
      code: `DR-${String(no).padStart(4, '0')}`,
      requester_name: name,
      division,
      design_type: type,
      design_type_other: other,
      title,
      detail,
      size_unit: unit,
      size_length: l,
      size_width: w,
      size_height: h,
      reference_links: links,
      deadline: addDays(today, due),
      submitted_on: todayWIB(Date.parse(created)),
      status,
      rejected_reason: reason,
      admin_notes: notes,
      project_id: null,
      status_changed_at: status === 'new' ? null : new Date(Date.parse(created) + 3600 * 1000).toISOString(),
      status_changed_by_name: status === 'new' ? null : by ?? 'Admin Beyondcy',
      created_at: created,
      updated_at: created,
    };
    store.designRequests.push(r);
    addLog(
      store,
      {
        role_id: 'design_requests', actor_id: null, actor_name: 'Design request form', action: 'design_request_submitted', summary: r.title,
        changes: { request_id: r.id, code: r.code, requester_name: r.requester_name, division: r.division, design_type: r.design_type, deadline: r.deadline },
        created_at: created,
      },
      { source: 'form' },
    );
    return r;
  };

  row({
    name: 'Rani Wijaya', division: 'Marketing', type: 'poster', title: 'Poster promo akhir tahun Behomy',
    detail: 'Tujuan: promo diskon akhir tahun 30% untuk semua sofa.\nTeks yang harus ada: "Diskon 30%", periode 20 - 31 Desember, alamat showroom Bintaro.\nWarna/gaya: hijau Behomy, foto sofa besar, tidak terlalu ramai.\nDipakai di: dicetak A3 untuk showroom dan diposting di Instagram.',
    l: 29.7, w: 42, links: ['https://www.pinterest.com/pin/1234567890/', 'https://www.instagram.com/p/C0nt0h/'], due: 2, hoursAgo: 3,
  });
  row({
    name: 'Bagus Pratama', division: 'Sales', type: 'banner', title: 'Spanduk pameran rumah dan interior',
    detail: 'Tujuan: spanduk untuk booth pameran minggu depan di JCC. Teks yang harus ada: nama brand, tagline, QR ke katalog. Warna/gaya: putih bersih dengan aksen hijau.',
    unit: 'm', l: 3, w: 1, due: 6, hoursAgo: 20,
  });
  row({
    name: 'Sinta', division: 'HR & GA', type: 'lainnya', other: 'Stiker kaca kantor', title: 'Stiker kaca ruang meeting lantai 2',
    detail: 'Tujuan: memberi privasi di ruang meeting tanpa membuat ruangan gelap. Teks yang harus ada: nama ruangan "Ruang Bintaro". Warna/gaya: sandblast putih, motif garis tipis.',
    l: 180, w: 90, due: 14, hoursAgo: 30, status: 'in_progress', notes: 'Cek ukuran kaca lagi ke GA sebelum cetak.',
  });
  row({
    name: 'Dewi Lestari', division: 'Finance', type: 'presentasi', title: 'Template presentasi laporan kuartal',
    detail: 'Tujuan: template slide untuk laporan kuartal ke direksi. Teks yang harus ada: judul, ringkasan angka, grafik. Warna/gaya: rapi, formal, logo di pojok kanan bawah. Dipakai di: rapat bulanan.',
    l: 33.87, w: 19.05, due: 20, hoursAgo: 75, status: 'done', by: 'Admin Ops',
  });
  row({
    name: 'Yoga', division: 'Operasional', type: 'packaging', title: 'Box packaging sambal Lahap',
    detail: 'Tujuan: box untuk 2 botol sambal sebagai hampers. Teks yang harus ada: logo Lahap, komposisi, berat bersih. Warna/gaya: merah hangat, ilustrasi cabai. Dipakai di: toko dan marketplace.',
    l: 20, w: 12, h: 8, due: 30, hoursAgo: 96, status: 'rejected', reason: 'Packaging is handled by the vendor this quarter. Please contact Purchasing.',
  });
  row({
    name: 'Maya', division: 'Event', type: 'x_banner', title: 'X-banner untuk seminar kampus',
    detail: 'Tujuan: X-banner untuk seminar Behomy di kampus UI. Teks yang harus ada: judul seminar, tanggal, logo sponsor. Warna/gaya: sesuai poster seminar yang sudah ada.',
    l: 60, w: 160, links: ['https://drive.google.com/file/d/contoh-poster/view'], due: -1, hoursAgo: 120, status: 'in_progress',
  });
}

// ---------------------------------------------------------------------------------- the API
/**
 * The v8 part of the mock API. ctx: { store, me, isAdmin, trackerLocked, log, uid, clone, wait,
 * emitProject, assigneeOk } (from mockApi.js). Returns { api, hooks, onProjectStatus, onProjectDeleted }.
 */
export function createV8Mock(ctx) {
  const { store, me, isAdmin, trackerLocked, log, uid, clone, wait } = ctx;
  const ok = async (data) => {
    await wait();
    return { data: data == null ? null : clone(data), error: null };
  };
  const refuse = async (message) => {
    await wait();
    return { data: null, error: { code: 'P0001', message } };
  };
  /** dr_require_admin() */
  const requireAdmin = () => {
    if (!me() || !isAdmin()) return ONLY_ADMINS;
    if (trackerLocked()) return MAINTENANCE;
    return null;
  };

  // realtime: admins only (RLS); DELETE events carry only the key
  const subs = new Set();
  const emit = (event, row) =>
    subs.forEach((s) => {
      if (!s.admin) return;
      const payload = event === 'DELETE' ? { id: row.id } : clone(publicRow(row));
      setTimeout(() => s.fn(event, payload), 25);
    });
  /** the columns the tracker selects (no client_token / request_no) */
  const publicRow = (r) => {
    const { request_no, ...rest } = r;
    return rest;
  };
  const formInfo = () => {
    const today = todayWIB();
    return { open: store.drSettings.is_open, today, min_deadline: addDays(today, 2), max_deadline: addDays(today, 365) };
  };
  const logDr = (action, r, changes, actor = me()) =>
    log({ role_id: 'design_requests', actor_id: actor?.id ?? null, actor_name: actor?.display_name ?? null, action, summary: r.title, changes: { request_id: r.id, code: r.code, ...changes } });

  const api = {
    listDesignRequests: () =>
      ok(isAdmin() && !trackerLocked() ? [...store.designRequests].sort((a, b) => (a.deadline < b.deadline ? -1 : a.deadline > b.deadline ? 1 : 0)).map(publicRow) : []),

    subscribeDesignRequests(onChange) {
      const sub = { fn: onChange, admin: isAdmin() };
      subs.add(sub);
      return () => subs.delete(sub);
    },

    async setDesignRequestStatus(id, status, reason = null) {
      const denied = requireAdmin();
      if (denied) return refuse(denied);
      if (!DR_STATUSES.includes(status)) return refuse('Choose New, In progress, Done or Rejected.');
      const r = store.designRequests.find((x) => x.id === id);
      if (!r) return refuse(NOT_FOUND);
      let why = String(reason ?? '').replace(/[\r\n]/g, ' ').trim() || null;
      if (status === 'rejected') {
        if (!why || why.length < 3) return refuse('Write a short reason for rejecting this request.');
        if (why.length > 300) return refuse('Keep the reason under 300 characters.');
        if (CONTROL.test(why)) return refuse("The reason contains characters that can't be saved.");
      } else why = null;
      if (r.status === status && (r.rejected_reason ?? null) === why) return ok(publicRow(r));
      const old = r.status;
      Object.assign(r, { status, rejected_reason: why, status_changed_at: new Date().toISOString(), status_changed_by_name: me().display_name, updated_at: new Date().toISOString() });
      logDr('design_request_status_changed', r, { status: { old, new: status }, reason: why });
      emit('UPDATE', r);
      return ok(publicRow(r));
    },

    async setDesignRequestNotes(id, notes) {
      const denied = requireAdmin();
      if (denied) return refuse(denied);
      const clean = String(notes ?? '').replace(/\r\n?/g, '\n').replace(/^[ \n]+|[ \n]+$/g, '') || null;
      if (clean && clean.length > 2000) return refuse('Keep the notes under 2000 characters.');
      if (clean && CONTROL_NOTES.test(clean)) return refuse("The notes contain characters that can't be saved.");
      const r = store.designRequests.find((x) => x.id === id);
      if (!r) return refuse(NOT_FOUND);
      if ((r.admin_notes ?? null) === clean) return ok(publicRow(r));
      const old = r.admin_notes;
      Object.assign(r, { admin_notes: clean, updated_at: new Date().toISOString() });
      logDr('design_request_note_updated', r, { note: { old, new: clean } });
      emit('UPDATE', r);
      return ok(publicRow(r));
    },

    async deleteDesignRequest(id) {
      const denied = requireAdmin();
      if (denied) return refuse(denied);
      const r = store.designRequests.find((x) => x.id === id);
      if (!r) return refuse(NOT_FOUND);
      store.designRequests.splice(store.designRequests.indexOf(r), 1);
      logDr('design_request_deleted', r, { deleted_row: clone(publicRow(r)) });
      emit('DELETE', r);
      return ok(null);
    },

    async createProjectFromDesignRequest({ requestId, name, description, dueDate, assigneeIds = [] }) {
      const denied = requireAdmin();
      if (denied) return refuse(denied);
      const r = store.designRequests.find((x) => x.id === requestId);
      if (!r) return refuse(NOT_FOUND);
      if (r.project_id) return refuse('This request already has a project.');
      if (!['new', 'in_progress'].includes(r.status)) return refuse('Only New or In progress requests can become a project.');
      const n = String(name ?? '').trim();
      const d = String(description ?? '').trim() || null;
      if (!n || n.length > 200) return refuse('Give the project a name (up to 200 characters).');
      if (d && d.length > 10000) return refuse('The description is too long.');
      if (!dueDate) return refuse('Choose a deadline for the project.');
      const ids = [...new Set((assigneeIds ?? []).filter(Boolean))];
      if (ids.length > 30) return refuse('Too many people for one project.');
      for (const pid of ids) if (!ctx.assigneeOk(pid)) return refuse('Only active staff members and admins can be assigned to a project.');
      const now = new Date().toISOString();
      const project = {
        id: uid(), name: n, description: d, due_date: dueDate, status: 'open',
        completed_at: null, completed_by: null, completed_by_name: null,
        created_by: me().id, created_by_name: me().display_name, created_at: now,
        updated_at: now, updated_by: me().id, updated_by_name: me().display_name,
      };
      store.projects.push(project);
      log({ role_id: 'projects', item_id: null, actor_id: me().id, actor_name: me().display_name, action: 'project_created', summary: n, changes: { project_id: project.id, due_date: dueDate } });
      ctx.emitProject('projects', 'INSERT', project);
      ids.forEach((profile_id) => {
        const a = { project_id: project.id, profile_id, added_at: now };
        store.projectAssignees.push(a);
        ctx.emitProject('project_assignees', 'INSERT', a);
      });
      const old = r.status;
      Object.assign(r, { project_id: project.id, status: 'in_progress', updated_at: now });
      if (old !== 'in_progress') Object.assign(r, { status_changed_at: now, status_changed_by_name: me().display_name });
      logDr('design_request_project_created', r, { project_id: project.id, project_name: n, status: { old, new: 'in_progress' } });
      emit('UPDATE', r);
      return ok(project.id);
    },

    designRequestFormInfo: () => ok(formInfo()),

    async setDesignRequestFormOpen(open) {
      const denied = requireAdmin();
      if (denied) return refuse(denied);
      if (typeof open !== 'boolean') return refuse('Choose open or closed.');
      if (store.drSettings.is_open !== open) {
        store.drSettings.is_open = open;
        log({ role_id: 'design_requests', actor_id: me().id, actor_name: me().display_name, action: open ? 'design_request_form_opened' : 'design_request_form_closed', summary: 'Design request form', changes: { open } });
      }
      return ok(formInfo());
    },

    // ------------------------------------------------------------------ leaderboard
    async getLeaderboard() {
      await wait(180);
      const denied = lbRequireAccess();
      if (denied) return { data: null, error: { code: 'P0001', message: denied } };
      return { data: clone(leaderboardFor(store, me())), error: null };
    },

    async markLeaderboardSeen(order) {
      const denied = lbRequireAccess();
      if (denied) return refuse(denied);
      const list = Array.isArray(order) ? order : [];
      if (list.length > 3 || new Set(list).size !== list.length || list.some((id) => !store.people.some((p) => p.id === id))) return refuse('Invalid podium order.');
      store.leaderboardSeen[me().id] = { month: firstOf(currentMonthWIB()), order: [...list], seen_at: new Date().toISOString() };
      return ok(null);
    },
  };

  /** lb_require_access(): active admins, and active staff with at least one brand */
  function lbRequireAccess() {
    const p = me();
    if (!p) return 'Sign in first.';
    if (trackerLocked()) return MAINTENANCE;
    const staff = p.role_id !== 'stakeholder' && store.brandMembers.some((m) => m.profile_id === p.id);
    if (!p.is_active || !(p.role_id === 'admin' || staff)) return 'The leaderboard is for the tracker team.';
    return null;
  }

  /** projects_sync_design_request(): a linked project done → request Done; reopened → In progress */
  function onProjectStatus(project, actor) {
    const next = project.status === 'done' ? 'done' : 'in_progress';
    store.designRequests
      .filter((r) => r.project_id === project.id && (project.status === 'done' ? ['new', 'in_progress'].includes(r.status) : r.status === 'done'))
      .forEach((r) => {
        const old = r.status;
        Object.assign(r, { status: next, status_changed_at: new Date().toISOString(), status_changed_by_name: actor?.display_name ?? 'Supabase', updated_at: new Date().toISOString() });
        logDr('design_request_status_changed', r, { via_project: project.id, status: { old, new: next } }, actor);
        emit('UPDATE', r);
      });
  }

  /** projects.id on delete set null */
  function onProjectDeleted(projectId) {
    store.designRequests
      .filter((r) => r.project_id === projectId)
      .forEach((r) => {
        r.project_id = null;
        emit('UPDATE', r);
      });
  }

  // ------------------------------------------------------------------ dev hooks (window.__mock.api)
  const hooks = {
    /**
     * Somebody sends the public form "from their phone": the card, the badge and (on other pages)
     * the toast appear. __mock.api.remoteDesignRequest({ title: 'Banner promo 12.12' })
     */
    remoteDesignRequest(partial = {}) {
      const today = todayWIB();
      const no = Math.max(0, ...store.designRequests.map((r) => r.request_no ?? 0)) + 1;
      const r = {
        id: uid(), request_no: no, code: `DR-${String(no).padStart(4, '0')}`,
        requester_name: 'Putri Anjani', division: 'Marketing', design_type: 'feed_instagram', design_type_other: null,
        title: 'Feed Instagram promo 12.12',
        detail: 'Tujuan: carousel 3 slide untuk promo 12.12 semua brand Behomy. Teks yang harus ada: "Diskon sampai 50%", tanggal 12 Desember. Warna/gaya: cerah, banyak foto produk.',
        size_unit: 'cm', size_length: 10, size_width: 12.5, size_height: null, reference_links: ['https://www.pinterest.com/pin/9876543210/'],
        deadline: addDays(today, 3), submitted_on: today, status: 'new', rejected_reason: null, admin_notes: null, project_id: null,
        status_changed_at: null, status_changed_by_name: null, created_at: new Date().toISOString(), updated_at: new Date().toISOString(),
        ...partial,
      };
      store.designRequests.push(r);
      log(
        { role_id: 'design_requests', actor_id: null, actor_name: 'Design request form', action: 'design_request_submitted', summary: r.title, changes: { request_id: r.id, code: r.code, requester_name: r.requester_name, division: r.division, design_type: r.design_type, deadline: r.deadline } },
        { source: 'form' },
      );
      emit('INSERT', r);
      return r;
    },
    /**
     * A teammate's content goes live (status Uploaded, published today): the podium can change,
     * and the next open of the Leaderboard plays the takeover. __mock.api.remoteUpload('u-ilyas', 8)
     */
    remoteUpload(personId, count = 1) {
      const person = store.people.find((p) => p.id === personId);
      const brandId = store.brandMembers.find((m) => m.profile_id === personId)?.brand_id;
      if (!person || !brandId) return null;
      const roleId = store.roleBrands.find((rb) => rb.brand_id === brandId)?.role_id;
      const today = todayWIB();
      for (let i = 0; i < count; i += 1) {
        const now = new Date(Date.now() + i).toISOString();
        store.items.push({
          id: uid(), role_id: roleId, brand_id: brandId, owner_id: personId, pic_id: personId, content: `Upload ${i + 1} from ${person.display_name}`,
          type: i % 2 ? 'feed' : 'reels', status: 'uploaded', publish_date: today, uploaded_at: now, revision_count: 0, links: [], content_pillars: [],
          created_at: now, updated_at: now, updated_by: personId, updated_by_name: person.display_name,
        });
      }
      return leaderboardFor(store, null).top.map((p) => p.display_name);
    },
    /**
     * The person just off the podium (4th, or the last racer) uploads enough to take 1st.
     * Opening the Leaderboard afterwards (or waiting for its 60 s refresh) plays the takeover.
     */
    remoteTakeover() {
      const m = currentMonthWIB();
      const all = standings(store, monthStart(m), monthStart(shiftMonth(m, 1)));
      const leader = all[0];
      const climber = all[3] ?? all[all.length - 1];
      if (!leader || !climber || climber === leader) return null;
      return hooks.remoteUpload(climber.profile_id, leader.uploaded - climber.uploaded + 1);
    },
  };

  return { api, hooks, onProjectStatus, onProjectDeleted };
}

// ---------------------------------------------------------------------------------- leaderboard
/** lb_standings(from, to): staff ranking by Uploaded content, credited to the PIC, by publish date. */
export function standings(store, from, to) {
  const groups = new Map();
  for (const ci of store.items) {
    if (ci.status !== 'uploaded' || !ci.pic_id || !ci.publish_date || ci.publish_date < from || ci.publish_date >= to) continue;
    const g = groups.get(ci.pic_id) ?? { uploaded: 0, reels: 0, feed: 0, last_at: null };
    g.uploaded += 1;
    if (ci.type === 'reels') g.reels += 1;
    if (ci.type === 'feed') g.feed += 1;
    if (ci.uploaded_at && (!g.last_at || ci.uploaded_at > g.last_at)) g.last_at = ci.uploaded_at;
    groups.set(ci.pic_id, g);
  }
  return [...groups.entries()]
    .map(([id, g]) => ({ person: store.people.find((p) => p.id === id), ...g }))
    .filter((x) => x.person?.is_active && !['admin', 'stakeholder'].includes(x.person.role_id ?? ''))
    .sort(
      (a, b) =>
        b.uploaded - a.uploaded ||
        (a.last_at === b.last_at ? 0 : a.last_at == null ? -1 : b.last_at == null ? 1 : a.last_at < b.last_at ? -1 : 1) ||
        a.person.display_name.localeCompare(b.person.display_name) ||
        a.person.id.localeCompare(b.person.id),
    )
    .map((x, i) => ({
      profile_id: x.person.id,
      display_name: x.person.display_name,
      avatar_path: x.person.avatar_path ?? null,
      avatar_updated_at: x.person.avatar_updated_at ?? null,
      uploaded: x.uploaded,
      reels: x.reels,
      feed: x.feed,
      pos: i + 1,
    }));
}

/** get_leaderboard() for `person` (null: only the shared parts, for the dev hooks). */
export function leaderboardFor(store, person) {
  const today = todayWIB();
  const m = currentMonthWIB();
  const month = monthStart(m);
  const next = monthStart(shiftMonth(m, 1));
  const prev = monthStart(shiftMonth(m, -1));
  const now = standings(store, month, next);
  const top = now.filter((s) => s.pos <= 3);
  const third = top.find((s) => s.pos === 3)?.uploaded ?? null;
  const uploadedIn = (from, to, extra = () => true) =>
    store.items.filter((ci) => ci.status === 'uploaded' && ci.publish_date && ci.publish_date >= from && ci.publish_date < to && extra(ci));
  const isAdmin = Boolean(person && store.roles.find((r) => r.id === person.role_id)?.is_admin);

  let me = null;
  if (person && !isAdmin) {
    const mine = now.find((s) => s.profile_id === person.id);
    const own = store.items.filter((ci) => ci.pic_id === person.id && ci.status === 'uploaded');
    const byMonth = new Map();
    own.filter((ci) => ci.publish_date).forEach((ci) => byMonth.set(firstOf(ci.publish_date), (byMonth.get(firstOf(ci.publish_date)) ?? 0) + 1));
    const best = [...byMonth.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? 1 : -1))[0];
    me = {
      uploaded: mine?.uploaded ?? 0,
      reels: mine?.reels ?? 0,
      feed: mine?.feed ?? 0,
      pos: mine?.pos ?? null,
      to_podium: mine && mine.pos <= 3 ? 0 : top.length < 3 ? 1 : third - (mine?.uploaded ?? 0) + 1,
      target: store.targets.filter((t) => t.profile_id === person.id && firstOf(t.month) === month).reduce((s, t) => s + (t.target_total ?? 0), 0),
      first_try: uploadedIn(month, next, (ci) => ci.pic_id === person.id && (ci.revision_count ?? 0) === 0).length,
      last_month: uploadedIn(prev, month, (ci) => ci.pic_id === person.id).length,
      all_time: own.length,
      best_month: best ? { month: best[0], uploaded: best[1] } : null,
    };
  }

  const thisMonth = store.items.filter((ci) => ci.publish_date && ci.publish_date >= month && ci.publish_date < next);
  const up = thisMonth.filter((ci) => ci.status === 'uploaded');
  const countBy = (list, key) => {
    const map = new Map();
    list.forEach((x) => map.set(key(x), (map.get(key(x)) ?? 0) + 1));
    return [...map.entries()];
  };
  const weekday = countBy(up, (ci) => isodow(ci.publish_date)).sort((a, b) => b[1] - a[1] || a[0] - b[0])[0];
  const brand = countBy(up, (ci) => ci.brand_id).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
  const record = countBy(
    store.items.filter((ci) => ci.status === 'uploaded' && ci.publish_date),
    (ci) => firstOf(ci.publish_date),
  ).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? 1 : -1))[0];
  const team = {
    uploaded: up.length,
    reels: up.filter((ci) => ci.type === 'reels').length,
    feed: up.filter((ci) => ci.type === 'feed').length,
    pipeline: thisMonth.filter((ci) => ['planned', 'done', 'revision'].includes(ci.status)).length,
    target: store.targets.filter((t) => firstOf(t.month) === month).reduce((s, t) => s + (t.target_total ?? 0), 0),
    last_month: uploadedIn(prev, month).length,
    racers: now.length,
    staff: store.people.filter((p) => p.is_active && !['admin', 'stakeholder'].includes(p.role_id ?? '') && store.brandMembers.some((bm) => bm.profile_id === p.id)).length,
    busiest_weekday: weekday ? { isodow: weekday[0], uploaded: weekday[1] } : null,
    top_brand: brand ? { brand_id: brand[0], name: store.brands.find((b) => b.id === brand[0])?.name ?? brand[0], uploaded: brand[1] } : null,
    record: record ? { month: record[0], uploaded: record[1] } : null,
  };
  const seen = person ? store.leaderboardSeen[person.id] ?? null : null;
  return {
    month,
    today,
    starts_at: wibMidnight(month),
    ends_at: wibMidnight(next),
    server_now: new Date().toISOString(),
    top,
    me,
    team,
    last_month: { month: prev, top: standings(store, prev, month).filter((s) => s.pos <= 3) },
    seen: seen ? { month: seen.month, order: [...seen.order], seen_at: seen.seen_at } : null,
  };
}
