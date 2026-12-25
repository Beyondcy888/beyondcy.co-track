// One person's month on a card (update v10, file 07 §4): photo, one sentence, the bar with its bright head and one dot
// per piece that is left, and chips for what is open. The card is a button that opens the details.
import { useEffect, useState } from 'react';
import { Num } from '../leaderboard/lbBits.jsx';
import { prefersReducedMotion } from '../lib/motion.js';
import { dotsLeft } from '../lib/targetBoard.js';
import { Avatar } from '../people/Avatar.jsx';
import { cardChips, cardSentence } from './boardText.js';

const GROW = 1100; // ms: the bar grows from 0 the first time the card is seen; a later change takes 500 (v10.css)
const BAR = 278; // px: the bar on the narrowest card
const DOT = 11; // px one dot needs with the room beside it

/** One dot per piece that is left, as many as fit in the empty part of the bar */
function dotsOf({ left, share }) {
  const empty = (1 - share) * BAR;
  return Math.min(dotsLeft(left), Math.max(empty >= 12 ? 1 : 0, Math.floor((empty - 6) / DOT)));
}

/** `seen`: undefined until the card has been on screen, then its delay in ms after the card before it */
function Bar({ card, seen }) {
  const shown = seen !== undefined;
  const [grown, setGrown] = useState(prefersReducedMotion);
  useEffect(() => {
    if (!shown || grown) return undefined;
    const timer = setTimeout(() => setGrown(true), GROW + seen + 50);
    return () => clearTimeout(timer);
  }, [shown, seen, grown]);

  const share = shown ? card.share : 0;
  const style = {
    transform: `translate3d(${-(1 - share) * 100}%, 0, 0)`,
    ...(grown ? {} : { transitionDuration: `${GROW}ms`, transitionDelay: `${seen ?? 0}ms` }),
  };
  return (
    <span className={`tb-bar${share > 0 ? ' is-lit' : ''}${grown ? ' is-grown' : ''}`} aria-hidden="true">
      <span className="tb-bar-head" style={style} />
      <span className="tb-bar-track">
        <span className="tb-bar-fill" style={style} />
      </span>
      <span className={`tb-dots${shown ? ' is-in' : ''}`} style={{ left: `${card.share * 100}%` }}>
        {Array.from({ length: dotsOf(card) }, (_, i) => (
          <i key={i} style={{ transitionDelay: grown ? undefined : `${(seen ?? 0) + 700 + i * 40}ms` }} />
        ))}
      </span>
    </span>
  );
}

export function StaffCard({ card, seen, open, panelId, inline, onClick, onFocus, buttonRef }) {
  const { target, done, left, over, seg } = card;
  const chips = cardChips(seg);
  return (
    <button
      ref={buttonRef}
      type="button"
      className={`tb-card-btn${seg.overdue.length ? ' is-late' : ''}`}
      aria-expanded={open}
      aria-controls={open ? panelId : undefined}
      aria-haspopup={inline ? undefined : 'dialog'}
      onClick={onClick}
      onFocus={onFocus}
    >
      <span className="tb-card-top">
        <span className="tb-photo">
          <Avatar id={card.id} name={card.name} size={60} />
        </span>
        <span className="tb-who">
          <strong className="truncate">{card.name}</strong>
          <span>{cardSentence(card)}</span>
        </span>
      </span>
      <Bar card={card} seen={seen} />
      <span className="tb-counts">
        <span>
          <strong>
            <Num value={done} run={seen !== undefined} ms={GROW} delay={seen ?? 0} />
          </strong>{' '}
          completed
        </span>
        {target != null && (
          <span className={over > 0 ? 'is-extra' : undefined}>
            <strong>{over > 0 ? over : left}</strong> {over > 0 ? 'extra' : 'remaining'}
          </span>
        )}
      </span>
      {chips.length > 0 && (
        <span className="tb-chips">
          {chips.map((c) => (
            <span key={c.key} className={`tb-chip is-${c.key}`}>
              {c.text}
            </span>
          ))}
        </span>
      )}
    </button>
  );
}
