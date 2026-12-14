import { useEffect, useRef, useState } from 'react';
import { prefersReducedMotion } from '../lib/motion.js';

/**
 * A number that counts up from 0 to `value` (ease-out cubic) when `run.token` changes, after
 * `run.delay` ms, over `run.ms` ms. Without a new token it simply shows the value (refreshes).
 * Reduced motion: always the final value.
 */
export function CountUp({ value, run = null, className = '' }) {
  const [shown, setShown] = useState(() => (run?.ms && !prefersReducedMotion() ? 0 : value));
  const lastToken = useRef(null);

  useEffect(() => {
    const token = run?.token ?? null;
    if (token === null || token === lastToken.current || !run.ms || prefersReducedMotion()) {
      lastToken.current = token;
      setShown(value);
      return undefined;
    }
    lastToken.current = token;
    setShown(0);
    let raf = 0;
    let finished = false;
    const timer = setTimeout(() => {
      const t0 = performance.now();
      const frame = (now) => {
        const p = Math.min(1, (now - t0) / run.ms);
        setShown(Math.round(value * (1 - Math.pow(1 - p, 3))));
        if (p < 1) raf = requestAnimationFrame(frame);
        else finished = true;
      };
      raf = requestAnimationFrame(frame);
    }, run.delay ?? 0);
    return () => {
      clearTimeout(timer);
      cancelAnimationFrame(raf);
      // stopped half-way (StrictMode, or new numbers mid-count): count again next time
      if (!finished) lastToken.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, run?.token]);

  return <span className={className}>{shown}</span>;
}
