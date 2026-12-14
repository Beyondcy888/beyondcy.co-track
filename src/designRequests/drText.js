// Words and small rules for the Design Request section (update v8, file 03). Pure functions,
// tested in drText.test.js. Everything a request holds was typed by somebody outside the team:
// these helpers only ever return plain strings, and the components render them as text.
import { addDays, dayDiff, formatDate, weekdayIndex, WEEKDAYS_SHORT } from '../lib/time.js';

/** The public form's address (the page is hidden, so admins hand it out). */
export const FORM_URL = 'https://beyondcy.co/design-request';

/** The 12 ids of the form, in English (the form itself is Indonesian). */
export const DR_TYPE_LABELS = {
  feed_instagram: 'Instagram feed',
  story: 'Story',
  poster: 'Poster',
  banner: 'Banner',
  x_banner: 'X-banner',
  brosur: 'Brochure / flyer',
  kartu_nama: 'Business card',
  menu: 'Menu',
  logo: 'Logo',
  packaging: 'Packaging',
  presentasi: 'Presentation',
  lainnya: 'Other',
};

export const DR_STATUSES = ['new', 'in_progress', 'done', 'rejected'];
export const DR_STATUS_LABELS = { new: 'New', in_progress: 'In progress', done: 'Done', rejected: 'Rejected' };

/** Status tabs, in this order; "Open" (New + In progress) is the default. */
export const DR_TABS = [
  { key: 'open', label: 'Open', match: (r) => r.status === 'new' || r.status === 'in_progress' },
  { key: 'new', label: 'New', match: (r) => r.status === 'new' },
  { key: 'in_progress', label: 'In progress', match: (r) => r.status === 'in_progress' },
  { key: 'done', label: 'Done', match: (r) => r.status === 'done' },
  { key: 'rejected', label: 'Rejected', match: (r) => r.status === 'rejected' },
  { key: 'all', label: 'All', match: () => true },
];

export const NOTES_MAX = 2000;
export const NOTES_COUNTER_FROM = 1800;
export const REASON_MIN = 3;
export const REASON_MAX = 300;

/** "Poster", or for "lainnya" the requester's own words. */
export function typeLabel(r) {
  if (r?.design_type === 'lainnya') return String(r.design_type_other ?? '').trim() || 'Other';
  return DR_TYPE_LABELS[r?.design_type] ?? 'Design';
}

/** 29.7 · 42 · 0.8 (numeric(8,2) may arrive as a number or a string) */
export function sizeNumber(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '?';
  return String(Math.round(n * 100) / 100);
}

/** "29.7 × 42 cm", or "2 × 1.5 × 0.8 m" when there is a height. */
export function sizeText(r) {
  const parts = [r.size_length, r.size_width];
  if (r.size_height != null && r.size_height !== '') parts.push(r.size_height);
  return `${parts.map(sizeNumber).join(' × ')} ${r.size_unit === 'm' ? 'm' : 'cm'}`;
}

export const hasHeight = (r) => r.size_height != null && r.size_height !== '';

/**
 * The card's urgency pill, from the deadline and today's date in Jakarta:
 * Done / Rejected by status; otherwise Overdue (before today), Urgent (0–3 days), Soon (4–7), Normal.
 */
export function urgencyOf(r, today) {
  if (r.status === 'done') return { key: 'done', label: 'Done' };
  if (r.status === 'rejected') return { key: 'rejected', label: 'Rejected' };
  const days = dayDiff(r.deadline, today);
  if (days < 0) return { key: 'overdue', label: 'Overdue', days };
  if (days <= 3) return { key: 'urgent', label: 'Urgent', days };
  if (days <= 7) return { key: 'soon', label: 'Soon', days };
  return { key: 'normal', label: 'Normal', days };
}

/** "Sat, 19 Dec 2026 · in 8 days" / "· today" / "· 3 days overdue" (overdue only while still open). */
export function deadlineText(r, today) {
  const day = `${WEEKDAYS_SHORT[weekdayIndex(r.deadline)]}, ${formatDate(r.deadline)}`;
  const days = dayDiff(r.deadline, today);
  const open = r.status === 'new' || r.status === 'in_progress';
  if (days === 0) return `${day} · today`;
  if (days > 0) return `${day} · in ${days} ${days === 1 ? 'day' : 'days'}`;
  if (!open) return day;
  const late = -days;
  return `${day} · ${late} ${late === 1 ? 'day' : 'days'} overdue`;
}

/** "11 Dec 2026, 14:32 WIB" for a timestamp. */
export function stampWIB(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return '';
  const part = (opts) => new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jakarta', ...opts }).format(d);
  return `${part({ day: 'numeric', month: 'short', year: 'numeric' })}, ${part({ hour: '2-digit', minute: '2-digit', hour12: false })} WIB`;
}

/** The first letter of the typed name, for the circle (these are not accounts: never a photo). */
export function initialOf(name) {
  const ch = Array.from(String(name ?? '').trim())[0];
  return ch ? ch.toLocaleUpperCase() : '?';
}

/**
 * A reference link as the site name + the rest of the address, or null when it is not an
 * ordinary https:// address (then it is shown as text, never as a link). Nothing is fetched.
 */
export function linkParts(value) {
  const raw = String(value ?? '');
  let url;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' || !url.hostname || url.username || url.password) return null;
  const host = url.hostname.replace(/^www\./, '');
  const rest = `${url.pathname === '/' ? '' : url.pathname}${url.search}${url.hash}`;
  return { href: url.href, host, rest };
}

/** Matches the search box: code, title, name, division (case is ignored). */
export function matchesQuery(r, query) {
  const q = String(query ?? '').trim().toLocaleLowerCase();
  if (!q) return true;
  return [r.code, r.title, r.requester_name, r.division].some((v) => String(v ?? '').toLocaleLowerCase().includes(q));
}

/** Deadline soonest first (then the code), or newest first. */
export function sortRequests(list, sort) {
  const copy = [...list];
  if (sort === 'newest') return copy.sort((a, b) => (a.created_at < b.created_at ? 1 : a.created_at > b.created_at ? -1 : 0));
  return copy.sort((a, b) => (a.deadline < b.deadline ? -1 : a.deadline > b.deadline ? 1 : String(a.code).localeCompare(String(b.code))));
}

/**
 * "Create project from this request": what the project form starts with (03 §5).
 * The deadline is the request's, or today when that has already passed.
 */
export function projectPrefill(r, today) {
  const lines = [
    `Design request ${r.code} from ${r.requester_name} (${r.division}).`,
    `Type: ${typeLabel(r)}`,
    `Size: ${sizeText(r)}${hasHeight(r) ? '' : ' (flat)'}`,
    '',
    r.detail,
  ];
  const links = Array.isArray(r.reference_links) ? r.reference_links : [];
  if (links.length) lines.push('', 'References:', ...links);
  return {
    name: String(r.title ?? '').slice(0, 200),
    description: lines.join('\n'),
    dueDate: r.deadline && r.deadline >= today ? r.deadline : today,
  };
}

/** The badge: "99+" above 99. */
export const badgeText = (n) => (n > 99 ? '99+' : String(n));

/** The date the form would accept as the earliest deadline (H+2), for wording only. */
export const earliestDeadline = (today) => addDays(today, 2);
