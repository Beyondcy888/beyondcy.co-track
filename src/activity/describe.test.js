// Activity Logs wording (update v4, files 05 and 10 §5): the spec's own example sentences.
import { describe, expect, it } from 'vitest';
import { describeLogEntry, kindOf, minutesText, whoOf } from './describe.js';

const ctx = {
  brandName: (id) => ({ behomy: 'Behomy', beefix: 'Beefix', homy8: 'Homy8' })[id] ?? id,
  personName: (id) => ({ 'u-arum': 'Arum', 'u-dika': 'Dika' })[id],
  roleName: (id) => ({ beefix: 'Beefix', homy8: 'Homy8' })[id] ?? id,
  deletedItems: new Set(['gone']),
};
const sentence = (d) => d.parts.map((p) => p.text ?? p.strong).join('');
const entry = (action, changes = {}, extra = {}) => ({ id: 1, action, changes, summary: 'Deep Clean Ep. 2', item_id: 'i1', role_id: 'beefix', source: 'app', actor_id: 'u-dika', actor_name: 'Dika', ...extra });

describe('Activity Logs wording', () => {
  it('content: "edited Caption on Deep Clean Ep. 2", review steps, comments', () => {
    expect(sentence(describeLogEntry(entry('item_updated', { caption: { old: 'a', new: 'b' } }), ctx))).toBe('edited Caption on Deep Clean Ep. 2');
    const rev = describeLogEntry(entry('item_updated', { review_state: { old: 'done', new: 'revision' }, revision_note: { old: null, new: 'Cut it' }, status: { old: 'done', new: 'revision' } }), ctx);
    expect(sentence(rev)).toBe('requested a revision on Deep Clean Ep. 2');
    expect(rev.quote).toBe('Cut it');
    expect(sentence(describeLogEntry(entry('item_updated', { review_state: { old: 'done', new: 'approved' } }), ctx))).toBe('marked Deep Clean Ep. 2 as Uploaded');
    expect(sentence(describeLogEntry(entry('item_updated', { links: { old: [], new: ['https://a.com'] }, self_posted: { old: false, new: true }, review_state: { old: null, new: 'done' }, status: { old: 'planned', new: 'uploaded' } }), ctx))).toBe(
      'added links to Deep Clean Ep. 2 and posted it themselves',
    );
    expect(sentence(describeLogEntry(entry('item_updated', { pic_id: { old: 'u-arum', new: 'u-dika' } }), ctx))).toBe('changed the PIC to Dika on Deep Clean Ep. 2');
    expect(sentence(describeLogEntry(entry('comment_added', { body: 'Siap' }), ctx))).toBe('commented on Deep Clean Ep. 2');
  });

  it('only titles of content that still exists open the drawer', () => {
    const open = describeLogEntry(entry('item_created'), ctx).parts.find((p) => p.strong);
    expect(open).toMatchObject({ itemId: 'i1', roleId: 'beefix' });
    const gone = describeLogEntry(entry('item_created', {}, { item_id: 'gone' }), ctx).parts.find((p) => p.strong);
    expect(gone.itemId).toBeUndefined();
    expect(describeLogEntry(entry('item_deleted', { deleted_row: { content: 'X', brand_id: 'beefix', status: 'planned' } }), ctx).details.find((d) => d.label === 'Brand').value).toBe('Beefix');
  });

  it('people and targets, in plain words', () => {
    const role = describeLogEntry(entry('person_updated', { role_id: { old: 'beefix', new: 'homy8' }, profile_id: 'u-dika' }, { summary: 'Dika', actor_name: 'Admin Beyondcy' }), ctx);
    expect(sentence(role)).toBe("changed Dika's role from Beefix to Homy8");
    // v7: set_person_access() logs the brands
    const brands = describeLogEntry(entry('person_updated', { profile_id: 'u-dika', brands: { old: ['beefix'], new: ['beefix', 'homy8'] } }, { summary: 'Dika', item_id: null }), ctx);
    expect(sentence(brands)).toBe("changed Dika's brands from Beefix to Beefix, Homy8");
    expect(brands.details.find((d) => d.label === 'Brands')).toMatchObject({ old: 'Beefix', new: 'Beefix, Homy8' });
    const removed = describeLogEntry(entry('person_updated', { profile_id: 'u-dika', brands: { old: ['beefix'], new: [] } }, { summary: 'Dika', item_id: null }), ctx);
    expect(sentence(removed)).toBe("changed Dika's brands from Beefix to no brands");
    const target = describeLogEntry(
      entry('target_set', { brand_id: 'behomy', profile_id: 'u-arum', reels: { old: null, new: 7 }, feed: { old: null, new: 12 }, note: { old: null, new: null } }, { summary: 'November 2026', item_id: null }),
      ctx,
    );
    expect(sentence(target)).toBe("set Arum's Behomy target to 7 Reels + 12 Feed (Nov 2026)");
  });

  it('maintenance (10 §5), with the timer as its own actor', () => {
    expect(sentence(describeLogEntry(entry('maintenance_started', { site: 'tracker', minutes: 60 }), ctx))).toBe('turned on Tracker maintenance for 1 hour');
    expect(sentence(describeLogEntry(entry('maintenance_extended', { site: 'tracker', added_minutes: 30 }), ctx))).toBe('added 30 min to Tracker maintenance');
    expect(sentence(describeLogEntry(entry('maintenance_ended', { site: 'tracker', reason: 'ended early' }), ctx))).toBe('ended Tracker maintenance early');
    const timer = entry('maintenance_ended', { site: 'tracker', reason: 'timer finished' }, { source: 'supabase', actor_id: null, actor_name: 'Maintenance timer' });
    expect(sentence(describeLogEntry(timer, ctx))).toBe('Tracker maintenance ended: timer finished');
    expect(whoOf(timer)).toEqual({ kind: 'timer' });
    expect(minutesText(180)).toBe('3 hours');
  });

  it('nudges (update v6): who was nudged, about what, how late, and the note', () => {
    const overdue = describeLogEntry(
      entry('nudge_sent', { brand_id: 'beefix', recipient_id: 'u-dika', recipient_name: 'Dika', reason: 'overdue', overdue_days: 3, note: 'Please post this today!' }, { actor_name: 'Yoan', summary: 'Deep Clean Ep. 2', category: 'nudge' }),
      ctx,
    );
    expect(sentence(overdue)).toBe('nudged Dika about Deep Clean Ep. 2 · overdue by 3 days');
    expect(overdue.quote).toBe('Please post this today!');
    const revision = describeLogEntry(entry('nudge_sent', { recipient_name: 'Dika', reason: 'revision', overdue_days: 0, note: null }, { summary: 'Deep Clean Ep. 2' }), ctx);
    expect(sentence(revision)).toBe('nudged Dika about Deep Clean Ep. 2 · in revision');
    expect(revision.quote).toBe(null);
    expect(kindOf('nudge_sent')).toBe('created');
  });

  it('marks direct edits in Supabase', () => {
    expect(whoOf(entry('item_updated', {}, { source: 'supabase', actor_id: null, actor_name: null }))).toEqual({ kind: 'supabase' });
    expect(whoOf(entry('item_updated'))).toMatchObject({ kind: 'person', name: 'Dika' });
    expect([kindOf('item_created'), kindOf('target_set'), kindOf('item_updated'), kindOf('project_deleted'), kindOf('target_removed')]).toEqual(['created', 'created', 'edited', 'deleted', 'deleted']);
  });
});

// update v8 (file 03 §8): design requests in the Activity Logs
describe('Design request wording', () => {
  const dr = (action, changes = {}, extra = {}) => entry(action, { code: 'DR-0042', ...changes }, { summary: 'Poster promo', item_id: null, role_id: 'design_requests', actor_id: 'u-arum', actor_name: 'Arum', ...extra });

  it('a submission: the actor is the form, the typed name only inside the sentence', () => {
    const d = describeLogEntry(dr('design_request_submitted', { requester_name: 'Rani', division: 'Marketing' }, { source: 'form', actor_id: null, actor_name: 'Design request form' }), ctx);
    expect(d.who).toEqual({ kind: 'form' });
    expect(sentence(d)).toBe('new design request DR-0042 "Poster promo" from Rani (Marketing)');
    expect(kindOf('design_request_submitted')).toBe('created');
  });

  it('status changes, with the reason and "via its project"', () => {
    expect(sentence(describeLogEntry(dr('design_request_status_changed', { status: { old: 'new', new: 'in_progress' } }), ctx))).toBe('moved DR-0042 from New to In progress');
    expect(sentence(describeLogEntry(dr('design_request_status_changed', { status: { old: 'new', new: 'rejected' }, reason: 'Not our job' }), ctx))).toBe(
      'moved DR-0042 from New to Rejected · reason: Not our job',
    );
    expect(sentence(describeLogEntry(dr('design_request_status_changed', { status: { old: 'in_progress', new: 'done' }, via_project: 'p1' }), ctx))).toBe('moved DR-0042 from In progress to Done via its project');
  });

  it('notes, project, delete and the form switch', () => {
    expect(sentence(describeLogEntry(dr('design_request_note_updated', { note: { old: null, new: '<b>bold</b>' } }), ctx))).toBe('updated the notes on DR-0042');
    expect(describeLogEntry(dr('design_request_note_updated', { note: { old: null, new: '<b>bold</b>' } }), ctx).details[0].new).toBe('<b>bold</b>');
    expect(sentence(describeLogEntry(dr('design_request_project_created', { project_name: 'Poster promo' }), ctx))).toBe('created the project "Poster promo" from DR-0042');
    const del = describeLogEntry(dr('design_request_deleted', { deleted_row: { title: 'Poster promo', requester_name: 'Rani', division: 'Marketing', status: 'new' } }), ctx);
    expect(sentence(del)).toBe('deleted DR-0042 "Poster promo"');
    expect(del.deleted).toBe(true);
    expect(kindOf('design_request_deleted')).toBe('deleted');
    expect(sentence(describeLogEntry(dr('design_request_form_closed'), ctx))).toBe('closed the design request form');
    expect(sentence(describeLogEntry(dr('design_request_form_opened'), ctx))).toBe('opened the design request form');
  });
});

// update v10 (file 01 §9): the Backoffice in the Activity Logs
describe('Backoffice wording', () => {
  const bo = (action, changes, extra = {}) => entry(action, changes, { summary: 'Beefix', item_id: null, role_id: 'backoffice', actor_name: 'Yoan', category: 'backoffice', ...extra });
  const upload = { account: 'beefix', section: 'posts', platform: 'instagram', source: 'file', file: 'posts.csv', new: 14, changed: 3, same: 20, removed: 0, upload_id: 'x' };

  it('an upload and typed numbers', () => {
    const d = describeLogEntry(bo('backoffice_published', upload), ctx);
    expect(d.who).toMatchObject({ kind: 'person', name: 'Yoan' });
    expect(sentence(d)).toBe('updated Beefix · Posts · Instagram: 14 new, 3 changed');
    expect(d.parts[1]).toEqual({ strong: 'Beefix · Posts · Instagram' });
    expect(d.details[0]).toMatchObject({ label: 'File', value: 'posts.csv' });
    const typed = describeLogEntry(bo('backoffice_published', { ...upload, section: 'summary', platform: '', source: 'manual', file: null, new: 1, changed: 0, removed: 2 }), ctx);
    expect(sentence(typed)).toBe('typed numbers for Beefix · Executive summary: 1 new, 2 removed');
    expect(typed.details).toEqual([]);
    expect(sentence(describeLogEntry(bo('backoffice_published', { ...upload, section: 'ads', platform: 'meta' }), ctx))).toBe('updated Beefix · Campaigns · Meta: 14 new, 3 changed');
  });

  it('an undo', () => {
    const d = describeLogEntry(bo('backoffice_undone', { account: 'beefix', section: 'posts', platform: 'instagram', file: 'posts.csv', uploaded_at: '2026-12-22T07:05:00Z', uploaded_by: 'Anne' }), ctx);
    expect(sentence(d)).toBe('took back an upload of Beefix · Posts · Instagram');
    expect(d.details[1].value).toBe('22 Dec, 14:05 WIB by Anne');
  });

  it('who sees what', () => {
    const rule = (changes) => describeLogEntry(bo('backoffice_access_changed', changes, { summary: 'beefix.co' }), ctx);
    expect(sentence(rule({ old: null, new: { all: false, accounts: ['beefix'] } }))).toBe('changed who sees what: beefix.co → Beefix');
    expect(sentence(rule({ old: null, new: { all: true, accounts: [] } }))).toBe('changed who sees what: beefix.co → every account');
    const removed = rule({ old: { all: false, accounts: ['behomy', 'homy8'] }, new: null });
    expect(sentence(removed)).toBe('removed the rule beefix.co');
    expect(removed.details[0]).toMatchObject({ old: 'Behomy, Homy8', new: '—' });
  });
});
