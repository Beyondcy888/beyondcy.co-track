// The target drawn with blocks (update v10, file 07 §2): they fill with green from left to right as the month's
// content gets uploaded, so one picture says how much there is to do and how far the team is.
import { useId, useMemo } from 'react';
import { numberBlocks } from '../lib/targetBoard.js';

const SIZES = { normal: [9, 7], small: [6, 5] };
const GAP = 2;

/** One rounded block as a path */
export const block = (x, y, w, h, r = 1.5) =>
  `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${2 * r - w}a${r} ${r} 0 0 1 ${-r} ${-r}v${2 * r - h}a${r} ${r} 0 0 1 ${r} ${-r}z`;

export function BlockNumber({ value, share, label, small = false }) {
  const id = `tbn${useId().replace(/\W/g, '')}`;
  const [w, h] = small ? SIZES.small : SIZES.normal;
  const n = useMemo(() => {
    const { width, height, blocks } = numberBlocks(value, share);
    const from = Math.min(...blocks.map((b) => b.x)); // a 1 starts with an empty column: the number stands under its label
    const draw = (list) => list.map((b) => block((b.x - from) * (w + GAP), b.y * (h + GAP), w, h)).join('');
    const lit = blocks.filter((b) => b.on);
    const edge = lit.at(-1)?.x; // the column the light has reached
    return { width: (width - from) * (w + GAP) - GAP, height: height * (h + GAP) - GAP, all: draw(blocks), lit: draw(lit.filter((b) => b.x !== edge)), head: draw(lit.filter((b) => b.x === edge)) };
  }, [value, share, w, h]);
  const box = { width: n.width, height: n.height, viewBox: `0 0 ${n.width} ${n.height}`, 'aria-hidden': true, focusable: false };
  return (
    <span className="tb-number" role="img" aria-label={label} style={{ width: n.width, height: n.height }}>
      <svg {...box}>
        <path className="tb-number-off" d={n.all} />
      </svg>
      <svg {...box} className="tb-uncover">
        <defs>
          <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="#b6db80" />
            <stop offset="1" stopColor="#9ecd59" />
          </linearGradient>
        </defs>
        <path d={n.lit} fill={`url(#${id})`} />
        <path className="tb-number-head" d={n.head} />
      </svg>
    </span>
  );
}
