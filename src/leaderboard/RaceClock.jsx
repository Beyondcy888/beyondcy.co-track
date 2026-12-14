// The clock at the top of the Leaderboard (update v8, file 05 §2): time left in this month's race,
// counted on the SERVER's clock (a phone with a wrong clock still shows the right time), and a lit
// line around the card whose lit length is exactly (time left ÷ length of the month). It starts
// beside the finish flag at the top centre and has burnt all the way round to it when the month ends.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { prefersReducedMotion } from '../lib/motion.js';
import { clockDigits, finishText, monthName, percentText } from './lbText.js';

/** One digit that rolls: the old one slides up and fades, the new one comes from below (0.45 s). */
function RollDigit({ ch }) {
  const [items, setItems] = useState(() => [{ k: 0, ch, cls: '' }]);
  const prev = useRef(ch);
  const seq = useRef(0);
  useEffect(() => {
    if (prev.current === ch) return undefined;
    prev.current = ch;
    seq.current += 1;
    const k = seq.current;
    if (prefersReducedMotion()) {
      setItems([{ k, ch, cls: '' }]);
      return undefined;
    }
    setItems((list) => [...list.slice(-1).map((x) => ({ ...x, cls: 'out' })), { k, ch, cls: 'in' }]);
    const t = setTimeout(() => setItems((list) => list.filter((x) => x.k === k)), 460);
    return () => clearTimeout(t);
  }, [ch]);
  return (
    <span className="lb-d">
      {items.map((x) => (
        <span key={x.k} className={x.cls}>
          {x.ch}
        </span>
      ))}
    </span>
  );
}

function Pair({ value }) {
  const text = String(value).padStart(2, '0');
  return (
    <span className="lb-num">
      {Array.from(text).map((ch, i) => (
        // the key is the position from the right, so "9" → "10" rolls the right digit
        <RollDigit key={text.length - i} ch={ch} />
      ))}
    </span>
  );
}

const DAY = 86400000;

export function RaceClock({ data, onOver }) {
  const box = useRef(null);
  const base = useRef(null);
  const lit = useRef(null);
  const ember = useRef(null);
  const geo = useRef({ total: 0, intro: 0, started: false });
  const timing = useRef(null);
  const [now, setNow] = useState(() => Date.now());
  const onOverRef = useRef(onOver);
  onOverRef.current = onOver;

  // the race: trust the server's clock, not the device's
  if (!timing.current || timing.current.month !== data.month) {
    timing.current = { month: data.month, ends: Date.parse(data.ends_at), starts: Date.parse(data.starts_at), offset: Date.parse(data.server_now) - Date.now(), over: false };
  }
  const t = timing.current;
  const span = Math.max(1, t.ends - t.starts);
  const left = Math.max(0, t.ends - (now + t.offset));
  const final = left < DAY;
  const d = clockDigits(left);

  /** Burnt part (0 → 1) drawn on the outline; `animate`: follow real time smoothly (1 s linear). */
  const draw = (burnt, animate) => {
    const g = geo.current;
    const path = lit.current;
    const dot = ember.current;
    if (!path || !dot || !g.total) return;
    const b = Math.max(0, Math.min(1, burnt)) * g.total;
    path.style.transition = animate ? '' : 'none';
    dot.style.transition = animate ? '' : 'none';
    path.style.strokeDashoffset = String(-b);
    const pt = path.getPointAtLength(Math.min(b, g.total - 0.01));
    dot.style.transform = `translate(${pt.x.toFixed(2)}px, ${pt.y.toFixed(2)}px)`;
    dot.style.opacity = burnt >= 1 ? '0' : '1';
  };
  const burntNow = () => 1 - Math.max(0, t.ends - (Date.now() + t.offset)) / span;

  // the outline follows the card's real size (rotation, fonts arriving, the sidebar opening)
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return undefined;
    const build = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      const r = 22;
      const i = 1;
      const a = r - i;
      const dPath = `M${w / 2} ${i}H${w - r}A${a} ${a} 0 0 1 ${w - i} ${r}V${h - r}A${a} ${a} 0 0 1 ${w - r} ${h - i}H${r}A${a} ${a} 0 0 1 ${i} ${h - r}V${r}A${a} ${a} 0 0 1 ${r} ${i}H${w / 2}`;
      base.current.setAttribute('d', dPath);
      lit.current.setAttribute('d', dPath);
      geo.current.total = lit.current.getTotalLength();
      lit.current.style.strokeDasharray = `${geo.current.total} ${geo.current.total}`;
      if (geo.current.intro) return; // the opening burn-down is drawing
      // before the opening burn-down starts, the line is full (no flash of the real position first)
      draw(geo.current.started || prefersReducedMotion() ? burntNow() : 0, false);
    };
    geo.current.started = false;
    build();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', build);
      return () => window.removeEventListener('resize', build);
    }
    const ro = new ResizeObserver(build);
    ro.observe(el);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data.month]);

  // on opening: the line burns down from full to where it really is (1.6 s, ease-out)
  useEffect(() => {
    if (prefersReducedMotion()) {
      geo.current.started = true;
      draw(burntNow(), false);
      return undefined;
    }
    const target = burntNow();
    const t0 = performance.now();
    const frame = (time) => {
      const p = Math.min(1, (time - t0) / 1600);
      draw(target * (1 - Math.pow(1 - p, 3)), false);
      geo.current.intro = p < 1 ? requestAnimationFrame(frame) : 0;
      if (p >= 1) geo.current.started = true;
    };
    geo.current.intro = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(geo.current.intro);
      geo.current.intro = 0;
      geo.current.started = true; // StrictMode / unmount: never leave the line stuck at "full"
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data.month]);

  // then it follows real time, once a second
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  useEffect(() => {
    if (!geo.current.intro) draw(1 - left / span, true);
    if (left === 0 && !t.over) {
      t.over = true; // the race is over: 3 seconds later, the new month
      const id = setTimeout(() => onOverRef.current?.(), 3000);
      return () => clearTimeout(id);
    }
    return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [now]);

  const label = `${d.days} days ${d.hours} hours ${d.minutes} minutes left`;
  return (
    <section ref={box} className={`lb-clock${final ? ' is-final' : ''}`} aria-label="Time left in this month's race">
      <svg className="lb-track" aria-hidden="true">
        <path ref={base} className="lb-track-base" />
        <path ref={lit} className="lb-track-lit" />
      </svg>
      <i ref={ember} className="lb-ember" aria-hidden="true">
        <b />
        <b />
        <b />
      </i>
      <span className="lb-flag" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="18" height="18">
          <path d="M5 22V3" stroke="#EEECF4" strokeWidth="2" strokeLinecap="round" />
          <path d="M6 4h13v9H6z" fill="#EEECF4" />
          <path d="M6 4h3.25v3H6zM12.5 4h3.25v3H12.5zM9.25 7h3.25v3H9.25zM15.75 7H19v3h-3.25zM6 10h3.25v3H6zM12.5 10h3.25v3H12.5z" fill="#131218" />
        </svg>
      </span>
      <div className="lb-clock-title">
        <span className="lb-eyebrow">{monthName(data.month)} race</span>
        <h2>ends in</h2>
      </div>
      <div className="lb-digits" role="timer" aria-live="off" aria-label={label}>
        <div className="lb-unit is-big">
          <Pair value={d.days} />
          <small>days</small>
        </div>
        <div className="lb-unit">
          <Pair value={d.hours} />
          <small>hours</small>
        </div>
        <span className="lb-colon" aria-hidden="true">
          :
        </span>
        <div className="lb-unit">
          <Pair value={d.minutes} />
          <small>min</small>
        </div>
        <span className="lb-colon" aria-hidden="true">
          :
        </span>
        <div className="lb-unit">
          <Pair value={d.seconds} />
          <small>sec</small>
        </div>
      </div>
      <div className="lb-clock-note">
        <b>{percentText(left / span)}</b>
        <span>{left === 0 ? 'the race is over' : final ? 'left - last day, every upload counts' : 'of the month left'}</span>
        <small>{finishText(data.ends_at)}</small>
      </div>
    </section>
  );
}
