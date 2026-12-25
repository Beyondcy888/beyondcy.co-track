// "Edit by hand" (update v10, file 01 §4.3): from the stored rows to the lines of the table, and from the
// typed lines to the rows the database gets. Pure functions.
//   line: { id, key, old, start, data, text, gone }
//     key    the database's key of the stored row, null for a line that isn't stored yet
//     old    the stored row as it was, null when there is none · start: what the line showed at first
//     data   what it shows now · text: { field: typed text that can't be read } · gone: will be deleted
import { formatDate, monthLabel } from '../../lib/time.js';
import { SECTIONS } from '../sections.js';
import { choicesOf, showNumber, typedNumber } from './boText.js';
import { parseDate, parseNumber } from './readFile.js';
import { rowKey } from './rowKey.js';
import { templateLines } from './template.js';

/** These have one line for every day or group, so a line can be emptied but not added or removed. */
export const FIXED = ['daily', 'audience_age', 'audience_gender'];
/** Rupiah has no cents here, so "1.250" is always twelve hundred and fifty. */
const WHOLE = ['spend', 'budget', 'ad_budget', 'cost_per_result'];
/** What the line is about; it can't be typed over. */
export const isReadOnly = (section, key) => key === 'month' || (section === 'daily' && key === 'day') || (['audience_age', 'audience_gender'].includes(section) && key === 'label');

let seq = 0;
const lineOf = (data, stored = null) => ({ id: `line-${++seq}`, key: stored?.key ?? null, old: stored?.data ?? null, start: data, data, text: {}, gone: false });

/** boRows() → the lines of the table: what is there, plus the empty days, age groups, … of the template. */
export function makeLines(place, rows) {
  const stored = new Map(rows.map((r) => [r.data, r]));
  return templateLines(place, rows.map((r) => r.data)).map((data) => lineOf(data, stored.get(data)));
}
/** A new empty line at the bottom. */
export function newLine({ section, platform, month }) {
  if (section.startsWith('audience_')) return lineOf({ month });
  return lineOf(section === 'posts' && platform === 'tiktok' ? { format: 'video' } : {});
}

// ------------------------------------------------------------------ one cell
export function showCell({ key, type }, value) {
  if (value == null) return '';
  if (typeof value === 'number') return showNumber(value);
  if (type === 'month') return monthLabel(value.slice(0, 7));
  if (type === 'day') return formatDate(value);
  if (type === 'link') return value.replace(/^https:\/\/(www\.)?/, '');
  if (type === 'choice') return choicesOf(key)?.[value] ?? value.charAt(0).toUpperCase() + value.slice(1);
  return value;
}
/** The text the cell starts with when it is typed in. */
export function typedCell(column, value) {
  if (typeof value === 'number') return typedNumber(value);
  return column.type === 'link' ? value ?? '' : column.type === 'choice' ? value ?? '' : showCell(column, value);
}

const short = (s) => (s.length > 30 ? `${s.slice(0, 30)}…` : s);
/** What was typed → { value } (null = empty) or { error }. */
export function readCell({ key, type }, typed, today) {
  const s = String(typed ?? '').trim();
  if (!s) return { value: null };
  if (type === 'count' || type === 'number') {
    const n = parseNumber(s, { whole: type === 'count' || WHOLE.includes(key) });
    return Number.isNaN(n) ? { error: `“${short(s)}” is not a number.` } : { value: n };
  }
  if (type === 'day') {
    const d = parseDate(s, { order: 'dmy', today });
    return d ? { value: d.date } : { error: `“${short(s)}” is not a date. Type it like 3 Dec 2026.` };
  }
  if (type === 'time') {
    const t = s.match(/^(\d{1,2})[:.](\d{2})$/);
    return t && +t[1] < 24 && +t[2] < 60 ? { value: `${t[1].padStart(2, '0')}:${t[2]}` } : { error: `“${short(s)}” is not a time. Type it like 18:30.` };
  }
  if (type === 'link') return { value: s.replace(/^http:/i, 'https:').replace(/^(?!https:)/i, 'https://').split(/[?#]/)[0] };
  return { value: s };
}

/** The line with one cell typed in. Another link is another post, so the old post's ID goes. */
export function withCell(line, column, typed, today) {
  const { value, error } = readCell(column, typed, today);
  const text = { ...line.text };
  delete text[column.key];
  if (error) return { ...line, text: { ...text, [column.key]: { typed, error } } };
  const data = { ...line.data, [column.key]: value };
  if (value == null) delete data[column.key];
  if (column.key === 'permalink' && value !== line.data.permalink) delete data.post_id;
  return { ...line, data, text };
}

// ------------------------------------------------------------------ what changed, what is sent
const same = (a, b) => {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  return [...keys].every((k) => (a[k] ?? null) === (b[k] ?? null));
};
export const isChanged = (line) => line.gone || Object.keys(line.text).length > 0 || !same(line.data, line.start);
export const cellChanged = (line, key) => Boolean(line.text[key]) || (line.data[key] ?? null) !== (line.start[key] ?? null);

/** Does this line say something? Empty lines are not sent. */
export function hasContent(section, data) {
  const quiet = { daily: ['day'], audience_age: ['month', 'label'], audience_gender: ['month', 'label'], summary: ['month', 'box', 'position'], targets: ['month', 'result_type'], posts: ['format'] }[section] ?? ['month'];
  return Object.entries(data).some(([k, v]) => v != null && !quiet.includes(k));
}

/**
 * → { rows, ids }: what bo_publish gets (ids[i] = the line of rows[i]). Only changed lines, whole. A line whose
 * date, link or name changed is the deletion of the old row plus the new one. Audience lists and the summary replace
 * the month's old list, so all their lines go.
 */
export function rowsToSave(section, platform, lines) {
  const rows = [];
  const ids = [];
  const put = (row, line) => {
    rows.push(row);
    ids.push(line.id);
  };
  const says = (l) => !l.gone && hasContent(section, l.data);
  if (SECTIONS[section].list) {
    const kept = lines.filter(says);
    if (kept.length) kept.forEach((l) => put(l.data, l));
    else lines.filter((l) => l.old).forEach((l) => put({ ...l.old, _delete: true }, l));
    return { rows, ids };
  }
  const changed = lines.filter(isChanged);
  const kept = changed.filter(says);
  const keyOf = (l) => rowKey(section, platform, l.data);
  const taken = new Set(kept.map(keyOf));
  // a row that is replaced by a line with the same key is not deleted: the new line stores over it
  changed.filter((l) => l.old && (!says(l) || keyOf(l) !== l.key) && !taken.has(l.key)).forEach((l) => put({ ...l.old, _delete: true }, l));
  kept.forEach((l) => put(l.data, l));
  return { rows, ids };
}

/** The database's errors → Map(line id → [{ field, message }]), and the messages that aren't about one line. */
export function errorsByLine(errors, ids) {
  const byLine = new Map();
  const general = [];
  for (const e of errors) {
    const id = e.row == null ? null : ids[e.row - 1];
    if (!id) general.push(e.message);
    else byLine.set(id, [...(byLine.get(id) ?? []), { field: e.field, message: e.message }]);
  }
  return { byLine, general };
}
