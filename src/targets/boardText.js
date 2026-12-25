// The words on the new top of the Targets page (update v10, file 07). Pure functions; the counting is in
// lib/targetBoard.js.
import { dayDiff, formatDayMonth, formatWeekdayDate, monthName } from '../lib/time.js';

export const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** What a day still has to do: ['1 late', '2 to go']. A late piece is never called just "to go". */
export const dayRest = (d) => [d.late > 0 && `${d.late} late`, d.open > d.late && `${d.open - d.late} to go`].filter(Boolean);
/** The white label of the marker: 'Sat 26 Dec' · '4 uploaded' · '2 to go' */
export const dayParts = (d) => ({ when: formatWeekdayDate(d.date), uploaded: `${d.uploaded} uploaded`, rest: dayRest(d) });
/** The same for screen readers: '26 December: 4 uploaded, 2 to go' */
export const daySpoken = (d) => `${d.day} ${monthName(d.date.slice(0, 7))}: ${[`${d.uploaded} uploaded`, ...dayRest(d)].join(', ')}`;

/** The day with the most uploads: 'Busiest day: Wed 9 Dec, 11'; null without any */
export function busiestText(days) {
  const best = days.reduce((a, b) => (b.uploaded > a.uploaded ? b : a), days[0]);
  return best?.uploaded > 0 ? `Busiest day: ${formatWeekdayDate(best.date)}, ${best.uploaded}` : null;
}

/** Which day numbers stand under the graph; today's always, and never two on top of each other. `col` = a column in px. */
export function dayNumbers(last, today, col, compact) {
  const usual = [...(compact ? [1, 10, 20] : [1, 5, 10, 15, 20, 25]), last];
  if (today == null) return usual;
  return [...usual.filter((d) => d !== today && Math.abs(d - today) * col >= 20), today].sort((a, b) => a - b);
}

/** 'in 5 days', 'today' */
export const inDays = (n) => (n === 0 ? 'today' : `in ${count(n, 'day')}`);

/** Under the name on a card: 'On pace, 6 to go in 5 days.', '3 late, 9 to go in 5 days.', 'Target reached. Well done!' */
export function cardSentence({ target, pace, seg }) {
  if (target == null) return 'No target this month.';
  if (pace.reached) return 'Target reached. Well done!';
  if (pace.phase === 'current' && seg.overdue.length) return `${seg.overdue.length} late, ${pace.toGo} to go ${inDays(pace.daysLeft)}.`;
  return `${pace.sentence}.`;
}

const CHIPS = [
  ['overdue', 'overdue'],
  ['revision', 'in revision'],
  ['notStarted', 'not started'],
  ['planned', 'planned'],
  ['review', 'to review'],
];
/** The small chips at the bottom of a card, only what isn't 0: [{ key, text }] */
export const cardChips = (seg) => [
  ...CHIPS.filter(([key]) => seg[key].length).map(([key, words]) => ({ key, text: `${seg[key].length} ${words}` })),
  ...(seg.missing ? [{ key: 'missing', text: `${seg.missing} not made yet` }] : []),
];

function dueText(date, today) {
  const n = dayDiff(date, today);
  return n === 0 ? 'due today' : n === 1 ? 'due tomorrow' : n > 1 && n <= 6 ? `due in ${n} days` : `due ${formatDayMonth(date)}`;
}
/** Why a piece is in "Rush these": 'Late by 6 days' · 'In revision, late by 2 days' · 'Due tomorrow' */
export function rushWhy({ item, late }, today) {
  const text = late > 0 ? `late by ${count(late, 'day')}` : dueText(item.publish_date, today);
  return item.status === 'revision' ? `In revision, ${text}` : text[0].toUpperCase() + text.slice(1);
}
