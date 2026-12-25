// The executive summary as five boxes with points (update v10, file 01 §4.3). Pure functions.
import { BOX_NAMES } from './boFields.js';

/** The boxes in the dashboard's order, with the dashboard's dots. */
export const BOXES = [
  { id: 'highlights', dot: '#9ecd5a' },
  { id: 'challenges', dot: '#e98b7a' },
  { id: 'focus', dot: '#9a88cf' },
  { id: 'worked', dot: '#9ecd5a' },
  { id: 'not_worked', dot: '#e98b7a' },
].map((b) => ({ ...b, title: BOX_NAMES[b.id] }));
export const MAX_POINTS = 10;

let seq = 0;
export const newPoint = (head = '', body = '') => ({ id: `point-${++seq}`, head, body });

/** boRows() → { highlights: [point], … } */
export function boxesOf(rows) {
  const out = Object.fromEntries(BOXES.map((b) => [b.id, []]));
  [...rows]
    .map((r) => r.data)
    .sort((a, b) => a.position - b.position)
    .forEach((d) => out[d.box]?.push(newPoint(d.head, d.body ?? '')));
  return out;
}

/** → { rows, ids }: every point that says something, numbered in its order. No points left = the old ones are deleted. */
export function pointsToRows(boxes, month, stored) {
  const rows = [];
  const ids = [];
  for (const { id: box } of BOXES) {
    const points = boxes[box].filter((p) => p.head.trim() || p.body.trim());
    points.forEach((p, i) => {
      rows.push({ month, box, position: i + 1, ...(p.head.trim() ? { head: p.head.trim() } : {}), ...(p.body.trim() ? { body: p.body.trim() } : {}) });
      ids.push(p.id);
    });
  }
  if (rows.length) return { rows, ids };
  return { rows: stored.map((r) => ({ ...r.data, _delete: true })), ids: stored.map(() => null) };
}

/** What would be saved, as text: to see whether anything changed. */
export const boxesText = (boxes) => JSON.stringify(BOXES.map((b) => boxes[b.id].map((p) => [p.head.trim(), p.body.trim()]).filter(([h, t]) => h || t)));

/** The point `id` of a box goes to the place of the point `to`. */
export function movePoint(points, id, to) {
  const from = points.findIndex((p) => p.id === id);
  const at = typeof to === 'number' ? to : points.findIndex((p) => p.id === to);
  if (from < 0 || at < 0 || at >= points.length || from === at) return points;
  const next = [...points];
  next.splice(at, 0, next.splice(from, 1)[0]);
  return next;
}
