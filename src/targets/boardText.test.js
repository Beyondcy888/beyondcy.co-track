import { describe, expect, it } from 'vitest';
import { busiestText, cardChips, cardSentence, dayNumbers, dayParts, daySpoken, rushWhy } from './boardText.js';

const day = (date, more) => ({ date, day: Number(date.slice(8)), uploaded: 0, open: 0, late: 0, ...more });
const seg = (more = {}) => ({ overdue: [], revision: [], notStarted: [], planned: [], review: [], uploaded: [], missing: 0, undated: 0, ...more });
const today = '2026-12-26';

describe('the words of the Targets page', () => {
  it('says what a day has', () => {
    expect(dayParts(day('2026-12-26', { uploaded: 4, open: 2 }))).toEqual({ when: 'Sat 26 Dec', uploaded: '4 uploaded', rest: ['2 to go'] });
    expect(dayParts(day('2026-12-09', { uploaded: 11, open: 3, late: 1 })).rest).toEqual(['1 late', '2 to go']);
    expect(daySpoken(day('2026-12-26', { uploaded: 4, open: 2 }))).toBe('26 December: 4 uploaded, 2 to go');
    expect(daySpoken(day('2026-12-01', {}))).toBe('1 December: 0 uploaded');
  });
  it('names the busiest day', () => {
    expect(busiestText([day('2026-12-08', { uploaded: 2 }), day('2026-12-09', { uploaded: 11 }), day('2026-12-10', { uploaded: 11 })])).toBe('Busiest day: Wed 9 Dec, 11');
    expect(busiestText([day('2026-12-08')])).toBeNull();
  });
  it('keeps the day numbers apart, today always there', () => {
    expect(dayNumbers(31, 26, 34, false)).toEqual([1, 5, 10, 15, 20, 25, 26, 31]);
    expect(dayNumbers(31, 26, 9, false)).toEqual([1, 5, 10, 15, 20, 26, 31]);
    expect(dayNumbers(31, 30, 9, true)).toEqual([1, 10, 20, 30]);
    expect(dayNumbers(31, 10, 9, true)).toEqual([1, 10, 20, 31]);
    expect(dayNumbers(30, null, 9, true)).toEqual([1, 10, 20, 30]);
  });
  it('writes a sentence per card', () => {
    const pace = (more) => ({ phase: 'current', reached: false, toGo: 6, daysLeft: 5, sentence: 'On pace, 6 to go in 5 days', ...more });
    expect(cardSentence({ target: null, pace: {}, seg: seg() })).toBe('No target this month.');
    expect(cardSentence({ target: 9, pace: pace(), seg: seg() })).toBe('On pace, 6 to go in 5 days.');
    expect(cardSentence({ target: 9, pace: pace({ toGo: 9 }), seg: seg({ overdue: [1, 2, 3] }) })).toBe('3 late, 9 to go in 5 days.');
    expect(cardSentence({ target: 9, pace: pace({ daysLeft: 0 }), seg: seg({ overdue: [1] }) })).toBe('1 late, 6 to go today.');
    expect(cardSentence({ target: 9, pace: pace({ reached: true }), seg: seg({ overdue: [1] }) })).toBe('Target reached. Well done!');
    expect(cardSentence({ target: 9, pace: { phase: 'past', reached: false, sentence: 'Ended 4 short of the target' }, seg: seg({ overdue: [1] }) })).toBe('Ended 4 short of the target.');
  });
  it('shows only the chips that are not 0', () => {
    expect(cardChips(seg({ overdue: [1, 2], review: [1], missing: 4 })).map((c) => c.text)).toEqual(['2 overdue', '1 to review', '4 not made yet']);
    expect(cardChips(seg())).toEqual([]);
  });
  it('says why to rush', () => {
    const item = (status, publish_date) => ({ status, publish_date });
    expect(rushWhy({ item: item('planned', '2026-12-20'), late: 6 }, today)).toBe('Late by 6 days');
    expect(rushWhy({ item: item('not_started', '2026-12-25'), late: 1 }, today)).toBe('Late by 1 day');
    expect(rushWhy({ item: item('revision', '2026-12-24'), late: 2 }, today)).toBe('In revision, late by 2 days');
    expect(rushWhy({ item: item('revision', '2026-12-28'), late: 0 }, today)).toBe('In revision, due in 2 days');
    expect(rushWhy({ item: item('planned', '2026-12-27'), late: 0 }, today)).toBe('Due tomorrow');
    expect(rushWhy({ item: item('planned', '2026-12-26'), late: 0 }, today)).toBe('Due today');
    expect(rushWhy({ item: item('revision', '2027-01-09'), late: 0 }, today)).toBe('In revision, due 9 Jan');
  });
});
