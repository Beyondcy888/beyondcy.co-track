// The flip clock at the top of the Leaderboard (update v9, file 03): time left in this month's
// race as four split-flap cards (days, hours, minutes, seconds), counted on the SERVER's clock (a
// phone with a wrong clock still shows the right time), and under them a thin bar whose filled
// part is exactly (time left ÷ length of the month).
import { useEffect, useRef, useState } from 'react';
import { prefersReducedMotion } from '../lib/motion.js';
import { Card } from './lbBits.jsx';
import { clockDigits, finishText, monthName, percentText } from './lbText.js';

const DAY = 86400000;
const FLIP = 560; // 0 → 280 ms the old top half folds down, 280 → 560 ms the new bottom half lands
const two = (n) => String(n).padStart(2, '0');

/**
 * One split-flap card. Four layers of half numbers: `top` (new) and `bottom` (old) are static;
 * `flap-top` (old) folds down, then `flap-bottom` (new) unfolds. A new value while a flip is
 * running simply starts one flip to the newest value: flips never queue.
 */
function FlipCard({ value, delay = 0, hot = false }) {
  const [state, setState] = useState({ cur: value, old: value, flip: 0, delay: 0 });
  const timers = useRef([]);
  const seq = useRef(0);

  useEffect(() => {
    if (value === state.cur) return undefined;
    timers.current.forEach(clearTimeout);
    if (prefersReducedMotion()) {
      setState({ cur: value, old: value, flip: 0, delay: 0 });
      return undefined;
    }
    seq.current += 1;
    const n = seq.current;
    // the number on the card right now becomes the old one, whatever was half-way
    setState((s) => ({ cur: value, old: s.cur, flip: n, delay }));
    timers.current = [setTimeout(() => setState((s) => (s.flip === n ? { cur: s.cur, old: s.cur, flip: 0, delay: 0 } : s)), delay + FLIP + 20)];
    return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const flipping = state.flip > 0;
  return (
    <div className={`fc-card${flipping ? ' is-flipping' : ''}${hot ? ' is-hot' : ''}`} style={{ '--fd': `${state.delay}ms` }}>
      <div className="fc-half fc-top">
        <span>{state.cur}</span>
      </div>
      <div className="fc-half fc-bottom">
        <span>{flipping ? state.old : state.cur}</span>
        {flipping && <i className="fc-shade" key={state.flip} />}
      </div>
      {flipping && (
        // a new key per flip: the fold starts from the top again even if the last one had not finished
        <div className="fc-flaps" key={state.flip}>
          <div className="fc-half fc-top fc-flap fc-flap-top">
            <span>{state.old}</span>
            <i className="fc-dark" />
          </div>
          <div className="fc-half fc-bottom fc-flap fc-flap-bottom">
            <span>{state.cur}</span>
            <i className="fc-dark" />
          </div>
        </div>
      )}
      <i className="fc-hinge" />
      <i className="fc-pin is-l" />
      <i className="fc-pin is-r" />
    </div>
  );
}

function Flag() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false">
      <path d="M5 22V3" stroke="#EEECF4" strokeWidth="2" strokeLinecap="round" />
      <path d="M6 4h13v9H6z" fill="#EEECF4" />
      <path d="M6 4h3.250v3H6zM12.500 4h3.250v3H12.500zM9.250 7h3.250v3H9.250zM15.750 7H19v3h-3.250zM6 10h3.250v3H6zM12.500 10h3.250v3H12.500z" fill="#131218" />
    </svg>
  );
}

const LABELS = { wide: ['DAYS', 'HOURS', 'MINUTES', 'SECONDS'], phone: ['DAYS', 'HRS', 'MIN', 'SEC'] };

/** `offset`: server time − device time, measured by the page when the answer arrived (01 §1). */
export function FlipClock({ data, offset, mode, onOver }) {
  const timing = useRef(null);
  const onOverRef = useRef(onOver);
  onOverRef.current = onOver;
  const [now, setNow] = useState(() => Date.now());
  const [opened, setOpened] = useState(() => (prefersReducedMotion() ? 4 : 0)); // how many cards have flipped in
  const [bar, setBar] = useState(() => (prefersReducedMotion() ? 2 : 0)); // 0 full · 1 running down to its real length · 2 following the time

  // the race: trust the server's clock, not the device's (01 §1)
  if (!timing.current || timing.current.month !== data.month) {
    timing.current = { month: data.month, ends: Date.parse(data.ends_at), starts: Date.parse(data.starts_at), offset, over: false };
  }
  const t = timing.current;
  t.offset = offset; // each refresh measures it again
  const span = Math.max(1, t.ends - t.starts);
  const left = Math.max(0, t.ends - (now + t.offset));
  const final = left > 0 && left < DAY;
  const d = clockDigits(left);
  const values = [two(d.days), two(d.hours), two(d.minutes), two(d.seconds)];

  // a tick exactly on each second of the server's clock (and at once when the tab comes back)
  useEffect(() => {
    let timer = 0;
    const tick = () => {
      setNow(Date.now());
      timer = setTimeout(tick, 1000 - ((Date.now() + t.offset) % 1000) + 5);
    };
    timer = setTimeout(tick, 1000 - ((Date.now() + t.offset) % 1000) + 5);
    const back = () => document.visibilityState === 'visible' && setNow(Date.now());
    document.addEventListener('visibilitychange', back);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', back);
    };
  }, [t]);

  // opening: blank flaps flip once to their values, 80 ms apart, left to right; the bar starts
  // full and runs down to its real length in 1.2 s
  useEffect(() => {
    if (prefersReducedMotion()) return undefined;
    const timers = [0, 1, 2, 3].map((i) => setTimeout(() => setOpened((n) => Math.max(n, i + 1)), 60 + i * 80));
    timers.push(setTimeout(() => setBar(1), 80), setTimeout(() => setBar(2), 1400));
    return () => timers.forEach(clearTimeout);
  }, []);

  // at zero: 3 seconds later, the new month
  useEffect(() => {
    if (left !== 0 || t.over) return undefined;
    t.over = true;
    const id = setTimeout(() => onOverRef.current?.(), 3000);
    return () => clearTimeout(id);
  }, [left, t]);

  // when minutes, hours or days change in the same tick, they follow 60 ms after each other,
  // right to left, like a real board
  const prev = useRef(values);
  const delays = [0, 0, 0, 0];
  if (opened >= 4) {
    let k = 0;
    for (let i = 3; i >= 0; i -= 1) {
      if (prev.current[i] !== values[i]) {
        delays[i] = k * 60;
        k += 1;
      }
    }
  }
  useEffect(() => {
    prev.current = values;
  });

  const share = left / span;
  const labels = LABELS[mode === 'phone' ? 'phone' : 'wide'];
  return (
    <Card name="clock" index={0} className={final ? 'is-final' : ''} aria-label="Time left in this month's race">
      <h2 className="fc-title">
        <span>{monthName(data.month)}</span> race ends in
      </h2>
      <div className="fc-row" role="timer" aria-live="off" aria-label={`${d.days} days ${d.hours} hours ${d.minutes} minutes left`}>
        {values.map((v, i) => (
          <div className="fc-unit" key={labels[i]}>
            <FlipCard value={i < opened ? v : ''} delay={delays[i]} hot={final && i === 3} />
            <small>{labels[i]}</small>
          </div>
        ))}
      </div>
      <div className="fc-bar-row">
        <div className={`fc-bar${bar === 1 ? ' is-intro' : bar === 0 ? ' is-full' : ''}`}>
          <span className="fc-flag">
            <Flag />
          </span>
          <i style={{ width: bar === 0 ? '100%' : `${(share * 100).toFixed(3)}%` }}>
            <b />
          </i>
        </div>
        <span className="fc-share" title="Share of the month that is left">
          {percentText(share)}
        </span>
      </div>
      <p className="fc-note">{left === 0 ? 'The race is over' : finishText(data.ends_at)}</p>
    </Card>
  );
}
