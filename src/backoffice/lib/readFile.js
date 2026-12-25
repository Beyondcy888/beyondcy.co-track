// Turns a dropped file into rows for the Backoffice (update v10, file 03). Pure functions: no React, no Supabase.
// It accepts our own templates and the original exports of Meta Business Suite, Meta Ads Manager, TikTok Studio and
// TikTok Ads Manager. It never guesses silently: everything it assumed is in `notes`, and what it can't know is in `needs`.
import { BOX_NAMES, FIELDS, RESULT_NAMES } from './boFields.js';

export const MAX_BYTES = 10 * 1024 * 1024;
export const MAX_ROWS = 2000;

// ------------------------------------------------------------------ text
/** Bytes -> text. Meta's chart files are UTF-16; Excel's "CSV" is Windows-1252; everything else is UTF-8. */
export function decodeBytes(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(b.subarray(2));
  if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder('utf-16be').decode(b.subarray(2));
  if (b[0] === 0xef && b[1] === 0xbb && b[2] === 0xbf) return new TextDecoder('utf-8').decode(b.subarray(3));
  const head = b.subarray(0, 400);
  let odd = 0;
  let even = 0;
  head.forEach((v, i) => {
    if (v === 0) i % 2 ? (odd += 1) : (even += 1);
  });
  if (odd > head.length / 4) return new TextDecoder('utf-16le').decode(b);
  if (even > head.length / 4) return new TextDecoder('utf-16be').decode(b);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(b);
  } catch {
    // stream: true changes nothing for a one-byte encoding; it avoids a bug of some Node 24 versions
    // (the tests run there), which read “ ” … € as control characters without it
    return new TextDecoder('windows-1252').decode(b, { stream: true });
  }
}

function countOutsideQuotes(line, ch) {
  let n = 0;
  let q = false;
  for (const c of line) {
    if (c === '"') q = !q;
    else if (c === ch && !q) n += 1;
  }
  return n;
}

/** CSV text -> { rows, delimiter }. Handles quotes, line breaks inside captions, "sep=" and , ; or tab. */
export function parseCsv(text) {
  let src = text.replace(/^\uFEFF/, '');
  let delimiter = null;
  const sep = src.match(/^"?sep=(.)?"?[^\r\n]*(\r\n|\n|\r)/i);
  if (sep) {
    if (sep[1] && ',;\t'.includes(sep[1])) delimiter = sep[1];
    src = src.slice(sep[0].length);
  }
  if (!delimiter) {
    const lines = src.split(/\r\n|\n|\r/).filter((l) => l.trim() && !/^"?#/.test(l)).slice(0, 5);
    const score = (d) => Math.max(0, ...lines.map((l) => countOutsideQuotes(l, d)));
    delimiter = ['\t', ';', ','].reduce((best, d) => (score(d) > score(best) ? d : best)); // a tie goes to the first: commas may be decimals
    if (score(delimiter) === 0) delimiter = ',';
  }
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < src.length; i += 1) {
    const c = src[i];
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"' && cell === '') quoted = true;
    else if (c === delimiter) {
      row.push(cell);
      cell = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i += 1;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += c;
  }
  if (cell !== '' || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return { rows: rows.map((r) => r.map((x) => x.trim())), delimiter };
}

// ------------------------------------------------------------------ numbers
const EMPTY = new Set(['', '-', '--', '\u2013', '\u2014', 'n/a', 'na', 'null', 'none', 'not available']);

/**
 * '1,234' '1.234' 'Rp 1.250.000' '1.250,5' '1,250.50' '62%' -> number. Empty -> null. Not a number -> NaN.
 * `whole`: the field can't have decimals, so a single separator before 3 digits always means thousands.
 * `comma`: the file writes decimals with a comma (Indonesian Excel).
 */
export function parseNumber(value, { whole = false, comma = false } = {}) {
  let s = String(value ?? '').trim();
  if (EMPTY.has(s.toLowerCase())) return null;
  s = s.replace(/^(rp|idr)\.?\s*/i, '').replace(/\s*(rp|idr|%)$/i, '').replace(/[\s\u00a0\u202f]/g, '');
  if (!/^[-+]?[\d.,]+(e[-+]?\d+)?$/i.test(s) || !/\d/.test(s)) return NaN;
  const dots = (s.match(/\./g) ?? []).length;
  const commas = (s.match(/,/g) ?? []).length;
  const thousands = (d) => new RegExp(`^[-+]?\\d{1,3}(\\${d}\\d{3})+$`).test(s);
  if (dots && commas) s = s.lastIndexOf('.') > s.lastIndexOf(',') ? s.replace(/,/g, '') : s.replace(/\./g, '').replace(',', '.');
  else if (dots > 1) s = thousands('.') ? s.replace(/\./g, '') : 'x';
  else if (commas > 1) s = thousands(',') ? s.replace(/,/g, '') : 'x';
  else if (dots === 1 && thousands('.') && (whole || comma)) s = s.replace('.', '');
  else if (commas === 1) s = thousands(',') && (whole || !comma) ? s.replace(',', '') : s.replace(',', '.');
  return Number(s);
}

// ------------------------------------------------------------------ dates
const MONTHS = {
  jan: 1, januari: 1, january: 1, feb: 2, februari: 2, february: 2, mar: 3, maret: 3, march: 3, apr: 4, april: 4, may: 5, mei: 5,
  jun: 6, juni: 6, june: 6, jul: 7, juli: 7, july: 7, aug: 8, agu: 8, ags: 8, agt: 8, agustus: 8, august: 8, sep: 9, sept: 9, september: 9,
  oct: 10, okt: 10, october: 10, oktober: 10, nov: 11, nop: 11, november: 11, dec: 12, des: 12, december: 12, desember: 12,
};
const pad = (n) => String(n).padStart(2, '0');
const iso = (y, m, d) => {
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? `${y}-${pad(m)}-${pad(d)}` : null;
};
const fullYear = (y) => (y < 100 ? 2000 + y : y);

/** Are the slash dates of this column day/month or month/day? 'dmy' | 'mdy' | null (can't tell). */
export function slashOrder(values) {
  let dmy = false;
  let mdy = false;
  for (const v of values) {
    const m = String(v ?? '').match(/^(\d{1,2})[/.-](\d{1,2})[/.-]\d{2,4}/);
    if (!m) continue;
    if (Number(m[1]) > 12) dmy = true;
    if (Number(m[2]) > 12) mdy = true;
  }
  return dmy === mdy ? null : dmy ? 'dmy' : 'mdy';
}

/** -> { date: 'YYYY-MM-DD', time: 'HH:MM' | null } or null. `today` fills in a missing year (TikTok writes 'November 3'). */
export function parseDate(value, { order = 'dmy', today } = {}) {
  const s = String(value ?? '').trim().replace(/\u202f/g, ' ');
  if (!s) return null;
  const clock = s.match(/(?:^|[ T,])(\d{1,2})[:.](\d{2})(?::\d{2})?\s*([ap]m)?(?:\s|Z|$|[+-])/i);
  let time = null;
  if (clock) {
    let h = Number(clock[1]);
    if (clock[3]) h = (h % 12) + (/pm/i.test(clock[3]) ? 12 : 0);
    if (h < 24 && Number(clock[2]) < 60) time = `${pad(h)}:${clock[2]}`;
  }
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (m) return wrap(iso(+m[1], +m[2], +m[3]), time);
  m = s.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (m) return wrap(iso(+m[1], +m[2], +m[3]), null);
  m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})(?:\D|$)/);
  if (m) return wrap(order === 'mdy' ? iso(fullYear(+m[3]), +m[1], +m[2]) : iso(fullYear(+m[3]), +m[2], +m[1]), time);
  m = s.match(/^(?:[a-z]{3,9},?\s+)?(\d{1,2})[\s-]+([a-z]+)\.?(?:[\s,-]+(\d{4}|\d{2}))?(?:\D|$)/i);
  if (m && MONTHS[m[2].toLowerCase()]) return wrap(withYear(m[3], MONTHS[m[2].toLowerCase()], +m[1], today), time);
  m = s.match(/^([a-z]+)\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(\d{4}))?(?:\D|$)/i);
  if (m && MONTHS[m[1].toLowerCase()]) return wrap(withYear(m[3], MONTHS[m[1].toLowerCase()], +m[2], today), time);
  return null;
}
const wrap = (date, time) => (date ? { date, time } : null);
function withYear(y, m, d, today) {
  if (y) return iso(fullYear(+y), m, d);
  const year = Number(today.slice(0, 4));
  const guess = iso(year, m, d);
  return guess && guess > today ? iso(year - 1, m, d) : guess;
}

/** 'December 2026' 'Dec-26' 'Des-26' '2026-12' '12/2026' or any date -> 'YYYY-MM-01' */
export function parseMonth(value, opts) {
  const s = String(value ?? '').trim();
  let m = s.match(/^(\d{4})[-/.](\d{1,2})$/);
  if (m && +m[2] >= 1 && +m[2] <= 12) return `${m[1]}-${pad(m[2])}-01`;
  m = s.match(/^(\d{1,2})[-/.](\d{4})$/);
  if (m && +m[1] >= 1 && +m[1] <= 12) return `${m[2]}-${pad(m[1])}-01`;
  m = s.match(/^([a-z]+)\.?[\s-]+(\d{4}|\d{2})$/i);
  if (m && MONTHS[m[1].toLowerCase()]) return `${fullYear(+m[2])}-${pad(MONTHS[m[1].toLowerCase()])}-01`;
  const d = parseDate(s, opts);
  return d ? `${d.date.slice(0, 7)}-01` : null;
}

/** A wall clock time in one zone -> the same moment in WIB. Pacific time has summer time, so it is worked out per date. */
export function toWIB(date, time, zone) {
  if (!time || zone === 'Asia/Jakarta') return { date, time };
  const wall = Date.parse(`${date}T${time}:00Z`);
  const show = (ms, tz) => {
    const p = Object.fromEntries(
      new Intl.DateTimeFormat('en-CA', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
        .formatToParts(new Date(ms)).map((x) => [x.type, x.value]),
    );
    return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
  };
  const offset = (ms) => {
    const w = show(ms, zone);
    return Date.parse(`${w.date}T${w.time}:00Z`) - ms;
  };
  let utc = wall - offset(wall);
  utc = wall - offset(utc);
  return show(utc, 'Asia/Jakarta');
}

// ------------------------------------------------------------------ choices
const key = (s) => String(s ?? '').toLowerCase().replace(/[_\s]+/g, ' ').trim();

export function formatOf(value) {
  const s = key(value);
  if (/reel/.test(s)) return 'reel';
  if (/carousel|album|korsel/.test(s)) return 'carousel';
  if (/stor(y|ies)|cerita/.test(s)) return 'story';
  if (/video/.test(s)) return 'video';
  if (/image|photo|foto|gambar|feed/.test(s)) return 'image';
  return s ? 'other' : null;
}

/** Meta writes 'actions:onsite_conversion.messaging_conversation_started_7d' or 'Messaging conversations started'. */
export function resultTypeOf(value) {
  const s = key(value);
  if (!s) return null;
  const own = Object.keys(RESULT_NAMES).find((k) => s === k || s === RESULT_NAMES[k].toLowerCase());
  if (own) return own;
  if (/messag|conversation|whatsapp|percakapan|pesan/.test(s)) return 'messages';
  if (/purchase|complete payment|order|pembelian/.test(s)) return 'purchases';
  if (/follow|pengikut/.test(s)) return 'followers';
  if (/lead|form|prospek/.test(s)) return 'leads';
  return 'other';
}

export function statusOf(value) {
  const s = key(value);
  if (!s) return null;
  if (/not deliver|inactive|off|paus|jeda|disable|tidak aktif/.test(s)) return 'paused';
  if (/complete|ended|archiv|delet|selesai/.test(s)) return 'ended';
  if (/active|learning|enable|deliver|aktif/.test(s)) return 'active';
  return 'other';
}

function choiceOf(section, field, value) {
  const s = key(value);
  if (!s) return null;
  if (field === 'format') return formatOf(value);
  if (field === 'status') return statusOf(value);
  if (field === 'result_type') return resultTypeOf(value);
  if (field === 'budget_kind') return /dai|day|hari/.test(s) ? 'day' : /life|total|seumur/.test(s) ? 'total' : null;
  if (field === 'box') {
    const plain = (x) => x.toLowerCase().replace(/[^a-z]/g, '');
    return Object.keys(BOX_NAMES).find((k) => plain(k) === plain(s) || plain(BOX_NAMES[k]) === plain(s)) ?? value;
  }
  if (section === 'audience_age') return s.replace(/[\u2013\u2014]/g, '-').replace(/\s*-\s*/g, '-').replace(/\s*(to|sampai)\s*/g, '-').replace(/\s/g, '').replace(/^65-?$/, '65+');
  if (section === 'audience_gender') {
    if (/^(f|female|women|woman|wanita|perempuan)$/.test(s)) return 'women';
    if (/^(m|male|men|man|pria|laki-laki|laki laki)$/.test(s)) return 'men';
    return 'other';
  }
  return value;
}

/** TikTok gives country codes ('ID'); the dashboard shows names. */
function countryName(value) {
  if (!/^[A-Z]{2}$/.test(value)) return value;
  try {
    return new Intl.DisplayNames(['en'], { type: 'region' }).of(value) ?? value;
  } catch {
    return value;
  }
}

// ------------------------------------------------------------------ columns
/** Column title -> the form used in FIELDS: no currency, no quotes, no '*'. */
export const cleanTitle = (t) => key(t).replace(/["*]/g, '').replace(/\s*\((idr|rp|usd|sgd|myr|eur)\)$/, '').trim();

/** { field: column index | null } for a header row. `mapping` (chosen on the check screen) wins. */
export function mapColumns(section, header, mapping = {}) {
  const titles = header.map(cleanTitle);
  const out = {};
  const used = new Set(Object.values(mapping).filter((i) => i != null));
  for (const f of FIELDS[section]) {
    if (f.key in mapping) {
      out[f.key] = mapping[f.key];
      continue;
    }
    let at = -1;
    for (const name of f.names) {
      at = titles.findIndex((t, i) => t === name && !used.has(i));
      if (at >= 0) break;
    }
    out[f.key] = at >= 0 ? at : null;
    if (at >= 0) used.add(at);
  }
  return out;
}

/** The header is the row (of the first 15) that names the most known columns. */
function findHeader(section, rows) {
  let best = { at: -1, n: 0 };
  rows.slice(0, 15).forEach((r, at) => {
    const n = Object.values(mapColumns(section, r)).filter((i) => i != null).length;
    if (n > best.n) best = { at, n };
  });
  return best.n >= 2 ? best.at : -1;
}

// ------------------------------------------------------------------ Meta Business Suite > Results: one chart per file
const METRICS = [
  [/unfollow/, null],
  [/reach|jangkauan/, 'reach'],
  [/link click|klik tautan/, 'link_clicks'],
  [/visit|kunjungan/, 'profile_visits'],
  [/interaction|interaksi/, 'interactions'],
  [/follow|pengikut/, 'new_followers'],
  [/view|tayangan/, 'views'],
];
export function metricOf(title) {
  const hit = METRICS.find(([re]) => re.test(key(title)));
  return hit ? hit[1] : undefined;
}

function readCharts(rows, opts, out) {
  const days = new Map();
  let title = null;
  let metric;
  let col = 0;
  let found = false;
  for (const r of rows) {
    const cells = r.filter((x) => x !== '');
    if (!cells.length) continue;
    if (cells.length === 1 && !parseDate(cells[0], opts)) {
      title = cells[0];
      metric = undefined;
      continue;
    }
    if (/^(date|tanggal)$/i.test(r[0])) {
      const p = r.findIndex((x) => /^primary$/i.test(x));
      col = p > 0 ? p : 1;
      const name = title ?? opts.fileName ?? '';
      if (/facebook/i.test(name)) {
        metric = null;
        out.notes.push(`"${name}" is a Facebook chart, so it is left out.`);
      } else {
        metric = metricOf(name);
        if (metric === undefined) metric = metricOf(opts.fileName);
        if (metric === undefined && opts.metric) metric = opts.metric;
        if (metric === undefined) out.needs.push({ what: 'metric', title: name });
        else if (metric) out.found.push(metric);
      }
      found = true;
      continue;
    }
    if (!found || !metric) continue;
    const d = parseDate(r[0], opts);
    const n = parseNumber(r[col], { whole: true });
    if (!d || Number.isNaN(n)) {
      out.problems.push({ row: null, message: `"${r.join(' ')}" can't be read.` });
      continue;
    }
    if (n === null) continue;
    days.set(d.date, { ...(days.get(d.date) ?? { day: d.date }), [metric]: n });
  }
  return [...days.values()];
}

// ------------------------------------------------------------------ the reader
/**
 * file:    { name, bytes }
 * place:   { section, platform, handle, month: 'YYYY-MM-01', today: 'YYYY-MM-DD' }
 * choices: what the admin answered on the check screen
 *          { mapping, dateOrder, zone, metric, period: { from, to }, resultTypes: { 'campaign name in lower case': type } }
 *
 * -> { ok, error, rows, lines, headers, mapping, notes, needs, problems, skipped, account, kind }
 *    rows  = what bo_publish receives; lines[i] = the line of rows[i] in the file (for error messages)
 *    needs = questions for the check screen: columns | metric | period | resultTypes
 */
export function readBackofficeFile(file, place, choices = {}) {
  const { section, platform = '', handle = null, month, today } = place;
  const out = { ok: false, error: null, rows: [], lines: [], headers: [], mapping: {}, notes: [], needs: [], problems: [], skipped: 0, account: null, kind: 'file', found: [] };
  const stop = (error) => ({ ...out, ok: false, error });
  const b = file.bytes;
  if (!b?.length) return stop('This file is empty.');
  if (b.length > MAX_BYTES) return stop('This file is bigger than 10 MB. Export a shorter period.');
  if (b[0] === 0x50 && b[1] === 0x4b) return stop('This is an Excel file. Open it, choose File > Save As > CSV, and drop that file.');
  if (b[0] === 0xd0 && b[1] === 0xcf) return stop('This is an old Excel file. Open it, choose File > Save As > CSV, and drop that file.');
  if (b[0] === 0x25 && b[1] === 0x50) return stop('This is a PDF. Export the numbers as CSV instead.');

  const { rows: all, delimiter } = parseCsv(decodeBytes(b));

  // our own template says for which account and section it was made
  const tag = all.find((r) => /^#\s*beyondcy template/i.test(r[0]));
  if (tag) {
    out.kind = 'template';
    const say = (k) => tag.join(' ').match(new RegExp(`${k}=([^\\s;,]+)`, 'i'))?.[1] ?? null;
    if (say('section') && say('section') !== section) return stop(`This template is for another section (${say('section').replace('_', ' ')}). Drop it there.`);
    if (say('platform') && say('platform') !== (platform || 'none')) return stop(`This template is for ${say('platform')}. Switch the platform first.`);
    if (say('account')) out.account = say('account').replace(/^@/, '');
  }
  const body = all.map((cells, i) => ({ cells, line: i + 1 })).filter((r) => r.cells.some((x) => x !== '') && !/^#/.test(r.cells[0]));
  if (!body.length) return stop('This file has no rows.');

  const opts = { today, fileName: file.name, metric: choices.metric, order: choices.dateOrder ?? 'dmy' };

  // Meta's chart files: a title line, then "Date, Primary"
  if (section === 'daily' && platform === 'instagram' && body.slice(0, 40).some((r) => /^(date|tanggal)$/i.test(r.cells[0]) && r.cells.some((x) => /^(primary|secondary)$/i.test(x)))) {
    out.kind = 'meta-chart';
    out.rows = readCharts(body.map((r) => r.cells), { ...opts, order: choices.dateOrder ?? 'mdy' }, out);
    out.lines = out.rows.map(() => null);
    if (out.found.length) out.notes.push(`Found: ${[...new Set(out.found)].map((m) => FIELDS.daily.find((f) => f.key === m).names[0]).join(', ')}.`);
    return finish(out);
  }

  const at = findHeader(section, body.map((r) => r.cells));
  const headerRow = at >= 0 ? at : 0;
  out.headers = body[headerRow].cells;
  const titles = out.headers.map(cleanTitle);
  const map = mapColumns(section, out.headers, choices.mapping);
  out.mapping = map;
  const isTikTok = section === 'posts' && titles.includes('video link');
  const isMeta = section === 'posts' && titles.includes('publish time');
  const isAds = section === 'ads';
  const lines = body.slice(headerRow + 1);

  // ----- columns that must be there
  const cell = (r, f) => (map[f] == null ? '' : (r.cells[map[f]] ?? ''));
  const missing = FIELDS[section].filter((f) => f.required && map[f.key] == null && !filledIn(f.key));
  function filledIn(k) {
    if (k === 'month') return Boolean(month);
    if (k === 'format') return platform === 'tiktok';
    if (k === 'date_end') return true;
    if (k === 'date_start') return Boolean(choices.period);
    return false;
  }
  if (isAds && map.date_start == null && !choices.period) {
    out.needs.push({ what: 'period' });
  }
  const ask = missing.filter((f) => !(isAds && f.key === 'date_start'));
  if (section === 'daily' && !ask.length && !FIELDS.daily.some((f) => f.key !== 'day' && map[f.key] != null)) ask.push(FIELDS.daily[1]);
  if (ask.length) {
    out.needs.push({ what: 'columns', fields: ask.map((f) => f.key) });
    return { ...out, error: `This file doesn't look like the right one: no column for ${ask.map((f) => f.names[0]).join(', ')}.` };
  }

  // ----- the wrong kind of export
  if (isMeta) {
    const view = titles.indexOf('date');
    if (view >= 0 && lines.some((r) => r.cells[view] && !/lifetime|seumur|total/i.test(r.cells[view]))) {
      return stop('This export has one row per day. Export again with "Lifetime" as the data view.');
    }
  }
  if (isAds) {
    const sub = titles.findIndex((t) => ['ad set name', 'ad name', 'ad group name'].includes(t));
    if (sub >= 0 && lines.some((r) => r.cells[sub])) return stop('This is an export of ad sets or ads. Open the Campaigns tab and export again.');
    const cur = out.headers.map((h) => String(h).match(/^(?:amount spent|spend|cost)\s*\(([a-z]{3})\)$/i)?.[1]).find(Boolean)
      ?? lines.map((r) => r.cells[titles.indexOf('currency')]).find(Boolean);
    if (cur && !/^(idr|rp)$/i.test(cur)) return stop(`The amounts in this file are in ${cur.toUpperCase()}. The dashboard shows Rupiah.`);
  }

  // ----- how dates are written
  const dateCols = FIELDS[section].filter((f) => ['day', 'month'].includes(f.type) && map[f.key] != null).map((f) => map[f.key]);
  const dateValues = lines.flatMap((r) => dateCols.map((c) => r.cells[c]));
  const slashes = dateValues.some((v) => /^\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}/.test(v ?? ''));
  const seen = slashOrder(dateValues);
  const usual = isMeta || (isAds && platform === 'meta' && out.kind !== 'template') ? 'mdy' : 'dmy';
  const order = choices.dateOrder ?? seen ?? usual;
  if (slashes && !seen && !choices.dateOrder) {
    out.notes.push(`Dates like 03/04/2026 are read as ${order === 'mdy' ? 'month/day' : 'day/month'}/year. Change it below if that is wrong.`);
    out.needsDateOrder = true;
  }
  const zone = choices.zone ?? (isMeta ? 'America/Los_Angeles' : 'Asia/Jakarta');
  if (isMeta) out.notes.push(zone === 'America/Los_Angeles' ? 'Meta writes post times in Pacific time (US). They are changed to WIB.' : 'Post times are taken as WIB.');
  const comma = delimiter === ';';

  // ----- one account per file
  const userCol = titles.findIndex((t) => t === 'account username' || t === 'nama pengguna akun');
  const wanted = handle?.toLowerCase();
  if (userCol >= 0) {
    const names = [...new Set(lines.map((r) => r.cells[userCol]?.toLowerCase()).filter(Boolean))];
    if (names.length === 1) [out.account] = names;
    else if (names.length > 1 && wanted && names.includes(wanted)) {
      out.account = wanted;
      out.notes.push(`This file has ${names.length} accounts. Only the rows of @${wanted} are used.`);
    } else if (names.length > 1) return stop(`This file is from ${names.map((n) => `@${n}`).join(', ')}, not from @${handle}.`);
  }
  if (out.account && wanted && out.account.toLowerCase() !== wanted) return stop(`This file is from @${out.account}, not from @${handle}. Switch to the right account, or drop the right file.`);

  // ----- the rows
  const parts = section.startsWith('audience_') && section !== 'audience_note' ? lines.map((r) => parseNumber(cell(r, 'percent'), { comma })).filter((n) => Number.isFinite(n)) : [];
  const asShare = parts.length > 0 && !lines.some((r) => /%/.test(cell(r, 'percent'))) && Math.max(...parts) <= 1 && parts.reduce((s, n) => s + n, 0) <= 1.02;
  const askTypes = new Set();
  for (const r of lines) {
    if (userCol >= 0 && out.account && r.cells[userCol] && r.cells[userCol].toLowerCase() !== out.account.toLowerCase()) {
      out.skipped += 1;
      continue;
    }
    // totals and half-filled template lines
    if (isAds && (!cell(r, 'campaign') || (/^(grand )?total\b/i.test(cell(r, 'campaign')) && !parseDate(cell(r, 'date_start'), { order, today })))) { out.skipped += 1; continue; }
    if (section === 'summary' && !cell(r, 'head') && !cell(r, 'body')) { out.skipped += 1; continue; }
    if (section === 'audience_note' && !cell(r, 'body')) { out.skipped += 1; continue; }
    if (section.startsWith('audience_') && section !== 'audience_note' && !cell(r, 'percent')) { out.skipped += 1; continue; }
    if (['daily', 'targets'].includes(section) && FIELDS[section].every((f) => ['day', 'month', 'result_type'].includes(f.key) || cell(r, f.key) === '')) { out.skipped += 1; continue; }
    if (section === 'posts' && !cell(r, 'permalink') && !cell(r, 'published_on')) { out.skipped += 1; continue; }

    const row = {};
    const bad = [];
    for (const f of FIELDS[section]) {
      const raw = cell(r, f.key);
      if (raw === '') continue;
      if (f.type === 'count' || f.type === 'number') {
        const n = parseNumber(raw, { whole: f.type === 'count', comma });
        if (Number.isNaN(n)) bad.push(`${f.names[0]} "${raw.slice(0, 30)}" is not a number`);
        else if (n !== null) row[f.key] = f.key === 'percent' && asShare ? Math.round(n * 10000) / 100 : n;
      } else if (f.type === 'day') {
        if (f.key === 'ends_on' && !/\d/.test(raw)) continue; // "Ongoing"
        const d = parseDate(raw, { order, today });
        if (!d) bad.push(`${f.names[0]} "${raw.slice(0, 30)}" is not a date`);
        else if (f.key === 'published_on') {
          const w = toWIB(d.date, d.time, zone);
          row.published_on = w.date;
          if (w.time) row.published_time = w.time;
        } else row[f.key] = d.date;
      } else if (f.type === 'month') {
        const m = parseMonth(raw, { order, today });
        if (!m) bad.push(`${f.names[0]} "${raw.slice(0, 30)}" is not a month`);
        else row.month = m;
      } else if (f.type === 'time') {
        const t = raw.match(/^(\d{1,2})[:.](\d{2})/);
        if (t && +t[1] < 24 && +t[2] < 60) row[f.key] = `${pad(t[1])}:${t[2]}`;
        else bad.push(`Time "${raw.slice(0, 30)}" is not a time`);
      } else if (f.type === 'choice') {
        const c = choiceOf(section, f.key, raw);
        if (c) row[f.key] = c;
      } else if (f.type === 'link') row[f.key] = raw.replace(/^http:/i, 'https:').replace(/^(?!https:)/i, 'https://').split(/[?#]/)[0];
      else if (f.key.endsWith('_id')) {
        if (!/e\+/i.test(raw)) row[f.key] = raw.replace(/^'/, ''); // Excel damages long IDs (1.80E+16); the link identifies the post
      } else row[f.key] = raw.replace(/^'(?=[=+\-@])/, '');
    }
    if (section.startsWith('audience_') || ['targets', 'summary'].includes(section)) row.month = row.month ?? month;
    if (section === 'audience_country' && row.label) row.label = countryName(row.label);
    if (section === 'daily' && isDailyTikTok(titles)) {
      const sum = ['likes', 'comments', 'shares'].map((t) => parseNumber(r.cells[titles.indexOf(t)], { whole: true }));
      if (row.interactions == null && sum.every((n) => Number.isFinite(n))) row.interactions = sum[0] + sum[1] + sum[2];
    }
    if (section === 'posts' && !row.format) row.format = platform === 'tiktok' ? 'video' : 'other';
    if (isAds) {
      if (map.date_start == null && choices.period) [row.date_start, row.date_end] = [choices.period.from, choices.period.to];
      if (titles[map.date_start] === 'day' || titles[map.date_start] === 'by day' || !row.date_end) row.date_end = row.date_start;
      if (row.spend == null) row.spend = 0;
      const label = map.result_type != null ? r.cells[map.result_type] : '';
      if (label && !Object.values(RESULT_NAMES).some((n) => n.toLowerCase() === key(label))) row.result_label = label.slice(0, 120);
      if (!row.result_type && row.results > 0) {
        const t = choices.resultTypes?.[row.campaign.toLowerCase()];
        if (t) row.result_type = t;
        else askTypes.add(row.campaign);
      }
      if (row.budget != null && !row.budget_kind) delete row.budget;
    }
    if (bad.length) out.problems.push({ row: r.line, message: `${bad.join('. ')}.` });
    out.rows.push(row);
    out.lines.push(r.line);
  }
  if (askTypes.size) out.needs.push({ what: 'resultTypes', campaigns: [...askTypes] });
  if (isTikTok) out.kind = 'tiktok-posts';
  else if (isMeta) out.kind = 'meta-posts';
  return finish(out);
}

const isDailyTikTok = (titles) => titles.includes('video views') && ['likes', 'comments', 'shares'].every((t) => titles.includes(t));

function finish(out) {
  if (out.needs.length) return { ...out, ok: false };
  if (!out.rows.length) return { ...out, ok: false, error: out.problems.length ? 'No row of this file can be read.' : 'This file has no numbers for this section.' };
  if (out.rows.length > MAX_ROWS) return { ...out, ok: false, error: `This file has ${out.rows.length} rows. One upload can have at most ${MAX_ROWS}; export a shorter period.` };
  return { ...out, ok: out.problems.length === 0 };
}

/** Several files for Account results (one per chart, or TikTok's Overview + Followers) -> one list, one row per day. */
export function mergeDays(lists) {
  const days = new Map();
  for (const rows of lists) for (const r of rows) days.set(r.day, { ...(days.get(r.day) ?? {}), ...r });
  return [...days.values()].sort((a, b) => a.day.localeCompare(b.day));
}
