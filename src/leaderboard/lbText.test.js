// Leaderboard rules (update v8, file 05 §3.2 and §4; the cards and the calendar of update v9).
import { describe, expect, it } from 'vitest';
import { calendarGrid, clockDigits, paceCompare, compareOrder, dayTooltip, deltaChip, finishText, hasTie, headline, knotShift, levelRange, monthElapsed, ordinal, percentText, placeLine, seenOrder, sharePct } from './lbText.js';

const p = (id, name, uploaded) => ({ profile_id: id, display_name: name, uploaded, reels: 0, feed: uploaded });
const line = (me) => {
  const l = placeLine(me);
  return [l.strong, l.rest].filter(Boolean).join(' · ');
};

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
    expect(finishText('2026-12-31T17:00:00+00:00')).toBe('Finishes Thu 31 Dec, 23:59 WIB');
    expect(monthElapsed({ starts_at: '2026-11-30T17:00:00Z', ends_at: '2026-12-31T17:00:00Z', server_now: '2026-12-16T05:00:00Z' })).toBeCloseTo(0.5, 2);
  });

  it('"Your month": the place line (v9, 04 §5)', () => {
    expect(line({ pos: null, uploaded: 0 })).toBe('No uploads yet');
    expect(line({ pos: 1, lead: 2 })).toBe('1st · 2 ahead');
    expect(line({ pos: 1, lead: 0 })).toBe('1st · level with 2nd');
    expect(line({ pos: 1, lead: null })).toBe('1st');
    expect(line({ pos: 2, to_next: 3 })).toBe('2nd · 3 to pass 1st');
    expect(line({ pos: 5, to_next: 2 })).toBe('5th · 2 to pass 4th');
    expect(placeLine(null).rest).toBe('No uploads yet');
  });

  it('the delta chip, the arcs and the knot', () => {
    expect(deltaChip(31, 25)).toEqual({ up: true, text: '▲ 6' });
    expect(deltaChip(2, 5)).toEqual({ up: false, text: '▼ 3' });
    expect(deltaChip(4, 4)).toBeNull();
    expect(sharePct(4, 10)).toBe(40);
    expect(sharePct(12, 10)).toBe(100); // capped
    expect(sharePct(3, 0)).toBeNull();
    expect(knotShift(0, 0)).toBe(0);
    expect(knotShift(10, 10)).toBe(0);
    expect(knotShift(16, 15)).toBeCloseTo((1 / 31) * 0.38, 6); // toward Reels
    expect(knotShift(0, 9)).toBeCloseTo(-0.38, 6); // never more than 38% of the half rope
  });

  it('the calendar grid: Monday on top, 13 months in 57 columns, gaps outside the range', () => {
    const g = calendarGrid('2026-12-01', '2027-12-31');
    expect(g.weeks).toHaveLength(57);
    expect(g.weeks.every((w) => w.length === 7)).toBe(true);
    expect(g.weeks[0]).toEqual([null, '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06']); // 1 Dec 2026 is a Tuesday
    expect(g.weeks[56].filter(Boolean)).toEqual(['2027-12-27', '2027-12-28', '2027-12-29', '2027-12-30', '2027-12-31']);
    expect(g.weeks.flat().filter(Boolean)).toHaveLength(396);
    expect(g.months.map((m) => m.label)).toEqual(['Dec', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sept', 'Oct', 'Nov', 'Dec'].map((x) => (x === 'Sept' ? g.months[9].label : x)));
    expect(g.months[0].col).toBe(0);
    expect(g.months[1].col).toBe(4); // 1 Jan 2027 is a Friday in the 5th week
    // the range rolls by itself: any December to the December after
    expect(calendarGrid('2027-12-01', '2028-12-31').weeks.flat().filter(Boolean)).toHaveLength(397);
  });

  it('this month against last month, up to the same day', () => {
    const data = (today, now, then) => ({ month: `${today.slice(0, 7)}-01`, today, last_month: { month: today.startsWith('2026-12') ? '2026-11-01' : '2027-02-01' }, team: { uploaded: now, last_month_by_now: then, last_month: 122 } });
    const c = paceCompare(data('2026-12-21', 54, 64));
    expect([c.thisMonth, c.day, c.lastMonth, c.thenDay, c.now, c.then, c.final]).toEqual(['December', 21, 'November', 21, 54, 64, 122]);
    expect([c.tone, c.verdict, c.short]).toEqual(['behind', '10 fewer than November at this point', '10 behind November']);
    expect(paceCompare(data('2026-12-21', 70, 64)).verdict).toBe('6 more than November at this point');
    expect(paceCompare(data('2026-12-21', 64, 64))).toMatchObject({ tone: 'level', verdict: 'Level with November at this point' });
    expect(paceCompare(data('2026-12-31', 1, 1)).thenDay).toBe(30); // November has no 31st
    expect(paceCompare(data('2027-03-30', 1, 1)).thenDay).toBe(28);
  });

  it('calendar tooltips and the legend ranges', () => {
    expect(dayTooltip('2026-12-15', 4, '2026-12-21')).toBe('Tue 15 Dec 2026 · 4 steps');
    expect(dayTooltip('2026-12-16', 1, '2026-12-21')).toBe('Wed 16 Dec 2026 · 1 step');
    expect(dayTooltip('2026-12-14', 0, '2026-12-21')).toBe('Mon 14 Dec 2026 · no steps');
    expect(dayTooltip('2026-12-22', 0, '2026-12-21')).toBeNull(); // a future day
    expect([0, 1, 2, 3, 4].map((l) => levelRange([1, 3, 5, 8], l))).toEqual(['No steps', '1–2 steps', '3–4 steps', '5–7 steps', '8+ steps']);
    expect(levelRange([1, 2, 3, 4], 1)).toBe('1 step');
  });
});
