// The Leaderboard's cards (update v9, file 04): Team uploads, On the way, Busiest day, Your month
// and Last month. (Reels vs Feed is TugOfWar.jsx, the calendar is ActivityCalendar.jsx.)
// No explaining sentences: a card is read from its picture, its numbers and a short label.
// Every number comes from get_leaderboard(); nothing here asks for anybody else's numbers.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { brandStyle } from '../config/brandStyle.js';
import { prefersReducedMotion } from '../lib/motion.js';
import { Avatar } from '../people/Avatar.jsx';
import { BadgeIcon, BELT_ICONS, BeltIcon, CrownArt, GateArt, Glyph, PostsLiveArt, TrophyArt } from './art.jsx';
import { Card, Delta, Num, useBump, useOnScreen, useReveal, useWidth } from './lbBits.jsx';
import { monthElapsed, monthName, ordinal, paceCompare, placeLine, sharePct, WEEKDAYS, WEEKDAYS_LONG } from './lbText.js';

const BASE = import.meta.env.BASE_URL;
const clampPct = (v) => Math.max(0, Math.min(100, v));

// ------------------------------------------------------------------ 1. Team uploads (2 × 2)
function BrandTile({ brand, max, shown, index, plus, tileRef }) {
  const style = brandStyle(brand.brand_id);
  const bump = useBump(brand.uploaded);
  const zero = brand.uploaded === 0;
  return (
    <li
      ref={tileRef}
      className={`tu-tile${zero ? ' is-zero' : ''}${shown ? ' is-in' : ''}`}
      style={{ '--brand': style.glow, '--n': index }}
      title={brand.name}
      aria-label={`${brand.name}: ${brand.uploaded} uploaded`}
    >
      <span className={`tu-face${bump ? ' is-pulse' : ''}`} key={bump}>
        <span className="tu-logo" aria-hidden="true">
          {style.logo ? <img src={`${BASE}${style.logo}`} alt="" decoding="async" draggable={false} /> : <span className="tu-initial">{brand.name.charAt(0).toUpperCase()}</span>}
        </span>
        <Num className="tu-num mono" value={brand.uploaded} run={shown} ms={800} delay={index * 40} />
        <span className="tu-bar" aria-hidden="true">
          {!zero && <i style={{ width: shown ? `${clampPct((brand.uploaded / max) * 100)}%` : 0 }} />}
        </span>
      </span>
      {plus && (
        <span className="tu-plus mono" key={plus.key} aria-hidden="true">
          +{plus.n}
        </span>
      )}
    </li>
  );
}

export function TeamUploads({ data, index }) {
  const t = data.team;
  const [ref, shown] = useReveal();
  const brands = t.brands ?? [];
  const max = Math.max(1, ...brands.map((b) => b.uploaded));
  const pace = monthElapsed(data);
  const bump = useBump(t.uploaded);

  // a refresh that raises a brand: "+1" floats up from its tile, and the tiles slide to their new order
  const tiles = useRef(new Map());
  const places = useRef(null);
  const counts = useRef(null);
  const [plus, setPlus] = useState({});
  useLayoutEffect(() => {
    const now = new Map();
    tiles.current.forEach((el, id) => el && now.set(id, { x: el.offsetLeft, y: el.offsetTop }));
    const before = places.current;
    places.current = now;
    if (!before || prefersReducedMotion()) return;
    now.forEach((p, id) => {
      const was = before.get(id);
      const el = tiles.current.get(id);
      if (!was || !el?.animate || (was.x === p.x && was.y === p.y)) return;
      el.animate([{ transform: `translate(${was.x - p.x}px, ${was.y - p.y}px)` }, { transform: 'none' }], { duration: 500, easing: 'cubic-bezier(.16, 1, .3, 1)' });
    });
  });
  useEffect(() => {
    const before = counts.current;
    counts.current = Object.fromEntries(brands.map((b) => [b.brand_id, b.uploaded]));
    if (!before) return undefined;
    const gained = {};
    brands.forEach((b) => {
      const d = b.uploaded - (before[b.brand_id] ?? b.uploaded);
      if (d > 0) gained[b.brand_id] = { n: d, key: `${Date.now()}-${b.brand_id}` };
    });
    if (!Object.keys(gained).length) return undefined;
    setPlus(gained);
    const id = setTimeout(() => setPlus({}), 950);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [brands.map((b) => `${b.brand_id}:${b.uploaded}`).join()]);

  return (
    <Card name="team" index={index} innerRef={ref} badge={<BadgeIcon name="up" />} label="Team uploads">
      <PostsLiveArt className="tu-art" size={120} />
      <div className="tu-top">
        <span className={`lbc-big${bump ? ' is-pulse' : ''}`} key={bump}>
          <Num className="lbc-num mono" value={t.uploaded} run={shown} />
          {t.target > 0 && <span className="lbc-of mono">/ {t.target}</span>}
        </span>
        <Delta now={t.uploaded} then={t.last_month_by_now} />
      </div>
      {t.target > 0 && (
        <div className="lb-thin" role="img" aria-label={`${t.uploaded} of the team target of ${t.target}`}>
          <i style={{ width: shown ? `${clampPct((t.uploaded / t.target) * 100)}%` : 0 }} />
          <span className="lb-today" style={{ left: `${(pace * 100).toFixed(1)}%` }} title="Today" />
        </div>
      )}
      <ul className="tu-tiles">
        {brands.map((b, i) => (
          <BrandTile
            key={b.brand_id}
            brand={b}
            max={max}
            shown={shown}
            index={i}
            plus={plus[b.brand_id]}
            tileRef={(el) => {
              if (el) tiles.current.set(b.brand_id, el);
              else tiles.current.delete(b.brand_id);
            }}
          />
        ))}
      </ul>
    </Card>
  );
}

// ------------------------------------------------------------------ 3. On the way (1 × 1)
/** The ten icons in a shuffled order that repeats (the same order on every device). */
const BELT_ORDER = [3, 0, 7, 5, 1, 9, 2, 6, 4, 8].map((i) => BELT_ICONS[i]);
const ICON = 28;

function Belt({ count, max }) {
  const box = useRef(null);
  const width = useWidth(box);
  const onScreen = useOnScreen(box);
  const n = Math.min(count, max);
  const [names, setNames] = useState(() => BELT_ORDER.slice(0, 7));
  const next = useRef(7);
  const els = useRef([]);
  const gate = useRef(null);
  const still = prefersReducedMotion();
  const gateX = Math.max(0, width - 24); // where an icon has gone through the arch
  const travel = gateX + ICON;

  useEffect(() => {
    if (!width || !n) return undefined;
    const place = (time) => {
      const spacing = travel / n;
      for (let i = 0; i < n; i += 1) {
        const el = els.current[i];
        if (!el) continue;
        const d = (time * 36 + i * spacing) % travel;
        const x = d - ICON;
        const p = Math.max(0, Math.min(1, (x - (gateX - 30)) / 26)); // 0 → 1 while it enters the gate
        const bob = still ? 0 : Math.sin((time * 1.3 + i * 0.37) * Math.PI * 2) * 2;
        el.style.transform = `translate3d(${x.toFixed(1)}px, ${bob.toFixed(1)}px, 0) rotate(${(p * 8).toFixed(1)}deg) scale(${(1 - p * 0.55).toFixed(3)})`;
        el.style.opacity = (1 - p).toFixed(2);
        const lap = Math.floor((time * 36 + i * spacing) / travel);
        if (el.dataset.lap !== String(lap)) {
          // it has gone in: the gate gives a soft pulse, and the next icon in the order comes out on the left
          if (el.dataset.lap !== undefined) {
            gate.current?.animate?.([{ filter: 'brightness(1)' }, { filter: 'brightness(1.9)' }, { filter: 'brightness(1)' }], { duration: 520, easing: 'ease-out' });
            const name = BELT_ORDER[next.current % BELT_ORDER.length];
            next.current += 1;
            setNames((list) => list.map((v, k) => (k === i ? name : v)));
          }
          el.dataset.lap = String(lap);
        }
      }
    };
    if (still) {
      place(0.6 * (travel / 36)); // standing still on the belt, spread out
      return undefined;
    }
    if (!onScreen) return undefined;
    let raf = 0;
    let t0 = null;
    const base = Number(box.current.dataset.t ?? 0);
    const frame = (now) => {
      if (t0 === null) t0 = now;
      const time = base + (now - t0) / 1000;
      box.current.dataset.t = String(time);
      place(time);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [width, n, travel, gateX, onScreen, still]);

  return (
    <div ref={box} className={`ow-belt${n ? '' : ' is-empty'}${onScreen ? '' : ' is-paused'}`} aria-hidden="true">
      <div className="ow-icons">
        {Array.from({ length: n }, (_, i) => (
          <span key={i} className="ow-icon" ref={(el) => (els.current[i] = el)}>
            <BeltIcon name={names[i]} size={ICON} />
          </span>
        ))}
      </div>
      <span className="ow-gate" ref={gate}>
        <GateArt width={34} height={44} />
      </span>
      <div className="ow-track">
        <i />
      </div>
    </div>
  );
}

export function OnTheWay({ data, index, mode }) {
  const t = data.team;
  const [ref, shown] = useReveal();
  const by = t.pipeline_by_status;
  const bump = useBump(t.pipeline);
  // words on this card (the owner's request, 21 Dec): the bare numbers were not understood
  const chip = t.pipeline_next_7d > 0 && (
    <span className="lb-chip" title="Of these, how many are due from today to 6 days from now">
      <b>{t.pipeline_next_7d}</b> due in 7 days
    </span>
  );
  return (
    <Card name="way" index={index} innerRef={ref} badge={<BadgeIcon name="hourglass" />} label="On the way">
      <div className="ow-top">
        <div className="ow-main">
          <span className={`lbc-big${bump ? ' is-pulse' : ''}`} key={bump}>
            <Num className="lbc-num mono" value={t.pipeline} run={shown} />
          </span>
          <span className="ow-cap">not live yet</span>
        </div>
        {chip}
      </div>
      {by && (
        <ul className="ow-counts">
          <li>
            <i style={{ background: 'var(--status-planned)' }} />
            <b>{by.planned}</b> planned
          </li>
          <li>
            <i style={{ background: 'var(--status-done)' }} />
            <b>{by.done}</b> in review
          </li>
          <li>
            <i style={{ background: 'var(--status-revision-light)' }} />
            <b>{by.revision}</b> revision
          </li>
        </ul>
      )}
      <Belt count={t.pipeline} max={mode === 'phone' ? 4 : 7} />
    </Card>
  );
}

// ------------------------------------------------------------------ 4. Busiest day (1 × 1)
export function BusiestDay({ data, index }) {
  const t = data.team;
  const [ref, shown] = useReveal();
  const days = t.weekdays ?? [0, 0, 0, 0, 0, 0, 0];
  const top = t.busiest_weekday; // { isodow, uploaded } or null; two days level: the earlier one
  const max = Math.max(1, ...days);
  const bump = useBump(top?.isodow ?? 0);
  return (
    <Card name="busy" index={index} innerRef={ref} badge={<BadgeIcon name="sun" />} label="Busiest day">
      <div className="bd-top">
        <span className="bd-word">{top ? WEEKDAYS[top.isodow - 1] : '–'}</span>
        {/* a few words (the owner's request, 21 Dec): the bare number was not understood */}
        {top && (
          <span className="bd-count">
            <Num className="mono" value={top.uploaded} run={shown} /> {top.uploaded === 1 ? 'upload' : 'uploads'} on {WEEKDAYS_LONG[top.isodow - 1]}s
          </span>
        )}
      </div>
      <ol className={`bd-bars${shown ? ' is-in' : ''}`}>
        {days.map((n, i) => {
          const isTop = top?.isodow === i + 1;
          return (
            <li key={WEEKDAYS[i]} className={isTop ? 'is-top' : undefined} style={{ '--n': i, '--h': n ? `${Math.max(8, (n / max) * 100)}%` : '4px', '--breathe': `${3 + ((i * 7) % 5) * 0.5}s` }} tabIndex={0} aria-label={`${WEEKDAYS_LONG[i]}: ${n} uploaded`}>
              <span className="bd-col">
                <b className="bd-val mono">{n}</b>
                {isTop && (
                  <span className="bd-crown" key={bump}>
                    <CrownArt size={24} />
                  </span>
                )}
                <i className="bd-bar" />
              </span>
              <small aria-hidden="true">{WEEKDAYS[i].charAt(0)}</small>
            </li>
          );
        })}
      </ol>
    </Card>
  );
}

// ------------------------------------------------------------------ 5. Your month (3 × 1; staff only)
const ARC_C = 110;
/** Three-quarters of a circle, from 6 o'clock clockwise round to 3 o'clock. */
const arcPath = (r) => `M${ARC_C} ${ARC_C + r}A${r} ${r} 0 1 1 ${ARC_C + r} ${ARC_C}`;

function Arc({ r, color, pct, dashed = false, shown, order }) {
  const v = pct == null ? 0 : pct;
  const on = shown && v > 0;
  const turn = shown ? (v / 100) * 270 : 0;
  const delay = `${order * 120}ms`;
  return (
    <g className="ym-arc" style={{ '--arc': color, '--delay': delay }}>
      <path className={`ym-arc-track${dashed ? ' is-dashed' : ''}`} d={arcPath(r)} />
      <path className="ym-arc-fill" d={arcPath(r)} pathLength="100" style={{ strokeDasharray: `${on ? v : 0} 100`, opacity: on ? 1 : 0 }} />
      {/* the bubble rides the end of the arc: the group turns, the bubble inside turns back to stay upright */}
      <g className="ym-arc-turn" style={{ transform: `rotate(${turn}deg)` }}>
        <g className="ym-arc-bubble" style={{ transform: `rotate(${-turn}deg)`, transformOrigin: `${ARC_C}px ${ARC_C + r}px` }}>
          <circle cx={ARC_C} cy={ARC_C + r} r="13.5" />
          <text x={ARC_C} y={ARC_C + r + 3.4} textAnchor="middle" className={pct === 100 ? 'is-small' : undefined}>
            {pct == null ? '–' : `${pct}%`}
          </text>
        </g>
      </g>
    </g>
  );
}

const TODO = [
  { key: 'due_7d', words: 'due this week', glyph: 'calendar', tone: (n) => (n ? '' : 'is-clear') },
  { key: 'overdue', words: 'overdue', glyph: 'alert', tone: (n) => (n ? 'is-danger' : 'is-dim') },
  { key: 'in_review', words: 'in review', glyph: 'eye', tone: () => '' },
  { key: 'revision', words: 'revision', glyph: 'redo', tone: (n) => (n ? 'is-warn' : 'is-dim') },
];

export function YourMonth({ data, index }) {
  const me = data.me;
  const [ref, shown] = useReveal();
  const line = placeLine(me);
  const todo = me.todo ?? {};
  const target = me.target > 0 ? sharePct(me.uploaded, me.target) : null;
  const plan = sharePct(me.uploaded, me.planned_total) ?? 0;
  const first = sharePct(me.first_try, me.uploaded) ?? 0;
  const bump = useBump(me.uploaded);
  return (
    <Card name="me" index={index} innerRef={ref} aria-label="Your month">
      <div className="ym-left">
        <h2 className="ym-title">
          {monthName(data.month)} <span>· You</span>
        </h2>
        <p className="ym-place">
          {line.strong && <b>{line.strong}</b>}
          {line.strong && line.rest && <span aria-hidden="true"> · </span>}
          {line.rest && <span>{line.rest}</span>}
          <Delta now={me.uploaded} then={me.last_month_by_now} />
        </p>
        <ul className="ym-rows">
          {TODO.map((row) => {
            const n = todo[row.key] ?? 0;
            const clear = row.key === 'due_7d' && n === 0;
            return (
              <li key={row.key} className={row.tone(n) || undefined}>
                <span className="ym-ico">
                  <Glyph name={clear ? 'tick' : row.glyph} size={18} />
                </span>
                <Num className="ym-n mono" value={n} run={shown} ms={700} />
                <span className="ym-w">{row.words}</span>
              </li>
            );
          })}
        </ul>
      </div>
      <div className="ym-right">
        <svg className="ym-arcs" viewBox="0 0 220 220" role="img" aria-label={`Target ${target == null ? 'not set' : `${target}%`}, plan ${plan}%, first try ${first}%`}>
          <Arc r={96} color="var(--accent)" pct={target} dashed={target == null} shown={shown} order={0} />
          <Arc r={72} color="var(--type-feed)" pct={plan} shown={shown} order={1} />
          <Arc r={48} color="var(--type-reels)" pct={first} shown={shown} order={2} />
          <circle className="ym-disc" cx={ARC_C} cy={ARC_C} r="31" />
        </svg>
        <div className={`ym-disc-text${bump ? ' is-pulse' : ''}`} key={bump}>
          <Num className="mono" value={me.uploaded} run={shown} />
          <small>{me.uploaded === 1 ? 'upload' : 'uploads'}</small>
        </div>
        <p className="ym-legend" aria-hidden="true">
          <span style={{ color: 'var(--accent)' }}>target</span> · <span style={{ color: 'var(--type-feed-light)' }}>plan</span> · <span style={{ color: 'var(--type-reels-light)' }}>first try</span>
        </p>
      </div>
    </Card>
  );
}

// ------------------------------------------------------------------ 6. Last month (1 × 1 for staff, 4 × 1 for admins)
const MEDAL = ['is-gold', 'is-silver', 'is-bronze'];

function Winners({ top, shown }) {
  // drawn 2nd · 1st · 3rd, the winner larger in the middle with a small trophy
  const order = [1, 0, 2].filter((i) => top[i]);
  return (
    <ol className={`lm-top${shown ? ' is-in' : ''}`}>
      {order.map((i) => {
        const p = top[i];
        return (
          <li key={p.profile_id} className={`${MEDAL[i]}${i === 0 ? ' is-first' : ''}`} style={{ '--n': i === 0 ? 2 : i === 1 ? 0 : 1 }} aria-label={`${ordinal(i + 1)}: ${p.display_name}, ${p.uploaded} uploaded`}>
            <span className="lm-photo" title={p.display_name}>
              {i === 0 && <TrophyArt className="lm-trophy" size={18} />}
              <Avatar id={p.profile_id} name={p.display_name} size={i === 0 ? 52 : 40} />
            </span>
            <b className="mono">{p.uploaded}</b>
          </li>
        );
      })}
    </ol>
  );
}

/**
 * This month against last month (the owner's request, 21 Dec 2026): two thick bars on one scale,
 * the team's uploads up to the same day of each month, and one short line that says who is ahead.
 * `compact`: the small form for the staff card (short month names, no heading).
 */
function Pace({ data, shown, compact = false }) {
  const c = paceCompare(data);
  const max = Math.max(1, c.now, c.then);
  const rows = [
    { key: 'now', cls: 'is-now', month: c.thisMonth, day: c.day, n: c.now },
    { key: 'then', cls: 'is-then', month: c.lastMonth, day: c.thenDay, n: c.then },
  ];
  const arrow = c.tone === 'ahead' ? '▲ ' : c.tone === 'behind' ? '▼ ' : '';
  return (
    <div className={`lm-pace${compact ? ' is-compact' : ''}`}>
      {compact ? (
        <p className="lm-pace-cap">Team uploads, 1st to {ordinal(c.day)}</p>
      ) : (
        <div className="lm-pace-head">
          <h3>This month vs last month</h3>
          <p>Team uploads from the 1st up to today&apos;s date, in both months.</p>
        </div>
      )}
      <ul className="lm-pace-rows">
        {rows.map((r) => (
          <li key={r.key} className={r.cls} aria-label={`${r.month}, 1st to ${ordinal(r.day)}: ${r.n} uploads`}>
            <span className="lm-pace-l">
              <b>{compact ? r.month.slice(0, 3) : r.month}</b>
              {!compact && <small className="mono">1–{r.day}</small>}
            </span>
            <span className="lm-pace-track">
              <i style={{ width: shown ? `${r.n ? Math.max(3, (r.n / max) * 100) : 0}%` : 0 }} />
            </span>
            <Num className="lm-pace-n mono" value={r.n} run={shown} />
          </li>
        ))}
      </ul>
      <p className={`lm-pace-verdict is-${c.tone}`}>
        <b>
          {arrow}
          {compact ? c.short : c.verdict}
        </b>
        {!compact && <span>{c.lastMonth} ended with {c.final}.</span>}
      </p>
    </div>
  );
}

/** `compare`: the answer has the v9 numbers for "this point of last month" (false before the SQL is run). */
export function LastMonth({ data, index, wide = false, compare = false }) {
  const lm = data.last_month;
  const me = data.me;
  const [ref, shown] = useReveal();
  const top = lm?.top ?? [];
  const name = useMemo(() => monthName(lm.month), [lm.month]);
  return (
    <Card name="last" index={index} innerRef={ref} badge={<BadgeIcon name="trophy" />} label={name} className={wide ? 'is-wide' : ''}>
      <div className="lm-body">
        {top.length ? <Winners top={top} shown={shown} /> : <p className="lm-none mono">–</p>}
        {wide && <Pace data={data} shown={shown} />}
      </div>
      {/* staff: the same comparison, small, so the whole team sees how the month is going */}
      {compare && !wide && <Pace data={data} shown={shown} compact />}
      {me && (
        <p className="lm-you">
          <span>You</span>
          <b className="mono">{me.last_month_pos ? `${ordinal(me.last_month_pos)} · ${me.last_month ?? 0}` : '–'}</b>
        </p>
      )}
    </Card>
  );
}
