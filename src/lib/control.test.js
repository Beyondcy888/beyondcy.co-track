import { describe, expect, it } from 'vitest';
import {
  attentionCount,
  inTab,
  isOverdue,
  latestNudges,
  nudgeAboutText,
  nudgeAgainAt,
  nudgeAgainFromMessage,
  nudgeReason,
  nudgeStateText,
  overdueDays,
  overdueText,
  parseBrands,
  revisedRound,
  reviewHref,
  seenText,
  sortForTab,
  stageOf,
  waitingText,
} from './control.js';

const today = '2026-11-25';
const item = (over = {}) => ({ id: 'i', status: 'planned', publish_date: '2026-11-22', ...over });

describe('Content Control rules (update v6, file 01)', () => {
  it('overdue: dated before today and Not started, Planned or Revision', () => {
    expect(overdueDays(item(), today)).toBe(3);
    expect(isOverdue(item(), today)).toBe(true);
    expect(isOverdue(item({ status: 'not_started' }), today)).toBe(true);
    expect(isOverdue(item({ status: 'revision' }), today)).toBe(true);
    expect(isOverdue(item({ status: 'done' }), today)).toBe(false);
    expect(isOverdue(item({ status: 'uploaded' }), today)).toBe(false);
    expect(isOverdue(item({ publish_date: today }), today)).toBe(false); // due today is not late yet
    expect(isOverdue(item({ publish_date: null }), today)).toBe(false);
  });

  it('tabs: an overdue item in Revision shows in both Overdue and In revision', () => {
    const late = item({ status: 'revision' });
    expect(inTab(late, 'overdue', today)).toBe(true);
    expect(inTab(late, 'revision', today)).toBe(true);
    expect(inTab(late, 'review', today)).toBe(false);
    expect(inTab(item({ status: 'done' }), 'review', today)).toBe(true);
  });

  it('the badge counts unique items that are overdue or waiting for review', () => {
    const items = [
      item({ id: 'a' }), // overdue
      item({ id: 'b', status: 'done' }), // waiting
      item({ id: 'c', status: 'revision' }), // overdue AND in revision: once
      item({ id: 'd', status: 'revision', publish_date: '2026-11-30' }), // in revision, not late: not counted
      item({ id: 'e', status: 'uploaded' }),
    ];
    expect(attentionCount(items, today)).toBe(3);
  });

  it('nudge: overdue (Not started / Planned) or any Revision, as the database decides', () => {
    expect(nudgeReason(item(), today)).toBe('overdue');
    expect(nudgeReason(item({ status: 'revision', publish_date: '2026-12-01' }), today)).toBe('revision');
    expect(nudgeReason(item({ status: 'revision' }), today)).toBe('revision');
    expect(nudgeReason(item({ status: 'done' }), today)).toBe(null);
    expect(nudgeReason(item({ publish_date: '2026-11-26' }), today)).toBe(null);
  });

  it('says how late in plain words', () => {
    expect(overdueText(1)).toBe('Overdue by 1 day');
    expect(nudgeStateText('overdue', 3)).toBe('Overdue by 3 days');
    expect(nudgeStateText('revision', 0)).toBe('Waiting for your revision');
    expect(nudgeStateText('revision', 5)).toBe('Waiting for your revision · overdue by 5 days');
    expect(nudgeAboutText('overdue', 3)).toBe('overdue by 3 days');
    expect(nudgeAboutText('revision', 0)).toBe('in revision');
  });

  it('waiting time for Done items', () => {
    const now = Date.parse('2026-11-25T10:00:00+07:00');
    expect(waitingText('2026-11-25T09:40:00+07:00', now)).toBe('Waiting less than an hour');
    expect(waitingText('2026-11-25T05:00:00+07:00', now)).toBe('Waiting 5 hours');
    expect(waitingText('2026-11-23T09:00:00+07:00', now)).toBe('Waiting 2 days');
  });

  it('"Revised · round N" only for Done items that were resubmitted', () => {
    expect(revisedRound({ status: 'done', last_resubmitted_at: '2026-11-24T03:00:00Z', revision_count: 2 })).toBe(2);
    expect(revisedRound({ status: 'done', last_resubmitted_at: null, revision_count: 0 })).toBe(null);
    expect(revisedRound({ status: 'revision', last_resubmitted_at: '2026-11-24T03:00:00Z', revision_count: 2 })).toBe(null);
  });

  it('once per hour per item', () => {
    const now = Date.parse('2026-11-25T19:00:00+07:00');
    const last = { created_at: '2026-11-25T18:21:00+07:00' };
    expect(nudgeAgainAt(last, now)).toBe(Date.parse('2026-11-25T19:21:00+07:00'));
    expect(nudgeAgainAt(last, Date.parse('2026-11-25T19:21:00+07:00'))).toBe(null);
    expect(nudgeAgainAt(null, now)).toBe(null);
    expect(nudgeAgainFromMessage('This content was nudged less than an hour ago. You can nudge again at 19:21 WIB.')).toBe('19:21');
    expect(nudgeAgainFromMessage('Only admins can send a nudge.')).toBe(null);
  });

  it('"Seen 10:42" today, with the date on another day', () => {
    const now = Date.parse('2026-11-25T12:00:00+07:00');
    expect(seenText('2026-11-25T10:42:00+07:00', now)).toBe('10:42');
    expect(seenText('2026-11-24T10:42:00+07:00', now)).toBe('24 Nov, 10:42');
  });

  it('keeps the newest nudge per item', () => {
    const rows = [
      { id: 1, item_id: 'a', created_at: '2026-11-25T01:00:00Z' },
      { id: 2, item_id: 'a', created_at: '2026-11-25T03:00:00Z' },
      { id: 3, item_id: 'b', created_at: '2026-11-25T02:00:00Z' },
    ];
    const map = latestNudges(rows);
    expect(map.get('a').id).toBe(2);
    expect(map.get('b').id).toBe(3);
    // an update of the same nudge ("Seen") replaces it
    expect(latestNudges([{ id: 2, item_id: 'a', created_at: '2026-11-25T03:00:00Z', seen_at: 'x' }], map).get('a').seen_at).toBe('x');
    // an older one never replaces a newer one
    expect(latestNudges([{ id: 1, item_id: 'a', created_at: '2026-11-25T01:00:00Z' }], map).get('a').id).toBe(2);
  });

  it('brand filter in the link', () => {
    const known = new Set(['beefix', 'lahap', 'kedai_makmoer_88']);
    expect(parseBrands('lahap,kedai_makmoer_88', known)).toEqual(['lahap', 'kedai_makmoer_88']);
    expect(parseBrands('lahap, nope ,lahap', known)).toEqual(['lahap']);
    expect(parseBrands(null, known)).toEqual([]);
    expect(reviewHref()).toBe('/admin/content-control?tab=review');
    expect(reviewHref(['beefix'])).toBe('/admin/content-control?tab=review&brands=beefix');
    expect(reviewHref(['lahap', 'kedai_makmoer_88'])).toBe('/admin/content-control?tab=review&brands=lahap,kedai_makmoer_88');
  });

  it('the progress bar: where the content is on its way to Uploaded', () => {
    expect(['not_started', 'planned', 'revision', 'done', 'uploaded'].map((status) => stageOf({ status }))).toEqual([1, 2, 3, 3, 4]);
    expect(stageOf({})).toBe(1);
  });

  it('sorts each tab with the most urgent first', () => {
    const a = { id: 'a', publish_date: '2026-11-20', created_at: '2026-11-01T00:00:00Z' };
    const b = { id: 'b', publish_date: '2026-11-10', created_at: '2026-11-02T00:00:00Z' };
    expect(sortForTab([a, b], 'overdue').map((x) => x.id)).toEqual(['b', 'a']);
    const c = { id: 'c', updated_at: '2026-11-24T00:00:00Z' };
    const d = { id: 'd', updated_at: '2026-11-25T00:00:00Z', last_resubmitted_at: '2026-11-22T00:00:00Z' };
    expect(sortForTab([c, d], 'review').map((x) => x.id)).toEqual(['d', 'c']);
  });
});
