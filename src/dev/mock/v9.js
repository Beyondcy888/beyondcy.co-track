// DEV ONLY: update v9 in the mock (`npm run mock`), so the new Leaderboard can be checked before
// 14_update_v9.sql runs on the live project. A port of that file's two page functions:
//   - get_leaderboard(): everything v8 returned, plus the v9 keys and "v": 9
//   - get_activity_calendar(p_scope): lb_activity_days() line by line (a step = a status moved
//     forward in the activity log, or a project completed; the same piece reaching the same
//     status twice on one day counts once), levels, streaks, the best day
// and a few switches to try the race (window.__mock.api.lbScenario, the mock bar's "Race test").
import { addDays, currentMonthWIB, monthStart, shiftMonth, todayWIB } from '../../lib/time.js';
import { leaderboardFor, standings } from './v8.js';

const MAINTENANCE = 'The tracker is under maintenance. Try again later.';
const RANK = { not_started: 0, planned: 1, revision: 2, done: 3, uploaded: 4 };
const PIPELINE = ['planned', 'done', 'revision'];
const OPEN = ['not_started', 'planned', 'revision'];
const firstOf = (value) => `${String(value).slice(0, 7)}-01`;
const wibMidnightMs = (iso) => Date.parse(`${iso}T00:00:00+07:00`);
const isodow = (iso) => ((new Date(`${iso}T00:00:00Z`).getUTCDay() + 6) % 7) + 1;

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
const hash = (text) => Array.from(String(text)).reduce((h, ch) => Math.imul(h ^ ch.charCodeAt(0), 16777619), 2166136261) >>> 0;

// ---------------------------------------------------------------------------------- seed
/**
 * The seeded activity log only covers the last few days, so the calendar gets some history of
 * its own (kept apart from store.activity, so the Activity Logs page stays as it was): the log
 * starts on 4 November 2026, as on the live project. Last month's uploads also get an
 * uploaded_at inside last month, so "at this point last month" has something to count.
 */
export function seedV9(store) {
  const today = todayWIB();
  store.lbMock = { v8: false };
  store.calendarHistory = []; // { actor_id, day, steps }
  const staff = store.people.filter((p) => p.is_active && store.brandMembers.some((m) => m.profile_id === p.id));
  const start = '2026-11-04';
  for (const person of staff) {
    const rand = rng(hash(person.id));
    const busy = 0.55 + rand() * 0.35;
    for (let day = start; day < today; day = addDays(day, 1)) {
      const weekend = isodow(day) >= 6;
      const r = rand();
      const size = rand();
      if (r > (weekend ? 0.1 : busy)) continue;
      store.calendarHistory.push({ actor_id: person.id, day, steps: size < 0.5 ? 1 + Math.floor(size * 4) : size < 0.85 ? 3 + Math.floor(size * 3) : 6 + Math.floor(size * 5) });
    }
  }
  const prev = monthStart(shiftMonth(currentMonthWIB(), -1));
  const month = monthStart(currentMonthWIB());
  store.items
    .filter((ci) => ci.status === 'uploaded' && ci.publish_date && ci.publish_date >= prev && ci.publish_date < month)
    .forEach((ci) => (ci.uploaded_at = new Date(`${ci.publish_date}T10:00:00+07:00`).toISOString()));
}

// ---------------------------------------------------------------------------------- get_leaderboard()
export function leaderboardV9(store, person) {
  const lb = leaderboardFor(store, person);
  if (store.lbMock?.v8) return lb; // "the database has not been updated yet"
  const today = lb.today;
  const m = currentMonthWIB();
  const month = monthStart(m);
  const next = monthStart(shiftMonth(m, 1));
  const prev = monthStart(shiftMonth(m, -1));
  const in7 = addDays(today, 7);
  // the same point of last month as "now" is of this month
  const cut = Math.min(wibMidnightMs(prev) + (Date.now() - wibMidnightMs(month)), wibMidnightMs(month));
  const now = standings(store, month, next);
  const last = standings(store, prev, month);
  const byNow = (ci) => ci.status === 'uploaded' && ci.uploaded_at && Date.parse(ci.uploaded_at) < cut && ci.publish_date && ci.publish_date >= prev && ci.publish_date < month;

  if (lb.me) {
    const mine = now.find((s) => s.profile_id === person.id) ?? null;
    const ahead = mine && mine.pos > 1 ? now.find((s) => s.pos === mine.pos - 1) : null;
    const second = now.find((s) => s.pos === 2) ?? null;
    const own = store.items.filter((ci) => ci.pic_id === person.id);
    Object.assign(lb.me, {
      to_next: ahead ? ahead.uploaded - mine.uploaded + 1 : null,
      lead: mine && mine.pos === 1 && second ? mine.uploaded - second.uploaded : null,
      planned_total: own.filter((ci) => ci.publish_date && ci.publish_date >= month && ci.publish_date < next).length,
      todo: {
        overdue: own.filter((ci) => OPEN.includes(ci.status) && ci.publish_date && ci.publish_date < today).length,
        due_7d: own.filter((ci) => OPEN.includes(ci.status) && ci.publish_date && ci.publish_date >= today && ci.publish_date < in7).length,
        revision: own.filter((ci) => ci.status === 'revision').length,
        in_review: own.filter((ci) => ci.status === 'done').length,
      },
      last_month_by_now: own.filter(byNow).length,
      last_month_pos: last.find((s) => s.profile_id === person.id)?.pos ?? null,
    });
  }

  const thisMonth = store.items.filter((ci) => ci.publish_date && ci.publish_date >= month && ci.publish_date < next);
  const up = thisMonth.filter((ci) => ci.status === 'uploaded');
  const pipe = thisMonth.filter((ci) => PIPELINE.includes(ci.status));
  const lastUpload = up.map((ci) => ci.uploaded_at).filter(Boolean).sort().pop() ?? null;
  Object.assign(lb.team, {
    pipeline_by_status: Object.fromEntries(PIPELINE.map((s) => [s, pipe.filter((ci) => ci.status === s).length])),
    pipeline_by_type: { reels: pipe.filter((ci) => ci.type === 'reels').length, feed: pipe.filter((ci) => ci.type === 'feed').length },
    pipeline_next_7d: pipe.filter((ci) => ci.publish_date >= today && ci.publish_date < in7).length,
    last_upload_at: lastUpload,
    brands: store.brands
      .map((b) => {
        const list = up.filter((ci) => ci.brand_id === b.id);
        return { brand_id: b.id, name: b.name, uploaded: list.length, reels: list.filter((ci) => ci.type === 'reels').length, feed: list.filter((ci) => ci.type === 'feed').length, sort_order: b.sort_order };
      })
      .sort((a, b) => b.uploaded - a.uploaded || a.sort_order - b.sort_order || a.name.localeCompare(b.name))
      .map(({ sort_order, ...rest }) => rest),
    weekdays: [1, 2, 3, 4, 5, 6, 7].map((d) => up.filter((ci) => isodow(ci.publish_date) === d).length),
    last_month_by_now: store.items.filter(byNow).length,
  });
  return { v: 9, ...lb };
}

// ---------------------------------------------------------------------------------- get_activity_calendar()
/** lb_activity_days(p_actor): Map(day → steps) for one person, or for everybody when actorId is null. */
function activityDays(store, actorId) {
  const seen = new Set();
  const days = new Map();
  const add = (day, n = 1) => days.set(day, (days.get(day) ?? 0) + n);
  for (const l of store.activity) {
    if (l.source !== 'app' || !l.actor_id || (actorId && l.actor_id !== actorId)) continue;
    let step = null;
    if (l.action === 'item_updated') {
      const s = l.changes?.status;
      if (!s || typeof s !== 'object' || Array.isArray(s)) continue;
      if (!(RANK[s.new] > RANK[s.old])) continue;
      step = s.new;
    } else if (l.action === 'project_completed') step = 'project';
    else continue;
    const day = todayWIB(Date.parse(l.created_at));
    const thing = l.item_id ?? l.changes?.project_id ?? l.summary ?? String(l.id);
    // the same piece reaching the same status twice on one day counts once
    // (team: also once, whoever did it, as the SQL's "select distinct" does)
    const key = `${day}|${thing}|${step}`;
    if (seen.has(key)) continue;
    seen.add(key);
    add(day);
  }
  for (const h of store.calendarHistory ?? []) if (!actorId || h.actor_id === actorId) add(h.day, h.steps);
  return days;
}

/** percentile_disc(f) within group (order by x) */
function percentileDisc(sorted, f) {
  if (!sorted.length) return null;
  return sorted[Math.max(0, Math.ceil(f * sorted.length) - 1)];
}

export function activityCalendarFor(store, person, scopeIn, isAdmin) {
  let scope = String(scopeIn ?? 'me').trim().toLowerCase();
  if (!['me', 'team'].includes(scope)) return { error: 'Choose "me" or "team".' };
  if (isAdmin) scope = 'team';
  const actor = scope === 'me' ? person.id : null;
  const today = todayWIB();
  const year = Number(today.slice(0, 4));
  const fromCandidate = `${year - 1}-12-01`;
  const from = fromCandidate > '2026-12-01' ? fromCandidate : '2026-12-01';
  const to = `${Number(from.slice(0, 4)) + 1}-12-31`;

  const all = activityDays(store, actor);
  let [b1, b2, b3] = [3, 5, 8];
  if (scope === 'team') {
    const sorted = [...all.values()].sort((a, b) => a - b);
    b1 = Math.max(3, percentileDisc(sorted, 0.5) ?? 3);
    b2 = Math.max(percentileDisc(sorted, 0.75) ?? 5, b1 + 1);
    b3 = Math.max(percentileDisc(sorted, 0.9) ?? 8, b2 + 1);
  }
  const last = to < today ? to : today;
  const days = [...all.entries()]
    .filter(([d]) => d >= from && d <= last)
    .sort((a, b) => (a[0] < b[0] ? -1 : 1))
    .map(([d, n]) => ({ d, n, l: 1 + (n >= b1) + (n >= b2) + (n >= b3) }));

  // streaks over the whole history: a weekend without activity does not break one, a weekday does
  const active = [...all.keys()].filter((d) => d <= today).sort();
  let run = 0;
  let longest = 0;
  if (active.length) {
    const set = new Set(active);
    for (let d = active[0]; d <= today; d = addDays(d, 1)) {
      if (set.has(d)) {
        run += 1;
        longest = Math.max(longest, run);
      } else if (isodow(d) < 6 && d < today) run = 0;
    }
  }
  const best = [...all.entries()].filter(([d]) => d <= today).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? 1 : -1))[0];
  return {
    data: {
      scope,
      from,
      to,
      today,
      days,
      bounds: [1, b1, b2, b3],
      total: days.reduce((s, x) => s + x.n, 0),
      active_days: days.length,
      today_steps: days.find((x) => x.d === today)?.n ?? 0,
      streak: { current: run, longest },
      best_day: best ? { d: best[0], n: best[1] } : null,
    },
  };
}

// ---------------------------------------------------------------------------------- the API
/** ctx: { store, me, isAdmin, trackerLocked, clone, wait, uid } */
export function createV9Mock(ctx) {
  const { store, me, isAdmin, trackerLocked, clone, wait, uid } = ctx;

  /** lb_require_access(): active admins, and active staff with at least one brand */
  function denied() {
    const p = me();
    if (!p) return 'Sign in first.';
    if (trackerLocked()) return MAINTENANCE;
    const staff = p.role_id !== 'stakeholder' && store.brandMembers.some((m) => m.profile_id === p.id);
    if (!p.is_active || !(p.role_id === 'admin' || staff)) return 'The leaderboard is for the tracker team.';
    return null;
  }
  const refuse = (message, code = 'P0001') => ({ data: null, error: { code, message } });

  const api = {
    async getLeaderboard() {
      await wait(180);
      const no = denied();
      if (no) return refuse(no);
      return { data: clone(leaderboardV9(store, me())), error: null };
    },
    async getActivityCalendar(scope = 'me') {
      await wait(160);
      // before 14_update_v9.sql the function does not exist: PostgREST answers PGRST202
      if (store.lbMock?.v8) return refuse('Could not find the function public.get_activity_calendar(p_scope) in the schema cache', 'PGRST202');
      const no = denied();
      if (no) return refuse(no);
      const r = activityCalendarFor(store, me(), scope, isAdmin());
      return r.error ? refuse(r.error) : { data: clone(r.data), error: null };
    },
  };

  const month = () => monthStart(currentMonthWIB());
  const nextMonth = () => monthStart(shiftMonth(currentMonthWIB(), 1));
  const board = () => standings(store, month(), nextMonth());
  /** `count` new uploads for a person, published today (as __mock.api.remoteUpload does). */
  function upload(personId, count, type = null) {
    const person = store.people.find((p) => p.id === personId);
    const brandId = store.brandMembers.find((m) => m.profile_id === personId)?.brand_id;
    if (!person || !brandId || count < 1) return;
    const roleId = store.roleBrands.find((rb) => rb.brand_id === brandId)?.role_id;
    for (let i = 0; i < count; i += 1) {
      const now = new Date(Date.now() + i).toISOString();
      store.items.push({
        id: uid(), role_id: roleId, brand_id: brandId, owner_id: personId, pic_id: personId, content: `Upload ${i + 1} from ${person.display_name}`,
        type: type ?? (i % 2 ? 'feed' : 'reels'), status: 'uploaded', publish_date: todayWIB(), uploaded_at: now, revision_count: 0, links: [], content_pillars: [],
        created_at: now, updated_at: now, updated_by: personId, updated_by_name: person.display_name,
      });
    }
  }
  /** Only the first `keep` racers keep their uploads this month: everybody else's go back to Planned. */
  function keepRunners(keep) {
    const stay = new Set(board().slice(0, keep).map((s) => s.profile_id));
    store.items.forEach((ci) => {
      if (ci.status === 'uploaded' && ci.publish_date >= month() && ci.publish_date < nextMonth() && !stay.has(ci.pic_id)) Object.assign(ci, { status: 'planned', uploaded_at: null });
    });
  }
  /** The open Leaderboard reloads when the tab "comes back" (no dev hook inside the page itself). */
  const nudgePage = () => setTimeout(() => document.dispatchEvent(new Event('visibilitychange')), 30);

  const hooks = {
    /**
     * Try the race (update v9, file 02) without real uploads. __mock.api.lbScenario('leader')
     *   leader    2nd uploads enough to take 1st: the trip and the trophy
     *   overtake  3rd uploads enough to take 2nd: a plain overtake
     *   newcomer  4th uploads enough to take 3rd
     *   takeover  4th goes straight to 1st
     *   reels / feed   the team gains one Reels / Feed upload: the tug of war heaves
     *   two / one / nobody   fewer runners this month
     *   v8        the database has not been updated yet (toggle)
     */
    lbScenario(name) {
      const all = board();
      const [first, second, third, fourth] = all;
      if (name === 'leader' && first && second) upload(second.profile_id, first.uploaded - second.uploaded + 1);
      else if (name === 'overtake' && second && third) upload(third.profile_id, second.uploaded - third.uploaded + 1);
      else if (name === 'newcomer' && third) {
        const who = fourth?.profile_id ?? store.people.find((p) => p.is_active && !['admin', 'stakeholder'].includes(p.role_id ?? '') && store.brandMembers.some((m) => m.profile_id === p.id) && !all.some((s) => s.profile_id === p.id))?.id;
        if (who) upload(who, third.uploaded - (fourth?.uploaded ?? 0) + 1);
      } else if (name === 'takeover' && first) {
        const climber = fourth ?? all[all.length - 1];
        if (climber && climber !== first) upload(climber.profile_id, first.uploaded - climber.uploaded + 1);
      } else if (name === 'reels' || name === 'feed') upload((third ?? second ?? first ?? { profile_id: 'u-excel' }).profile_id, 1, name);
      else if (name === 'two') keepRunners(2);
      else if (name === 'one') keepRunners(1);
      else if (name === 'nobody') keepRunners(0);
      else if (name === 'v8') store.lbMock.v8 = !store.lbMock.v8;
      nudgePage();
      return board().slice(0, 3).map((p) => `${p.display_name} ${p.uploaded}`);
    },
  };
  return { api, hooks };
}
