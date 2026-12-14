// Leaderboard rules and words (update v8, file 05). Pure functions, tested in lbText.test.js.
// The page gets everything from get_leaderboard(): the top 3, the caller's own numbers and team
// totals. Nothing here ever asks for anybody else's numbers.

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
 * Compare the podium on screen (or remembered) with the new one.
 *   changed: the order differs at all
 *   climbed: somebody stands higher than before, or is new on the podium (= a takeover)
 * If the order merely got shorter it is a quiet update, not a takeover.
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

/** Two neighbours on the podium with the same number: the tie line shows. */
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

/** "Finishes Thu 31 Dec, 23:59 WIB. A new race starts on the 1st." from ends_at (00:00 WIB on the 1st). */
export function finishText(endsAt) {
  const last = new Date(Date.parse(endsAt) - 60000);
  const day = last.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Asia/Jakarta' }).replace(',', '');
  return `Finishes ${day}, 23:59 WIB. A new race starts on the 1st.`;
}

/** How far the month is (0 → 1), on the server's clock. */
export function monthElapsed(data, nowMs = Date.parse(data.server_now)) {
  const span = Date.parse(data.ends_at) - Date.parse(data.starts_at);
  if (!(span > 0)) return 0;
  return Math.min(1, Math.max(0, 1 - Math.max(0, Date.parse(data.ends_at) - nowMs) / span));
}

/** "Your month": the sentence under the big number, as parts ({ text } | { strong }). */
export function standingParts(me, top) {
  if (!me.pos) return { quiet: true, parts: [{ text: 'No uploads yet this month. Your first one puts you on the board.' }] };
  if (me.pos === 1) {
    const gap = top[1] ? top[0].uploaded - top[1].uploaded : null;
    const tail = gap === null ? '.' : gap === 0 ? ', level with 2nd. You got there first.' : `, ${gap} ahead of 2nd.`;
    return { parts: [{ text: 'You are ' }, { strong: 'leading' }, { text: ` the race${tail}` }] };
  }
  if (me.pos <= 3) {
    const need = Math.max(1, (top[me.pos - 2]?.uploaded ?? me.uploaded) - me.uploaded + 1);
    return { parts: [{ text: 'You are on the podium in ' }, { strong: ordinal(me.pos) }, { text: '. ' }, { strong: `${need} more` }, { text: ` to take ${ordinal(me.pos - 1)}.` }] };
  }
  return {
    parts: [{ text: 'You are ' }, { strong: ordinal(me.pos) }, { text: '. ' }, { strong: `${me.to_podium} more` }, { text: `${me.to_podium === 1 ? ' upload' : ' uploads'} would put you on the podium.` }],
  };
}

export const WEEKDAY_LETTERS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const WEEKDAY_PLURAL = ['Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays', 'Sundays'];
