// Update v10: the Backoffice's own logic around the file reader (sentences, keys, files → rows, access rules).
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { agoText, changeColumns, changeName, countAds, countsText, dashboardPath, dayText, dayAndTime, publishLabel, showValue, sortWarnings, statusText, undoSentence, updatedText, withFileLines } from './boText.js';
import { errorsByLine, isChanged, makeLines, newLine, readCell, rowsToSave, showCell, typedCell, withCell } from './editRows.js';
import { columnExamples, fileCode, looksLikeText, mergeQuestions, prepareUpload } from './prepare.js';
import { postCode, rowKey } from './rowKey.js';
import { accountNames, coveredBy, previewRemove, previewRule, readRule, whatTheySee } from './rules.js';
import { columnsOf, templateLines } from './template.js';
import { FIELDS } from './boFields.js';
import { HOW_TO, SECTIONS } from '../sections.js';

const today = '2026-12-26';
const month = '2026-12-01';
const file = (name) => ({ name, bytes: new Uint8Array(readFileSync(new URL(`./__fixtures__/${name}`, import.meta.url))), choices: {} });
const text = (name, body, choices = {}) => ({ name, bytes: new TextEncoder().encode(body), choices });

describe('sentences', () => {
  it('says how much of the month is there', () => {
    expect(statusText('daily', 25, '2026-12', today)).toBe('Dec: 25 of 26 days');
    expect(statusText('daily', 30, '2026-11', today)).toBe('Nov: 30 of 30 days');
    expect(statusText('posts', 14, '2026-12', today)).toBe('Dec: 14 posts');
    expect(statusText('posts', 1, '2025-12', today)).toBe('Dec 2025: 1 post');
    expect(statusText('ads', 150, '2026-12', today, { campaigns: 6, days: 25 })).toBe('Dec: 6 campaigns, 25 days');
    expect(statusText('audience_age', 7, '2026-12', today)).toBe('Dec: 7 lines');
    expect(statusText('summary', 0, '2026-12', today)).toBe('Dec: nothing yet');
  });

  it('counts campaigns and the days they cover inside the month', () => {
    const rows = [
      { campaign: 'A', date_start: '2026-11-29', date_end: '2026-12-02' },
      { campaign: 'a', date_start: '2026-12-03', date_end: '2026-12-03' },
      { campaign: 'B', campaign_id: '77', date_start: '2026-12-02', date_end: '2026-12-03' },
      { campaign: 'B renamed', campaign_id: '77', date_start: '2026-12-31', date_end: '2027-01-04' },
    ];
    expect(countAds(rows, '2026-12')).toEqual({ campaigns: 2, days: 4 });
  });

  it('says when something was updated, in WIB', () => {
    expect(dayAndTime('2026-12-22T07:05:00Z', today)).toBe('Tue 22 Dec, 14:05');
    expect(updatedText({ at: '2026-12-22T07:05:00Z', by: 'Yoan', source: 'file', file: 'beefix_views.csv' }, today)).toBe('Updated Tue 22 Dec, 14:05 by Yoan · beefix_views.csv');
    expect(updatedText({ at: '2025-12-22T18:30:00Z', by: 'Yoan', source: 'manual', file: null }, today)).toBe('Updated Tue 23 Dec 2025, 01:30 by Yoan · typed by hand');
    const now = Date.parse('2026-12-26T03:00:00Z');
    expect(agoText('2026-12-26T01:00:00Z', now)).toEqual({ text: 'Updated today', tone: 'ok' });
    expect(agoText('2026-12-23T01:00:00Z', now)).toEqual({ text: 'Updated 3 days ago', tone: 'ok' });
    expect(agoText('2026-12-18T01:00:00Z', now).tone).toBe('ok');
    expect(agoText('2026-12-14T01:00:00Z', now)).toEqual({ text: 'Updated 12 days ago', tone: 'late' });
    expect(agoText(null, now)).toEqual({ text: 'No data yet', tone: 'none' });
  });

  it('the publish button and Undo say exactly what happens', () => {
    expect(publishLabel({ new: 14, changed: 3 })).toBe('Publish 14 new and 3 changed');
    expect(publishLabel({ new: 1250, changed: 3, removed: 2 })).toBe('Publish 1.250 new, 3 changed and 2 removed');
    expect(publishLabel({ removed: 2 })).toBe('Remove 2 rows');
    expect(publishLabel({ same: 40 })).toBe(null);
    expect(countsText({ new: 14, changed: 3 })).toBe('14 new, 3 changed');
    expect(undoSentence({ section: 'posts', new: 14, changed: 3 })).toBe('The numbers go back to what they were before it: 14 posts disappear, 3 go back to their old numbers.');
    expect(undoSentence({ section: 'daily', changed: 1, removed: 1 })).toBe('The numbers go back to what they were before it: 1 day goes back to its old numbers, 1 comes back.');
    expect(undoSentence({ section: 'summary' })).toBe('The numbers go back to what they were before it.');
  });

  it('shows values the way people read them', () => {
    expect(showValue('views', 1250)).toBe('1.250');
    expect(showValue('percent', 8.4)).toBe('8,4%');
    expect(showValue('result_type', 'followers')).toBe('New followers');
    expect(showValue('month', '2026-12-01')).toBe('December 2026');
    expect(showValue('published_on', '2026-12-03')).toBe('3 Dec 2026');
    expect(showValue('reach', null)).toBe('–');
    expect(showValue('views', 0)).toBe('0');
    expect(dayText('ads', '2026-12-01', '2026-12-07')).toBe('1 – 7 Dec 2026');
    expect(dayText('ads', '2026-11-29', '2026-12-02')).toBe('29 Nov – 2 Dec 2026');
    expect(dayText('summary', '2026-12-01', '2026-12-01')).toBe('December 2026');
  });

  it('puts warnings about another account first and names the lines of the file', () => {
    const odd = '3 of 9 posts that are also in the tracker have a different day there.';
    const other = "14 of these posts already belong to Behomy. Is this really Beefix's file?";
    expect(sortWarnings([odd, other])).toEqual([other, odd]);
    expect(withFileLines('The same post is already in row 2.', [5, 6, 9])).toBe('The same post is already in line 6.');
    expect(withFileLines('The same day is already in row 2.', [null, null])).toBe('The same day is already in row 2.');
  });

  it('opens the dashboard on the page and the month of what was published', () => {
    expect(dashboardPath('posts', 'beefix', { from: '2026-12-01', to: '2026-12-24', today })).toBe('content?account=beefix&p=this');
    expect(dashboardPath('summary', 'beefix', { from: '2026-11-01', to: '2026-11-01', today })).toBe('?account=beefix');
    expect(dashboardPath('ads', 'behomy_group', { from: '2026-09-04', to: '2026-10-08', today })).toBe('ads?account=behomy_group&from=2026-09-01&to=2026-10-31');
  });
});

describe('rows', () => {
  it('takes the code of a post from every kind of link', () => {
    expect(postCode('instagram', 'https://www.instagram.com/reel/DAbc_-123/?igsh=x')).toBe('DAbc_-123');
    expect(postCode('instagram', 'https://instagram.com/beefix.id/p/DAbc123/')).toBe('DAbc123');
    expect(postCode('instagram', 'https://www.instagram.com/stories/beefix.id/3412345678901/')).toBe('story-3412345678901');
    expect(postCode('instagram', 'https://www.tiktok.com/@beefix/video/7400000000000000001')).toBe(null);
    expect(postCode('tiktok', 'https://www.tiktok.com/@beefix.id/video/7400000000000000001?lang=en')).toBe('7400000000000000001');
    expect(postCode('tiktok', 'https://vt.tiktok.com/ZSabcdef1/')).toBe('ZSabcdef1');
    expect(postCode('instagram', 'https://evil.example/instagram.com/p/DAbc123/')).toBe(null);
  });

  it('knows when a row became another row', () => {
    expect(rowKey('ads', 'meta', { date_start: '2026-12-01', date_end: '2026-12-01', campaign: 'Leads | WA' })).toBe('2026-12-01|2026-12-01|leads | wa');
    expect(rowKey('ads', 'meta', { date_start: '2026-12-01', date_end: '2026-12-01', campaign: 'X', campaign_id: '9' })).toBe('2026-12-01|2026-12-01|#9');
    expect(rowKey('ads', 'meta', { date_start: '2026-12-01', campaign: 'X' })).toBe(null);
    expect(rowKey('audience_city', 'instagram', { month, label: 'Jakarta' })).toBe('2026-12-01|jakarta');
    expect(rowKey('summary', '', { month, box: 'focus', position: 3 })).toBe('2026-12-01|focus|03');
    expect(rowKey('daily', 'tiktok', { day: '2026-12-03' })).toBe('2026-12-03');
  });

  it('every template column is a field, and the lines cover the month', () => {
    for (const section of Object.keys(FIELDS)) {
      for (const c of columnsOf(section)) expect(c.key, `${section}: ${c.title}`).toBeTruthy();
      expect(SECTIONS[section], section).toBeTruthy();
      for (const p of SECTIONS[section].platforms.length ? SECTIONS[section].platforms : ['']) expect(HOW_TO[`${section}/${p}`]?.steps.length, `${section}/${p}`).toBeGreaterThan(0);
    }
    const days = templateLines({ section: 'daily', month, today }, [{ day: '2026-12-02', views: 5 }]);
    expect(days).toHaveLength(26);
    expect(days[1]).toEqual({ day: '2026-12-02', views: 5 });
    expect(templateLines({ section: 'audience_city', month, today }, [{ month, label: 'Jakarta', percent: 30 }])).toHaveLength(10);
  });
});

describe('from files to rows', () => {
  const daily = { section: 'daily', platform: 'instagram', handle: 'beefix.id', month, today };
  const ads = { section: 'ads', platform: 'meta', handle: 'beefix.id', month, today };

  it('puts the chart files of Meta together, one row per day', () => {
    const r = prepareUpload([file('TEST_instagram_Views.csv'), file('TEST_instagram_Reach.csv')], daily);
    expect(r.error).toBe(null);
    expect(r.questions).toEqual([]);
    expect(r.rows.length).toBeGreaterThan(5);
    expect(new Set(r.rows.map((x) => x.day)).size).toBe(r.rows.length);
    expect(r.rows.every((x) => 'views' in x && 'reach' in x)).toBe(true);
    // one day left out after the database refused it
    const less = prepareUpload([file('TEST_instagram_Views.csv'), file('TEST_instagram_Reach.csv')], daily, { leftOut: new Set([r.places[0].id]) });
    expect(less.rows).toHaveLength(r.rows.length - 1);
  });

  it('names the file that fails', () => {
    const r = prepareUpload([file('TEST_instagram_Views.csv'), text('photo.csv', '')], daily);
    expect(r.error).toBe('photo.csv: This file is empty.');
    expect(prepareUpload([text('photo.csv', '')], daily).error).toBe('This file is empty.');
  });

  it('refuses a photo that is called .csv', () => {
    const named = (name, ...bytes) => ({ name, bytes: new Uint8Array(bytes), choices: {} });
    const photo = named('photo.csv', 0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0, 13, 10, 44, 200, 201, 10, 44);
    const png = named('photo.csv', 0x89, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 4, 56, 0, 0, 5, 70, 8, 6, 0, 0, 0);
    for (const f of [photo, png]) {
      expect(prepareUpload([f], daily)).toMatchObject({ error: 'This is not a CSV file. Export the numbers as CSV, and drop that file.', questions: [], problems: [], rows: [] });
    }
    // these keep their own sentence
    expect(prepareUpload([named('a.csv', 0x50, 0x4b, 3, 4, 20, 0, 0, 0)], daily).error).toMatch(/^This is an Excel file/);
    expect(prepareUpload([named('a.csv', 0xd0, 0xcf, 0x11, 0xe0, 0, 0, 0)], daily).error).toMatch(/^This is an old Excel file/);
    expect(prepareUpload([named('a.csv', 0x25, 0x50, 0x44, 0x46, 0, 10)], daily).error).toMatch(/^This is a PDF/);
    // every real export is text, also Meta's in UTF-16 (every second byte of those is 0)
    const samples = readdirSync(new URL('./__fixtures__/', import.meta.url)).map(file);
    expect(samples.length).toBeGreaterThan(10);
    expect(samples.filter((f) => !looksLikeText(f.bytes)).map((f) => f.name)).toEqual([]);
    expect(samples.some((f) => f.bytes.includes(0))).toBe(true);
  });

  it('leaves out campaigns of other brands without asking about them', () => {
    const csv = 'Campaign name,By Day,Cost,Impressions,Conversions,Currency\nOurs,2026-12-01,10000,500,4,IDR\nTheirs,2026-12-01,90000,900,7,IDR\n';
    const place = { ...ads, platform: 'tiktok' };
    const all = prepareUpload([text('ads.csv', csv)], place);
    expect(all.campaigns.map((c) => [c.name, c.spend])).toEqual([['Theirs', 90000], ['Ours', 10000]]);
    expect(all.questions[0].campaigns).toEqual(['Ours', 'Theirs']);
    const some = prepareUpload([text('ads.csv', csv)], place, { unticked: new Set(['theirs']) });
    expect(some.questions[0].campaigns).toEqual(['Ours']);
    const done = prepareUpload([text('ads.csv', csv, { resultTypes: { ours: 'leads' } })], place, { unticked: new Set(['theirs']) });
    expect(done.questions).toEqual([]);
    expect(done.rows).toHaveLength(1);
    expect(done.rows[0]).toMatchObject({ campaign: 'Ours', result_type: 'leads', results: 4 });
  });

  it('leaves out rows that can not be read, by their line', () => {
    const csv = 'Date,Views\n2026-12-01,100\n2026-12-02,many\n2026-12-03,300\n';
    const r = prepareUpload([text('a.csv', csv)], daily);
    expect(r.problems).toHaveLength(1);
    expect(r.problems[0].line).toBe(3);
    const next = prepareUpload([text('a.csv', csv)], daily, { leftOut: new Set([r.problems[0].id]) });
    expect(next.problems).toEqual([]);
    expect(next.rows.map((x) => x.day)).toEqual(['2026-12-01', '2026-12-03']);
    expect(next.places.map((x) => x.line)).toEqual([2, 4]);
  });

  it('shows a column with examples when it has to ask', () => {
    const f = text('odd.csv', 'Tanggal;Putaran;Lain\n01/12/2026;1.250;a\n02/12/2026;900;b\n');
    const r = prepareUpload([f], daily);
    expect(r.questions[0]).toMatchObject({ what: 'columns', fields: ['views'] });
    expect(columnExamples(f.bytes, r.reads[0].headers)[1]).toEqual({ index: 1, title: 'Putaran', examples: ['1.250', '900'] });
    const done = prepareUpload([{ ...f, choices: { mapping: { views: 1 } } }], daily);
    expect(done.rows).toEqual([{ day: '2026-12-01', views: 1250 }, { day: '2026-12-02', views: 900 }]);
  });

  it('makes a code of the file, the same for the same files in any order', async () => {
    const [a, b] = [new Uint8Array([1, 2]), new Uint8Array([3])];
    expect(await fileCode([a])).toMatch(/^[0-9a-f]{64}$/);
    expect(await fileCode([a, b])).toBe(await fileCode([b, a]));
    expect(await fileCode([a, b])).not.toBe(await fileCode([a]));
  });
});

describe('who sees which account', () => {
  const brands = [{ id: 'behomy', name: 'Behomy' }, { id: 'behomy_group', name: 'Behomy Group' }, { id: 'corvel', name: 'Corvel' }, { id: 'beefix', name: 'Beefix' }];
  const person = (name, email) => ({ id: name, name, email, is_active: true });
  const access = {
    rules: [
      { rule: 'stakeholder.co', all_brands: true, brands: [], people: [person('Maya', 'maya@stakeholder.co')] },
      { rule: 'behomy.co', all_brands: false, brands: ['behomy', 'behomy_group'], people: [person('Contoh', 'Contoh@behomy.co'), person('Tomi', 'tomi@behomy.co')] },
      { rule: 'sari@behomy.co', all_brands: false, brands: ['corvel'], people: [person('Sari', 'sari@behomy.co')] },
    ],
    without_rule: [person('Bram', 'bram@unknown.co')],
  };

  it('reads a domain, an address and what is neither', () => {
    expect(readRule(' @Beefix.co ')).toEqual({ address: null, domain: 'beefix.co', free: false });
    expect(readRule('Rama@beefix.co')).toEqual({ address: 'rama@beefix.co', domain: 'beefix.co', free: false });
    expect(readRule('someone@gmail.com').free).toBe(true);
    expect(readRule('beefix').domain).toBe(null);
    expect(readRule('a b@beefix.co').domain).toBe(null);
  });

  it('says who gains and who loses what', () => {
    expect(previewRule(access, { rule: 'behomy.co', all: false, brandIds: ['behomy', 'behomy_group', 'corvel'] }, brands).map((x) => x.sentence)).toEqual(['Contoh and Tomi will also see Corvel.']);
    expect(previewRule(access, { rule: 'behomy.co', all: false, brandIds: ['behomy', 'corvel'] }, brands)[0].sentence).toBe('Contoh and Tomi will also see Corvel, and no longer Behomy Group.');
    expect(previewRule(access, { rule: 'unknown.co', all: true, brandIds: [] }, brands)[0].sentence).toBe('Bram will see every account.');
    expect(previewRule(access, { rule: 'behomy.co', all: false, brandIds: ['behomy', 'behomy_group'] }, brands)).toEqual([]);
    expect(coveredBy(access, 'unknown.co').map((p) => p.name)).toEqual(['Bram']);
  });

  it('says what removing a rule does', () => {
    expect(previewRemove(access, 'behomy.co', brands)).toBe('2 people will see an empty dashboard.');
    // a full address falls back to the rule of its domain
    expect(previewRemove(access, 'sari@behomy.co', brands)).toBe('Sari will also see Behomy and Behomy Group, and no longer Corvel.');
    expect(previewRemove({ ...access, rules: [...access.rules, { rule: 'empty.co', all_brands: true, brands: [], people: [] }] }, 'empty.co', brands)).toBe('Nobody has this address today, so nothing changes for anyone.');
  });

  it('says what one person sees', () => {
    expect(whatTheySee(access, 'contoh@behomy.co', brands)).toEqual({ rule: 'behomy.co', all: false, names: 'Behomy, Behomy Group' });
    expect(whatTheySee(access, 'maya@stakeholder.co', brands).names).toBe('every account');
    expect(whatTheySee(access, 'bram@unknown.co', brands)).toBe(null);
    // a subdomain is a different domain
    expect(whatTheySee(access, 'x@team.behomy.co', brands)).toBe(null);
    expect(accountNames(['corvel', 'behomy'], brands)).toBe('Behomy and Corvel');
  });
});

describe('the list of changes', () => {
  const num = (label, old, next) => ({ label, old, new: next });
  it('has one column per field that says something', () => {
    const changes = [
      { what: 'new', fields: { views: num('Views', null, 10), caption: num('Caption', null, 'Hello'), permalink: num('Link', null, 'https://www.instagram.com/p/AAAAA/'), format: num('Format', null, 'reel') } },
      { what: 'changed', fields: { likes: num('Likes', 1, 2), views: num('Views', 5, 6) } },
    ];
    expect(changeColumns('posts', changes)).toEqual([{ key: 'format', label: 'Format' }, { key: 'views', label: 'Views' }, { key: 'likes', label: 'Likes' }]);
    // a caption or a day that changed is shown
    expect(changeColumns('posts', [{ what: 'changed', fields: { caption: num('Caption', 'a', 'b') } }])).toEqual([{ key: 'caption', label: 'Caption' }]);
    expect(changeName('daily', '2026-12-01')).toBe('');
    expect(changeName('posts', 'Hello')).toBe('Hello');
  });

  it('keeps a question on screen after its answer', () => {
    const one = mergeQuestions([], [{ file: 0, what: 'columns', fields: ['views', 'permalink'] }]);
    const two = mergeQuestions(one, [{ file: 0, what: 'columns', fields: ['permalink'] }, { file: 0, what: 'resultTypes', campaigns: ['A'] }]);
    expect(two).toEqual([{ file: 0, what: 'columns', fields: ['views', 'permalink'] }, { file: 0, what: 'resultTypes', campaigns: ['A'] }]);
    expect(mergeQuestions(two, [])).toEqual(two);
  });
});

describe('edit by hand', () => {
  const place = { section: 'daily', platform: 'instagram', month, today };
  const views = columnsOf('daily').find((c) => c.key === 'views');
  const stored = [{ key: '2026-12-02', day: '2026-12-02', data: { day: '2026-12-02', views: 1250, reach: 900 } }];

  it('shows every day up to today, with what is there', () => {
    const lines = makeLines(place, stored);
    expect(lines.length).toBe(26);
    expect(lines[0]).toMatchObject({ key: null, old: null, data: { day: '2026-12-01' } });
    expect(lines[1]).toMatchObject({ key: '2026-12-02', data: { views: 1250 } });
    expect(showCell(views, 1250)).toBe('1.250');
    expect(typedCell(views, 1250)).toBe('1250');
    expect(rowsToSave('daily', 'instagram', lines).rows).toEqual([]);
  });

  it('reads both ways of writing a number, and says when it is none', () => {
    expect(readCell(views, '1.250', today)).toEqual({ value: 1250 });
    expect(readCell(views, '1,250', today)).toEqual({ value: 1250 });
    expect(readCell(views, '', today)).toEqual({ value: null });
    expect(readCell(views, 'many', today).error).toMatch(/not a number/);
    const spend = columnsOf('ads').find((c) => c.key === 'spend');
    expect(readCell(spend, '250.000', today)).toEqual({ value: 250000 });
    const percent = columnsOf('audience_age').find((c) => c.key === 'percent');
    expect(readCell(percent, '38,7', today)).toEqual({ value: 38.7 });
    const date = columnsOf('posts').find((c) => c.key === 'published_on');
    expect(readCell(date, '3 Dec 2026', today)).toEqual({ value: '2026-12-03' });
    expect(readCell(date, '03/12/2026', today)).toEqual({ value: '2026-12-03' });
    expect(showCell(date, '2026-12-03')).toBe('3 Dec 2026');
  });

  it('sends only the changed lines, whole', () => {
    const lines = makeLines(place, stored);
    const next = lines.map((l, i) => (i === 1 ? withCell(l, views, '1.310', today) : i === 4 ? withCell(l, views, '80', today) : l));
    expect(next.filter(isChanged).length).toBe(2);
    expect(rowsToSave('daily', 'instagram', next).rows).toEqual([{ day: '2026-12-02', views: 1310, reach: 900 }, { day: '2026-12-05', views: 80 }]);
    // typed back to what it was: nothing to save
    expect(isChanged(withCell(next[1], views, '1250', today))).toBe(false);
  });

  it('a day without numbers is deleted', () => {
    const lines = makeLines(place, stored);
    const reach = columnsOf('daily').find((c) => c.key === 'reach');
    const next = lines.map((l, i) => (i === 1 ? withCell(withCell(l, views, '', today), reach, '', today) : l));
    expect(rowsToSave('daily', 'instagram', next).rows).toEqual([{ day: '2026-12-02', views: 1250, reach: 900, _delete: true }]);
  });

  it('another link or date is another row: the old one goes', () => {
    const post = { published_on: '2026-12-03', permalink: 'https://www.instagram.com/p/AAAAA/', post_id: '17', format: 'reel', views: 5 };
    const lines = makeLines({ ...place, section: 'posts' }, [{ key: 'AAAAA', data: post }]);
    const link = columnsOf('posts').find((c) => c.key === 'permalink');
    const moved = withCell(lines[0], link, 'instagram.com/p/BBBBB/?igsh=1', today);
    expect(rowsToSave('posts', 'instagram', [moved]).rows).toEqual([
      { ...post, _delete: true },
      { published_on: '2026-12-03', permalink: 'https://instagram.com/p/BBBBB/', format: 'reel', views: 5 },
    ]);
    // deleted and typed again on a new line: one row, no deletion
    const again = { ...newLine({ section: 'posts', platform: 'instagram', month }), data: { ...post, views: 9 } };
    expect(rowsToSave('posts', 'instagram', [{ ...lines[0], gone: true }, again]).rows).toEqual([{ ...post, views: 9 }]);
    // an empty new line is not sent
    expect(rowsToSave('posts', 'tiktok', [newLine({ section: 'posts', platform: 'tiktok', month })]).rows).toEqual([]);
  });

  it('audience lists send every line; an emptied list is deleted', () => {
    const rows = [{ key: 'a', data: { month, label: '18-24', percent: 40 } }, { key: 'b', data: { month, label: '25-34', percent: 60 } }];
    const lines = makeLines({ section: 'audience_age', month, today }, rows);
    const percent = columnsOf('audience_age').find((c) => c.key === 'percent');
    const next = lines.map((l) => (l.data.label === '18-24' ? withCell(l, percent, '41', today) : l));
    expect(rowsToSave('audience_age', 'instagram', next).rows).toEqual([{ month, label: '18-24', percent: 41 }, { month, label: '25-34', percent: 60 }]);
    const none = lines.map((l) => withCell(l, percent, '', today));
    expect(rowsToSave('audience_age', 'instagram', none).rows).toEqual(rows.map((r) => ({ ...r.data, _delete: true })));
  });

  it('puts the database’s errors on the line they are about', () => {
    const { byLine, general } = errorsByLine([{ row: 2, field: 'views', message: 'Too much.' }, { row: null, field: 'percent', message: 'Adds up to 104%.' }], ['a', 'b']);
    expect([...byLine]).toEqual([['b', [{ field: 'views', message: 'Too much.' }]]]);
    expect(general).toEqual(['Adds up to 104%.']);
  });
});
