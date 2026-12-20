// The activity calendar (update v9, file 05): one square per day, like GitHub's contribution
// graph, from `from` to `to` (December to the December after; the database rolls it by itself).
// A day gets a mark when the person moved content forward or completed a project; MORE work is a
// LIGHTER green. Staff see their own with a switch to Team (everybody added up, no names); admins
// see Team only. The page only draws: what a step is, the levels and the streaks come from
// get_activity_calendar(). There is no way to ask for another person's calendar.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { prefersReducedMotion } from '../lib/motion.js';
import { BadgeIcon, CalendarSheetArt, FlameArt } from './art.jsx';
import { Card, Num, useReveal, useWidth } from './lbBits.jsx';
import { calendarGrid, dayTooltip, levelRange, shortDay } from './lbText.js';

const GAP = 3;
const LABEL_W = 30;

function Stat({ value, label, sub = null, children = null, run, dash = false }) {
  return (
    <div className="ac-stat">
      <div className="ac-stat-n mono">
        {children}
        {dash ? '–' : <Num value={value} run={run} ms={800} />}
      </div>
      <div className="ac-stat-l">
        {label}
        {sub && <small className="mono">{sub}</small>}
      </div>
    </div>
  );
}

/**
 * cal: the answer (null while loading: the empty grid is the skeleton, the stats are dashes).
 * range: { from, to, today } known in advance from the leaderboard's own answer.
 */
export function ActivityCalendar({ cal, loading, canSwitch, scope, onScope, index, mode }) {
  const [ref, shown] = useReveal();
  const scroller = useRef(null);
  const wrap = useRef(null);
  const width = useWidth(wrap);
  const phone = mode === 'phone';
  const [tip, setTip] = useState(null); // { text, x, y }
  const [fade, setFade] = useState(false);
  const [edges, setEdges] = useState({ before: false, more: false }); // which sides of the sideways scroll have more
  const [intro, setIntro] = useState(true); // the first appearance: the filled squares light up in date order

  const from = cal?.from;
  const to = cal?.to;
  const today = cal?.today;
  const grid = useMemo(() => (from && to ? calendarGrid(from, to) : null), [from, to]);
  const byDay = useMemo(() => new Map((cal?.days ?? []).map((d) => [d.d, d])), [cal]);
  const cols = grid?.weeks.length ?? 57;

  // fill the card's width: 13 months are 57 columns; clamped between 10 and 16px (14px on phones,
  // where the grid scrolls sideways inside the card)
  const size = phone ? 14 : Math.max(10, Math.min(16, Math.floor((Math.max(0, width - LABEL_W) - (cols - 1) * GAP) / cols) || 10));
  const pitch = size + GAP;

  // on opening (and when the size changes) the current week is in view near the right edge
  const todayCol = useMemo(() => (grid && today ? grid.weeks.findIndex((w) => w.includes(today)) : -1), [grid, today]);
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el || todayCol < 0) return;
    el.scrollLeft = Math.max(0, (todayCol + 2) * pitch - el.clientWidth);
  }, [todayCol, pitch, width]);

  const readEdges = () => {
    const el = scroller.current;
    if (!el) return;
    const before = el.scrollLeft > 2;
    const more = el.scrollLeft + el.clientWidth < el.scrollWidth - 2;
    setEdges((e) => (e.before === before && e.more === more ? e : { before, more }));
  };
  useLayoutEffect(readEdges, [todayCol, pitch, width, cols]);

  const hasData = Boolean(cal);
  useEffect(() => {
    if (!shown || !hasData) return undefined;
    const id = setTimeout(() => setIntro(false), 2600);
    return () => clearTimeout(id);
  }, [shown, hasData]);

  // Me | Team: the squares cross-fade to the other data
  const lastScope = useRef(cal?.scope);
  useEffect(() => {
    if (!cal || lastScope.current === cal.scope) return undefined;
    lastScope.current = cal.scope;
    if (prefersReducedMotion()) return undefined;
    setFade(true);
    const id = setTimeout(() => setFade(false), 260);
    return () => clearTimeout(id);
  }, [cal]);

  // today's square pops when a refresh brings more steps
  const todayEl = useRef(null);
  const lastSteps = useRef(null);
  useEffect(() => {
    if (!cal) return;
    const key = `${cal.scope}`;
    const before = lastSteps.current;
    lastSteps.current = { key, n: cal.today_steps };
    if (before && before.key === key && cal.today_steps > before.n && !prefersReducedMotion()) {
      todayEl.current?.animate?.([{ transform: 'scale(1)' }, { transform: 'scale(1.35)' }, { transform: 'scale(1)' }], { duration: 520, easing: 'cubic-bezier(.34, 1.56, .64, 1)' });
    }
  }, [cal]);

  const showTip = (e) => {
    const cell = e.target.closest?.('[data-day]');
    if (!cell || !today) return setTip(null);
    const text = dayTooltip(cell.dataset.day, Number(cell.dataset.n), today);
    if (!text) return setTip(null);
    const box = wrap.current.getBoundingClientRect();
    const r = cell.getBoundingClientRect();
    return setTip({ text, x: Math.max(70, Math.min(box.width - 70, r.left - box.left + r.width / 2)), y: r.top - box.top });
  };

  const streak = cal?.streak?.current ?? 0;
  const order = useMemo(() => new Map((cal?.days ?? []).map((d, i) => [d.d, i])), [cal]);
  const lit = Math.max(1, cal?.days?.length ?? 1);

  const tools = canSwitch && (
    <div className="ac-switch" role="group" aria-label="Whose activity">
      {['me', 'team'].map((s) => (
        <button key={s} type="button" className={scope === s ? 'is-on' : undefined} aria-pressed={scope === s} onClick={() => onScope(s)}>
          {s === 'me' ? 'Me' : 'Team'}
        </button>
      ))}
    </div>
  );

  return (
    <Card name="cal" index={index} innerRef={ref} badge={<BadgeIcon name="grid" />} label="Activity" tools={tools} className={canSwitch ? 'has-switch' : ''}>
      {/* the stats and, beside them, the drawing: it grows and shrinks with the page (v9.css) and has its
          own place in this row, so it never reaches the calendar below or the switch above */}
      <div className="ac-top">
        <div className="ac-stats">
          <Stat value={streak} label="streak" run={shown && !loading} dash={!cal}>
            <span className="ac-flame" title="Days in a row with at least one step. Weekends off don't break it." tabIndex={0}>
              <FlameArt size={26} lit={streak >= 1} flicker={streak >= 5} />
            </span>
          </Stat>
          <Stat value={cal?.streak?.longest ?? 0} label="longest" run={shown && !loading} dash={!cal} />
          <Stat value={cal?.best_day?.n ?? 0} label="best day" sub={cal?.best_day ? shortDay(cal.best_day.d) : null} run={shown && !loading} dash={!cal?.best_day} />
          <Stat value={cal?.total ?? 0} label="steps" run={shown && !loading} dash={!cal} />
          <Stat value={cal?.active_days ?? 0} label="active days" run={shown && !loading} dash={!cal} />
        </div>
        <CalendarSheetArt className="ac-art" size={112} />
      </div>

      <div className="ac-wrap" ref={wrap} style={{ '--size': `${size}px`, '--gap': `${GAP}px` }}>
        <div className="ac-days" aria-hidden="true">
          <span style={{ gridRow: 1 }}>Mon</span>
          <span style={{ gridRow: 3 }}>Wed</span>
          <span style={{ gridRow: 5 }}>Fri</span>
        </div>
        <div
          className="ac-scroll"
          ref={scroller}
          data-before={edges.before}
          data-more={edges.more}
          onPointerOver={showTip}
          onPointerLeave={() => setTip(null)}
          onClick={showTip}
          onScroll={() => {
            if (tip) setTip(null);
            readEdges();
          }}
        >
          <div className="ac-months" style={{ width: cols * pitch - GAP }} aria-hidden="true">
            {(grid?.months ?? []).map((m) => (
              <span key={`${m.col}`} style={{ left: m.col * pitch }}>
                {m.label}
              </span>
            ))}
          </div>
          <div className={`ac-grid${shown ? ' is-in' : ''}${intro ? ' is-intro' : ''}${fade ? ' is-fading' : ''}`} role="img" aria-label={cal ? `Activity from ${from} to ${to}: ${cal.total} steps on ${cal.active_days} days` : 'Loading the activity calendar'}>
            {(grid?.weeks ?? Array.from({ length: 57 }, () => Array(7).fill(''))).map((week, c) => (
              <div key={c} className="ac-col" style={{ '--c': c }} data-month={week.some((d) => d && d.endsWith('-01')) ? '' : undefined}>
                {week.map((day, r) => {
                  if (day === null) return <i key={r} className="ac-gap" />;
                  if (day === '') return <i key={r} className="ac-cell" />;
                  const d = byDay.get(day);
                  const future = today && day > today;
                  const isToday = day === today;
                  const cls = `ac-cell${future ? ' is-future' : ''}${d ? ` l${d.l}` : ''}${isToday ? ' is-today' : ''}`;
                  return <i key={r} ref={isToday ? todayEl : undefined} className={cls} data-day={day} data-n={d?.n ?? 0} style={d ? { '--ld': `${Math.round((order.get(day) / lit) * 800)}ms` } : undefined} />;
                })}
              </div>
            ))}
          </div>
        </div>
        {tip && (
          <span className="ac-tip" style={{ left: tip.x, top: tip.y }} role="status">
            {tip.text}
          </span>
        )}
      </div>

      <div className="ac-legend">
        <span>less</span>
        {[0, 1, 2, 3, 4].map((l) => (
          <i key={l} className={`ac-cell${l ? ` l${l}` : ''}`} title={levelRange(cal?.bounds, l)} />
        ))}
        <span>more</span>
      </div>
    </Card>
  );
}
