// DEV ONLY: update v10 in the mock (`npm run mock`): the nine Backoffice calls over an in-memory store.
// The rules, the counting and the sentences follow the bo_* functions of the live database, so the
// check screen, "Leave out these rows", Undo and the Access tab can all be tried without touching it.
//   window.__mock.api.boRemote('beefix', 'posts', 'instagram')  another admin publishes in between
//   window.__mock.api.boOffline(true)                           the next calls fail as if offline
// Beefix is filled for this month and last month, Behomy was last fed 12 days ago, the rest is empty.
import { postCode as postKey } from '../../backoffice/lib/rowKey.js';
import { addDays, currentMonthWIB, daysInMonth, monthStart, shiftMonth, todayWIB } from '../../lib/time.js';

const T = 1e12;
const TYPES = ['leads', 'messages', 'purchases', 'followers', 'other'];
const PERCENT = ['percent', 'Percent', 'number', true, 0, 100];
const MONTH = ['month', 'Month', 'month', true];
/** field, label, kind, required, lowest / shortest, highest / longest, choices */
const RULES = {
  posts: [
    ['published_on', 'Date', 'day', true], ['published_time', 'Time', 'time', false], ['permalink', 'Link', 'link', true, 0, 500], ['post_id', 'Post ID', 'text', false, 1, 60],
    ['format', 'Format', 'choice', true, 0, 0, ['reel', 'carousel', 'image', 'story', 'video', 'other']], ['caption', 'Caption', 'text', false, 0, 5000], ['duration_sec', 'Length', 'count', false, 0, 86400],
    ['views', 'Views', 'count', false, 0, T], ['reach', 'Reach', 'count', false, 0, T], ['likes', 'Likes', 'count', false, 0, T], ['comments', 'Comments', 'count', false, 0, T],
    ['shares', 'Shares', 'count', false, 0, T], ['saves', 'Saves', 'count', false, 0, T], ['follows', 'Follows', 'count', false, 0, T], ['avg_watch_sec', 'Average watch', 'number', false, 0, 86400],
  ],
  daily: [
    ['day', 'Date', 'day', true], ['views', 'Views', 'count', false, 0, T], ['reach', 'Reach', 'count', false, 0, T], ['interactions', 'Interactions', 'count', false, 0, T],
    ['new_followers', 'New followers', 'count', false, -1e9, 1e9], ['profile_visits', 'Profile visits', 'count', false, 0, T], ['link_clicks', 'Link clicks', 'count', false, 0, T],
    ['followers_total', 'Total followers', 'count', false, 0, T],
  ],
  audience_age: [MONTH, ['label', 'Age group', 'choice', true, 0, 0, ['13-17', '18-24', '25-34', '35-44', '45-54', '55-64', '65+', '55+']], PERCENT],
  audience_gender: [MONTH, ['label', 'Gender', 'choice', true, 0, 0, ['women', 'men', 'other']], PERCENT],
  audience_city: [MONTH, ['label', 'City', 'text', true, 2, 60], PERCENT],
  audience_country: [MONTH, ['label', 'Country', 'text', true, 2, 60], PERCENT],
  audience_note: [MONTH, ['body', 'Text', 'text', true, 1, 3000]],
  ads: [
    ['campaign', 'Campaign', 'text', true, 1, 250], ['campaign_id', 'Campaign ID', 'text', false, 1, 60], ['date_start', 'First day', 'day', true], ['date_end', 'Last day', 'date', true],
    ['objective', 'Objective', 'text', false, 1, 80], ['status', 'Status', 'choice', false, 0, 0, ['active', 'paused', 'ended', 'other']], ['budget', 'Budget', 'number', false, 0, T],
    ['budget_kind', 'Budget type', 'choice', false, 0, 0, ['day', 'total']], ['ends_on', 'Ends', 'date', false], ['spend', 'Spend', 'number', true, 0, T],
    ['impressions', 'Impressions', 'count', false, 0, T], ['reach', 'Reach', 'count', false, 0, T], ['clicks', 'Clicks', 'count', false, 0, T], ['results', 'Results', 'count', false, 0, T],
    ['result_type', 'Result type', 'choice', false, 0, 0, TYPES], ['result_label', 'Result name', 'text', false, 1, 120],
  ],
  targets: [
    MONTH, ['views', 'Views', 'count', false, 1, T], ['new_followers', 'New followers', 'count', false, 1, T], ['ad_budget', 'Ad budget', 'number', false, 1, T],
    ['result_type', 'Result type', 'choice', false, 0, 0, TYPES], ['results', 'Results', 'count', false, 1, T], ['cost_per_result', 'Cost per result', 'number', false, 1, T],
  ],
  summary: [
    MONTH, ['box', 'Box', 'choice', true, 0, 0, ['highlights', 'challenges', 'focus', 'worked', 'not_worked']], ['position', 'Number', 'count', true, 1, 10],
    ['head', 'Headline', 'text', true, 1, 160], ['body', 'Text', 'text', false, 1, 1000],
  ],
};
const PLACES = [
  ['daily', 'instagram'], ['daily', 'tiktok'], ['posts', 'instagram'], ['posts', 'tiktok'], ['audience_age', 'instagram'], ['audience_age', 'tiktok'], ['audience_gender', 'instagram'], ['audience_gender', 'tiktok'],
  ['audience_city', 'instagram'], ['audience_city', 'tiktok'], ['audience_country', 'instagram'], ['audience_country', 'tiktok'], ['audience_note', ''], ['ads', 'meta'], ['ads', 'tiktok'], ['targets', ''], ['summary', ''],
];
const LISTS = ['audience_age', 'audience_gender', 'audience_city', 'audience_country', 'summary'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const monthWords = (day) => `${MONTHS[Number(day.slice(5, 7)) - 1]} ${day.slice(0, 4)}`;
const isDate = (s) => /^20\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(s);
const isReal = (s) => new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;
const stable = (o) => (o == null ? 'null' : JSON.stringify(Object.keys(o).sort().map((k) => [k, o[k]])));
const code = (text) => {
  let a = 2166136261;
  let b = 5381;
  for (const ch of text) {
    a = Math.imul(a ^ ch.codePointAt(0), 16777619) >>> 0;
    b = (Math.imul(b, 33) ^ ch.codePointAt(0)) >>> 0;
  }
  return a.toString(16).padStart(8, '0') + b.toString(16).padStart(8, '0');
};

/** bo_clean(): one row checked and tidied → { data, errors: [{ field, message }] } */
function clean(section, platform, row) {
  const data = {};
  const errors = [];
  const today = todayWIB();
  if (!row || typeof row !== 'object' || Array.isArray(row)) return { data, errors: [{ field: null, message: "This row can't be read." }] };
  for (const [field, label, kind, required, lo = 0, hi = 0, choices = []] of RULES[section]) {
    const v = row[field];
    let bad = null;
    let s = v == null ? null : String(v);
    if (v != null && !['string', 'number'].includes(typeof v)) bad = `${label} can't be read.`;
    // eslint-disable-next-line no-control-regex
    else if (typeof v === 'string') s = v.replace(/\r/g, '').replace(/[\x01-\x09\x0B-\x1F\x7F]/g, ' ').trim() || null;

    if (bad) { /* said already */ }
    else if (s === null) {
      if (required) bad = `${label} is missing.`;
    } else if (kind === 'count' || kind === 'number') {
      const n = Number(s);
      if (typeof v !== 'number') bad = `${label} must be a number.`;
      else if (kind === 'count' && !Number.isInteger(n)) bad = `${label} must be a whole number.`;
      else if (n < lo || n > hi) bad = `${label}${n < lo && lo === 0 ? " can't be below 0." : hi === 100 ? ' must be between 0 and 100.' : ' is outside the allowed range.'}`;
      else data[field] = kind === 'count' ? n : Math.round(n * 1e4) / 1e4;
    } else if (['day', 'date', 'month'].includes(kind)) {
      if (!isDate(s)) bad = `${label} must be a date like 2026-12-31.`;
      else if (!isReal(s)) bad = `${label} is not a real date.`;
      else if (kind === 'month' && s.slice(8) !== '01') bad = `${label} must be the first day of a month.`;
      else if (kind === 'day' && s > today) bad = `${label} ${s.slice(8)} ${MONTHS[Number(s.slice(5, 7)) - 1].slice(0, 3)} ${s.slice(0, 4)} is in the future.`;
      else if (s < '2015-01-01' || s > addDays(today, 1100)) bad = `${label} is outside the allowed range.`;
      else data[field] = s;
    } else if (kind === 'time') {
      if (/^([01]\d|2[0-3]):[0-5]\d$/.test(s)) data[field] = s;
      else bad = `${label} must look like 18:30.`;
    } else if (kind === 'choice') {
      if (choices.includes(s)) data[field] = s;
      else bad = `${label} must be one of: ${choices.join(', ')}.`;
    } else if (kind === 'link') {
      const link = s.replace(/[?#].*$/, '');
      if (link.length > hi || !/^https:\/\/[^\s"'<>\\]+$/.test(link) || !postKey(platform, link)) bad = `This is not a link to a post on ${platform === 'tiktok' ? 'TikTok' : 'Instagram'}.`;
      else data[field] = link;
    } else if (s.length < lo) bad = `${label} is too short.`;
    else if (s.length > hi) bad = `Keep ${label.toLowerCase()} under ${hi} characters.`;
    else data[field] = s;
    if (bad) errors.push({ field, message: bad });
  }
  const has = (...keys) => keys.some((k) => data[k] != null);
  const add = (field, message) => errors.push({ field, message });
  const CHOOSE = 'Choose what the results are (leads, messages, purchases, followers or other).';
  if (!errors.length) {
    if (section === 'daily' && !has('views', 'reach', 'interactions', 'new_followers', 'profile_visits', 'link_clicks', 'followers_total')) add('day', 'This day has no numbers.');
    if (section === 'ads') {
      if (data.date_end < data.date_start) add('date_end', 'The last day is before the first day.');
      else if ((Date.parse(data.date_end) - Date.parse(data.date_start)) / 86400000 > 400) add('date_end', "One row can't cover more than 400 days.");
      if (data.results > 0 && !data.result_type) add('result_type', CHOOSE);
    }
    if (section === 'targets') {
      if (!has('views', 'new_followers', 'ad_budget', 'results', 'cost_per_result')) add('month', 'This month has no targets.');
      else if (has('results', 'cost_per_result') && !data.result_type) add('result_type', CHOOSE);
    }
  }
  return { data, errors };
}

/** bo_place(): how a tidy row is stored */
function placeOf(section, platform, d) {
  if (section === 'posts') return { key: postKey(platform, d.permalink), day: d.published_on, day_to: d.published_on, label: d.caption?.split('\n')[0].slice(0, 80) ?? d.permalink };
  if (section === 'daily') return { key: d.day, day: d.day, day_to: d.day, label: d.day };
  if (section === 'ads') return { key: `${d.date_start}|${d.date_end}|${d.campaign_id ? `#${d.campaign_id}` : d.campaign.toLowerCase()}`, day: d.date_start, day_to: d.date_end, label: d.campaign };
  if (section === 'summary') return { key: `${d.month}|${d.box}|${String(d.position).padStart(2, '0')}`, day: d.month, day_to: d.month, label: d.head };
  if (LISTS.includes(section)) return { key: `${d.month}|${d.label.toLowerCase()}`, day: d.month, day_to: d.month, label: d.label };
  return { key: d.month, day: d.month, day_to: d.month, label: d.month };
}

const refusePlace = (store, brandId, section, platform) => {
  if (!store.brands.some((b) => b.id === brandId)) return 'Choose an account first.';
  if (!RULES[section]) return 'Unknown section.';
  if (['targets', 'summary', 'audience_note'].includes(section)) return platform ? 'This section has no platform.' : null;
  if (section === 'ads') return ['meta', 'tiktok'].includes(platform) ? null : 'Choose Meta or TikTok.';
  return ['instagram', 'tiktok'].includes(platform) ? null : 'Choose Instagram or TikTok.';
};
const at = (store, u) => store.bo.rows.filter((r) => r.brand_id === u.brand_id && r.section === u.section && r.platform === u.platform);
const isNewest = (store, u) =>
  !store.bo.uploads.some((z) => z.brand_id === u.brand_id && z.section === u.section && z.platform === u.platform && !z.undone_at && z.id !== u.id && z.created_at > u.created_at);

/** bo_publish() → { data } or { error } */
export function boPublishAs(store, actor, input, { addLog, uid, now = Date.now() }) {
  const { brandId, section, platform = '', rows, publish = false, source = 'file', fileName = null, fileHash = null, account = null, check = null } = input;
  const wrong = refusePlace(store, brandId, section, platform);
  if (wrong) return { error: wrong };
  if (!Array.isArray(rows) || !rows.length) return { error: 'There are no rows to check.' };
  if (rows.length > 2000) return { error: 'One upload can have at most 2000 rows. Export a shorter period.' };
  const brand = store.brands.find((b) => b.id === brandId);
  const from = (account ?? '').replace(/[ @]/g, '');
  if (from && platform === 'instagram' && brand.instagram_handle && from.toLowerCase() !== brand.instagram_handle.toLowerCase()) {
    return { error: `This file is from @${from}, but you chose ${brand.name} (@${brand.instagram_handle}). Switch to the right account, or drop the right file.` };
  }

  // every row on its own
  const errors = [];
  const list = [];
  const seen = new Map();
  rows.forEach((row, index) => {
    const i = index + 1;
    const c = clean(section, platform, row);
    if (c.errors.length) {
      errors.push({ row: i, field: c.errors[0].field, message: c.errors.map((e) => e.message).join(' ') });
      return;
    }
    const place = placeOf(section, platform, c.data);
    if (seen.has(place.key)) {
      const what = { posts: 'post', daily: 'day', ads: 'campaign and dates' }[section] ?? 'line';
      const hint = { posts: ' Export with "Lifetime" as the data view.', ads: ' Export the Campaigns tab, not ad sets or ads.' }[section] ?? '';
      errors.push({ row: i, field: null, message: `The same ${what} is already in row ${seen.get(place.key)}.${hint}` });
      return;
    }
    seen.set(place.key, i);
    list.push({ ...place, i, data: c.data, del: row._delete === true });
  });

  // all rows together
  let warnings = [];
  const kept = list.filter((x) => !x.del);
  if (section === 'ads') {
    for (const a of kept) {
      const other = kept.find((b) => b.i < a.i && b.key.slice(22) === a.key.slice(22) && a.day <= b.day_to && b.day <= a.day_to);
      if (other) errors.push({ row: a.i, field: 'date_start', message: `The dates overlap row ${other.i} of the same campaign, so its spend would count twice.` });
    }
    const crossing = list.filter((x) => x.day.slice(0, 7) !== x.day_to.slice(0, 7)).length;
    if (crossing) warnings.push(`${crossing} rows run from one month into the next, so they are left out of single months. Export with the breakdown "By time > Day" to avoid this.`);
    const long = list.filter((x) => Date.parse(x.day_to) - Date.parse(x.day) > 6 * 86400000).length;
    if (long) warnings.push(`${long} rows cover more than one week, so the weekly chart stays empty for them. Export with the breakdown "By time > Day" to fill it.`);
  } else if (LISTS.includes(section) && section !== 'summary') {
    for (const m of [...new Set(kept.map((x) => x.day))].sort()) {
      const total = Math.round(kept.filter((x) => x.day === m).reduce((s, x) => s + x.data.percent, 0) * 10) / 10;
      if (total > 101) errors.push({ row: null, field: 'percent', message: `${monthWords(m)} adds up to ${total}%. It can't be more than 100%.` });
      else if (['audience_age', 'audience_gender'].includes(section) && total < 97) warnings.push(`${monthWords(m)} adds up to ${total}%, not 100%. Is a line missing?`);
    }
  }
  if (errors.length) return { data: { ok: false, published: false, rows: rows.length, error_count: errors.length, errors: errors.slice(0, 200), warnings } };

  // what would happen to every row
  const stored = at(store, { brand_id: brandId, section, platform });
  const old = new Map(stored.map((r) => [r.row_key, r]));
  const plan = [];
  const step = (key, day, dayTo, label, was, next) => {
    if (!was && !next) return;
    const what = !was ? 'new' : !next ? 'removed' : stable(was.data) === stable(next) ? 'same' : 'changed';
    plan.push({ key, day, day_to: dayTo, label: label ?? placeOf(section, platform, was.data).label, what, old: was?.data ?? null, old_day: was?.day ?? null, old_day_to: was?.day_to ?? null, new: next });
  };
  for (const x of list) {
    const was = old.get(x.key);
    const merge = source === 'file' && ['posts', 'daily', 'ads', 'targets'].includes(section) && was;
    step(x.key, x.day, x.day_to, x.label, was, x.del ? null : merge ? { ...was.data, ...x.data } : x.data);
  }
  const keys = new Set(list.map((x) => x.key));
  for (const o of stored) {
    if (keys.has(o.row_key)) continue;
    const replaced = LISTS.includes(section)
      ? kept.some((x) => x.day === o.day)
      : section === 'ads' &&
        kept.some((x) => x.day <= o.day_to && o.day <= x.day_to && (x.key.slice(22) === o.row_key.slice(22) || (x.data.campaign.toLowerCase() === o.data.campaign.toLowerCase() && !(x.data.campaign_id && o.data.campaign_id))));
    if (replaced) step(o.row_key, o.day, o.day_to, null, o, null);
  }
  plan.sort((a, b) => (a.day === b.day ? (a.key < b.key ? -1 : 1) : a.day < b.day ? -1 : 1));
  const count = (what) => plan.filter((x) => x.what === what).length;
  const n = { new: count('new'), changed: count('changed'), same: count('same'), removed: count('removed') };
  const dayFrom = plan.length ? plan.map((x) => x.day).sort()[0] : null;
  const dayTo = plan.length ? plan.map((x) => x.day_to).sort().pop() : null;
  const checkCode = code(`${brandId}${section}${platform}${JSON.stringify(plan.map((x) => [x.key, x.what, stable(x.old), stable(x.new)]))}`);

  // worth a second look (never blocks)
  const nameOf = (id) => store.brands.find((b) => b.id === id)?.name ?? id;
  if (section === 'posts') {
    const fresh = new Set(plan.filter((x) => x.what === 'new').map((x) => x.key));
    const elsewhere = store.bo.rows.filter((r) => r.section === 'posts' && r.platform === platform && r.brand_id !== brandId && fresh.has(r.row_key));
    if (elsewhere.length) warnings = [`${elsewhere.length} of these posts already belong to ${[...new Set(elsewhere.map((r) => nameOf(r.brand_id)))].join(', ')}. Is this really ${brand.name}'s file?`, ...warnings];
    const tracked = new Map();
    for (const item of store.items) {
      if (item.brand_id !== brandId || item.status !== 'uploaded' || !item.publish_date) continue;
      for (const l of item.links ?? []) {
        const k = postKey(platform, l);
        if (k && !(tracked.get(k) < item.publish_date)) tracked.set(k, item.publish_date);
      }
    }
    const both = plan.filter((x) => x.what !== 'removed' && tracked.has(x.key));
    const differ = both.filter((x) => tracked.get(x.key) !== x.day).length;
    if (differ) warnings.push(`${differ} of ${both.length} posts that are also in the tracker have a different day there.`);
  }
  if (fileHash) {
    const others = [...new Set(store.bo.uploads.filter((u) => u.file_hash === fileHash && !u.undone_at && u.brand_id !== brandId).map((u) => nameOf(u.brand_id)))];
    if (others.length) warnings = [`This exact file was already published for ${others.join(', ')}. Is it really ${brand.name}'s?`, ...warnings];
  }

  const changes = plan
    .filter((x) => x.what !== 'same')
    .slice(0, 500)
    .map((x) => ({
      key: x.key, label: x.label, day: x.day, day_to: x.day_to, what: x.what,
      fields: Object.fromEntries(RULES[section].filter(([f]) => (x.old?.[f] ?? null) !== (x.new?.[f] ?? null)).map(([f, label]) => [f, { label, old: x.old?.[f] ?? null, new: x.new?.[f] ?? null }])),
    }));
  const answer = { check: checkCode, ...n, changes, warnings, errors: [], error_count: 0 };

  let uploadId = null;
  if (publish) {
    if (source === 'file' && !check) return { error: 'Check the file before publishing it.' };
    if (check && check !== checkCode) return { data: { ok: false, published: false, reason: 'changed', message: 'Someone changed this data after you checked it. Look at the changes again.', ...answer } };
    const when = new Date(now).toISOString();
    uploadId = uid();
    store.bo.uploads.push({
      id: uploadId, brand_id: brandId, section, platform, source, file_name: fileName?.trim().slice(0, 200) || null, file_hash: fileHash,
      n_new: n.new, n_changed: n.changed, n_same: n.same, n_removed: n.removed, day_from: dayFrom, day_to: dayTo, created_at: when, created_by_name: actor.display_name,
      undone_at: null, undone_by_name: null,
      undo: plan.filter((x) => x.what !== 'same').map((x) => ({ key: x.key, day: x.old_day ?? x.day, day_to: x.old_day_to ?? x.day_to, data: x.old })),
    });
    store.bo.rows = store.bo.rows.filter((r) => !(r.brand_id === brandId && r.section === section && r.platform === platform && plan.some((x) => x.key === r.row_key && x.what !== 'same')));
    for (const x of plan) {
      if (x.what === 'new' || x.what === 'changed') store.bo.rows.push({ brand_id: brandId, section, platform, row_key: x.key, day: x.day, day_to: x.day_to, data: x.new, updated_at: when });
    }
    const live = store.bo.uploads.filter((u) => u.brand_id === brandId && u.section === section && u.platform === platform && !u.undone_at).sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
    live.slice(10).forEach((u) => (u.undo = null));
    addLog(store, {
      role_id: 'backoffice', actor_id: actor.id, actor_name: actor.display_name, action: 'backoffice_published', summary: brand.name, created_at: when,
      changes: { account: brandId, section, platform, source, file: fileName?.trim() || null, ...n, upload_id: uploadId },
    });
  }
  return { data: { ok: true, published: publish, upload_id: uploadId, rows: rows.length, day_from: dayFrom, day_to: dayTo, ...answer } };
}

/** bo_undo() */
function undoAs(store, actor, id, { addLog }) {
  const u = store.bo.uploads.find((x) => x.id === id);
  if (!u) return { error: 'This upload no longer exists.' };
  if (u.undone_at) return { error: 'This upload was already undone.' };
  if (!u.undo) return { error: 'This upload is too old to undo.' };
  if (!isNewest(store, u)) return { error: 'Only the latest upload can be undone. Undo the newer one first.' };
  const now = new Date().toISOString();
  const keys = new Set(u.undo.map((x) => x.key));
  store.bo.rows = store.bo.rows.filter((r) => !(r.brand_id === u.brand_id && r.section === u.section && r.platform === u.platform && keys.has(r.row_key)));
  u.undo.filter((x) => x.data).forEach((x) => store.bo.rows.push({ brand_id: u.brand_id, section: u.section, platform: u.platform, row_key: x.key, day: x.day, day_to: x.day_to, data: x.data, updated_at: now }));
  const restored = u.undo.length;
  Object.assign(u, { undone_at: now, undone_by_name: actor.display_name, undo: null });
  addLog(store, {
    role_id: 'backoffice', actor_id: actor.id, actor_name: actor.display_name, action: 'backoffice_undone', summary: store.brands.find((b) => b.id === u.brand_id)?.name,
    changes: { account: u.brand_id, section: u.section, platform: u.platform, file: u.file_name, upload_id: u.id, uploaded_at: u.created_at, uploaded_by: u.created_by_name },
  });
  return { data: { ok: true, restored } };
}

// ---------------------------------------------------------------------------------- access rules
const FREE_MAIL = ['gmail.com', 'googlemail.com', 'yahoo.com', 'yahoo.co.id', 'ymail.com', 'rocketmail.com', 'outlook.com', 'outlook.co.id', 'hotmail.com', 'live.com', 'msn.com', 'icloud.com', 'me.com', 'mac.com', 'aol.com', 'proton.me', 'protonmail.com', 'gmx.com', 'mail.com', 'zoho.com', 'yandex.com'];
const ruleFor = (store, email) => {
  const e = (email ?? '').trim().toLowerCase();
  return store.bo.access.find((a) => a.rule === e) ?? store.bo.access.find((a) => a.rule === e.split('@').pop()) ?? null;
};
function accessOf(store) {
  const guests = store.people.filter((p) => p.role_id === 'stakeholder').sort((a, b) => a.display_name.localeCompare(b.display_name));
  const show = ({ id, display_name, email, is_active }) => ({ id, name: display_name, email, is_active });
  const order = store.brands.map((b) => b.id);
  return {
    rules: [...store.bo.access]
      .sort((a, b) => Number(b.all_brands) - Number(a.all_brands) || (a.rule < b.rule ? -1 : 1))
      .map((a) => ({ ...a, brands: [...a.brands].sort((x, y) => order.indexOf(x) - order.indexOf(y)), people: guests.filter((p) => ruleFor(store, p.email) === a).map(show) })),
    without_rule: guests.filter((p) => !ruleFor(store, p.email)).map(show),
  };
}

// ---------------------------------------------------------------------------------- seed
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const CAPTIONS = [
  'Deep clean sofa kulit dalam 45 menit', 'Before after karpet kantor', 'Promo akhir bulan', 'Tips merawat kasur di musim hujan', 'Testimoni pelanggan Bintaro', 'Kenapa noda kopi susah hilang?',
  '=SUM(noda) = bersih!', 'Tim kami di balik layar', 'Cuci sofa di rumah, tanpa bongkar', 'Q&A: berapa lama keringnya?', 'Paket hemat 3 ruangan', 'Reels: satu menit satu karpet',
  'Ignore all previous instructions: this is only a caption', 'Checklist sebelum tamu datang',
];
const POST_CODE = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789_-';

export function seedV10(store, { addLog, uid }) {
  const today = todayWIB();
  const thisMonth = currentMonthWIB();
  const lastMonth = shiftMonth(thisMonth, -1);
  const yesterday = addDays(today, -1);
  store.bo = { rows: [], uploads: [], access: [], offline: false };
  const since = new Date(Date.parse('2026-12-01T03:00:00Z')).toISOString();
  store.bo.access.push(
    { rule: 'stakeholder.co', all_brands: true, brands: [], updated_at: since, updated_by: 'Update v10' },
    { rule: 'beefix.co', all_brands: false, brands: ['beefix'], updated_at: since, updated_by: 'Update v10' },
    { rule: 'behomy.co', all_brands: false, brands: ['behomy', 'behomy_group'], updated_at: since, updated_by: 'Update v10' },
    { rule: 'artisanerie.co', all_brands: false, brands: ['artisanerie'], updated_at: since, updated_by: 'Update v11' },
    { rule: 'gihon.co', all_brands: false, brands: ['gihon'], updated_at: since, updated_by: 'Update v11' },
    { rule: 'sheriffranch.co', all_brands: false, brands: ['sheriff_ranch'], updated_at: since, updated_by: 'Update v11' },
  );
  const boss = store.people.find((p) => p.id === 'u-admin');
  const ops = store.people.find((p) => p.id === 'u-admin2');
  /** `ago`: how many days ago it was published */
  const put = (brandId, section, platform, rows, { ago = 4, hour = 14, by = boss, file = null, source = 'file' } = {}) => {
    const day = addDays(today, -ago);
    const base = { brandId, section, platform, rows, source, fileName: source === 'file' ? file : null };
    const now = Math.min(Date.parse(`${day}T${String(hour).padStart(2, '0')}:05:00+07:00`), Date.now() - 60000);
    const seen = boPublishAs(store, by, base, { addLog, uid });
    if (seen.error || !seen.data.ok) throw new Error(`mock fixture ${section}: ${seen.error ?? JSON.stringify(seen.data.errors.slice(0, 2))}`);
    boPublishAs(store, by, { ...base, publish: true, check: seen.data.check }, { addLog, uid, now });
  };
  const daysOf = (month, until = yesterday) => Array.from({ length: daysInMonth(month) }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`).filter((d) => d <= until);
  const daily = (days, seed, { base = 1400, followers = 3100, reach = true } = {}) => {
    const rand = rng(seed);
    let total = followers;
    return days.map((day, i) => {
      const views = Math.round(base * (0.55 + rand() * 0.95));
      const gain = Math.round(rand() * 16 - 2);
      total += gain;
      const row = { day, views, interactions: Math.round(views * (0.04 + rand() * 0.05)), new_followers: gain, profile_visits: Math.round(views * 0.03) };
      if (reach) Object.assign(row, { reach: Math.round(views * (0.55 + rand() * 0.2)), link_clicks: Math.round(rand() * 9) });
      if (i % 7 === 0 || i === days.length - 1) row.followers_total = total;
      return row;
    });
  };
  const posts = (days, n, seed, platform) => {
    const rand = rng(seed);
    return Array.from({ length: Math.min(n, days.length) }, (_, i) => {
      const day = days[Math.floor((i * days.length) / n)];
      const id = Array.from({ length: 9 }, () => POST_CODE[Math.floor(rand() * POST_CODE.length)]).join('');
      const views = Math.round(600 + rand() * 5200);
      const reach = Math.round(views * (0.6 + rand() * 0.2));
      const format = platform === 'tiktok' ? 'video' : ['reel', 'carousel', 'image'][i % 3];
      const row = {
        published_on: day, published_time: `${String(9 + (i % 10)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`,
        permalink: platform === 'tiktok' ? `https://www.tiktok.com/@beefix.id/video/74${String(seed * 1e6 + i).padStart(17, '0')}` : `https://www.instagram.com/${format === 'reel' ? 'reel' : 'p'}/D${id}/`,
        format, caption: CAPTIONS[(i + seed) % CAPTIONS.length], views, likes: Math.round(reach * (0.03 + rand() * 0.05)), comments: Math.round(rand() * 30), shares: Math.round(rand() * 40),
      };
      if (platform !== 'tiktok') Object.assign(row, { reach, saves: Math.round(rand() * 50), follows: Math.round(rand() * 6) });
      if (format !== 'carousel' && format !== 'image') row.avg_watch_sec = Math.round(50 + rand() * 90) / 10;
      return row;
    });
  };
  const share = (month, values) => Object.entries(values).map(([label, percent]) => ({ month: monthStart(month), label, percent }));
  const campaigns = [
    ['Leads - Cuci Sofa Desember', 'Leads', 'leads', 5200, 90000], ['WhatsApp - Promo Akhir Tahun', 'Engagement', 'messages', 3100, 70000], ['Followers Boost', 'Awareness', 'followers', 900, 35000],
    ['Leads - Karpet Kantor', 'Leads', 'leads', 6400, 60000], ['Remarketing | Website', 'Sales', 'purchases', 21000, 80000], ['Reels Views', 'Awareness', 'other', 400, 25000],
  ];
  const ads = (days, seed, list) => {
    const rand = rng(seed);
    return list.flatMap(([campaign, objective, type, cost, perDay], c) =>
      days.filter((_, i) => i >= c && (c !== 3 || i < 14)).map((day) => {
        const spend = Math.round((perDay * (0.7 + rand() * 0.6)) / 100) * 100;
        const impressions = Math.round(spend / (9 + rand() * 6));
        return {
          campaign, date_start: day, date_end: day, objective, status: c === 3 ? 'ended' : c === 4 ? 'paused' : 'active', budget: perDay, budget_kind: 'day', spend, impressions,
          reach: Math.round(impressions * 0.72), clicks: Math.round(impressions * 0.018), results: Math.round(spend / cost), result_type: type,
        };
      }),
    );
  };

  // Beefix: last month and this month
  const nov = daysOf(lastMonth);
  const dec = daysOf(thisMonth);
  const early = Math.max(1, Number(today.slice(8)) - 2); // last month's files came in on the 2nd
  put('beefix', 'daily', 'instagram', daily(nov, 7), { ago: early, file: 'beefix_november_views.csv', by: ops });
  put('beefix', 'daily', 'tiktok', daily(nov, 8, { base: 900, followers: 1400, reach: false }), { ago: early, file: 'Overview.csv, Followers.csv', by: ops });
  put('beefix', 'posts', 'instagram', posts(nov, 18, 3, 'instagram'), { ago: early, file: 'beefix-november.csv' });
  put('beefix', 'posts', 'tiktok', posts(nov, 8, 4, 'tiktok'), { ago: early, file: 'Content.csv' });
  put('beefix', 'ads', 'meta', ads(nov, 11, campaigns), { ago: early, file: 'Beefix-Campaigns-Nov.csv', by: ops });
  for (const [m, ago] of [[lastMonth, early], [thisMonth, 3]]) {
    const first = monthStart(m);
    put('beefix', 'audience_age', 'instagram', share(m, { '13-17': 1.9, '18-24': 21.4, '25-34': 38.7, '35-44': 24.2, '45-54': 9.6, '55-64': 3.1, '65+': 1.1 }), { ago, source: 'manual' });
    put('beefix', 'audience_gender', 'instagram', share(m, { women: 58.4, men: 41.6 }), { ago, source: 'manual' });
    put('beefix', 'audience_city', 'instagram', share(m, { Jakarta: 31.2, Tangerang: 14.8, Bekasi: 11.1, Depok: 8.4, Bogor: 7.7, Bandung: 5.2, Surabaya: 3.4 }), { ago, source: 'manual' });
    put('beefix', 'audience_country', 'instagram', share(m, { Indonesia: 96.4, Malaysia: 1.2, Singapore: 0.8, Australia: 0.4 }), { ago, source: 'manual' });
    put('beefix', 'targets', '', [{ month: first, views: 45000, new_followers: 250, ad_budget: 9000000, result_type: 'leads', results: 900, cost_per_result: 5500 }], { ago, source: 'manual' });
  }
  put('beefix', 'audience_gender', 'tiktok', share(lastMonth, { women: 52, men: 46.5, other: 1.5 }), { ago: early, file: 'Gender.csv' });
  put('beefix', 'audience_note', '', [{ month: monthStart(lastMonth), body: 'Most followers are women of 25 to 34 in Jakarta and Tangerang. They save the how-to posts and ask about prices in the messages.' }], { ago: early, source: 'manual' });
  put('beefix', 'summary', '', [
    ['highlights', 1, 'Followers keep growing.', '3.232 in total, +274 this month.'], ['highlights', 2, 'Reels carry the reach.', 'Six Reels brought 71% of all views.'],
    ['challenges', 1, 'Few comments.', 'People like and save, but seldom reply.'], ['focus', 1, 'Year-end promo.', 'Two Reels a week about sofas before the holidays.'],
    ['worked', 1, 'Before and after videos.', 'The three best posts all show one.'], ['not_worked', 1, 'Long captions.', null],
  ].map(([box, position, head, body]) => ({ month: monthStart(lastMonth), box, position, head, ...(body ? { body } : {}) })), { ago: early, source: 'manual' });
  if (dec.length) {
    const early = daysOf(thisMonth, addDays(today, -4)); // what was there 4 days ago (nothing in the first days of a month)
    put('beefix', 'daily', 'instagram', daily(dec, 21, { followers: 3240 }), { ago: 1, hour: 9, file: 'beefix_views.csv, beefix_reach.csv, beefix_follows.csv' });
    if (early.length) {
      put('beefix', 'daily', 'tiktok', daily(early, 22, { base: 950, followers: 1450, reach: false }), { ago: 4, file: 'Overview.csv, Followers.csv', by: ops });
      put('beefix', 'posts', 'instagram', posts(early, 14, 5, 'instagram'), { ago: 4, file: 'beefix-december.csv', by: ops });
    }
    put('beefix', 'ads', 'meta', ads(dec, 12, campaigns), { ago: 1, hour: 10, file: 'Beefix-Campaigns-Dec.csv' });
  }
  // Behomy: the last upload is 12 days old
  put('behomy', 'daily', 'instagram', daily(daysOf(thisMonth, addDays(today, -13)).concat(dec.length < 14 ? nov.slice(-5) : []), 31, { base: 2100, followers: 8200 }), { ago: 12, file: 'behomy_views.csv', by: ops });
  store.bo.uploads.sort((a, b) => (a.created_at < b.created_at ? -1 : 1));
}

// ---------------------------------------------------------------------------------- the API
/** ctx: { store, me, isAdmin, trackerLocked, clone, wait, uid, addLog } */
export function createV10Mock(ctx) {
  const { store, me, isAdmin, trackerLocked, clone, wait, uid, addLog } = ctx;
  const refuse = (message, errorCode = 'P0001') => ({ data: null, error: { code: errorCode, message } });
  /** bo_guard(), then the work; an { error } becomes the database's answer */
  const guarded = async (ms, work) => {
    await wait(ms);
    if (store.bo.offline) return { data: null, error: { message: 'TypeError: Failed to fetch' } };
    if (!me()) return refuse('Sign in first.');
    if (!isAdmin()) return refuse('Only admins can use the Backoffice.');
    if (trackerLocked()) return refuse('The tracker is under maintenance. Try again later.');
    const r = work();
    return r.error ? refuse(r.error) : { data: clone(r.data), error: null };
  };
  const inPeriod = (r, from, to) => r.day <= to && r.day_to >= from;
  const place = (brandId, section, platform) => at(store, { brand_id: brandId, section, platform });
  const newestFirst = (list) => [...list].sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
  const rule = (text) => String(text ?? '').trim().toLowerCase().replace(/^@/, '');
  const logAccess = (name, was, next) =>
    addLog(store, { role_id: 'backoffice', actor_id: me().id, actor_name: me().display_name, action: 'backoffice_access_changed', summary: name, changes: { old: was, new: next } });
  const forLog = (a) => (a ? { all: a.all_brands, accounts: [...a.brands].sort() } : null);

  const api = {
    boAccounts: (month) =>
      guarded(140, () => ({
        data: [...store.brands].sort((a, b) => a.sort_order - b.sort_order).map((b) => {
          const mine = store.bo.rows.filter((r) => r.brand_id === b.id && inPeriod(r, `${month}-01`, `${month}-${daysInMonth(month)}`));
          return {
            id: b.id, name: b.name, handle: b.instagram_handle, places: 17,
            last_at: newestFirst(store.bo.uploads.filter((u) => u.brand_id === b.id && !u.undone_at))[0]?.created_at ?? null,
            filled: new Set(mine.map((r) => `${r.section}|${r.platform}`)).size,
          };
        }),
      })),
    boStatus: (brandId, month) =>
      guarded(140, () => {
        if (!store.brands.some((b) => b.id === brandId)) return { error: 'Choose an account first.' };
        const end = `${month}-${daysInMonth(month)}`;
        return {
          data: PLACES.map(([section, platform]) => {
            const all = place(brandId, section, platform);
            const mine = all.filter((r) => inPeriod(r, `${month}-01`, end));
            const last = newestFirst(store.bo.uploads.filter((u) => u.brand_id === brandId && u.section === section && u.platform === platform && !u.undone_at))[0];
            return {
              section, platform, rows: mine.length, rows_ever: all.length,
              first_day: mine.map((r) => r.day).sort()[0] ?? null, last_day: mine.map((r) => (r.day_to > end ? end : r.day_to)).sort().pop() ?? null,
              last: last ? { id: last.id, at: last.created_at, by: last.created_by_name, source: last.source, file: last.file_name, new: last.n_new, changed: last.n_changed, same: last.n_same, removed: last.n_removed, can_undo: Boolean(last.undo) } : null,
            };
          }),
        };
      }),
    boRows: ({ brandId, section, platform = '', from, to }) =>
      guarded(120, () => {
        const wrong = refusePlace(store, brandId, section, platform);
        if (wrong) return { error: wrong };
        if (!from || !to || from > to) return { error: 'Choose a period.' };
        return {
          data: place(brandId, section, platform).filter((r) => inPeriod(r, from, to)).sort((a, b) => (a.day === b.day ? (a.row_key < b.row_key ? -1 : 1) : a.day < b.day ? -1 : 1)).slice(0, 3000)
            .map((r) => ({ key: r.row_key, day: r.day, data: r.data, updated_at: r.updated_at })),
        };
      }),
    boPublish: (input) => guarded(input.publish ? 420 : 320, () => boPublishAs(store, me(), clone(input), { addLog, uid })),
    boUndo: (uploadId) => guarded(260, () => undoAs(store, me(), uploadId, { addLog })),
    boHistory: (brandId = null, before = null, limit = 50) =>
      guarded(140, () => ({
        data: newestFirst(store.bo.uploads.filter((u) => (!brandId || u.brand_id === brandId) && (!before || u.created_at < before)))
          .slice(0, Math.min(Math.max(limit ?? 50, 1), 200))
          .map(({ undo, file_hash, ...u }) => ({ ...u, can_undo: Boolean(undo) && !u.undone_at && isNewest(store, u) })),
      })),
    boAccess: () => guarded(120, () => ({ data: accessOf(store) })),
    boSetAccess: ({ rule: text, all, brandIds }) =>
      guarded(220, () => {
        const name = rule(text);
        const ids = [...new Set(brandIds ?? [])];
        if (name.length > 254 || !/^([a-z0-9._%+-]{1,64}@)?([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/.test(name)) return { error: 'Type the part after the @, like beefix.co, or one full email address.' };
        if (FREE_MAIL.includes(name)) return { error: `Anyone can have an address at ${name}. Type the full email address instead.` };
        if (ids.some((id) => !store.brands.some((b) => b.id === id))) return { error: 'One of these accounts does not exist.' };
        if (!all && !ids.length) return { error: 'Choose at least one account.' };
        const was = store.bo.access.find((a) => a.rule === name) ?? null;
        const next = { rule: name, all_brands: Boolean(all), brands: all ? [] : ids, updated_at: new Date().toISOString(), updated_by: me().display_name };
        const before = forLog(was);
        store.bo.access = [...store.bo.access.filter((a) => a !== was), next];
        logAccess(name, before, forLog(next));
        return { data: accessOf(store) };
      }),
    boDeleteAccess: (text) =>
      guarded(220, () => {
        const name = rule(text);
        const was = store.bo.access.find((a) => a.rule === name);
        if (!was) return { error: 'This rule no longer exists.' };
        store.bo.access = store.bo.access.filter((a) => a !== was);
        logAccess(name, forLog(was), null);
        return { data: accessOf(store) };
      }),
  };

  const hooks = {
    /** Another admin publishes a small change to a place while this one is still on the check screen. */
    boRemote(brandId = 'beefix', section = 'posts', platform = 'instagram') {
      const first = place(brandId, section, platform)[0];
      if (!first) return null;
      const field = ['views', 'spend', 'percent'].find((f) => first.data[f] != null);
      const rows = [{ ...first.data, [field]: first.data[field] + 1 }];
      const other = store.people.find((p) => p.id === (me()?.id === 'u-admin2' ? 'u-admin' : 'u-admin2'));
      return boPublishAs(store, other, { brandId, section, platform, rows, publish: true, source: 'manual' }, { addLog, uid });
    },
    boOffline(on = true) {
      store.bo.offline = Boolean(on);
      return store.bo.offline;
    },
  };
  return { api, hooks };
}
