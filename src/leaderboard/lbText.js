// Leaderboard rules and words (update v8, file 05; rebuilt in update v9). Pure functions, tested in
// lbText.test.js. The page gets everything from get_leaderboard() and get_activity_calendar(): the
// top 3, the caller's own numbers and team totals. Nothing here ever asks for anybody else's numbers.

/** 1st · 2nd · 3rd · 4th · 11th · 21st */
export function ordinal(n) {
  const v = n % 100;
  if (v >= 11 && v <= 13) return `${n}th`;
  return `${n}${['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
}

/** "1 upload" · "3 uploads" */
export const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** 'December' / 'December 2026' from '2026-12-01' */
export function monthName(iso, withYear = false) {
  return new Date(`${String(iso).slice(0, 10)}T00:00:00Z`).toLocaleDateString('en-GB', withYear ? { month: 'long', year: 'numeric', timeZone: 'UTC' } : { month: 'long', timeZone: 'UTC' });
}

/** What the person watched last time, if it was this month's race. */
export function seenOrder(data) {
  return data?.seen && data.seen.month === data.month && Array.isArray(data.seen.order) ? data.seen.order : null;
}

/**
 * Compare the top 3 on screen (or remembered) with the new one.
 *   changed: the order differs at all
 *   climbed: somebody stands higher than before, or is new in the top 3 (= a change to act out)
 * If the order merely got shorter it is a quiet update.
 */
export function compareOrder(seen, order) {
  if (!seen) return { changed: false, climbed: false };
  const changed = seen.length !== order.length || seen.some((id, i) => id !== order[i]);
  const climbed =
    changed &&
    seen.length > 0 &&
    order.some((id, i) => {
      const was = seen.indexOf(id);
      return was === -1 || was > i;
    });
  return { changed, climbed };
}

/**
 * The most important change, in words: "Dita took 1st place from Raka", "You took 2nd place from Sari",
 * "Bayu jumped onto the podium in 3rd place". Null when nobody moved up.
 */
export function headline(seen, top, meId) {
  for (let i = 0; i < top.length; i += 1) {
    const p = top[i];
    const was = seen.indexOf(p.profile_id);
    if (was !== -1 && was <= i) continue;
    const who = p.profile_id === meId ? 'You' : p.display_name;
    const place = `${ordinal(i + 1)} place`;
    const loser = top.find((x) => x.profile_id === seen[i]);
    const from = loser ? ` from ${loser.profile_id === meId ? 'you' : loser.display_name}` : '';
    return { id: p.profile_id, text: was === -1 ? `${who} jumped onto the podium in ${place}` : `${who} took ${place}${from}` };
  }
  return null;
}

/** Two neighbours in the top 3 with the same number: the tie line shows. */
export const hasTie = (top) => top.some((p, i) => i > 0 && p.uploaded === top[i - 1].uploaded);

/** "66%" · "8.4%" (one decimal under 10%) */
export function percentText(fraction) {
  const pct = Math.max(0, fraction) * 100;
  return `${pct >= 10 ? Math.round(pct) : pct.toFixed(1)}%`;
}

/** The four pairs of the clock for `left` milliseconds. */
export function clockDigits(left) {
  const s = Math.floor(Math.max(0, left) / 1000);
  return { days: Math.floor(s / 86400), hours: Math.floor((s % 86400) / 3600), minutes: Math.floor((s % 3600) / 60), seconds: s % 60 };
}

/** "Finishes Thu 31 Dec, 23:59 WIB" from ends_at (00:00 WIB on the 1st). */
export function finishText(endsAt) {
  const last = new Date(Date.parse(endsAt) - 60000);
  const day = last.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Asia/Jakarta' }).replace(',', '');
  return `Finishes ${day}, 23:59 WIB`;
}

/** How far the month is (0 → 1), on the server's clock. */
export function monthElapsed(data, nowMs = Date.parse(data.server_now)) {
  const span = Date.parse(data.ends_at) - Date.parse(data.starts_at);
  if (!(span > 0)) return 0;
  return Math.min(1, Math.max(0, 1 - Math.max(0, Date.parse(data.ends_at) - nowMs) / span));
}

/**
 * "Your month": the one place line (update v9, 04 §5). { strong, rest } where `strong` is the
 * place ("5th") and `rest` what follows the dot; a person without uploads only has `rest`.
 */
export function placeLine(me) {
  if (!me || me.pos == null) return { strong: null, rest: 'No uploads yet' };
  if (me.pos === 1) {
    if (me.lead == null) return { strong: '1st', rest: null };
    return { strong: '1st', rest: me.lead > 0 ? `${me.lead} ahead` : 'level with 2nd' };
  }
  return { strong: ordinal(me.pos), rest: me.to_next == null ? null : `${me.to_next} to pass ${ordinal(me.pos - 1)}` };
}

/** "▲ 6" / "▼ 3" against the same point of last month; null when level (the chip is hidden). */
export function deltaChip(now, then) {
  const d = (now ?? 0) - (then ?? 0);
  if (!d) return null;
  return { up: d > 0, text: `${d > 0 ? '▲' : '▼'} ${Math.abs(d)}` };
}

/** A whole percentage, capped at 100; null when there is nothing to divide by. */
export function sharePct(part, whole) {
  if (!(whole > 0)) return null;
  return Math.min(100, Math.max(0, Math.round((part / whole) * 100)));
}

/**
 * The tug of war's knot (04 §2): how far from the centre, as a share of the rope's half-length.
 * Positive = toward the Reels side. Never more than 38%, so it never reaches a team.
 */
export function knotShift(reels, feed) {
  const sum = reels + feed;
  if (!(sum > 0)) return 0;
  return ((reels - feed) / sum) * 0.38;
}

/**
 * This month against last month, up to the same day of each (the owner's request, 21 Dec 2026):
 * "last month on this day the team had X uploads; this month it has Y". `then` is what the team had
 * at this same point of last month (team.last_month_by_now), `final` what last month ended with.
 * One short verdict, nothing more.
 */
export function paceCompare(data) {
  const day = Number(String(data.today).slice(8, 10));
  const [y, m] = String(data.last_month.month).split('-').map(Number);
  const thenDay = Math.min(day, new Date(Date.UTC(y, m, 0)).getUTCDate()); // the 31st against a 30-day month: its last day
  const now = data.team.uploaded ?? 0;
  const then = data.team.last_month_by_now ?? 0;
  const lastMonth = monthName(data.last_month.month);
  const d = now - then;
  return {
    day,
    thenDay,
    now,
    then,
    final: data.team.last_month ?? 0,
    thisMonth: monthName(data.month),
    lastMonth,
    tone: d > 0 ? 'ahead' : d < 0 ? 'behind' : 'level',
    verdict: d > 0 ? `${d} more than ${lastMonth} at this point` : d < 0 ? `${-d} fewer than ${lastMonth} at this point` : `Level with ${lastMonth} at this point`,
    short: d > 0 ? `${d} ahead of ${lastMonth}` : d < 0 ? `${-d} behind ${lastMonth}` : `Level with ${lastMonth}`, // for the small staff card
  };
}

export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const WEEKDAYS_LONG = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

// ------------------------------------------------------------------ the activity calendar (file 05)
const DAY_MS = 86400000;
const utc = (iso) => Date.parse(`${iso}T00:00:00Z`);
const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
/** 0 = Monday … 6 = Sunday */
const mondayIndex = (isoDate) => (new Date(utc(isoDate)).getUTCDay() + 6) % 7;

/**
 * The grid from `from` to `to`: columns are weeks (Monday on top), the first column is the week
 * that contains `from`. Cells outside the range are null (a gap, not a square).
 * → { weeks: [[iso | null × 7]], months: [{ col, label }] } (a month's name sits above the
 * column where its 1st falls).
 */
export function calendarGrid(from, to) {
  const start = utc(from) - mondayIndex(from) * DAY_MS;
  const end = utc(to);
  const first = utc(from);
  const weeks = [];
  const months = [];
  for (let col = 0, t = start; t <= end; col += 1) {
    const week = [];
    for (let row = 0; row < 7; row += 1, t += DAY_MS) {
      const inside = t >= first && t <= end;
      const day = inside ? iso(t) : null;
      week.push(day);
      if (day && day.endsWith('-01')) months.push({ col, label: new Date(t).toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' }) });
    }
    weeks.push(week);
  }
  return { weeks, months };
}

/** "Tue 15 Dec 2026" */
export function dayText(isoDate) {
  return new Date(utc(isoDate)).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).replace(',', '');
}

/** "9 Dec" */
export function shortDay(isoDate) {
  return new Date(utc(isoDate)).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
}

/** A square's tooltip: "Tue 15 Dec 2026 · 4 steps" / "… · no steps"; nothing for a future day. */
export function dayTooltip(isoDate, steps, today) {
  if (isoDate > today) return null;
  return `${dayText(isoDate)} · ${steps ? plural(steps, 'step') : 'no steps'}`;
}

/** The legend's ranges from `bounds` (the smallest n for level 1…4): "1–2 steps", "3–4 steps", "8+ steps". */
export function levelRange(bounds, level) {
  if (level === 0) return 'No steps';
  const lo = bounds?.[level - 1];
  const hi = bounds?.[level];
  if (lo == null) return '';
  if (hi == null) return `${lo}+ steps`;
  return hi - 1 > lo ? `${lo}–${hi - 1} steps` : plural(lo, 'step');
}
