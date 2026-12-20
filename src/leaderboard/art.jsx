// The Leaderboard's drawings (update v9, file 06). Every picture is built from the same three
// pieces: a flat solid shape in one strong colour, a pane of frosted glass over part of it (a
// violet-to-blue gradient; the solid colour shows through blurred), and white accents on top
// (thick round-capped strokes, small "x" marks, dots). Colours: the Beyondcy green, the Reels
// orange where the picture is about Reels, heat or urgency, the Feed violet for the glass, gold
// only for the trophy. They are drawings, not emoji, so they look the same on every device.
import { useId } from 'react';

const GREEN = '#9ECD59';
const ORANGE = '#FF8A3D';
const WHITE = '#EEECF4';
export const GOLD = '#F2C76B';

const uid = (id) => `a${id.replace(/[^a-zA-Z0-9]/g, '')}`;

/**
 * The glass recipe (06 §3). `solid`: the solid shape(s); `pane(props)`: returns the glass shape
 * with those props; children: the white accents. `blur` suits the grid (6 on 120, 1.6 on 28).
 */
function Glass({ id, solid, pane, blur = 6, children }) {
  return (
    <>
      <defs>
        <linearGradient id={`${id}g`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#8F7CF7" />
          <stop offset="1" stopColor="#4F5BD5" />
        </linearGradient>
        <linearGradient id={`${id}e`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity=".55" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <clipPath id={`${id}c`}>{pane({})}</clipPath>
        <filter id={`${id}f`} x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur stdDeviation={blur} />
        </filter>
      </defs>
      {solid}
      {pane({ fill: `url(#${id}g)`, opacity: 0.62 })}
      <g clipPath={`url(#${id}c)`} opacity=".9">
        <g filter={`url(#${id}f)`}>{solid}</g>
      </g>
      {pane({ fill: 'none', stroke: `url(#${id}e)`, strokeWidth: blur > 3 ? 1.2 : 0.6 })}
      {children}
    </>
  );
}

const stroke = (w) => ({ fill: 'none', stroke: WHITE, strokeWidth: w, strokeLinecap: 'round', strokeLinejoin: 'round' });
/** A small "x" accent: two short strokes. */
const Cross = ({ x, y, r = 4, w = 3 }) => <path d={`M${x - r} ${y - r}l${2 * r} ${2 * r}M${x + r} ${y - r}l${-2 * r} ${2 * r}`} {...stroke(w)} />;

// ------------------------------------------------------------------ no. 1: posts going live (Team uploads)
export function PostsLiveArt({ size = 120, className = '' }) {
  const id = uid(useId());
  return (
    <svg className={`lb-art ${className}`} viewBox="0 0 120 120" width={size} height={size} aria-hidden="true" focusable="false">
      <Glass
        id={id}
        solid={
          <g>
            <rect x="24" y="34" width="46" height="66" rx="11" fill={GREEN} transform="rotate(-9 47 67)" />
            <circle cx="92" cy="92" r="13" fill={GREEN} />
          </g>
        }
        pane={(p) => <rect x="50" y="50" width="52" height="52" rx="13" transform="rotate(8 76 76)" {...p} />}
      >
        <g className="lb-art-rise">
          <path d="M66 82V20" {...stroke(6)} />
          <path d="M50 34l16-16 16 16" {...stroke(6)} />
        </g>
        <g className="lb-art-twinkle">
          <Cross x={100} y={30} r={5} w={4} />
        </g>
        <circle cx="24" cy="24" r="4" fill={WHITE} />
        <path d="M34 60h18M34 72h10" {...stroke(4)} opacity=".9" />
      </Glass>
    </svg>
  );
}

// ------------------------------------------------------------------ no. 3: the ten belt icons (28 × 28) and the gate
const ICONS = {
  clapperboard: {
    color: GREEN,
    solid: (c) => (
      <g fill={c}>
        <rect x="3.5" y="11" width="21" height="13.5" rx="3.2" />
        <rect x="3" y="4.5" width="21" height="5.2" rx="2" transform="rotate(-11 3 9.7)" />
      </g>
    ),
    pane: (p) => <rect x="13" y="13.5" width="13" height="12" rx="3" {...p} />,
    accents: <path d="M8.2 6.6l1.6 2.6M13.6 5.6l1.6 2.6M7 16.5h4" {...stroke(1.7)} />,
  },
  camera: {
    color: ORANGE,
    solid: (c) => (
      <g fill={c}>
        <rect x="2.5" y="9" width="23" height="15.5" rx="4.2" />
        <rect x="8.5" y="4.8" width="8.5" height="6" rx="2.2" />
      </g>
    ),
    pane: (p) => <circle cx="15" cy="16.8" r="6.2" {...p} />,
    accents: (
      <>
        <circle cx="15" cy="16.8" r="2.6" {...stroke(1.7)} />
        <circle cx="22" cy="12.4" r="1.1" fill={WHITE} />
      </>
    ),
  },
  pencil: {
    color: GREEN,
    solid: (c) => <path d="M8 20L20 8" fill="none" stroke={c} strokeWidth="8" strokeLinecap="round" />,
    pane: (p) => <rect x="12.5" y="2.5" width="12.5" height="12.5" rx="3.4" transform="rotate(8 19 9)" {...p} />,
    accents: (
      <>
        <path d="M4.2 23.8l1.7-4.8 3.1 3.1z" fill={WHITE} />
        <path d="M11.5 16.5l5-5" {...stroke(1.7)} />
      </>
    ),
  },
  bulb: {
    color: ORANGE,
    solid: (c) => (
      <g fill={c}>
        <circle cx="14" cy="11.5" r="8.5" />
        <rect x="10.2" y="19" width="7.6" height="6.2" rx="2.2" />
      </g>
    ),
    pane: (p) => <circle cx="17.5" cy="14.5" r="6.2" {...p} />,
    accents: <path d="M11.4 22.6h5.2M10.5 10.5a4 4 0 013.5-3.4" {...stroke(1.7)} />,
  },
  phone: {
    color: GREEN,
    solid: (c) => <rect x="7.5" y="2.5" width="13" height="23" rx="3.8" fill={c} />,
    pane: (p) => <rect x="11.5" y="8.5" width="13.5" height="12" rx="3.2" transform="rotate(7 18 14.5)" {...p} />,
    accents: (
      <>
        <path d="M12 22.4h4" {...stroke(1.7)} />
        <circle cx="14" cy="5.6" r=".9" fill={WHITE} />
      </>
    ),
  },
  megaphone: {
    color: ORANGE,
    solid: (c) => <path d="M4.5 12L18 5.5v17L4.5 16.5z" fill={c} stroke={c} strokeWidth="3" strokeLinejoin="round" />,
    pane: (p) => <circle cx="19.2" cy="14" r="5.8" {...p} />,
    accents: <path d="M24.6 9.4l1.6-1.4M25.4 14h2M24.6 18.6l1.6 1.4M7.5 19.5l1.4 4" {...stroke(1.7)} />,
  },
  palette: {
    color: GREEN,
    solid: (c) => <path d="M14 3.5c6.2 0 11 4.2 11 9.6 0 3.6-2.6 5.4-5.6 5.4h-1.8c-1.5 0-2.2 1.5-1.4 2.7.9 1.4.2 3.3-2.2 3.3C7.8 24.5 3 19.9 3 14S7.8 3.5 14 3.5z" fill={c} />,
    pane: (p) => <circle cx="19.6" cy="19.4" r="5.6" {...p} />,
    accents: (
      <g fill={WHITE}>
        <circle cx="9" cy="10" r="1.6" />
        <circle cx="14.6" cy="8" r="1.6" />
        <circle cx="7.6" cy="15.8" r="1.6" />
      </g>
    ),
  },
  scissors: {
    color: ORANGE,
    solid: (c) => (
      <g fill="none" stroke={c} strokeWidth="3.4">
        <circle cx="7.5" cy="8" r="3.8" />
        <circle cx="7.5" cy="20" r="3.8" />
      </g>
    ),
    pane: (p) => <rect x="11" y="8.5" width="11" height="11" rx="3" transform="rotate(10 16.5 14)" {...p} />,
    accents: <path d="M10.6 10.2L25 20M10.6 17.8L25 8" {...stroke(2)} />,
  },
  music: {
    color: GREEN,
    solid: (c) => (
      <g fill={c}>
        <ellipse cx="8.6" cy="20.6" rx="5" ry="4" transform="rotate(-18 8.6 20.6)" />
        <ellipse cx="20.6" cy="17.8" rx="5" ry="4" transform="rotate(-18 20.6 17.8)" />
      </g>
    ),
    pane: (p) => <rect x="10.5" y="2.8" width="15.5" height="9" rx="3" transform="rotate(-12 18 7)" {...p} />,
    accents: <path d="M12.8 19.6V7.4l12-2.8v12.2" {...stroke(1.9)} />,
  },
  rocket: {
    color: ORANGE,
    solid: (c) => (
      <g fill={c} transform="rotate(42 14 14)">
        <path d="M14 1.5c4 3.2 5.5 7.6 5.5 12V20h-11v-6.500c0-4.4 1.5-8.800 5.5-12z" />
        <path d="M8.500 14.500L4.500 20h4zM19.500 14.500l4 5.500h-4z" />
      </g>
    ),
    pane: (p) => <circle cx="16.800" cy="11.200" r="4.600" {...p} />,
    accents: <path d="M6.200 18.600l-2.600 2.600M9 21.800l-1.800 3M5 23l-1.200 1.200" {...stroke(1.7)} />,
  },
};

/** The ten icons, in the order of the brief (04 §3). */
export const BELT_ICONS = ['clapperboard', 'camera', 'pencil', 'bulb', 'phone', 'megaphone', 'palette', 'scissors', 'music', 'rocket'];

export function BeltIcon({ name, size = 28 }) {
  const id = uid(useId());
  const icon = ICONS[name] ?? ICONS.clapperboard;
  return (
    <svg viewBox="0 0 28 28" width={size} height={size} aria-hidden="true" focusable="false">
      <Glass id={id} blur={1.7} solid={icon.solid(icon.color)} pane={icon.pane}>
        {icon.accents}
      </Glass>
    </svg>
  );
}

/** The "going live" gate: a glass arch with a white up-arrow, a green glow behind it. */
export function GateArt({ width = 40, height = 52 }) {
  const id = uid(useId());
  return (
    <svg viewBox="0 0 40 52" width={width} height={height} aria-hidden="true" focusable="false">
      <Glass id={id} blur={3.4} solid={<circle cx="20" cy="34" r="13" fill={GREEN} />} pane={(p) => <path d="M5 52V21a15 15 0 0130 0v31z" {...p} />}>
        <path d="M20 37V17M12.5 24.500L20 17l7.500 7.500" {...stroke(3.4)} />
      </Glass>
    </svg>
  );
}

// ------------------------------------------------------------------ no. 4: the crown on the busiest bar
export function CrownArt({ size = 24 }) {
  const id = uid(useId());
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" focusable="false">
      <Glass
        id={id}
        blur={1.5}
        solid={<path d="M3.500 18.500L5 7.500l5 4.500 2-7.500 2 7.500 5-4.500 1.500 11z" fill={ORANGE} stroke={ORANGE} strokeWidth="1.800" strokeLinejoin="round" />}
        pane={(p) => <rect x="9" y="12" width="12.500" height="9" rx="2.600" transform="rotate(6 15 16.500)" {...p} />}
      >
        <g fill={WHITE}>
          <circle cx="12" cy="3.400" r="1.300" />
          <circle cx="4.600" cy="6" r="1.100" />
          <circle cx="19.400" cy="6" r="1.100" />
        </g>
      </Glass>
    </svg>
  );
}

// ------------------------------------------------------------------ no. 5: the streak flame, the calendar sheet
/** Grey when the streak is 0, orange when lit; `flicker` from 5 days on. */
export function FlameArt({ size = 26, lit = true, flicker = false }) {
  const id = uid(useId());
  const c = lit ? ORANGE : '#6F6C7D';
  return (
    <svg className={`lb-flame${flicker ? ' is-flicker' : ''}`} viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" focusable="false">
      {lit ? (
        <Glass id={id} blur={1.5} solid={<path d="M12.500 1.500c.6 4.400 6.500 6.300 6.500 12.300A7 7 0 015 13.800c0-3.300 2.300-4.500 3-7.800 1.400 1.300 1.800 2.500 1.900 3.900 1.400-1.900 2.400-4.500 2.600-8.400z" fill={c} />} pane={(p) => <circle cx="13.800" cy="16" r="5" {...p} />}>
          <path d="M11.500 18.200c-1.300-.6-1.900-1.900-1.600-3.300" {...stroke(1.500)} />
        </Glass>
      ) : (
        <path d="M12.500 1.500c.6 4.400 6.500 6.300 6.500 12.300A7 7 0 015 13.800c0-3.300 2.300-4.500 3-7.800 1.400 1.300 1.800 2.500 1.900 3.900 1.400-1.900 2.400-4.500 2.600-8.400z" fill={c} opacity=".7" />
      )}
    </svg>
  );
}

export function CalendarSheetArt({ size = 64, className = '' }) {
  const id = uid(useId());
  return (
    <svg className={`lb-art ${className}`} viewBox="0 0 64 64" width={size} height={size} aria-hidden="true" focusable="false">
      <Glass
        id={id}
        blur={3.400}
        solid={<rect x="9" y="12" width="40" height="42" rx="9" fill={GREEN} transform="rotate(-8 29 33)" />}
        pane={(p) => <rect x="24" y="26" width="32" height="30" rx="8" transform="rotate(6 40 41)" {...p} />}
      >
        <path d="M32 42l5 5 10-11" {...stroke(4)} />
        <path d="M20 9v8M36 7v8" {...stroke(3.400)} />
        <g className="lb-art-twinkle">
          <Cross x={54} y={14} r={3} w={2.600} />
        </g>
      </Glass>
    </svg>
  );
}

// ------------------------------------------------------------------ nos. 7 and 8: the trophy (gold only here)
/**
 * The cup-with-handles, for use inside another SVG: its base sits on (0, 0), about 26 × 30.
 * The same shape in the race, on the empty track and in Last month.
 */
export function TrophyShape() {
  return (
    <g>
      <path d="M-9 -24.500c-4.500 0-5.500 6.800 0 8.300M9 -24.500c4.500 0 5.500 6.800 0 8.300" fill="none" stroke={GOLD} strokeWidth="2.400" strokeLinecap="round" />
      <path d="M-9 -30h18v8.500a9 9 0 01-18 0z" fill={GOLD} />
      <rect x="-1.800" y="-13.500" width="3.600" height="8" fill={GOLD} />
      <rect x="-7.500" y="-6" width="15" height="6" rx="2.200" fill={GOLD} />
      <path d="M-5 -26.500v4.500" fill="none" stroke="#fff" strokeOpacity=".7" strokeWidth="1.800" strokeLinecap="round" />
    </g>
  );
}

export function TrophyArt({ size = 22, className = '' }) {
  return (
    <svg className={`lb-trophy ${className}`} viewBox="-15 -32 30 34" width={size} height={(size * 34) / 30} aria-hidden="true" focusable="false">
      <TrophyShape />
    </svg>
  );
}

// ------------------------------------------------------------------ no. 9: the white pictograms inside the badges (20px, stroke 2)
const B = { fill: 'none', stroke: '#fff', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' };
const BADGES = {
  up: <path d="M10 16V4M5 9l5-5 5 5" {...B} />,
  versus: <path d="M3 7h13M12.500 3.500L16 7l-3.500 3.500M17 13H4M7.500 9.500L4 13l3.500 3.500" {...B} />,
  hourglass: <path d="M5.500 3h9M5.500 17h9M6.500 3c0 4 7 4.500 7 7s-7 3-7 7M13.500 3c0 4-7 4.500-7 7s7 3 7 7" {...B} />,
  sun: (
    <g {...B}>
      <circle cx="10" cy="10" r="3.400" />
      <path d="M10 2v2M10 16v2M2 10h2M16 10h2M4.400 4.400l1.400 1.400M14.200 14.200l1.400 1.400M15.600 4.400l-1.400 1.400M5.800 14.200l-1.400 1.400" />
    </g>
  ),
  grid: (
    <g {...B}>
      <rect x="3.500" y="3.500" width="5" height="5" rx="1.200" />
      <rect x="11.500" y="3.500" width="5" height="5" rx="1.200" />
      <rect x="3.500" y="11.500" width="5" height="5" rx="1.200" />
      <rect x="11.500" y="11.500" width="5" height="5" rx="1.200" />
    </g>
  ),
  person: (
    <g {...B}>
      <circle cx="10" cy="6.500" r="3.200" />
      <path d="M3.800 17c.6-3.400 3-5 6.200-5s5.600 1.600 6.200 5" />
    </g>
  ),
  trophy: <path d="M6 3h8v4.500a4 4 0 01-8 0zM6 4.500H3.500c0 2.600 1 3.800 2.800 4M14 4.500h2.500c0 2.600-1 3.800-2.800 4M10 11.500V15M6.500 17h7" {...B} />,
  flag: <path d="M5 18V3M5 4h10l-2.500 3.500L15 11H5" {...B} />,
};

export function BadgeIcon({ name }) {
  return (
    <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true" focusable="false">
      {BADGES[name]}
    </svg>
  );
}

// ------------------------------------------------------------------ small glyphs for rows and chips (plain strokes)
const G = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.800, strokeLinecap: 'round', strokeLinejoin: 'round' };
const GLYPHS = {
  calendar: <path d="M4 6.500h12v9.500H4zM4 9.500h12M7 4v3M13 4v3" {...G} />,
  tick: <path d="M4.500 10.500l3.500 3.500 7.500-8" {...G} />,
  alert: <path d="M10 3.500l7 12.500H3zM10 8.500v3.500M10 14.200v.3" {...G} />,
  eye: (
    <g {...G}>
      <path d="M2.500 10c1.800-3.200 4.400-5 7.500-5s5.700 1.800 7.500 5c-1.800 3.200-4.400 5-7.500 5s-5.700-1.800-7.500-5z" />
      <circle cx="10" cy="10" r="2.300" />
    </g>
  ),
  redo: <path d="M15.500 5.500v4h-4M15.200 9.200A5.600 5.600 0 104.500 11" {...G} />,
};

export function Glyph({ name, size = 18 }) {
  return (
    <svg viewBox="0 0 20 20" width={size} height={size} aria-hidden="true" focusable="false">
      {GLYPHS[name]}
    </svg>
  );
}
