// Leaderboard rules (update v8, file 05 §3.2 and §4).
import { describe, expect, it } from 'vitest';
import { clockDigits, compareOrder, finishText, hasTie, headline, monthElapsed, ordinal, percentText, seenOrder, standingParts } from './lbText.js';

const p = (id, name, uploaded) => ({ profile_id: id, display_name: name, uploaded, reels: 0, feed: uploaded });
const sentence = (s) => s.parts.map((x) => x.text ?? x.strong).join('');

describe('leaderboard', () => {
  it('ordinals', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 101].map(ordinal)).toEqual(['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '101st']);
  });

  it('a takeover only when somebody moved up or is new; a shorter list is quiet', () => {
    expect(compareOrder(['a', 'b', 'c'], ['b', 'a', 'c'])).toEqual({ changed: true, climbed: true });
    expect(compareOrder(['a', 'b', 'c'], ['a', 'b', 'd'])).toEqual({ changed: true, climbed: true });
    expect(compareOrder(['a', 'b', 'c'], ['a', 'b'])).toEqual({ changed: true, climbed: false });
    expect(compareOrder(['a', 'b'], ['a', 'b'])).toEqual({ changed: false, climbed: false });
    expect(compareOrder([], ['a'])).toEqual({ changed: true, climbed: false }); // nothing was on the podium: a normal opening
    expect(compareOrder(null, ['a'])).toEqual({ changed: false, climbed: false });
  });

  it('only this month counts as "seen"', () => {
    expect(seenOrder({ month: '2026-12-01', seen: { month: '2026-11-01', order: ['a'] } })).toBeNull();
    expect(seenOrder({ month: '2026-12-01', seen: { month: '2026-12-01', order: ['a'] } })).toEqual(['a']);
  });

  it('the takeover headline', () => {
    const top = [p('d', 'Dita', 9), p('r', 'Raka', 7), p('s', 'Sari', 6)];
    expect(headline(['r', 'd', 's'], top, 'me').text).toBe('Dita took 1st place from Raka');
    expect(headline(['d', 'r', 'me'], [p('d', 'Dita', 9), p('me', 'Bayu', 8), p('r', 'Raka', 7)], 'me').text).toBe('You took 2nd place from Raka');
    expect(headline(['d', 'r', 's'], [p('d', 'Dita', 9), p('me', 'Bayu', 8), p('r', 'Raka', 7)], 'me').text).toBe('You jumped onto the podium in 2nd place');
    expect(headline(['d', 'r', 's'], [p('d', 'Dita', 9), p('r', 'Raka', 7), p('b', 'Bayu', 7)], 'me').text).toBe('Bayu jumped onto the podium in 3rd place');
    expect(headline(['d', 'r', 's'], top, 'me')).toBeNull();
  });

  it('ties, percentages, the clock', () => {
    expect(hasTie([p('a', 'A', 3), p('b', 'B', 3)])).toBe(true);
    expect(hasTie([p('a', 'A', 4), p('b', 'B', 3)])).toBe(false);
    expect(percentText(0.66)).toBe('66%');
    expect(percentText(0.0081)).toBe('0.8%');
    expect(clockDigits(((2 * 24 + 3) * 3600 + 4 * 60 + 5) * 1000)).toEqual({ days: 2, hours: 3, minutes: 4, seconds: 5 });
    expect(finishText('2026-12-31T17:00:00+00:00')).toBe('Finishes Thu 31 Dec, 23:59 WIB. A new race starts on the 1st.');
    expect(monthElapsed({ starts_at: '2026-11-30T17:00:00Z', ends_at: '2026-12-31T17:00:00Z', server_now: '2026-12-16T05:00:00Z' })).toBeCloseTo(0.5, 2);
  });

  it('"Your month" sentences', () => {
    const top = [p('d', 'Dita', 9), p('r', 'Raka', 7), p('s', 'Sari', 6)];
    expect(sentence(standingParts({ pos: null, uploaded: 0 }, top))).toBe('No uploads yet this month. Your first one puts you on the board.');
    expect(sentence(standingParts({ pos: 1, uploaded: 9 }, top))).toBe('You are leading the race, 2 ahead of 2nd.');
    expect(sentence(standingParts({ pos: 1, uploaded: 3 }, [p('a', 'A', 3), p('b', 'B', 3)]))).toBe('You are leading the race, level with 2nd. You got there first.');
    expect(sentence(standingParts({ pos: 2, uploaded: 7 }, top))).toBe('You are on the podium in 2nd. 3 more to take 1st.');
    expect(sentence(standingParts({ pos: 5, uploaded: 4, to_podium: 3 }, top))).toBe('You are 5th. 3 more uploads would put you on the podium.');
    expect(sentence(standingParts({ pos: 4, uploaded: 5, to_podium: 1 }, top))).toBe('You are 4th. 1 more upload would put you on the podium.');
  });
});
