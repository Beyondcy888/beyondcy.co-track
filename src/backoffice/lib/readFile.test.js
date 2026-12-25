import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { test } from 'vitest';
import { formatOf, mergeDays, parseCsv, parseDate, parseMonth, parseNumber, readBackofficeFile, resultTypeOf, slashOrder, statusOf, toWIB, decodeBytes } from './readFile.js';
import { buildTemplate } from './template.js';

const DIR = fileURLToPath(new URL('./__fixtures__', import.meta.url));
const today = '2026-12-26';
const enc = (s) => new TextEncoder().encode(s);
const place = (section, platform, more = {}) => ({ section, platform, handle: 'beefix.id', month: '2026-11-01', today, ...more });
const read = (text, p, choices) => readBackofficeFile({ name: 'x.csv', bytes: typeof text === 'string' ? enc(text) : text }, p, choices);
const sample = (name, p, choices) => readBackofficeFile({ name, bytes: new Uint8Array(readFileSync(`${DIR}/${name}`)) }, p, choices);

test('numbers in every notation', () => {
  const cases = [['1,234', 1234, 1], ['1.234', 1234, 1], ['12.345.678', 12345678, 1], ['12,345,678', 12345678, 1], ['1.250,5', 1250.5], ['1,250.5', 1250.5], ['Rp 1.250.000', 1250000], ['IDR 1,250,000', 1250000],
    ['62%', 62], ['0.62', 0.62], ['0,62', 0.62], ['-5', -5], ['+7', 7], ['1.234', 1.234, 0], ['1234567.89', 1234567.89], ['1 234', 1234], ['5E+3', 5000]];
  for (const [s, want, whole] of cases) assert.equal(parseNumber(s, { whole: Boolean(whole) }), want, s);
  assert.equal(parseNumber('1.234', { comma: true }), 1234);
  assert.equal(parseNumber('12,5', { comma: true }), 12.5);
  assert.equal(parseNumber('1,234', { comma: true }), 1.234);
  for (const s of ['', '-', '\u2014', 'N/A']) assert.equal(parseNumber(s), null, `empty ${s}`);
  for (const s of ['abc', '1.2.3', '12,34,5', '=1+1', '1e']) assert.ok(Number.isNaN(parseNumber(s)), s);
});

test('dates in every notation', () => {
  const o = { today };
  const d = (s, x) => parseDate(s, { ...o, ...x })?.date ?? null;
  assert.equal(d('2026-11-03'), '2026-11-03');
  assert.deepEqual(parseDate('2026-11-03T00:00:00', o), { date: '2026-11-03', time: '00:00' });
  assert.equal(d('03/11/2026'), '2026-11-03');
  assert.equal(d('11/03/2026', { order: 'mdy' }), '2026-11-03');
  assert.deepEqual(parseDate('11/03/2026 19:21', { ...o, order: 'mdy' }), { date: '2026-11-03', time: '19:21' });
  assert.deepEqual(parseDate('11/3/26 7:21 PM', { ...o, order: 'mdy' }), { date: '2026-11-03', time: '19:21' });
  assert.equal(d('3 Nov 2026'), '2026-11-03');
  assert.equal(d('Nov 3, 2026'), '2026-11-03');
  assert.equal(d('3-Des-26'), '2026-12-03');
  assert.equal(d('17 Agustus 2026'), '2026-08-17');
  assert.equal(d('November 3'), '2026-11-03');
  assert.equal(d('December 31'), '2025-12-31');
  assert.equal(d('20261103'), '2026-11-03');
  for (const s of ['2026-02-30', '31/02/2026', 'Lifetime', 'hello', '99/99/2026']) assert.equal(d(s), null, s);
  assert.equal(slashOrder(['03/04/2026', '13/04/2026']), 'dmy');
  assert.equal(slashOrder(['03/04/2026', '03/25/2026']), 'mdy');
  assert.equal(slashOrder(['03/04/2026']), null);
  for (const s of ['2026-12', 'Dec-26', 'Des-26', 'December 2026', 'Desember 2026', '12/2026', '01/12/2026', '2026-12-01']) assert.equal(parseMonth(s, o), '2026-12-01', s);
});

test('Pacific time to WIB, with and without summer time', () => {
  assert.deepEqual(toWIB('2026-11-03', '04:00', 'America/Los_Angeles'), { date: '2026-11-03', time: '19:00' }); // winter: +15 h
  assert.deepEqual(toWIB('2026-07-03', '05:00', 'America/Los_Angeles'), { date: '2026-07-03', time: '19:00' }); // summer: +14 h
  assert.deepEqual(toWIB('2026-11-30', '17:05', 'America/Los_Angeles'), { date: '2026-12-01', time: '08:05' }); // the next day and month
  assert.deepEqual(toWIB('2026-11-30', '17:05', 'Asia/Jakarta'), { date: '2026-11-30', time: '17:05' });
});

test('words', () => {
  assert.deepEqual(['IG reel', 'IG carousel', 'IG image', 'IG story', 'Video', 'x', ''].map(formatOf), ['reel', 'carousel', 'image', 'story', 'video', 'other', null]);
  assert.deepEqual(['actions:onsite_conversion.messaging_conversation_started_7d', 'actions:onsite_conversion.lead_grouped', 'Website purchases', 'Instagram followers', 'actions:link_click', 'New followers', ''].map(resultTypeOf),
    ['messages', 'leads', 'purchases', 'followers', 'other', 'followers', null]);
  assert.deepEqual(['active', 'inactive', 'not_delivering', 'completed', 'Active', 'archived', ''].map(statusOf), ['active', 'paused', 'paused', 'ended', 'active', 'ended', null]);
});

test('CSV: quotes, line breaks, separators, encodings', () => {
  assert.deepEqual(parseCsv('a;b\n"x;1";"two\nlines ""q"""').rows, [['a', 'b'], ['x;1', 'two\nlines "q"']]);
  assert.deepEqual(parseCsv('sep=;\r\na;b\r\n1;2\r\n').rows, [['a', 'b'], ['1', '2']]);
  assert.deepEqual(parseCsv('"sep=",\na,b\n1,2').rows, [['a', 'b'], ['1', '2']]);
  assert.equal(parseCsv('a\tb\n1,5\t2').delimiter, '\t');
  assert.equal(decodeBytes(new Uint8Array([0xff, 0xfe, 0x41, 0, 0x42, 0])), 'AB');
  assert.equal(decodeBytes(new Uint8Array([0x41, 0, 0x42, 0, 0x43, 0])), 'ABC');
  assert.equal(decodeBytes(new Uint8Array([0x93, 0x61, 0x94])), '\u201ca\u201d');
});

test('Instagram posts export', () => {
  const r = sample('TEST_instagram_posts.csv', place('posts', 'instagram'));
  assert.equal(r.ok, true, JSON.stringify(r.problems) + r.error);
  assert.equal(r.kind, 'meta-posts');
  assert.equal(r.rows.length, 4);
  assert.deepEqual(r.rows[0], { published_on: '2026-11-03', published_time: '19:00', permalink: 'https://www.instagram.com/reel/TESTreel001/', post_id: '18000000000000001', format: 'reel',
    caption: 'Rumah pertama kamu\n\nSimpan dulu, "nanti" cek lagi; ya, kak!', duration_sec: 32, views: 18450, reach: 12100, likes: 830, comments: 52, shares: 96, saves: 210, follows: 41 });
  assert.equal(r.rows[2].published_on, '2026-11-10'); // 17:05 Pacific is the next morning in Jakarta
  assert.equal(sample('TEST_instagram_posts.csv', place('posts', 'instagram'), { zone: 'Asia/Jakarta' }).rows[2].published_on, '2026-11-09');
  assert.match(sample('TEST_instagram_posts.csv', place('posts', 'instagram', { handle: 'behomyid' })).error, /from @beefix\.id, not from @behomyid/);
});

test('Instagram posts: daily view, several accounts, damaged IDs', () => {
  const head = 'Post ID,Account username,Description,Publish time,Permalink,Post type,Date,Views\n';
  assert.match(read(`${head}1,beefix.id,a,11/03/2026 04:00,https://www.instagram.com/p/AAAAA1/,IG image,11/04/2026,5`, place('posts', 'instagram')).error, /Lifetime/);
  const two = read(`${head}1.80E+16,beefix.id,a,11/13/2026 04:00,https://www.instagram.com/p/AAAAA1/,IG image,Lifetime,5\n2,behomyid,b,11/13/2026 04:00,https://www.instagram.com/p/AAAAA2/,IG image,Lifetime,6`, place('posts', 'instagram'));
  assert.equal(two.rows.length, 1);
  assert.equal(two.skipped, 1);
  assert.equal('post_id' in two.rows[0], false);
});

test('Instagram charts: one file per metric, merged by day', () => {
  const lists = ['Views', 'Reach', 'Follows', 'Visits', 'Interactions'].map((n) => sample(`TEST_instagram_${n}.csv`, place('daily', 'instagram')));
  for (const l of lists) assert.equal(l.ok, true, l.error);
  const days = mergeDays(lists.map((l) => l.rows));
  assert.equal(days.length, 30);
  assert.deepEqual(days[0], { day: '2026-11-01', views: 1520, reach: 910, new_followers: 6, profile_visits: 61, interactions: 121 });
  const two = read('"Views"\n"Date","Primary"\n"2026-11-01T00:00:00","5"\n\n"Facebook reach"\n"Date","Primary"\n"2026-11-01T00:00:00","9"\n"Instagram reach"\n"Date","Primary"\n"2026-11-01T00:00:00","4"', place('daily', 'instagram'));
  assert.deepEqual(two.rows, [{ day: '2026-11-01', views: 5, reach: 4 }]);
  const odd = read('"Something new"\n"Date","Primary"\n"2026-11-01T00:00:00","5"', place('daily', 'instagram'));
  assert.deepEqual(odd.needs, [{ what: 'metric', title: 'Something new' }]);
  assert.deepEqual(read('"Something new"\n"Date","Primary"\n"2026-11-01T00:00:00","5"', place('daily', 'instagram'), { metric: 'reach' }).rows, [{ day: '2026-11-01', reach: 5 }]);
});

test('TikTok files', () => {
  const days = mergeDays([sample('TEST_tiktok_Overview.csv', place('daily', 'tiktok')).rows, sample('TEST_tiktok_Followers.csv', place('daily', 'tiktok')).rows]);
  assert.equal(days.length, 30);
  assert.deepEqual(days[0], { day: '2026-11-01', views: 401, profile_visits: 21, interactions: 33, followers_total: 1203, new_followers: 3 });
  const c = sample('TEST_tiktok_Content.csv', place('posts', 'tiktok'));
  assert.equal(c.ok, true, c.error);
  assert.deepEqual(c.rows[0], { published_on: '2026-11-03', permalink: 'https://www.tiktok.com/@beefix/video/7300000000000000011', caption: 'Kos murah, kos nyaman', views: 9800, likes: 420, comments: 31, shares: 55, format: 'video' });
  assert.deepEqual(sample('TEST_tiktok_Gender.csv', place('audience_gender', 'tiktok')).rows.map((r) => [r.month, r.label, r.percent]), [['2026-11-01', 'men', 41], ['2026-11-01', 'women', 57], ['2026-11-01', 'other', 2]]);
  assert.deepEqual(sample('TEST_tiktok_Top_territories.csv', place('audience_country', 'tiktok')).rows.map((r) => [r.label, r.percent]), [['Indonesia', 93], ['Malaysia', 3], ['Singapore', 1]]);
});

test('Meta ads by day', () => {
  const r = sample('TEST_meta_ads.csv', place('ads', 'meta'));
  assert.equal(r.ok, true, r.error + JSON.stringify(r.problems.slice(0, 3)));
  assert.equal(r.rows.length, 45);
  assert.equal(r.skipped, 1); // the totals row
  assert.deepEqual(r.rows[0], { campaign: 'BFX | Leads | Nov', date_start: '2026-11-01', date_end: '2026-11-01', objective: 'Leads', status: 'active', budget: 100000, budget_kind: 'day', ends_on: '2027-01-31', spend: 100000, impressions: 4001, reach: 3201, clicks: 71, result_type: 'leads', results: 4, result_label: 'actions:onsite_conversion.lead_grouped' });
  assert.equal(r.rows[30].status, 'paused');
  assert.equal('ends_on' in r.rows[30], false);
  assert.match(read('Campaign name,Reporting starts,Reporting ends,Amount spent (USD)\nA,2026-11-01,2026-11-01,5', place('ads', 'meta')).error, /USD/);
  assert.match(read('Campaign name,Ad set name,Reporting starts,Reporting ends,Amount spent (IDR)\nA,B,2026-11-01,2026-11-01,5', place('ads', 'meta')).error, /Campaigns tab/);
});

test('TikTok ads: questions it asks', () => {
  const r = sample('TEST_tiktok_ads.csv', place('ads', 'tiktok'));
  assert.deepEqual(r.needs, [{ what: 'resultTypes', campaigns: ['TT Follow Nov'] }]);
  const ok = sample('TEST_tiktok_ads.csv', place('ads', 'tiktok'), { resultTypes: { 'tt follow nov': 'followers' } });
  assert.equal(ok.ok, true, ok.error + JSON.stringify(ok.problems));
  assert.equal(ok.rows.length, 10);
  assert.deepEqual(ok.rows[0], { campaign: 'TT Follow Nov', date_start: '2026-11-01', date_end: '2026-11-01', status: 'active', spend: 50001.5, impressions: 9000, reach: 7000, clicks: 120, results: 5, result_type: 'followers' });
  const none = read('Campaign name,Cost\nA,5', place('ads', 'tiktok'));
  assert.deepEqual(none.needs, [{ what: 'period' }]);
  assert.deepEqual(read('Campaign name,Cost\nA,5', place('ads', 'tiktok'), { period: { from: '2026-11-01', to: '2026-11-07' } }).rows, [{ campaign: 'A', spend: 5, date_start: '2026-11-01', date_end: '2026-11-07' }]);
});

test('unknown columns: the admin chooses them', () => {
  const text = 'Tgl,Dilihat\n2026-11-01,5\n2026-11-02,6';
  const r = read(text, place('daily', 'instagram'));
  assert.deepEqual(r.needs, [{ what: 'columns', fields: ['day'] }]);
  assert.deepEqual(r.headers, ['Tgl', 'Dilihat']);
  assert.deepEqual(read(text, place('daily', 'instagram'), { mapping: { day: 0, views: 1 } }).rows, [{ day: '2026-11-01', views: 5 }, { day: '2026-11-02', views: 6 }]);
});

test('wrong files get a clear sentence', () => {
  assert.match(read(new Uint8Array([0x50, 0x4b, 3, 4]), place('daily', 'instagram')).error, /Excel file/);
  assert.match(read(new Uint8Array([0x25, 0x50, 0x44, 0x46]), place('daily', 'instagram')).error, /PDF/);
  assert.match(read('', place('daily', 'instagram')).error, /empty/);
  assert.match(sample('TEST_meta_ads.csv', place('posts', 'instagram')).error, /doesn't look like the right one/);
  assert.match(sample('TEST_instagram_posts.csv', place('ads', 'meta')).error, /doesn't look like the right one/);
  const bad = read('Date,Views\n2026-11-01,abc\n2026-11-02,5', place('daily', 'instagram'));
  assert.equal(bad.ok, false);
  assert.deepEqual(bad.problems, [{ row: 2, message: 'views "abc" is not a number.' }]);
});

test('templates: every section comes back as it was typed, also after Indonesian Excel', () => {
  const data = {
    daily: [{ day: '2026-11-01', views: 1250, reach: 900, new_followers: -2, followers_total: 5000 }, { day: '2026-11-02', views: 1300 }],
    posts: [{ published_on: '2026-11-03', published_time: '19:00', permalink: 'https://www.instagram.com/p/AAAAA1/', format: 'image', caption: '=SUM(A1), "hai"; baris\ndua', views: 1234, avg_watch_sec: 7.5 }],
    audience_age: [{ month: '2026-11-01', label: '18-24', percent: 41.5 }],
    audience_gender: [{ month: '2026-11-01', label: 'women', percent: 60 }, { month: '2026-11-01', label: 'men', percent: 40 }],
    audience_city: [{ month: '2026-11-01', label: 'Jakarta', percent: 33.3 }],
    audience_country: [{ month: '2026-11-01', label: 'Indonesia', percent: 97 }],
    audience_note: [{ month: '2026-11-01', body: 'Mostly renters, 18-34.' }],
    ads: [{ campaign: 'A, B', date_start: '2026-11-01', date_end: '2026-11-07', objective: 'Leads', status: 'active', budget: 100000, budget_kind: 'day', ends_on: '2026-12-31', spend: 700000, impressions: 10000, clicks: 90, results: 12, result_type: 'leads' }],
    targets: [{ month: '2026-11-01', views: 100000, new_followers: 500, ad_budget: 5000000, results: 100, result_type: 'followers', cost_per_result: 50000 }],
    summary: [{ month: '2026-11-01', box: 'not_worked', position: 1, head: 'Late uploads', body: 'Six posts came late.' }],
  };
  for (const [section, rows] of Object.entries(data)) {
    const platform = ['targets', 'summary', 'audience_note'].includes(section) ? '' : section === 'ads' ? 'meta' : 'instagram';
    const p = place(section, platform);
    const t = buildTemplate(p, rows);
    assert.match(t.name, /^beefix-id_[a-z-]+(_[a-z]+)?_2026-11\.csv$/);
    const back = read(t.text, p);
    assert.equal(back.ok, true, `${section}: ${back.error} ${JSON.stringify(back.problems)}`);
    assert.deepEqual(back.rows, rows, section);
    assert.match(read(t.text, place(section, platform, { handle: 'behomyid' })).error, /from @beefix\.id/);
    // what Excel with Indonesian settings writes back: semicolons, dd/mm/yyyy, Nov-26, decimal commas, no "sep=" line
    const { rows: cells } = parseCsv(t.text);
    const excel = cells.map((r) => r.map((c) => {
      let s = c;
      if (/^\d{4}-\d{2}-\d{2}$/.test(s)) s = s.split('-').reverse().join('/');
      else if (/^\d{4}-\d{2}$/.test(s)) s = 'Nov-26';
      else if (/^\d+\.\d+$/.test(s)) s = s.replace('.', ',');
      else if (/^\d{2}:\d{2}$/.test(s)) s = s.replace(':', '.');
      return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    }).join(';')).join('\r\n');
    const again = read(excel, p);
    assert.equal(again.ok, true, `${section} via Excel: ${again.error} ${JSON.stringify(again.problems)}`);
    assert.deepEqual(again.rows, rows, `${section} via Excel`);
  }
});

test('an untouched template says there is nothing in it', () => {
  for (const [s, p] of [['daily', 'tiktok'], ['summary', ''], ['audience_age', 'instagram'], ['audience_city', 'instagram'], ['targets', ''], ['audience_note', ''], ['posts', 'instagram'], ['ads', 'meta']]) {
    const r = read(buildTemplate(place(s, p)).text, place(s, p));
    assert.equal(r.ok, false, s);
    assert.ok(r.error, s);
    assert.equal(r.problems.length, 0, s);
  }
});
