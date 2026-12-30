// An overtake is acted out once for everybody (update v11).
import { describe, expect, it } from 'vitest';
import { nextRace, rememberOrder } from './seen.js';

const MONTH = '2026-12-01';
const answer = (order, seen = null, seenMonth = MONTH) => ({ month: MONTH, top: order.map((id) => ({ profile_id: id })), seen: seen && { month: seenMonth, order: seen } });

describe('an overtake plays once for everybody', () => {
  it('no overtake since the last visit: the page opens as usual', () => {
    expect(nextRace({ d: answer(['a', 'b', 'c'], ['a', 'b', 'c']), firstOpen: true })).toMatchObject({ mode: 'entrance', waiting: false, remember: false });
  });

  it('the first visit of a month: nothing to compare with yet, the order is remembered', () => {
    expect(nextRace({ d: answer(['a', 'b']), firstOpen: true })).toMatchObject({ mode: 'entrance', remember: true, watched: ['a', 'b'] });
    expect(nextRace({ d: answer(['b', 'a'], ['a', 'b'], '2026-11-01'), firstOpen: true })).toMatchObject({ mode: 'entrance', remember: true });
  });

  it('an overtake since the last visit is acted out, and only remembered once it was watched', () => {
    const r = nextRace({ d: answer(['b', 'a', 'c'], ['a', 'b', 'c']), firstOpen: true });
    expect(r).toMatchObject({ mode: 'change', seen: ['a', 'b', 'c'], order: ['b', 'a', 'c'], waiting: true, remember: false });
    // the page was left before it played: the database still has the old order, so it plays next time
    expect(nextRace({ d: answer(['b', 'a', 'c'], ['a', 'b', 'c']), firstOpen: true }).mode).toBe('change');
    // watched: the next visit is normal
    expect(nextRace({ d: answer(['b', 'a', 'c'], ['b', 'a', 'c']), firstOpen: true }).mode).toBe('entrance');
  });

  it('a refresh while it waits to be seen neither uses it up nor starts it again', () => {
    const r = nextRace({ d: answer(['b', 'a'], ['a', 'b']), firstOpen: false, shown: ['b', 'a'], watched: ['a', 'b'], waiting: true });
    expect(r).toMatchObject({ mode: 'update', watched: ['a', 'b'], waiting: true, remember: false });
    // another overtake meanwhile: from what the person last watched to the newest order
    expect(nextRace({ d: answer(['c', 'b', 'a'], ['a', 'b']), firstOpen: false, shown: ['b', 'a'], watched: ['a', 'b'], waiting: true })).toMatchObject({ mode: 'change', seen: ['a', 'b'] });
    // and back to what the person knows: nothing to act out
    expect(nextRace({ d: answer(['a', 'b'], ['a', 'b']), firstOpen: false, shown: ['b', 'a'], watched: ['a', 'b'], waiting: true })).toMatchObject({ mode: 'quiet', waiting: false });
  });

  it('an overtake while the page is open plays too', () => {
    expect(nextRace({ d: answer(['b', 'a'], ['a', 'b']), firstOpen: false, shown: ['a', 'b'], watched: ['a', 'b'] })).toMatchObject({ mode: 'change', waiting: true });
    // somebody dropped out: quiet
    expect(nextRace({ d: answer(['a'], ['a', 'b']), firstOpen: false, shown: ['a', 'b'], watched: ['a', 'b'] })).toMatchObject({ mode: 'quiet', remember: true });
  });

  it('reduced motion: one picture, remembered at once', () => {
    expect(nextRace({ d: answer(['b', 'a'], ['a', 'b']), firstOpen: true, still: true })).toMatchObject({ mode: 'still', climbed: true, waiting: false, remember: true });
  });

  it('the order is really sent: a Supabase call starts only when somebody waits for it', async () => {
    const sent = [];
    const lazy = (order) => ({ then: (ok) => { sent.push(order); return Promise.resolve({ data: null, error: null }).then(ok); } });
    await rememberOrder({ markLeaderboardSeen: lazy }, ['a', 'b']);
    expect(sent).toEqual([['a', 'b']]);
  });
});
