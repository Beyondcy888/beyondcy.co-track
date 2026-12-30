// Who has seen which race (update v11). Everybody gets an overtake acted out ONCE, the first time they
// look at the race after it happened; without an overtake the page opens as usual. "Seen" is what this
// person really WATCHED: the page only remembers a new order once its overtake has been on the screen,
// so leaving too early, or never scrolling down to the race, doesn't use it up. Tested in seen.test.js.
import { compareOrder, seenOrder } from './lbText.js';

const same = (a, b) => Boolean(a && b) && a.length === b.length && a.every((id, i) => id === b[i]);

/**
 * What the race has to play for a new answer `d` of get_leaderboard().
 *   firstOpen  the page was just opened (or a new month began); otherwise a refresh of the open page
 *   shown      the order on the screen now, or null
 *   watched    the last order this person has watched on this page, or null
 *   waiting    an overtake is on the page, but hasn't been watched yet
 *   still      reduced motion: one picture, nothing is acted out
 * → { mode, seen, order, climbed, watched, waiting, remember }: `mode` as in Race.jsx, `seen` = the order the
 *   overtake starts from, `remember` = tell the database now (an overtake is told after it was watched)
 */
export function nextRace({ d, firstOpen, shown = null, watched = null, waiting = false, still = false }) {
  const order = d.top.map((p) => p.profile_id);
  const stored = seenOrder(d);
  // the same runners as on the screen: only the numbers may have changed
  if (!firstOpen && same(shown, order)) {
    return { mode: still ? 'still' : 'update', seen: watched, order, climbed: false, watched, waiting, remember: !waiting && !same(stored, order) };
  }
  const seen = firstOpen ? stored : watched;
  const { climbed } = compareOrder(seen, order);
  const act = climbed && !still;
  return {
    mode: still ? 'still' : act ? 'change' : firstOpen ? 'entrance' : 'quiet',
    seen,
    order,
    climbed,
    watched: act ? seen : order,
    waiting: act,
    remember: !act && !same(stored, order),
  };
}

/**
 * Remember the order this person has watched, for all their devices. A Supabase call is only SENT when
 * somebody waits for its answer; without the `.then` below nothing ever left the browser (v8 to v10).
 */
export function rememberOrder(api, order) {
  return Promise.resolve(api.markLeaderboardSeen(order)).then(
    (r) => {
      if (r?.error) console.warn('[leaderboard] The order could not be remembered:', r.error.message);
    },
    (e) => console.warn('[leaderboard] The order could not be remembered:', e?.message),
  );
}
