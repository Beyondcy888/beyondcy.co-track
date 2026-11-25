// The date, time and days-left widget in the tracker header (update v6, file 06). It replaces
// the old clock text ("Wed 25 Nov · 17:51:06 WIB"); the month switcher and Today stay.
//   [ 25 | 17:51 ]   two joined segments: the day (big) over the month, and hh:mm (24-hour,
//   [NOV |       ]   no seconds, no label). When the minute changes only the digits that
//                    change roll: the old one slides up and out, the new one comes in from below.
//   [ 5  ⠿⠿⠿ ]       the days left in the current month and a dot per day: past days dim,
//                    today a ring, the days to come bright. No words.
// It always shows the REAL current date and time (WIB), whatever month the page is showing.
import { useEffect, useRef, useState } from 'react';
import { clockParts } from '../lib/time.js';

const ROLL_MS = 400;

/** Date.now(), refreshed exactly when the minute changes (and when the tab comes back). */
function useMinute() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    let timer;
    const tick = () => {
      const ms = Date.now();
      setNow(ms);
      timer = setTimeout(tick, 60000 - (ms % 60000) + 40); // just after the next minute starts
    };
    tick();
    const onBack = () => {
      if (document.visibilityState !== 'visible') return;
      clearTimeout(timer);
      tick(); // a sleeping tab's timers run late
    };
    document.addEventListener('visibilitychange', onBack);
    window.addEventListener('focus', onBack);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onBack);
      window.removeEventListener('focus', onBack);
    };
  }, []);
  return now;
}

/** One character that rolls when it changes. */
function Roll({ char }) {
  const [state, setState] = useState({ cur: char, prev: null });
  const timer = useRef(null);
  if (char !== state.cur) setState({ cur: char, prev: state.cur }); // a new value arrived: keep the old one for the roll

  useEffect(() => {
    if (state.prev == null) return undefined;
    timer.current = setTimeout(() => setState((s) => ({ cur: s.cur, prev: null })), ROLL_MS + 60);
    return () => clearTimeout(timer.current);
  }, [state.cur, state.prev]);

  return (
    <span className="roll">
      <span key={`in-${state.cur}`} className={`roll-char${state.prev != null ? ' roll-in' : ''}`}>
        {state.cur}
      </span>
      {state.prev != null && (
        <span key={`out-${state.prev}`} className="roll-char roll-out">
          {state.prev}
        </span>
      )}
    </span>
  );
}

/** A number as separate rolling digits; a digit that didn't change stays still. */
function Digits({ text, pad = 0 }) {
  const chars = String(text).padStart(pad, ' ').split(''); // a figure space keeps the width
  return (
    <>
      {chars.map((c, i) => (
        // keyed from the right, so "9" → "10" rolls the units and adds the ten in front
        <Roll key={chars.length - i} char={c} />
      ))}
    </>
  );
}

function DotCalendar({ total, today }) {
  return (
    <span className="dt-dots" style={{ '--rows': Math.ceil(total / 7) }}>
      {Array.from({ length: total }, (_, i) => {
        const day = i + 1;
        return <span key={day} className={`dt-dot${day < today ? ' is-past' : day === today ? ' is-today' : ''}`} />;
      })}
    </span>
  );
}

export function DateTimeWidget() {
  const now = useMinute();
  const p = clockParts(now);
  return (
    // one label for the whole group; what is drawn is hidden from screen readers
    <div className="dt" role="img" aria-label={p.label} title="Jakarta time (WIB)">
      <span className="dt-clock mono" aria-hidden="true">
        <span className="dt-date">
          <span className="dt-day">
            <Digits text={p.day} />
          </span>
          <span className="dt-month">{p.month}</span>
        </span>
        <span className="dt-time">
          <span className="dt-hh">
            <Digits text={p.hh} />
          </span>
          <span className="dt-colon">:</span>
          <span className="dt-mm">
            <Digits text={p.mm} />
          </span>
        </span>
      </span>
      <span className="dt-left mono" aria-hidden="true">
        <span className="dt-left-num">
          <Digits text={p.daysLeft} />
        </span>
        <DotCalendar total={p.daysInMonth} today={p.dayOfMonth} />
      </span>
    </div>
  );
}
