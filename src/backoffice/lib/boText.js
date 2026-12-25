// The sentences and numbers of the Backoffice (update v10, file 01). Pure functions.
import { dateOfTimestampWIB, dayDiff, daysInMonth, formatDate, formatDayMonth, formatWeekdayDate, monthLabel, nowWIB, shiftMonth, todayWIB } from '../../lib/time.js';
import { SECTIONS } from '../sections.js';
import { BOX_NAMES, FIELDS, RESULT_NAMES } from './boFields.js';

const nf = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 4 });
/** 1250 -> '1.250', 8.4 -> '8,4' (Indonesian notation, like the dashboard) */
export const showNumber = (n) => nf.format(n);
/** The same number as it is typed: no thousands dots, a decimal comma. */
export const typedNumber = (n) => (n == null ? '' : String(n).replace('.', ','));

/** 1 -> '1 post', 14 -> '14 posts' */
export const plural = (n, one, many = `${one}s`) => `${showNumber(n)} ${n === 1 ? one : many}`;
/** ['a', 'b', 'c'] -> 'a, b and c' */
export const joinAnd = (parts) => (parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}` : parts[0] ?? '');

/** 'Dec', or 'Dec 2025' for another year */
export function shortMonth(month, today) {
  const [name, year] = monthLabel(month).split(' ');
  return year === today.slice(0, 4) ? name.slice(0, 3) : `${name.slice(0, 3)} ${year}`;
}

/** How many campaigns and how many days of the month the ad rows cover. */
export function countAds(rows, month) {
  const last = `${month}-${String(daysInMonth(month)).padStart(2, '0')}`;
  const campaigns = new Set();
  const days = new Set();
  for (const r of rows) {
    campaigns.add(r.campaign_id ?? r.campaign.toLowerCase());
    const to = Number((r.date_end > last ? last : r.date_end).slice(8));
    for (let d = r.date_start < `${month}-01` ? 1 : Number(r.date_start.slice(8)); d <= to; d += 1) days.add(d);
  }
  return { campaigns: campaigns.size, days: days.size };
}

/**
 * What a card says about the month: 'Dec: 25 of 26 days', 'Dec: 14 posts', 'Dec: 6 campaigns, 25 days',
 * 'Dec: 7 lines', 'Dec: nothing yet'. `ads`: countAds(), only for the campaigns card.
 */
export function statusText(section, rows, month, today, ads = null) {
  const m = shortMonth(month, today);
  if (!rows) return `${m}: nothing yet`;
  if (section === 'daily') return `${m}: ${rows} of ${month === today.slice(0, 7) ? Number(today.slice(8)) : daysInMonth(month)} days`;
  if (section === 'ads') return ads ? `${m}: ${plural(ads.campaigns, 'campaign')}, ${plural(ads.days, 'day')}` : `${m}: ${plural(rows, 'row')}`;
  return `${m}: ${plural(rows, section === 'posts' ? 'post' : 'line')}`;
}

/** 'Tue 22 Dec, 14:05' (WIB; the year only when it is another one) */
export function dayAndTime(ts, today = todayWIB()) {
  const date = dateOfTimestampWIB(ts);
  const at = nowWIB(new Date(ts).getTime());
  const clock = `${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`;
  return `${formatWeekdayDate(date)}${date.slice(0, 4) === today.slice(0, 4) ? '' : ` ${date.slice(0, 4)}`}, ${clock}`;
}

/** 'Updated Tue 22 Dec, 14:05 by Yoan · beefix_views.csv' */
export function updatedText(last, today) {
  if (!last) return null;
  return `Updated ${dayAndTime(last.at, today)}${last.by ? ` by ${last.by}` : ''} · ${last.source === 'manual' ? 'typed by hand' : last.file ?? 'a file'}`;
}

/** The line under a folder. Up to 8 days is up to date. */
export function agoText(lastAt, nowMs = Date.now()) {
  if (!lastAt) return { text: 'No data yet', tone: 'none' };
  const days = Math.max(0, dayDiff(todayWIB(nowMs), dateOfTimestampWIB(lastAt)));
  return { text: days === 0 ? 'Updated today' : days === 1 ? 'Updated yesterday' : `Updated ${days} days ago`, tone: days <= 8 ? 'ok' : 'late' };
}

/** '14 new, 3 changed' */
export function countsText({ new: n = 0, changed = 0, removed = 0 }) {
  const parts = [n && `${showNumber(n)} new`, changed && `${showNumber(changed)} changed`, removed && `${showNumber(removed)} removed`].filter(Boolean);
  return parts.length ? parts.join(', ') : 'nothing changed';
}

/** 'Publish 14 new and 3 changed'; null when the file changes nothing. */
export function publishLabel({ new: n = 0, changed = 0, removed = 0 }) {
  if (!n && !changed) return removed ? `Remove ${plural(removed, 'row')}` : null;
  return `Publish ${joinAnd([n && `${showNumber(n)} new`, changed && `${showNumber(changed)} changed`, removed && `${showNumber(removed)} removed`].filter(Boolean))}`;
}

/** What Undo does, for the question before it. `upload`: { section, new, changed, removed } */
export function undoSentence({ section, new: n = 0, changed = 0, removed = 0 }) {
  const unit = SECTIONS[section]?.unit ?? 'row';
  const parts = [];
  // the first part names the things ("14 posts"), the next ones only count ("3 go back")
  const what = (count) => (parts.length ? showNumber(count) : plural(count, unit));
  if (n) parts.push(`${what(n)} ${n === 1 ? 'disappears' : 'disappear'}`);
  if (changed) parts.push(`${what(changed)} ${changed === 1 ? 'goes back to its old numbers' : 'go back to their old numbers'}`);
  if (removed) parts.push(`${what(removed)} ${removed === 1 ? 'comes back' : 'come back'}`);
  return `The numbers go back to what they were before it${parts.length ? `: ${parts.join(', ')}` : ''}.`;
}

/** Warnings about another account come first and larger: they may mean the wrong file. */
export const isAccountWarning = (text) => /already published for|already belong to/.test(text);
export const sortWarnings = (list) => [...list.filter(isAccountWarning), ...list.filter((w) => !isAccountWarning(w))];

const CHOICES = {
  result_type: RESULT_NAMES,
  box: BOX_NAMES,
  format: { reel: 'Reel', carousel: 'Carousel', image: 'Image', story: 'Story', video: 'Video', other: 'Other' },
  status: { active: 'Active', paused: 'Paused', ended: 'Ended', other: 'Other' },
  budget_kind: { day: 'Per day', total: 'In total' },
};
/** The choices of a field with their names, or null when it isn't a choice with fixed answers. */
export const choicesOf = (field) => CHOICES[field] ?? null;

/** A stored value as people read it. */
export function showValue(field, value) {
  if (value == null) return '–';
  if (typeof value === 'number') return field === 'percent' ? `${showNumber(value)}%` : showNumber(value);
  if (CHOICES[field]) return CHOICES[field][value] ?? value;
  if (field === 'month' && /^\d{4}-\d{2}/.test(value)) return monthLabel(value.slice(0, 7));
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return formatDate(value);
  return value;
}

/** The days of a change: '3 Nov 2026', '1 – 7 Dec 2026', 'December 2026' for things kept per month */
export function dayText(section, day, dayTo) {
  if (!['posts', 'daily', 'ads'].includes(section)) return monthLabel(day.slice(0, 7));
  if (!dayTo || dayTo === day) return formatDate(day);
  return `${day.slice(0, 7) === dayTo.slice(0, 7) ? Number(day.slice(8)) : formatDayMonth(day)} – ${formatDate(dayTo)}`;
}

/** The database counts the rows it received; people look at the lines of their file. `lines[i]` = line of row i + 1. */
export const withFileLines = (message, lines) => message.replace(/\brow (\d+)\b/g, (all, n) => (lines[n - 1] != null ? `line ${lines[n - 1]}` : all));

/**
 * The dashboard's address that shows what was just published: the right page, this account, and the period the
 * numbers are in (the dashboard itself opens on last month).
 */
export function dashboardPath(section, brandId, { from = null, to = null, today }) {
  const q = new URLSearchParams({ account: brandId });
  const month = to?.slice(0, 7);
  const now = today.slice(0, 7);
  if (month && month >= now) q.set('p', 'this');
  else if (month && month < shiftMonth(now, -1)) {
    q.set('from', `${from.slice(0, 7)}-01`);
    q.set('to', `${month}-${String(daysInMonth(month)).padStart(2, '0')}`);
  }
  return `${SECTIONS[section]?.page ?? ''}?${q}`;
}

// ------------------------------------------------------------------ the list of changes
/** Said already by the columns "Date" and "Name", or of no use to people. A row that CHANGED shows everything. */
const QUIET = {
  daily: ['day'],
  posts: ['published_on', 'caption', 'permalink', 'post_id'],
  audience_age: ['month', 'label'],
  audience_gender: ['month', 'label'],
  audience_city: ['month', 'label'],
  audience_country: ['month', 'label'],
  audience_note: ['month'],
  ads: ['date_start', 'date_end', 'campaign', 'campaign_id', 'result_label'],
  targets: ['month'],
  summary: ['month', 'head'],
};
/** The columns of the list of changes: [{ key, label }], in the order of the section's fields. */
export function changeColumns(section, changes) {
  const found = new Map();
  for (const c of changes) {
    for (const [key, f] of Object.entries(c.fields)) {
      if (c.what === 'changed' || !QUIET[section]?.includes(key)) found.set(key, f.label);
    }
  }
  const order = FIELDS[section].map((f) => f.key);
  const at = (key) => (order.includes(key) ? order.indexOf(key) : order.length);
  return [...found].map(([key, label]) => ({ key, label })).sort((a, b) => at(a.key) - at(b.key));
}

/** What a row is called: the days and months already have their own column. */
export const changeName = (section, label) => (section === 'daily' || section === 'targets' ? '' : section === 'audience_note' ? 'Observation' : label ?? '');
