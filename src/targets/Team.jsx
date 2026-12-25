// "The team" (update v10, file 07 §4): one card per person, the one with the most to rush first. The details open
// when the pointer rests on a card, with Enter, or with a tap; on a phone the card opens downward instead.
import { useCallback, useEffect, useRef, useState } from 'react';
import { useMediaQuery } from '../data/useMediaQuery.js';
import { prefersReducedMotion } from '../lib/motion.js';
import { monthName } from '../lib/time.js';
import { Popover } from '../ui/Popover.jsx';
import { useFocusInside } from './pieces.jsx';
import { StaffCard } from './StaffCard.jsx';
import { StaffDetails } from './StaffDetails.jsx';

const REST = 120; // ms the pointer rests on a card before it opens
const GONE = 200; // ms after leaving before it closes
const APART = 70; // ms between the bars of cards that come into view together

/**
 * One observer for all cards. Returns { id: delay in ms } of the cards that have been on screen; the attribute
 * data-live is on those that are on screen now (the head of their bar glows only then).
 */
function useSeen(grid, ids) {
  const [seen, setSeen] = useState({});
  const key = ids.join('|');
  useEffect(() => {
    const cards = [...(grid.current?.children ?? [])];
    if (prefersReducedMotion() || typeof IntersectionObserver === 'undefined') {
      setSeen(Object.fromEntries(cards.map((c) => [c.dataset.id, 0])));
      return undefined;
    }
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => e.target.toggleAttribute('data-live', e.isIntersecting));
        const now = entries.filter((e) => e.intersectionRatio >= 0.25).map((e) => e.target.dataset.id);
        setSeen((old) => {
          const fresh = now.filter((id) => !(id in old));
          return fresh.length ? { ...old, ...Object.fromEntries(fresh.map((id, i) => [id, i * APART])) } : old;
        });
      },
      { threshold: [0, 0.25] },
    );
    cards.forEach((c) => io.observe(c));
    return () => io.disconnect();
  }, [grid, key]);
  return seen;
}

export function Team({ cards, month, today, waiting = false }) {
  const phone = useMediaQuery('(max-width: 720px)');
  const [open, setOpen] = useState(null); // the id of the person whose details are shown
  const [enter, setEnter] = useState(false); // opened with the keyboard: the focus goes into the details
  const grid = useRef(null);
  const seen = useSeen(grid, cards.map((c) => c.id));
  const buttons = useRef({});
  const details = useRef(null);
  const timer = useRef(0);
  const closing = useRef(false); // the focus comes back to the card: that doesn't open it again

  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => setOpen(null), [month, phone]);
  useFocusInside(details, enter && open);

  const later = (fn, ms) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(fn, ms);
  };
  const show = (id, withFocus = false) => {
    clearTimeout(timer.current);
    setOpen(id);
    setEnter(withFocus);
  };
  const close = useCallback(() => {
    clearTimeout(timer.current);
    closing.current = true;
    setTimeout(() => (closing.current = false), 0);
    setOpen(null);
    setEnter(false);
  }, []);
  // someone who is inside the details with the keyboard keeps them, wherever the mouse is
  const closeSoon = () => later(() => details.current?.querySelector(':focus-visible') || close(), GONE);

  // The details are a child of the card for React, so the pointer and the focus may go from one to the other.
  const handlers = (id) =>
    phone
      ? {}
      : {
          onPointerEnter: (e) => {
            if (e.pointerType !== 'mouse') return;
            if (open === id) clearTimeout(timer.current);
            else later(() => show(id), REST);
          },
          onPointerLeave: (e) => e.pointerType === 'mouse' && closeSoon(),
          onBlur: (e) => {
            const to = e.relatedTarget;
            if (to && !e.currentTarget.contains(to) && !details.current?.contains(to)) closeSoon();
          },
        };
  const onClick = (id) => (e) => {
    const again = open === id;
    if (phone) setOpen(again ? null : id);
    else if (e.detail === 0) show(id, true); // Enter or Space
    else if (again && e.nativeEvent.pointerType === 'touch') close();
    else show(id);
  };
  const onFocus = (id) => (e) => {
    if (!phone && !closing.current && e.target.matches(':focus-visible')) show(id);
  };

  return (
    <section className={`tb-team${waiting ? ' is-waiting' : ''}`} aria-labelledby="tb-team-title">
      <h2 id="tb-team-title">
        The team <span>Who has what left in {monthName(month)}</span>
      </h2>
      {cards.length === 0 && <p className="empty-line">Nobody has a target or content in {monthName(month)} yet.</p>}
      <div ref={grid} className="tb-cards">
        {cards.map((c) => {
          const isOpen = open === c.id;
          const panelId = `tb-details-${c.id}`;
          return (
            <div key={c.id} data-id={c.id} className={`tb-card${isOpen ? ' is-open' : ''}`} {...handlers(c.id)}>
              <StaffCard
                card={c}
                seen={seen[c.id]}
                open={isOpen}
                panelId={panelId}
                inline={phone}
                buttonRef={(el) => {
                  buttons.current[c.id] = el;
                }}
                onClick={onClick(c.id)}
                onFocus={onFocus(c.id)}
              />
              {isOpen && phone && (
                <div id={panelId} className="tb-inline">
                  <StaffDetails card={c} today={today} />
                </div>
              )}
              {isOpen && !phone && (
                <Popover anchor={buttons.current[c.id]} onClose={close} width={380} autoFocus={false} className="tb-pop tb-pop-details" label={`${c.name}, ${monthName(month)}`}>
                  <div ref={details} id={panelId} tabIndex={-1}>
                    <StaffDetails card={c} today={today} />
                  </div>
                </Popover>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
