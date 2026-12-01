// The mock's computeItem() must behave like content_items_before_write() in
// 07_update_v4.sql (brand access and PIC per brand since 12_update_v7.sql): every local check
// of the review flow runs against it.
import { describe, expect, it } from 'vitest';
import { blankItem, computeItem, createStore, sendNudge } from './store.js';

const store = createStore();
const admin = store.people.find((p) => p.id === 'u-admin');
const dika = store.people.find((p) => p.id === 'u-dika');

const FILLED = {
  content: 'Deep Clean Ep. 2',
  type: 'reels',
  brief: 'b',
  caption: 'c',
  notes: 'n',
  publish_date: '2026-11-20',
  reference: 'https://pin.it/x',
};

/** A fresh Beefix item as Dika, then any number of updates [actor, patch]. Returns the last result. */
function run(steps, base = FILLED) {
  let { row, error } = computeItem(store, { ...blankItem(), id: 'item-1', role_id: 'beefix', brand_id: 'beefix', ...base }, null, dika);
  if (error) return { error };
  for (const [actor, patch] of steps) {
    const r = computeItem(store, { ...row, ...patch }, row, actor);
    if (r.error) return { error: r.error, row };
    row = r.row;
  }
  return { row };
}

describe('mock status trigger (mirrors 07_update_v4.sql)', () => {
  it('Not started → Planned → Done (links) → Uploaded (Admin approves)', () => {
    expect(run([], { content: 'x' }).row.status).toBe('not_started');
    expect(run([]).row.status).toBe('planned');
    const done = run([[dika, { links: ['https://drive.google.com/x'], self_posted: false }]]).row;
    expect(done).toMatchObject({ status: 'done', review_state: 'done', self_posted: false, instagram_url: 'https://drive.google.com/x' });
    const up = run([[dika, { links: ['https://drive.google.com/x'] }], [admin, { review_state: 'approved' }]]).row;
    expect(up).toMatchObject({ status: 'uploaded', review_state: 'approved', reviewed_by_name: 'Admin Beyondcy' });
    expect(up.uploaded_at).toBeTruthy();
  });

  it('"I posted this myself" makes it Uploaded straight away', () => {
    const r = run([[dika, { links: ['https://www.instagram.com/p/1/'], self_posted: true }]]).row;
    expect(r).toMatchObject({ status: 'uploaded', review_state: 'done', self_posted: true });
  });

  it('revision: Admin only, from Done only, note required; staff send it back with Mark as Done', () => {
    const links = [dika, { links: ['https://drive.google.com/x'] }];
    expect(run([links, [dika, { review_state: 'revision', revision_note: 'x' }]]).error).toBe('Only Admin can ask for a revision.');
    expect(run([links, [admin, { review_state: 'revision' }]]).error).toBe('Write what needs to change before asking for a revision.');
    expect(run([links, [admin, { review_state: 'approved' }], [admin, { review_state: 'revision', revision_note: 'x' }]]).error).toBe(
      'A revision can only be requested for Done content.',
    );
    const rev = run([links, [admin, { review_state: 'revision', revision_note: '  Cut the first 3 seconds ' }]]).row;
    expect(rev).toMatchObject({ status: 'revision', revision_note: 'Cut the first 3 seconds', revision_requested_by_name: 'Admin Beyondcy' });
    // staff can't change Admin's note (silently kept), but can mark it Done
    const kept = run([links, [admin, { review_state: 'revision', revision_note: 'Fix it' }], [dika, { revision_note: 'nope', caption: 'new' }]]).row;
    expect(kept).toMatchObject({ status: 'revision', revision_note: 'Fix it', caption: 'new' });
    const back = run([links, [admin, { review_state: 'revision', revision_note: 'Fix it' }], [dika, { review_state: 'done' }]]).row;
    expect(back).toMatchObject({ status: 'done', review_state: 'done' });
  });

  it('only Admin marks Uploaded or moves it back to Done', () => {
    const links = [dika, { links: ['https://drive.google.com/x'] }];
    expect(run([links, [dika, { review_state: 'approved' }]]).error).toBe('Only Admin can mark content as Uploaded.');
    const approved = [admin, { review_state: 'approved' }];
    expect(run([links, approved, [dika, { review_state: 'done' }]]).error).toBe('Only Admin can move Uploaded content back to Done.');
    expect(run([links, approved, [admin, { review_state: 'done' }]]).row.status).toBe('done');
  });

  it('links: up to 5, http(s) only, blanks and duplicates removed, locked until every field is filled', () => {
    const six = Array.from({ length: 6 }, (_, i) => `https://a.com/${i}`);
    expect(run([[dika, { links: six }]]).error).toBe('You can add up to 5 links.');
    expect(run([[dika, { links: ['ftp://a.com'] }]]).error).toBe('Each link must be a web address starting with http:// or https://');
    expect(run([[dika, { links: [' https://a.com ', '', 'https://a.com', 'https://b.com'] }]]).row.links).toEqual(['https://a.com', 'https://b.com']);
    expect(run([[dika, { links: ['https://a.com'] }]], { ...FILLED, notes: null }).error).toBe('Fill in every field before adding links. Missing: notes');
    expect(run([[dika, { links: ['https://a.com'] }], [dika, { caption: '' }]]).error).toBe(
      'This content already has links, so every field must stay filled. Missing: caption',
    );
    const cleared = run([[dika, { links: ['https://a.com'], self_posted: true }], [dika, { links: [] }]]).row;
    expect(cleared).toMatchObject({ status: 'planned', review_state: null, self_posted: false, instagram_url: null });
  });

  it('Notes: a picture alone counts as filled; up to 3, in the item’s own folder', () => {
    const pic = (n) => `beefix/item-1/${n}.png`;
    expect(run([[dika, { notes: null, note_images: [pic(1)] }]]).row.status).toBe('planned');
    expect(run([[dika, { note_images: [pic(1), pic(2), pic(3), pic(4)] }]]).error).toBe('A Notes cell can hold up to 3 pictures.');
    expect(run([[dika, { note_images: ['beefix/other-item/1.png'] }]]).error).toBe("Note pictures must be stored in this content's folder.");
  });

  it('maintenance: a locked tracker refuses every change', () => {
    const { row } = run([]);
    expect(computeItem(store, { ...row, caption: 'x' }, row, dika, { locked: true }).error).toBe("You don't have access to this brand.");
  });

  it('v7: access and PIC per brand', () => {
    const ilyas = store.people.find((p) => p.id === 'u-ilyas');
    const zaki = store.people.find((p) => p.id === 'u-zaki');
    const item = (roleId, brandId, extra = {}) => ({ ...blankItem(), id: `v7-${brandId}`, role_id: roleId, brand_id: brandId, ...FILLED, ...extra });
    // Ilyas has only Corvel inside Behomy
    expect(computeItem(store, item('behomy', 'hoteru'), null, ilyas).error).toBe("You don't have access to this brand.");
    expect(computeItem(store, item('behomy', 'corvel'), null, ilyas).row.pic_id).toBe('u-ilyas');
    // Dika has Beefix + Homy8: both work, Behomy doesn't
    expect(computeItem(store, item('homy8', 'homy8', { content_pillars: ['Design'] }), null, dika).row.pic_id).toBe('u-dika');
    expect(computeItem(store, item('behomy', 'behomy'), null, dika).error).toBe("You don't have access to this brand.");
    // Admin: Beefix has one staff member (picked automatically), Homy8 has two (Admin must choose)
    expect(computeItem(store, item('beefix', 'beefix'), null, admin).row.pic_id).toBe('u-dika');
    expect(computeItem(store, item('homy8', 'homy8', { content_pillars: ['Design'] }), null, admin).error).toBe('Choose the PIC for this content.');
    expect(computeItem(store, item('homy8', 'homy8', { content_pillars: ['Design'], pic_id: 'u-zaki' }), null, admin).row.pic_id).toBe('u-zaki');
    // the PIC must handle the brand; moving content to a brand its PIC doesn't handle is refused
    expect(computeItem(store, item('homy8', 'homy8', { content_pillars: ['Design'], pic_id: 'u-arum' }), null, admin).error).toBe(
      'The PIC must be an active staff member who handles this brand.',
    );
    const corvel = computeItem(store, item('behomy', 'corvel', { pic_id: 'u-ilyas' }), null, admin).row;
    expect(computeItem(store, { ...corvel, brand_id: 'hoteru' }, corvel, admin).error).toBe('The PIC must be an active staff member who handles this brand.');
    expect(computeItem(store, { ...corvel, brand_id: 'hoteru', pic_id: 'u-anne' }, corvel, admin).row.pic_id).toBe('u-anne');
    // the new trackers: Zaki is the only one on ARKI (picked for Admin) and is PIC of their own Everue content
    expect(computeItem(store, item('arki', 'arki'), null, admin).row.pic_id).toBe('u-zaki');
    expect(computeItem(store, item('everue', 'everue'), null, zaki).row.pic_id).toBe('u-zaki');
    // a brand nobody handles: Admin can't create content there until someone gets it in People
    const empty = { ...store, brandMembers: store.brandMembers.filter((m) => m.brand_id !== 'athero') };
    expect(computeItem(empty, item('athero', 'athero'), null, admin).error).toBe('Choose the PIC for this content.');
  });

  it('v6: counts the revision rounds and stamps a resubmission; the app can set neither', () => {
    const links = [dika, { links: ['https://a.com'] }];
    const ask = [admin, { review_state: 'revision', revision_note: 'Fix the intro' }];
    const again = [dika, { review_state: 'done' }];
    expect(run([links]).row).toMatchObject({ revision_count: 0, last_resubmitted_at: null });
    expect(run([links, ask]).row).toMatchObject({ status: 'revision', revision_count: 1, last_resubmitted_at: null });
    const back = run([links, ask, again]).row;
    expect(back).toMatchObject({ status: 'done', revision_count: 1 });
    expect(back.last_resubmitted_at).toBeTruthy();
    expect(run([links, ask, again, ask]).row.revision_count).toBe(2);
    // sending the columns changes nothing
    expect(run([links, [dika, { revision_count: 9, last_resubmitted_at: '2026-01-01T00:00:00Z' }]]).row).toMatchObject({ revision_count: 0, last_resubmitted_at: null });
  });
});

describe('mock send_nudge (mirrors 11_update_v6.sql)', () => {
  const fresh = createStore();
  const yoan = fresh.people.find((p) => p.id === 'u-admin');
  const staff = fresh.people.find((p) => p.id === 'u-dika');
  const now = Date.now();
  const pick = (test) => fresh.items.find((i) => test(i) && !fresh.nudges.some((n) => n.item_id === i.id));
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date(now));
  const overdue = pick((i) => i.pic_id && i.publish_date && i.publish_date < today && i.status === 'planned');
  const inRevision = pick((i) => i.pic_id && i.status === 'revision');
  const uploaded = pick((i) => i.status === 'uploaded');
  const noPic = pick((i) => !i.pic_id);

  it('admins only; overdue content or content in Revision; the PIC is the recipient', () => {
    expect(sendNudge(fresh, overdue.id, null, staff, { now }).error).toBe('Only admins can send a nudge.');
    expect(sendNudge(fresh, uploaded.id, null, yoan, { now }).error).toBe('Only overdue content or content in Revision can be nudged.');
    expect(sendNudge(fresh, noPic.id, null, yoan, { now }).error).toBe('This content has no PIC to nudge.');
    const sent = sendNudge(fresh, overdue.id, '  Please post this today!  ', yoan, { now }).row;
    expect(sent).toMatchObject({ recipient_id: overdue.pic_id, sender_name: 'Admin Beyondcy', reason: 'overdue', note: 'Please post this today!', seen_at: null });
    expect(sent.overdue_days).toBeGreaterThan(0);
    expect(sendNudge(fresh, inRevision.id, null, yoan, { now }).row.reason).toBe('revision');
    expect(fresh.activity.at(-1)).toMatchObject({ action: 'nudge_sent', category: 'nudge', item_id: inRevision.id });
  });

  it('once per hour per item; the note is at most 500 characters', () => {
    expect(sendNudge(fresh, overdue.id, null, yoan, { now: now + 59 * 60000 }).error).toMatch(/^This content was nudged less than an hour ago\. You can nudge again at \d{2}:\d{2} WIB\.$/);
    expect(sendNudge(fresh, overdue.id, 'x'.repeat(501), yoan, { now: now + 61 * 60000 }).error).toBe('Keep the note under 500 characters.');
    expect(sendNudge(fresh, overdue.id, 'x'.repeat(500), yoan, { now: now + 61 * 60000 }).row).toBeTruthy();
  });
});
