// Shared pieces of the Leaderboard's cards (update v9, 01 §4 and §5): the card itself (surface,
// ambient light, badge, label), a number that counts up and rolls, the delta chip, the Reels / Feed
// split, and the small hooks they need.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { prefersReducedMotion } from '../lib/motion.js';
import { deltaChip } from './lbText.js';

/** True once the element is at least a quarter visible: the card's own animation starts then. */
export function useReveal() {
  const ref = useRef(null);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    if (prefersReducedMotion() || typeof IntersectionObserver === 'undefined') {
      setShown(true);
      return undefined;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setShown(true);
          io.disconnect();
        }
      },
      { threshold: 0.25 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return [ref, shown];
}

/** True while the element is on screen and the tab is visible: loops pause otherwise (02 §9). */
export function useOnScreen(ref) {
  const [on, setOn] = useState(true);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    let inView = true;
    const update = () => setOn(inView && document.visibilityState === 'visible');
    const io =
      typeof IntersectionObserver === 'undefined'
        ? null
        : new IntersectionObserver((entries) => {
            inView = entries[entries.length - 1].isIntersecting;
            update();
          });
    io?.observe(el);
    document.addEventListener('visibilitychange', update);
    update();
    return () => {
      io?.disconnect();
      document.removeEventListener('visibilitychange', update);
    };
  }, [ref]);
  return on;
}

/** The element's width in px (0 until measured). */
export function useWidth(ref) {
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const read = () => setWidth(el.clientWidth);
    read();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', read);
      return () => window.removeEventListener('resize', read);
    }
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return width;
}

/** Changes (a new number each time) when `value` differs from the last render: the pulse's key. */
export function useBump(value) {
  const prev = useRef(value);
  const count = useRef(0);
  if (prev.current !== value) {
    prev.current = value;
    count.current += 1;
  }
  return count.current;
}

/**
 * A number that counts up from 0 in about a second (ease-out) once `run` is true, and rolls to a
 * new value when a refresh changes it. Reduced motion: always the final value.
 */
export function Num({ value, run = true, ms = 1000, delay = 0, className = '', format = null }) {
  const [shown, setShown] = useState(() => (prefersReducedMotion() ? value : 0));
  const at = useRef(prefersReducedMotion() ? value : 0);
  const started = useRef(false);

  useEffect(() => {
    if (!run) return undefined;
    if (prefersReducedMotion() || !Number.isFinite(value)) {
      at.current = value;
      started.current = true;
      setShown(value);
      return undefined;
    }
    const first = !started.current;
    const from = at.current;
    if (from === value) {
      started.current = true;
      setShown(value);
      return undefined;
    }
    const dur = first ? ms : 500;
    let raf = 0;
    let done = false;
    const timer = setTimeout(
      () => {
        const t0 = performance.now();
        const frame = (now) => {
          const p = Math.min(1, (now - t0) / dur);
          const v = Math.round(from + (value - from) * (1 - Math.pow(1 - p, 3)));
          at.current = v;
          setShown(v);
          if (p < 1) raf = requestAnimationFrame(frame);
          else {
            done = true;
            started.current = true;
          }
        };
        raf = requestAnimationFrame(frame);
      },
      first ? delay : 0,
    );
    return () => {
      clearTimeout(timer);
      cancelAnimationFrame(raf);
      if (done) started.current = true;
    };
  }, [value, run, ms, delay]);

  return <span className={className}>{format ? format(shown) : shown}</span>;
}

/** "▲ 6" in green, "▼ 3" dim; hidden at 0. No words: the tooltip says what it compares with. */
export function Delta({ now, then }) {
  const d = deltaChip(now, then);
  if (!d) return null;
  return (
    <span className={`lb-delta${d.up ? ' is-up' : ''}`} title="vs this point last month" aria-label={`${d.up ? 'Up' : 'Down'} ${d.text.slice(2)} against this point last month`}>
      {d.text}
    </span>
  );
}

export function ReelsMark({ size = 10 }) {
  return (
    <svg viewBox="0 0 10 10" width={size} height={size} aria-hidden="true" focusable="false">
      <path d="M2 1.2v7.6L8.5 5z" fill="var(--type-reels)" />
    </svg>
  );
}

export function FeedMark({ size = 10 }) {
  return (
    <svg viewBox="0 0 10 10" width={size} height={size} fill="var(--type-feed)" aria-hidden="true" focusable="false">
      <rect x="1" y="1" width="3.5" height="3.5" rx=".8" />
      <rect x="5.5" y="1" width="3.5" height="3.5" rx=".8" />
      <rect x="1" y="5.5" width="3.5" height="3.5" rx=".8" />
      <rect x="5.5" y="5.5" width="3.5" height="3.5" rx=".8" />
    </svg>
  );
}

/** ▶ 5  ▦ 4 (Reels in orange, Feed in violet), with words for screen readers. */
export function Split({ reels, feed }) {
  return (
    <span className="lb-split">
      <span>
        <ReelsMark />
        {reels}
        <span className="sr-only"> Reels</span>
      </span>
      <span>
        <FeedMark />
        {feed}
        <span className="sr-only"> Feed</span>
      </span>
    </span>
  );
}

/**
 * A card (01 §4): panel surface, 24px radius, soft coloured light from a corner (set per card in
 * v9.css by `name`), a 40px badge with a white pictogram, a short label. `index` staggers the
 * page's entrance (70 ms apart, in reading order). `tools` sits in the top right.
 */
export function Card({ name, index = 0, badge = null, label = null, tools = null, innerRef = null, className = '', children, ...rest }) {
  return (
    <section ref={innerRef} className={`lbc lbc-${name} ${className}`} style={{ '--i': index }} aria-label={typeof label === 'string' ? label : undefined} {...rest}>
      <span className="lbc-light" aria-hidden="true" />
      {(badge || label || tools) && (
        <header className="lbc-head">
          {badge && (
            <span className="lbc-badge" aria-hidden="true">
              {badge}
            </span>
          )}
          {label && <h2 className="lbc-label">{label}</h2>}
          {tools && <div className="lbc-tools">{tools}</div>}
        </header>
      )}
      {children}
    </section>
  );
}
