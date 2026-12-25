// From the dropped files to the rows the database checks (update v10, file 01 §4). Pure functions, except
// fileCode() which asks the browser for a hash. Nothing here is sent anywhere.
import { FIELDS } from './boFields.js';
import { decodeBytes, mergeDays, parseCsv, readBackofficeFile } from './readFile.js';
import { columnsOf } from './template.js';

const hex = (buffer) => Array.from(new Uint8Array(buffer), (b) => b.toString(16).padStart(2, '0')).join('');
const sha256 = async (bytes) => hex(await crypto.subtle.digest('SHA-256', bytes));

/** The code of the file(s): SHA-256, 64 lower-case hex characters. Several files: the sorted codes, hashed again. */
export async function fileCode(list) {
  try {
    const codes = await Promise.all(list.map(sha256));
    return codes.length === 1 ? codes[0] : await sha256(new TextEncoder().encode(codes.sort().join('')));
  } catch {
    return null; // no crypto in this browser: only the "this exact file" warning is lost
  }
}

/** The name an upload gets: the file, or the files (the database keeps 200 characters). */
export const filesLabel = (files) => files.map((f) => f.name).join(', ').slice(0, 200);

/** What a column holds, for "Which column is Views?": its title and the first three values. */
export function columnExamples(bytes, headers, count = 3) {
  const rows = parseCsv(decodeBytes(bytes)).rows.filter((r) => r.some((x) => x !== '') && !/^#/.test(r[0]));
  const at = rows.findIndex((r) => r.length === headers.length && r.every((x, i) => x === headers[i]));
  const next = rows.slice(at + 1, at + 1 + count);
  return headers.map((title, index) => ({ index, title: title || `Column ${index + 1}`, examples: next.map((r) => r[index]).filter(Boolean) }));
}

/**
 * False for a picture, a video or a program, whatever its name says: no text has the character 0 in it.
 * (Meta's files in UTF-16 are full of zero bytes, but not any more once they are decoded.)
 */
export const looksLikeText = (bytes) => !decodeBytes(bytes.subarray(0, 4000)).includes('\0');

function readOne({ name, bytes }, place, choices) {
  if (looksLikeText(bytes)) return readBackofficeFile({ name, bytes }, place, choices);
  // the reader knows an Excel file and a PDF by their first two bytes, and has its own sentence for them
  const read = readBackofficeFile({ name, bytes: bytes.subarray(0, 2) }, place, choices);
  return /Excel|PDF/.test(read.error ?? '') ? read : { ...read, needs: [], error: 'This is not a CSV file. Export the numbers as CSV, and drop that file.' };
}

/**
 * Reads every file with the answers given so far and puts the rows together.
 *
 * files:   [{ name, bytes, choices }]
 * place:   { section, platform, handle, month: 'YYYY-MM-01', today }
 * leftOut: Set of ids of rows the admin left out ("0:14" = file 1, line 14; "day 2026-12-03")
 * unticked: Set of campaign names (lower case) that are not this account's
 *
 * -> { error, questions, reads, campaigns, problems, rows, places }
 *    error      a file that can't be used, with its name when there are more ("views.csv: This file is empty.")
 *    questions  [{ file, name, what, … }], see readBackofficeFile
 *    problems   [{ id, file, line, message }]: rows of the file that can't be read
 *    places     places[i] = { id, line } of rows[i], for the database's errors
 */
export function prepareUpload(files, place, { leftOut = new Set(), unticked = new Set() } = {}) {
  const several = files.length > 1;
  // campaigns of another brand need no answer: they are left out below
  const others = Object.fromEntries([...unticked].map((name) => [name, 'other']));
  const reads = files.map((f) => readOne(f, place, { ...f.choices, resultTypes: { ...others, ...f.choices?.resultTypes } }));
  const questions = reads.flatMap((r, file) => r.needs.map((need) => ({ file, name: files[file].name, ...need })));
  const failed = reads.findIndex((r) => r.error && !r.needs.length);
  const out = { error: null, questions, reads, campaigns: [], problems: [], rows: [], places: [] };
  if (failed >= 0) return { ...out, error: several ? `${files[failed].name}: ${reads[failed].error}` : reads[failed].error };

  if (place.section === 'ads') {
    const seen = new Map();
    for (const row of reads[0].rows) {
      const id = row.campaign?.toLowerCase();
      if (!id) continue;
      const c = seen.get(id) ?? { id, name: row.campaign, spend: 0, rows: 0 };
      seen.set(id, { ...c, spend: c.spend + (Number.isFinite(row.spend) ? row.spend : 0), rows: c.rows + 1 });
    }
    out.campaigns = [...seen.values()].sort((a, b) => b.spend - a.spend);
  }
  const wanted = (row) => !row.campaign || !unticked.has(row.campaign.toLowerCase());

  const lists = reads.map((r, file) =>
    r.rows.map((row, i) => ({ row, line: r.lines[i], id: r.lines[i] == null ? `day ${row.day}` : `${file}:${r.lines[i]}` })).filter((x) => wanted(x.row) && (several || !leftOut.has(x.id))),
  );
  out.problems = reads.flatMap((r, file) =>
    r.problems
      .filter((p) => p.row == null || lists[file].some((x) => x.line === p.row))
      .map((p) => ({ id: p.row == null ? `${file}:${p.message}` : `${file}:${p.row}`, file, name: files[file].name, line: p.row, message: p.message }))
      .filter((p) => !leftOut.has(p.id)),
  );
  // several files are one row per day together, so a line number no longer says which row it is
  const kept = several
    ? mergeDays(lists.map((list) => list.filter((x) => !leftOut.has(x.id)).map((x) => x.row))).map((row) => ({ row, line: null, id: `day ${row.day}` })).filter((x) => !leftOut.has(x.id))
    : lists[0] ?? [];
  out.rows = kept.map((x) => x.row);
  out.places = kept.map(({ id, line }) => ({ id, line }));
  return out;
}

/**
 * The fields of the template that no column of this file was found for: ['reach', 'saves']. Our own templates and
 * Meta's chart files have none to look for; the time comes with the date, and a missing format is filled in.
 */
export function notFound(section, read) {
  if (['template', 'meta-chart'].includes(read.kind) || !Object.keys(read.mapping).length) return [];
  return columnsOf(section).map((c) => c.key).filter((key) => read.mapping[key] == null && !['published_time', 'month', 'format', 'date_end'].includes(key));
}

/** The account a file says it is from (its Instagram name), for the database's own check. */
export const accountOf = (reads) => reads.map((r) => r.account).find(Boolean) ?? null;

/** 'views' -> 'Views', the way the check screen names a column that is missing */
export function fieldTitle(section, key) {
  const name = FIELDS[section].find((f) => f.key === key)?.names[0] ?? key;
  return name.charAt(0).toUpperCase() + name.slice(1);
}

// ------------------------------------------------------------------ campaigns of other brands, remembered in this browser
const storeKey = (brandId, platform) => `byc.bo.unticked.${brandId}.${platform}`;
export function readUnticked(brandId, platform) {
  try {
    const list = JSON.parse(localStorage.getItem(storeKey(brandId, platform)) ?? '[]');
    return new Set(Array.isArray(list) ? list.filter((x) => typeof x === 'string') : []);
  } catch {
    return new Set();
  }
}
/** Names that aren't in this file keep their state. */
export function rememberUnticked(brandId, platform, unticked, inFile) {
  try {
    const next = readUnticked(brandId, platform);
    inFile.forEach((id) => (unticked.has(id) ? next.add(id) : next.delete(id)));
    localStorage.setItem(storeKey(brandId, platform), JSON.stringify([...next].slice(-500)));
  } catch {
    /* private mode: they start ticked again next time */
  }
}

/** A question stays on the check screen after its answer, so it can still be changed: old ones + the new ones. */
export function mergeQuestions(asked, questions) {
  const out = [...asked];
  for (const q of questions) {
    const at = out.findIndex((x) => x.file === q.file && x.what === q.what);
    if (at < 0) out.push(q);
    else {
      const both = (key) => (out[at][key] ? { [key]: [...new Set([...out[at][key], ...q[key]])] } : {});
      out[at] = { ...out[at], ...both('fields'), ...both('campaigns') };
    }
  }
  return out;
}
