// Content Control and Nudge (update v6, file 01): the rules, as pure functions.
//   Overdue             publish date before today (WIB) and status Not started, Planned or Revision
//   Waiting for review  status Done
//   In revision         status Revision (with an "Overdue" tag when it is also late)
//   Nudge               the PIC of overdue content or content in Revision, once per hour per item
// The database decides (send_nudge); these only mirror it so buttons and counts are right.
import { dayDiff, dateOfTimestampWIB, todayWIB, TZ } from './time.js';

export const TABS = ['overdue', 'review', 'revision'];
export const TAB_LABELS = { overdue: 'Overdue', review: 'Waiting for review', revision: 'In revision' };
export const NUDGE_WAIT_MS = 60 * 60 * 1000;
export const NUDGE_NOTE_MAX = 500;

const LATE_STATUSES = ['not_started', 'planned', 'revision'];

/** How many whole days late (0 when it has no date or isn't late). */
export function overdueDays(item, today) {
  if (!item?.publish_date || item.publish_date >= today) return 0;
  return dayDiff(today, item.publish_date);
}

export function isOverdue(item, today) {
  return overdueDays(item, today) > 0 && LATE_STATUSES.includes(item.status);
}

export const isWaitingReview = (item) => item?.status === 'done';
export const isInRevision = (item) => item?.status === 'revision';

/** Does the item belong on the Content Control page at all? */
export function needsAttention(item, today) {
  return isWaitingReview(item) || isInRevision(item) || isOverdue(item, today);
}

export function inTab(item, tab, today) {
  if (tab === 'overdue') return isOverdue(item, today);
  if (tab === 'review') return isWaitingReview(item);
  if (tab === 'revision') return isInRevision(item);
  return false;
}

/** The sidebar badge: unique items that are overdue or waiting for review. */
export function attentionCount(items, today) {
  let n = 0;
  for (const item of items) if (isWaitingReview(item) || isOverdue(item, today)) n += 1;
  return n;
}

/**
 * Why the item can be nudged, as the database decides it: 'revision' (status Revision),
 * 'overdue' (late and Not started / Planned), or null (it can't be).
 */
export function nudgeReason(item, today) {
  if (!item) return null;
  if (item.status === 'revision') return 'revision';
  if (overdueDays(item, today) > 0 && (item.status === 'not_started' || item.status === 'planned')) return 'overdue';
  return null;
}

/**
 * Where the content is on its way to Uploaded, for the card's progress bar:
 * Not started (1 of 4) → Planned (2) → Done or Revision (3: it has links) → Uploaded (4).
 */
const STAGE = { not_started: 1, planned: 2, revision: 3, done: 3, uploaded: 4 };
export const STAGES = 4;
export function stageOf(item) {
  return STAGE[item?.status] ?? 1;
}

const days = (n) => `${n} ${n === 1 ? 'day' : 'days'}`;

/** "Overdue by 3 days" */
export function overdueText(n) {
  return `Overdue by ${days(n)}`;
}

/** What the nudge is about, for the popup, the push text and the history: reason + days late. */
export function nudgeStateText(reason, lateDays) {
  if (reason === 'revision') return lateDays > 0 ? `Waiting for your revision · overdue by ${days(lateDays)}` : 'Waiting for your revision';
  return overdueText(lateDays);
}

/** The same, said about someone else (history, Activity Logs): "overdue by 3 days", "in revision". */
export function nudgeAboutText(reason, lateDays) {
  if (reason === 'revision') return lateDays > 0 ? `in revision, overdue by ${days(lateDays)}` : 'in revision';
  return `overdue by ${days(lateDays)}`;
}

/** "Waiting 2 days" (Done items: since the last resubmission, else since the last edit). */
export function waitingSince(item) {
  return item?.last_resubmitted_at ?? item?.updated_at ?? null;
}

export function waitingText(ts, nowMs = Date.now()) {
  if (!ts) return 'Waiting for review';
  const ms = Math.max(0, nowMs - new Date(ts).getTime());
  const hours = Math.floor(ms / 3600000);
  if (hours < 1) return 'Waiting less than an hour';
  if (hours < 24) return `Waiting ${hours} ${hours === 1 ? 'hour' : 'hours'}`;
  return `Waiting ${days(Math.floor(hours / 24))}`;
}

/** A Done item that came back after a revision: the "Revised · round N" badge. */
export function revisedRound(item) {
  if (item?.status !== 'done' || !item.last_resubmitted_at) return null;
  return Math.max(1, Number(item.revision_count) || 1);
}

/** When the item may be nudged again (ms), or null when it may be nudged now. */
export function nudgeAgainAt(lastNudge, nowMs = Date.now()) {
  if (!lastNudge?.created_at) return null;
  const at = new Date(lastNudge.created_at).getTime() + NUDGE_WAIT_MS;
  return at > nowMs ? at : null;
}

const clock = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false });
const dayMonth = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, day: 'numeric', month: 'short' });

/** '19:21' in WIB. */
export function clockWIB(ts) {
  return clock.format(new Date(ts));
}

/** '10:42' today, '24 Nov, 10:42' on another day (WIB). */
export function seenText(ts, nowMs = Date.now()) {
  const sameDay = dateOfTimestampWIB(ts) === todayWIB(nowMs);
  return sameDay ? clockWIB(ts) : `${dayMonth.format(new Date(ts))}, ${clockWIB(ts)}`;
}

/** "You can nudge again at 19:21 WIB." → '19:21' (the database's own message), else null. */
export function nudgeAgainFromMessage(message) {
  const m = /nudge again at (\d{1,2}:\d{2})/i.exec(String(message ?? ''));
  return m ? m[1] : null;
}

/** Newest nudge per item from a list in any order → Map(item_id → nudge). */
export function latestNudges(rows, into = new Map()) {
  const out = new Map(into);
  for (const row of rows ?? []) {
    const have = out.get(row.item_id);
    if (!have || have.id === row.id || new Date(row.created_at) >= new Date(have.created_at)) out.set(row.item_id, row);
  }
  return out;
}

/** ?brands=a,b → ['a', 'b'] (only brands that exist); the reverse for links. */
export function parseBrands(value, known) {
  if (!value) return [];
  const ids = String(value)
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return [...new Set(ids)].filter((id) => !known || known.has(id));
}

/** The link the "N waiting for review" line opens: the Waiting for review tab, for these brands. */
export function reviewHref(brandIds = null) {
  const params = new URLSearchParams({ tab: 'review' });
  if (brandIds?.length) params.set('brands', brandIds.join(','));
  return `/admin/content-control?${params.toString().replace(/%2C/g, ',')}`;
}

/** Sorting inside a tab: the most urgent first. */
export function sortForTab(items, tab) {
  const time = (v) => (v ? new Date(v).getTime() : Infinity);
  const list = [...items];
  if (tab === 'overdue') return list.sort((a, b) => (a.publish_date === b.publish_date ? time(a.created_at) - time(b.created_at) : a.publish_date < b.publish_date ? -1 : 1));
  if (tab === 'review') return list.sort((a, b) => time(waitingSince(a)) - time(waitingSince(b))); // oldest first
  return list.sort((a, b) => time(a.revision_requested_at) - time(b.revision_requested_at));
}
