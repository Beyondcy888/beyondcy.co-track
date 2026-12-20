// Reels vs Feed as a tug of war (update v9, 04 §2). A rope across the card: on the left a small
// team in the Reels orange, on the right a team in the Feed violet (stick figures in the family of
// the runners, with plain round heads carrying the play mark and the grid mark). The knot shows
// who is winning. Both teams strain in a slow rhythm; when new content has arrived since this
// device last looked, the side that gained heaves hard and the knot springs to its new place.
import { useEffect, useRef, useState } from 'react';
import { prefersReducedMotion } from '../lib/motion.js';
import { BadgeIcon } from './art.jsx';
import { Card, Num, useOnScreen, useReveal } from './lbBits.jsx';
import { knotShift } from './lbText.js';

const KEY = 'beyondcy.lb.tug';
const H = 150;
const G = 134; // the ground
const ROPE = 82;
const rad = (deg) => (deg * Math.PI) / 180;

function readSeen() {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    return v && typeof v === 'object' ? v : null;
  } catch {
    return null;
  }
}
function writeSeen(month, reels, feed) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ month, reels, feed }));
  } catch {
    /* private mode: the heave simply plays again next time */
  }
}

/**
 * One puller. side −1 = left (leans back to the left), +1 = right. `x` is where the feet are.
 * `lean` degrees back from upright; waiting figures stand straight with their arms down.
 */
function Puller({ side, x, lean, waiting, color, mark }) {
  const a = rad(lean);
  const hip = { x: x + side * 36 * Math.sin(a), y: G - 36 * Math.cos(a) };
  const sh = { x: hip.x + side * 30 * Math.sin(a), y: hip.y - 30 * Math.cos(a) };
  const head = { x: sh.x + side * 15 * Math.sin(a), y: sh.y - 15 * Math.cos(a) };
  const grip = waiting ? null : { x: x - side * 36, y: ROPE };
  const line = (p, q, k) => <line key={k} x1={p.x.toFixed(1)} y1={p.y.toFixed(1)} x2={q.x.toFixed(1)} y2={q.y.toFixed(1)} />;
  return (
    <g stroke={color} strokeWidth="5" strokeLinecap="round" fill="none">
      {line(hip, { x: x - side * 15, y: G }, 'l1')}
      {line(hip, { x: x + side * 6, y: G }, 'l2')}
      {line(hip, sh, 'b')}
      {waiting ? (
        <>
          {line(sh, { x: sh.x - 7, y: sh.y + 28 }, 'a1')}
          {line(sh, { x: sh.x + 7, y: sh.y + 28 }, 'a2')}
        </>
      ) : (
        <>
          {line(sh, grip, 'a1')}
          {line(sh, { x: grip.x + side * 7, y: grip.y }, 'a2')}
        </>
      )}
      <circle cx={head.x.toFixed(1)} cy={head.y.toFixed(1)} r="11.500" fill={color} stroke="none" />
      <g transform={`translate(${head.x.toFixed(1)} ${head.y.toFixed(1)})`} stroke="none" fill="#fff">
        {mark === 'play' ? (
          <path d="M-3 -4.600v9.200L5 0z" />
        ) : (
          <>
            <rect x="-4.800" y="-4.800" width="4" height="4" rx=".900" />
            <rect x=".800" y="-4.800" width="4" height="4" rx=".900" />
            <rect x="-4.800" y=".800" width="4" height="4" rx=".900" />
            <rect x=".800" y=".800" width="4" height="4" rx=".900" />
          </>
        )}
      </g>
    </g>
  );
}

export function TugOfWar({ data, index, mode }) {
  const t = data.team;
  const [ref, shown] = useReveal();
  const onScreen = useOnScreen(ref);
  const phone = mode === 'phone';
  const W = phone ? 360 : 600;
  const C = W / 2;
  const fronts = phone ? 96 : 108; // feet of the front puller, from the centre
  const backs = fronts + 54;
  const half = (phone ? fronts : backs) + 2; // the rope's half-length, to the last pair of hands
  const empty = t.reels + t.feed === 0;

  // what this device saw last (this month only): the knot starts there, then the gain is acted out
  const [was, setWas] = useState(() => {
    const seen = readSeen();
    return seen && seen.month === data.month && Number.isFinite(seen.reels) && Number.isFinite(seen.feed) ? { reels: Math.min(seen.reels, t.reels), feed: Math.min(seen.feed, t.feed) } : { reels: t.reels, feed: t.feed };
  });
  const [heave, setHeave] = useState(null); // 'reels' | 'feed' while one side heaves hard
  const [plus, setPlus] = useState({ reels: 0, feed: 0 });
  const timers = useRef([]);

  useEffect(() => {
    if (!shown) return undefined;
    const gainR = t.reels - was.reels;
    const gainF = t.feed - was.feed;
    writeSeen(data.month, t.reels, t.feed);
    if (gainR <= 0 && gainF <= 0) {
      if (gainR < 0 || gainF < 0) setWas({ reels: t.reels, feed: t.feed }); // something was taken back: quietly
      return undefined;
    }
    if (prefersReducedMotion()) {
      setWas({ reels: t.reels, feed: t.feed });
      return undefined;
    }
    const later = (ms, fn) => timers.current.push(setTimeout(fn, ms));
    // the numbers first count up to what was seen last; then Reels heaves, then Feed
    let at = 1150;
    if (gainR > 0) {
      later(at, () => {
        setHeave('reels');
        setPlus((p) => ({ ...p, reels: gainR }));
        setWas((w) => ({ ...w, reels: t.reels }));
      });
      at += 1000;
    }
    if (gainF > 0) {
      later(at, () => {
        setHeave('feed');
        setPlus((p) => ({ ...p, feed: gainF }));
        setWas((w) => ({ ...w, feed: t.feed }));
      });
      at += 1000;
    }
    later(at, () => setHeave(null));
    later(at + 300, () => setPlus({ reels: 0, feed: 0 }));
    return () => {
      timers.current.forEach(clearTimeout);
      timers.current = [];
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown, t.reels, t.feed, data.month]);

  // if the effect above was cut short (a refresh mid-heave), never leave old numbers on the card
  useEffect(() => {
    if (!shown) return undefined;
    const id = setTimeout(() => setWas({ reels: t.reels, feed: t.feed }), 3600);
    return () => clearTimeout(id);
  }, [shown, t.reels, t.feed]);

  const shift = knotShift(was.reels, was.feed); // + = toward Reels (the left)
  const knotX = -shift * half;
  const lead = was.reels === was.feed ? 0 : was.reels > was.feed ? -1 : 1;
  const lean = (side) => (empty ? 0 : 14 + (lead === side ? 3 : 0));
  const sides = [
    { side: -1, key: 'reels', color: 'var(--type-reels)', mark: 'play' },
    { side: 1, key: 'feed', color: 'var(--type-feed)', mark: 'grid' },
  ];
  const cls = ['tug', empty && 'is-empty', heave && `is-heave-${heave}`, !onScreen && 'is-paused', shown && 'is-in'].filter(Boolean).join(' ');

  return (
    <Card name="duel" index={index} innerRef={ref} badge={<BadgeIcon name="versus" />} label="Reels vs Feed">
      <div className="tug-nums">
        {sides.map((s) => (
          <div key={s.key} className={`tug-num is-${s.key}`}>
            <Num className="mono" value={was[s.key]} run={shown} />
            <small>{s.key === 'reels' ? 'REELS' : 'FEED'}</small>
            {plus[s.key] > 0 && (
              <b className="tug-plus mono" key={`${s.key}-${t[s.key]}`} aria-hidden="true">
                +{plus[s.key]}
              </b>
            )}
          </div>
        ))}
      </div>
      <svg className={cls} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={empty ? 'Nothing uploaded yet' : `Reels ${t.reels}, Feed ${t.feed}`}>
        <line className="tug-ground" x1="8" y1={G + 2.5} x2={W - 8} y2={G + 2.5} />
        <line className="tug-centre" x1={C} y1="30" x2={C} y2={G} />
        {sides.map((s) => (
          <g key={s.key} className={`tug-team is-${s.key}${lead === s.side ? ' is-ahead' : ''}`} style={{ transformOrigin: `${C + s.side * fronts}px ${G}px` }}>
            <g className="tug-team-step">
              {!phone && <Puller side={s.side} x={C + s.side * backs} lean={lean(s.side)} waiting={empty} color={s.color} mark={s.mark} />}
              <Puller side={s.side} x={C + s.side * fronts} lean={lean(s.side)} waiting={empty} color={s.color} mark={s.mark} />
            </g>
          </g>
        ))}
        {empty ? (
          // nothing uploaded yet: the rope lies slack on the ground between the two teams
          <path className="tug-rope is-slack" d={`M${C - fronts + 26} ${G - 3}c18 -9 30 6 48 0s30 -10 ${fronts - 60} -1s34 9 52 2s28 -8 ${fronts - 66} -1`} />
        ) : (
          <g className="tug-rope-move">
            <path className="tug-rope" d={`M${C - half - 20} ${ROPE}Q${C} ${ROPE + 7} ${C + half + 20} ${ROPE}`} />
            <g className="tug-knot" style={{ transform: `translateX(${knotX.toFixed(1)}px)` }}>
              <path d={`M${C - 6} ${ROPE - 22}h12l-6 9z`} className="tug-knot-pointer" />
              <rect x={C - 6.500} y={ROPE - 3} width="13" height="13" rx="2.500" transform={`rotate(45 ${C} ${ROPE + 3.500})`} />
            </g>
          </g>
        )}
      </svg>
    </Card>
  );
}
