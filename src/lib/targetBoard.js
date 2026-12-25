// The new top of the Targets page (update v10, file 07): the month's total, the blocks per day and one
// progress card per person. Pure functions; the counting rules are progress.js and control.js, unchanged.
import { isOverdue, overdueDays } from './control.js';
import { groupStats, personLanes, targetsForMonth } from './progress.js';
import { addDays, daysInMonth, isInMonth } from './time.js';

export const MAX_BLOCKS = 14;
export const MIN_BLOCKS = 6;

/**
 * One column per day of the month.
 *   uploaded  pieces Uploaded with this publish date  -> lit blocks
 *   open      pieces with this publish date that aren't Uploaded yet -> outlined blocks on top
 * `rows` is how many blocks high the graph is. Days with more pieces than that show the real number in the label.
 */
export function dayBlocks(items, month, today) {
  const n = daysInMonth(month);
  const days = Array.from({ length: n }, (_, i) => ({ day: i + 1, date: `${month}-${String(i + 1).padStart(2, '0')}`, uploaded: 0, reels: 0, feed: 0, open: 0, late: 0 }));
  for (const item of items) {
    if (!isInMonth(item.publish_date, month)) continue;
    const d = days[Number(item.publish_date.slice(8, 10)) - 1];
    if (item.status === 'uploaded') {
      d.uploaded += 1;
      if (item.type === 'reels') d.reels += 1;
      else if (item.type === 'feed') d.feed += 1;
    } else {
      d.open += 1;
      if (isOverdue(item, today)) d.late += 1;
    }
  }
  const most = Math.max(0, ...days.map((d) => d.uploaded + d.open));
  const rows = Math.min(MAX_BLOCKS, Math.max(MIN_BLOCKS, most));
  for (const d of days) {
    d.lit = Math.min(d.uploaded, rows);
    d.outlined = Math.min(d.open, rows - d.lit);
    d.when = d.date < today ? 'past' : d.date === today ? 'today' : 'future';
  }
  const todayDay = today.slice(0, 7) === month ? Number(today.slice(8, 10)) : null;
  // where the marker rests: today, or the busiest day of a month that is over, or the 1st of a month that hasn't started
  const best = days.reduce((a, b) => (b.uploaded > a.uploaded ? b : a), days[0]);
  const rest = todayDay ?? (month < today.slice(0, 7) ? best.day : 1);
  return { days, rows, total: days.reduce((s, d) => s + d.uploaded, 0), rest };
}

export const SEGMENTS = [
  { key: 'overdue', label: 'Overdue' },
  { key: 'revision', label: 'In revision' },
  { key: 'notStarted', label: 'Not started' },
  { key: 'planned', label: 'Planned' },
  { key: 'review', label: 'Done, waiting for review' },
  { key: 'uploaded', label: 'Uploaded' },
  { key: 'missing', label: 'Not made yet' },
];

/**
 * Every piece of a person's month in exactly one group. Overdue wins over the status, so a late piece in revision is
 * counted once, under Overdue. "Not made yet" = pieces of the target that don't exist in the tracker at all.
 */
export function segmentsOf(items, month, today, target) {
  const g = { overdue: [], revision: [], notStarted: [], planned: [], review: [], uploaded: [] };
  let undated = 0;
  for (const item of items) {
    if (!item.publish_date) {
      if (item.status !== 'uploaded') undated += 1;
      continue;
    }
    if (!isInMonth(item.publish_date, month)) continue;
    if (item.status === 'uploaded') g.uploaded.push(item);
    else if (item.status === 'done') g.review.push(item);
    else if (isOverdue(item, today)) g.overdue.push(item);
    else if (item.status === 'revision') g.revision.push(item);
    else if (item.status === 'planned') g.planned.push(item);
    else g.notStarted.push(item);
  }
  const byDate = (a, b) => a.publish_date.localeCompare(b.publish_date);
  for (const list of Object.values(g)) list.sort(byDate);
  const made = Object.values(g).reduce((s, l) => s + l.length, 0);
  return { ...g, missing: Math.max(0, (target ?? 0) - made), undated };
}

/**
 * What to rush, most urgent first: late pieces (longest late first), then pieces in revision, then pieces due today
 * or in the next 3 days that aren't done yet.
 */
export function rushList(seg, today) {
  const soon = addDays(today, 3);
  const why = (item, reason) => ({ item, reason, late: overdueDays(item, today) });
  return [
    ...seg.overdue.map((i) => why(i, 'overdue')),
    ...seg.revision.map((i) => why(i, 'revision')),
    ...[...seg.notStarted, ...seg.planned].filter((i) => i.publish_date >= today && i.publish_date <= soon).sort((a, b) => a.publish_date.localeCompare(b.publish_date)).map((i) => why(i, 'soon')),
  ];
}

/** One card per person: those with a target or content this month, the most open work first. */
export function staffCards({ items, people, targets, month, today, nameOf = null }) {
  return personLanes({ items, people, targets, month, today, nameOf })
    .map((lane) => {
      const mine = items.filter((i) => i.pic_id === lane.profileId);
      const target = lane.target?.total ?? null;
      const done = lane.uploaded.total;
      const seg = segmentsOf(mine, month, today, target);
      return {
        id: lane.profileId, name: lane.label, target, done, left: target == null ? null : Math.max(0, target - done), over: lane.over,
        share: target ? Math.min(1, done / target) : 0, pace: lane.pace, status: lane.status, mixNote: lane.mixNote, seg, rush: rushList(seg, today),
      };
    })
    .filter((c) => c.target != null || c.done > 0 || SEGMENTS.some((s) => Array.isArray(c.seg[s.key]) && c.seg[s.key].length))
    .sort((a, b) => b.rush.length - a.rush.length || (b.left ?? -1) - (a.left ?? -1) || a.name.localeCompare(b.name));
}

/** The month as a whole: every tracker together. */
export function monthTotal({ items, targets, month, today }) {
  const s = groupStats({ items, targetRows: targets, month, today });
  const noPic = items.filter((i) => i.status === 'uploaded' && i.pic_id == null && isInMonth(i.publish_date, month)).length;
  return { target: s.target, uploaded: s.uploaded, left: s.remaining, pace: s.pace, noPic, hasTargets: targetsForMonth(targets, month).length > 0 };
}

/** How many dots the empty part of the bar shows: one per piece that is left, at most 8. */
export const dotsLeft = (left) => Math.min(8, Math.max(0, left ?? 0));

// The target number drawn with blocks: 5 columns x 7 rows per digit, 1 = block.
export const DIGITS = {
  0: ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
  1: ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  2: ['01110', '10001', '00001', '00110', '01000', '10000', '11111'],
  3: ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  4: ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  5: ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  6: ['00110', '01000', '10000', '11110', '10001', '10001', '01110'],
  7: ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  8: ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  9: ['01110', '10001', '10001', '01111', '00001', '00010', '01100'],
};

/** The blocks of a number, in reading order of columns, with the first `share` of them lit. */
export function numberBlocks(value, share) {
  const blocks = [];
  [...String(Math.max(0, Math.round(value)))].forEach((ch, d) => {
    for (let x = 0; x < 5; x += 1) for (let y = 6; y >= 0; y -= 1) if (DIGITS[ch][y][x] === '1') blocks.push({ x: d * 6 + x, y });
  });
  const lit = Math.min(blocks.length, share > 0 ? Math.max(1, Math.floor(blocks.length * Math.min(1, share))) : 0);
  return { width: String(Math.max(0, Math.round(value))).length * 6 - 1, height: 7, blocks: blocks.map((b, i) => ({ ...b, on: i < lit })) };
}
