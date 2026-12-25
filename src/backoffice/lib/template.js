// The CSV templates (update v10, file 02). Made in the browser, already filled with the account, the month and
// whatever numbers are there, so an admin only types and drops the file back.
import { BOX_NAMES, FIELDS, RESULT_NAMES } from './boFields.js';

const TITLES = {
  daily: ['Date', 'Views', 'Reach', 'Interactions', 'New followers', 'Profile visits', 'Link clicks', 'Total followers'],
  posts: ['Date', 'Time (WIB)', 'Link', 'Format', 'Caption', 'Views', 'Reach', 'Likes', 'Comments', 'Shares', 'Saves', 'Follows', 'Average watch (sec)'],
  audience_age: ['Month', 'Age group', 'Percent'],
  audience_gender: ['Month', 'Gender', 'Percent'],
  audience_city: ['Month', 'City', 'Percent'],
  audience_country: ['Month', 'Country', 'Percent'],
  audience_note: ['Month', 'Observation'],
  ads: ['First day', 'Last day', 'Campaign', 'Objective', 'Status', 'Budget', 'Budget type', 'Ends', 'Spend', 'Impressions', 'Reach', 'Clicks', 'Result type', 'Results'],
  targets: ['Month', 'Views target', 'New followers target', 'Ad budget', 'Result type', 'Results target', 'Cost per result target'],
  summary: ['Month', 'Box', 'Number', 'Headline', 'Text'],
};
const HELP = {
  daily: 'One line per day. Leave a cell empty when you do not have the number.',
  posts: 'One line per post. Format: reel, carousel, image, story or video. Numbers are the totals since the post went live.',
  audience_age: 'Type the percentages. Leave a line empty to skip it.',
  audience_gender: 'Type the percentages. Leave a line empty to skip it.',
  audience_city: 'Type up to 10 cities and their percentages.',
  audience_country: 'Type up to 10 countries and their percentages.',
  audience_note: 'Type the observation in the second column.',
  ads: 'One line per campaign and day (or week). Status: active, paused or ended. Budget type: day or total. Result type: Leads, Messages, Purchases, New followers or Other results.',
  targets: 'Result type: Leads, Messages, Purchases, New followers or Other results.',
  summary: 'Type a headline and a short text. Empty lines are skipped, so use as many as you need.',
};

const cell = (v) => {
  let s = String(v ?? '');
  if (/^[=+\-@\t]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = `'${s}`; // Excel must not run a caption as a formula
  return /[",;\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const monthText = (m) => `${m.slice(0, 7)}`;

/** Empty lines that show where to type. */
function starter(section, month, today) {
  const M = monthText(month);
  if (section === 'daily') {
    const n = new Date(Date.UTC(+month.slice(0, 4), +month.slice(5, 7), 0)).getUTCDate();
    return Array.from({ length: n }, (_, i) => ({ day: `${M}-${String(i + 1).padStart(2, '0')}` })).filter((r) => r.day <= today);
  }
  if (section === 'audience_age') return ['13-17', '18-24', '25-34', '35-44', '45-54', '55-64', '65+'].map((label) => ({ month, label }));
  if (section === 'audience_gender') return ['women', 'men', 'other'].map((label) => ({ month, label }));
  if (section === 'audience_city' || section === 'audience_country') return Array.from({ length: 10 }, () => ({ month }));
  if (section === 'summary') return Object.keys(BOX_NAMES).flatMap((box) => [1, 2, 3, 4, 5].map((position) => ({ month, box, position })));
  if (section === 'audience_note' || section === 'targets') return [{ month }];
  return [];
}

/** The columns of a section's template: [{ title, key, type, required }]. "Edit by hand" shows the same ones. */
export const columnsOf = (section) => TITLES[section].map((title) => ({ title, ...FIELDS[section].find((f) => f.names.includes(title.toLowerCase())) }));

/** The rows that are there, plus the empty lines that show where to type (every day, every age group, ...). */
export function templateLines({ section, month, today }, rows = []) {
  const keyOf = (r) => [r.day, r.label, r.box, r.position].filter((x) => x != null).join('|');
  const have = new Map(rows.map((r) => [keyOf(r), r]));
  const start = starter(section, month, today);
  return start.length && !['audience_city', 'audience_country', 'targets', 'audience_note'].includes(section)
    ? [...start.map((r) => have.get(keyOf(r)) ?? r), ...rows.filter((r) => !start.some((s) => keyOf(s) === keyOf(r)))]
    : rows.length ? [...rows, ...start.slice(rows.length)] : start;
}

/** place: { section, platform, handle (may be null), month: 'YYYY-MM-01', today }; rows: the data objects bo_rows returned (or []). */
export function buildTemplate(place, rows = []) {
  const { section, platform = '', handle, month } = place;
  const lines = templateLines(place, rows);
  const fields = FIELDS[section];
  const byTitle = (t) => fields.find((f) => f.names.includes(t.toLowerCase()));
  const value = (r, f) => {
    if (f.key === 'month') return monthText(r.month ?? month);
    if (f.key === 'box') return BOX_NAMES[r.box] ?? '';
    if (f.key === 'result_type') return RESULT_NAMES[r.result_type] ?? '';
    return r[f.key];
  };
  const where = `# Beyondcy template section=${section} platform=${platform || 'none'}${handle ? ` account=@${handle}` : ''} month=${monthText(month)}`;
  const text = [
    'sep=,',
    cell(where),
    cell(`# ${HELP[section]} Lines that start with # are ignored.`),
    TITLES[section].map(cell).join(','),
    ...lines.map((r) => TITLES[section].map((t) => cell(value(r, byTitle(t)))).join(',')),
  ].join('\r\n');
  const name = `${(handle ?? 'template').replace(/[^a-z0-9]+/gi, '-')}_${section.replace('_', '-')}${platform ? `_${platform}` : ''}_${monthText(month)}.csv`;
  return { name, text: `${text}\r\n` };
}
