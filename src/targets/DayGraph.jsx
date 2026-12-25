// Content uploaded on each day of the month (update v10, file 07 §3): one column of blocks per day and a marker
// that rests on today and follows the pointer, a finger or the arrow keys.
//
// Light on purpose: one <svg> with four paths, one glow behind it, and only `transform` moves. Nothing runs while
// nobody touches it, except the breathing of the knob (off when the panel isn't on screen).
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMediaQuery } from '../data/useMediaQuery.js';
import { useWidth } from '../leaderboard/lbBits.jsx';
import { isOverdue } from '../lib/control.js';
import { formatWeekdayDate } from '../lib/time.js';
import { Person } from '../people/Avatar.jsx';
import { StatusPill } from '../ui/bits.jsx';
import { Popover } from '../ui/Popover.jsx';
import { block } from './BlockNumber.jsx';
import { busiestText, count, dayNumbers, dayParts, dayRest, daySpoken } from './boardText.js';
import { PieceBrand, pieceLink, useFocusInside } from './pieces.jsx';

const TALL = 6;
const GAP = 3;
const STEP = TALL + GAP;
const BACK = 600; // ms after leaving, the marker goes back to today
const WIDE = 400; // px: the list of a day

/** All blocks of a kind in one path */
function drawBlocks(board, col) {
  const w = Math.max(3, col - GAP);
  const at = (day, row, inset = 0) => block((day - 1) * col + GAP / 2 + inset, (board.rows - 1 - row) * STEP + inset, w - 2 * inset, TALL - 2 * inset, 1.5 - inset / 2);
  const paths = { faint: '', lit: '', open: '', late: '' };
  for (const d of board.days) {
    for (let row = 0; row < board.rows; row += 1) paths.faint += at(d.day, row);
    for (let row = 0; row < d.lit; row += 1) paths.lit += at(d.day, row);
    // late pieces right on top of the lit ones, then what is planned; half a pixel in, because an outline is drawn on its edge
    for (let k = 0; k < d.outlined; k += 1) paths[k < d.late ? 'late' : 'open'] += at(d.day, d.lit + k, 0.5);
  }
  return paths;
}

/** The pieces of one day: brand, title, PIC, status; each opens the piece */
function DayPieces({ day, items, today, anchor, byKey, onClose }) {
  const inside = useRef(null);
  useFocusInside(inside, byKey);
  const rank = (i) => (isOverdue(i, today) ? 0 : i.status === 'uploaded' ? 2 : 1);
  const list = items.filter((i) => i.publish_date === day.date).sort((a, b) => rank(a) - rank(b));
  return (
    <Popover anchor={anchor} onClose={onClose} width={WIDE} autoFocus={false} className="tb-pop" label={`Content on ${formatWeekdayDate(day.date)}`}>
      <div ref={inside} tabIndex={-1}>
        <p className="tb-pop-title">
          <strong>{formatWeekdayDate(day.date)}</strong> · {[`${day.uploaded} uploaded`, ...dayRest(day)].join(' · ')}
        </p>
        {list.length ? (
          <ul>
            {list.map((i) => (
              <li key={i.id}>
                <Link className="tb-piece" to={pieceLink(i)}>
                  <PieceBrand id={i.brand_id} />
                  <span className="tb-piece-what">
                    <span className={`truncate${i.content ? '' : ' dim'}`}>{i.content || 'Untitled'}</span>
                    {i.pic_id ? <Person id={i.pic_id} size={16} /> : <span>No PIC yet</span>}
                  </span>
                  <StatusPill status={i.status} />
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="tb-pop-empty">Nothing is dated on this day.</p>
        )}
      </div>
    </Popover>
  );
}

/** `phase`: 'closed' → 'opening' → 'open'. The marker starts on day 1 and travels to its place while the panel opens. */
export function DayGraph({ board, items, month, today, phase, noPic }) {
  const small = useMediaQuery('(max-width: 720px)');
  const graph = useRef(null);
  const width = useWidth(graph);
  const back = useRef(0);
  const [moved, setMoved] = useState(null); // the day under the pointer, or null: at rest
  const [picked, setPicked] = useState(null); // the day whose pieces are shown
  const byKey = useRef(false); // opened with the keyboard: the focus goes into the list
  const light = `tbl${useId().replace(/\W/g, '')}`;

  const last = board.days.length;
  const col = width / last;
  const height = board.rows * STEP - GAP;
  // never past the end: the month can change to a shorter one while the 31st is still chosen
  const day = phase === 'closed' ? 1 : Math.min(picked ?? moved ?? board.rest, last);
  const d = board.days[day - 1];
  const x = col * (day - 0.5);
  const paths = useMemo(() => (width ? drawBlocks(board, width / board.days.length) : null), [board, width]);
  const todayDay = today.slice(0, 7) === month ? Number(today.slice(8)) : null;

  // another month: back at rest, nothing open
  useEffect(() => {
    clearTimeout(back.current);
    setMoved(null);
    setPicked(null);
  }, [month]);
  useEffect(() => () => clearTimeout(back.current), []);

  const go = (to) => {
    clearTimeout(back.current);
    setMoved(Math.min(last, Math.max(1, to)));
  };
  const leave = () => {
    clearTimeout(back.current);
    back.current = setTimeout(() => setMoved(null), BACK);
  };
  const dayAt = (e) => Math.floor((e.clientX - graph.current.getBoundingClientRect().left) / col) + 1;
  const onPointer = (e) => phase === 'open' && go(dayAt(e));

  const onKeyDown = (e) => {
    const to = { ArrowLeft: day - 1, ArrowDown: day - 1, ArrowRight: day + 1, ArrowUp: day + 1, PageDown: day - 7, PageUp: day + 7, Home: 1, End: last }[e.key];
    if (to != null) {
      e.preventDefault();
      setPicked(null);
      go(to);
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      byKey.current = true;
      setPicked(day);
    }
  };

  const onClick = (e) => {
    if (phase !== 'open') return;
    const to = Math.min(last, Math.max(1, dayAt(e)));
    byKey.current = false;
    setPicked(to === picked ? null : to);
  };

  // where the list of a day opens: at its column, not at the marker (that may still be on its way)
  const anchor = useMemo(() => {
    if (picked == null) return null;
    const rect = () => {
      const r = graph.current.getBoundingClientRect();
      const middle = r.left + (r.width / last) * (picked - 0.5);
      return { left: middle - WIDE / 2, right: middle + WIDE / 2, top: r.top + 40, bottom: r.top + 40 + height + 16 };
    };
    // a press on the graph itself picks another day (or closes this one), so it isn't "outside"
    return { getBoundingClientRect: rect, contains: (el) => graph.current?.contains(el), focus: () => graph.current?.focus({ preventScroll: true }) };
  }, [picked, last, height]);
  const closePicked = useCallback(() => {
    setPicked(null);
    setMoved(null);
  }, []);

  const label = dayParts(d);
  // the label stays inside the panel; its width is known from its letters, so nothing has to be measured while it moves
  const half = ([label.when, label.uploaded, ...label.rest].join(' · ').length * 5.9 + 20) / 2;
  const labelX = Math.min(Math.max(x, half), Math.max(half, width - half));
  const move = (px) => ({ transform: `translate3d(${px}px, 0, 0)` });
  const edge = width ? Math.min(1, (day * col) / width) : 0;
  const busiest = busiestText(board.days);

  return (
    <div className="tb-graph-box">
      <div
        ref={graph}
        className="tb-graph"
        role="slider"
        tabIndex={0}
        aria-label="Content uploaded on each day"
        aria-valuemin={1}
        aria-valuemax={last}
        aria-valuenow={day}
        aria-valuetext={daySpoken(d)}
        onPointerDown={onPointer}
        onPointerMove={onPointer}
        onPointerLeave={leave}
        onClick={onClick}
        onKeyDown={onKeyDown}
        onBlur={leave}
      >
        <div className="tb-glow" style={move(x)} aria-hidden="true" />
        <svg width={width || '100%'} height={height} aria-hidden="true" focusable="false">
          <defs>
            <linearGradient id={light} gradientUnits="userSpaceOnUse" x1="0" x2={width || 1} y1="0" y2="0">
              <stop offset="0" stopColor="#5e7f38" />
              <stop offset={edge} stopColor="#d2f29b" />
              <stop offset={edge} stopColor="#d2f29b" stopOpacity="0.55" />
              <stop offset="1" stopColor="#d2f29b" stopOpacity="0.55" />
            </linearGradient>
          </defs>
          {paths && (
            <>
              <path className="tb-faint" d={paths.faint} />
              <path className="tb-uncover" d={paths.lit} fill={`url(#${light})`} />
              <path className="tb-open" d={paths.open} />
              <path className="tb-late" d={paths.late} />
            </>
          )}
        </svg>
        <div className="tb-base" aria-hidden="true">
          <div style={{ transform: `scaleX(${width ? x / width : 0})` }} />
        </div>
        <div className="tb-marker" style={move(x)} aria-hidden="true">
          <span className="tb-marker-line" />
          <span className="tb-knob" />
        </div>
        <div className="tb-day" style={move(labelX)} aria-hidden="true">
          <span>
            {label.when} · <strong>{label.uploaded}</strong>
            {label.rest.map((text) => ` · ${text}`)}
          </span>
        </div>
        <div className="tb-days" aria-hidden="true">
          {width > 0 &&
            dayNumbers(last, todayDay, col, small).map((n) => (
              <span key={n} className={n === todayDay ? 'is-today' : undefined} style={{ left: col * (n - 0.5) }}>
                {n}
              </span>
            ))}
        </div>
      </div>
      <div className="tb-legend">
        <span>
          <i className="tb-key" aria-hidden="true" /> Uploaded
        </span>
        <span>
          <i className="tb-key is-open" aria-hidden="true" /> Planned
        </span>
        <span>
          <i className="tb-key is-late" aria-hidden="true" /> Late
        </span>
        {noPic > 0 && <span className="tb-legend-pic">{count(noPic, 'upload')} {noPic === 1 ? 'has' : 'have'} no PIC yet</span>}
        {busiest && <span className="tb-legend-end">{busiest}</span>}
      </div>
      {picked != null && picked <= last && <DayPieces key={picked} day={board.days[picked - 1]} items={items} today={today} anchor={anchor} byKey={byKey.current} onClose={closePicked} />}
    </div>
  );
}
