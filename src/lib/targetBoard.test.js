import { describe, expect, it } from 'vitest';
import { dayBlocks, dotsLeft, monthTotal, numberBlocks, rushList, segmentsOf, staffCards } from './targetBoard.js';

const today = '2026-12-26';
const month = '2026-12';
let id = 0;
const item = (publish_date, status, more = {}) => ({ id: `i${(id += 1)}`, publish_date, status, type: 'reels', pic_id: 'arum', brand_id: 'behomy', ...more });
const target = (profile_id, target_reels, target_feed, m = '2026-12-01') => ({ profile_id, brand_id: 'behomy', month: m, target_reels, target_feed });
const people = [{ id: 'arum', display_name: 'Arum', is_active: true }, { id: 'dika', display_name: 'Dika', is_active: true }, { id: 'zaki', display_name: 'Zaki', is_active: true }];

describe('dayBlocks', () => {
  const items = [item('2026-12-01', 'uploaded'), item('2026-12-01', 'uploaded', { type: 'feed' }), item('2026-12-01', 'planned'), item('2026-12-26', 'done'), item('2026-12-30', 'planned'), item('2026-11-30', 'uploaded'), item(null, 'planned')];
  const g = dayBlocks(items, month, today);
  it('has one column per day and counts uploads by publish date', () => {
    expect(g.days).toHaveLength(31);
    expect(g.days[0]).toMatchObject({ uploaded: 2, reels: 1, feed: 1, open: 1, late: 1, lit: 2, outlined: 1, when: 'past' });
    expect(g.days[25]).toMatchObject({ uploaded: 0, open: 1, late: 0, when: 'today' });
    expect(g.total).toBe(2);
  });
  it('is 6 to 14 blocks high', () => {
    expect(g.rows).toBe(6);
    const busy = dayBlocks(Array.from({ length: 20 }, () => item('2026-12-02', 'uploaded')), month, today);
    expect(busy.rows).toBe(14);
    expect(busy.days[1]).toMatchObject({ uploaded: 20, lit: 14, outlined: 0 });
  });
  it('rests on today, on the busiest day of a past month, on the 1st of a future month', () => {
    expect(g.rest).toBe(26);
    expect(dayBlocks([item('2026-11-09', 'uploaded')], '2026-11', today).rest).toBe(9);
    expect(dayBlocks([], '2027-01', today).rest).toBe(1);
  });
});

describe('segmentsOf and rushList', () => {
  const items = [item('2026-12-10', 'planned'), item('2026-12-05', 'revision'), item('2026-12-28', 'revision'), item('2026-12-27', 'not_started'), item('2026-12-31', 'planned'), item('2026-12-20', 'done'), item('2026-12-02', 'uploaded'), item(null, 'planned'), item('2026-11-02', 'planned')];
  const seg = segmentsOf(items, month, today, 12);
  it('puts every piece in exactly one group', () => {
    expect([seg.overdue, seg.revision, seg.notStarted, seg.planned, seg.review, seg.uploaded].map((l) => l.length)).toEqual([2, 1, 1, 1, 1, 1]);
    expect(seg.missing).toBe(12 - 7);
    expect(seg.undated).toBe(1);
  });
  it('adds up to the target', () => {
    expect(7 + seg.missing).toBe(12);
    expect(segmentsOf(items, month, today, 3).missing).toBe(0);
    expect(segmentsOf(items, month, today, null).missing).toBe(0);
  });
  it('lists the longest late first, then revisions, then what is due in 3 days', () => {
    expect(rushList(seg, today).map((r) => [r.reason, r.item.publish_date, r.late])).toEqual([['overdue', '2026-12-05', 21], ['overdue', '2026-12-10', 16], ['revision', '2026-12-28', 0], ['soon', '2026-12-27', 0]]);
  });
});

describe('staffCards and monthTotal', () => {
  const items = [item('2026-12-02', 'uploaded'), item('2026-12-03', 'uploaded'), item('2026-12-04', 'uploaded', { pic_id: 'dika' }), item('2026-12-05', 'planned', { pic_id: 'dika' }), item('2026-12-06', 'uploaded', { pic_id: null })];
  const targets = [target('arum', 2, 2), target('dika', 1, 0), target('dika', 5, 5, '2026-11-01')];
  const cards = staffCards({ items, people, targets, month, today });
  it('shows only people with a target or content, the most urgent first', () => {
    expect(cards.map((c) => [c.name, c.done, c.target, c.left, c.share, c.rush.length])).toEqual([['Dika', 1, 1, 0, 1, 1], ['Arum', 2, 4, 2, 0.5, 0]]);
  });
  it('totals the month over every tracker', () => {
    expect(monthTotal({ items, targets, month, today })).toMatchObject({ target: { reels: 3, feed: 2, total: 5 }, uploaded: { total: 3 }, left: 2, noPic: 1 });
    expect(monthTotal({ items: [], targets: [], month, today })).toMatchObject({ target: null, left: null, hasTargets: false });
  });
  it('dots', () => expect([0, 3, 40, null].map(dotsLeft)).toEqual([0, 3, 8, 0]));
});

describe('numberBlocks', () => {
  it('draws digits and lights the share that is done', () => {
    const n = numberBlocks(120, 0.65);
    expect(n.width).toBe(17);
    expect(n.blocks.filter((b) => b.on).length).toBe(Math.floor(n.blocks.length * 0.65));
    expect(numberBlocks(120, 0).blocks.some((b) => b.on)).toBe(false);
    expect(numberBlocks(120, 0.001).blocks.filter((b) => b.on)).toHaveLength(1);
    expect(numberBlocks(120, 3).blocks.every((b) => b.on)).toBe(true);
    expect(numberBlocks(1, 1).blocks.every((b) => b.x < 5 && b.y < 7)).toBe(true);
  });
});
