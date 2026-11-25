// The calendar on a phone (update v6, file 03): a WEEK STRIP (seven days with a small dot per
// item; swipe, or use the arrows, for the next or previous week) plus THE LIST for the selected
// day. No dragging on phones: dates are changed in the item.
// It follows the page's month (the header's month switcher) and moves it when a week crosses
// into another month, so the boxes, the progress module and the calendar always agree.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useMonth } from '../data/MonthContext.jsx';
import { useToday } from '../data/useNow.js';
import { addDays, CAL_WEEKDAYS, formatLongDate, monthStart } from '../lib/time.js';
import { weekLabel, weekRange } from '../lib/week.js';
import { AvatarStack } from '../people/Avatar.jsx';
import { ItemCards } from '../table/ItemCard.jsx';
import { IconChevronLeft, IconChevronRight, IconFlag, IconPlus } from '../ui/icons.jsx';

const MAX_DOTS = 4;
const SWIPE = 44; // px a finger must travel sideways to change the week

const landIn = (month, today) => (today.slice(0, 7) === month ? today : monthStart(month));

export function WeekStrip({ items, projects = [], onOpen, onOpenProject = null, onCreate = null, showPic = false, showBrand = true, personName = null, title = 'Calendar', tools = null, flashWeek = null }) {
  const { month, setMonth } = useMonth();
  const today = useToday();
  const [selected, setSelected] = useState(() => landIn(month, today));
  const touch = useRef(null);

  // the header's month switcher moved the month: go there (today, when it is the current month)
  useEffect(() => {
    setSelected((cur) => (cur.slice(0, 7) === month ? cur : landIn(month, today)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [month]);

  // "Show this week in the calendar" (the this-week reminder)
  const flashKey = flashWeek?.key;
  useEffect(() => {
    if (flashKey) setSelected(today);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flashKey]);

  const pick = (date) => {
    setSelected(date);
    if (date.slice(0, 7) !== month) setMonth(date.slice(0, 7));
  };

  const week = weekRange(selected);
  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(week.start, i)), [week.start]);

  const byDate = useMemo(() => {
    const map = new Map();
    for (const item of items) {
      if (!item.publish_date) continue;
      if (!map.has(item.publish_date)) map.set(item.publish_date, []);
      map.get(item.publish_date).push(item);
    }
    return map;
  }, [items]);
  const projectsByDate = useMemo(() => {
    const map = new Map();
    for (const p of projects) {
      if (!map.has(p.due_date)) map.set(p.due_date, []);
      map.get(p.due_date).push(p);
    }
    return map;
  }, [projects]);
  const undated = useMemo(() => items.filter((i) => !i.publish_date), [items]);

  const dayItems = byDate.get(selected) ?? [];
  const dayProjects = projectsByDate.get(selected) ?? [];
  const count = dayItems.length + dayProjects.length;

  const onTouchStart = (e) => {
    const t = e.touches[0];
    touch.current = { x: t.clientX, y: t.clientY };
  };
  const onTouchEnd = (e) => {
    const from = touch.current;
    touch.current = null;
    if (!from) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - from.x;
    const dy = t.clientY - from.y;
    if (Math.abs(dx) < SWIPE || Math.abs(dx) < Math.abs(dy) * 1.4) return; // a tap, or a vertical scroll
    pick(addDays(selected, dx < 0 ? 7 : -7));
  };

  return (
    <section className="cal-section wk" aria-labelledby="cal-title">
      <div className="section-head cal-head">
        <h2 id="cal-title">{title}</h2>
        <p className="section-meta mono">{weekLabel(week)}</p>
      </div>
      {tools}

      <div className="wk-strip" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
        <button type="button" className="icon-btn wk-nav" onClick={() => pick(addDays(selected, -7))} aria-label="Previous week">
          <IconChevronLeft />
        </button>
        <ol className="wk-days">
          {days.map((date, i) => {
            const its = byDate.get(date) ?? [];
            const prs = projectsByDate.get(date) ?? [];
            const total = its.length + prs.length;
            const cls = `wk-day${date === selected ? ' is-selected' : ''}${date === today ? ' is-today' : ''}${i === 0 ? ' is-sun' : ''}${date.slice(0, 7) === month ? '' : ' is-out'}`;
            return (
              <li key={date}>
                <button
                  type="button"
                  className={cls}
                  aria-pressed={date === selected}
                  aria-label={`${formatLongDate(date)}: ${total === 0 ? 'nothing planned' : `${total} ${total === 1 ? 'item' : 'items'}`}`}
                  onClick={() => pick(date)}
                >
                  <span className="wk-wd" aria-hidden="true">
                    {CAL_WEEKDAYS[i].charAt(0)}
                  </span>
                  <span className="wk-num mono" aria-hidden="true">
                    {Number(date.slice(8))}
                  </span>
                  <span className="wk-dots" aria-hidden="true">
                    {prs.slice(0, 1).map((p) => (
                      <span key={p.id} className="wk-dot wk-dot--project" />
                    ))}
                    {its.slice(0, MAX_DOTS - Math.min(prs.length, 1)).map((item) => (
                      <span key={item.id} className={`wk-dot mark mark-${item.status}`} />
                    ))}
                    {total > MAX_DOTS && <span className="wk-more mono">+{total - MAX_DOTS}</span>}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
        <button type="button" className="icon-btn wk-nav" onClick={() => pick(addDays(selected, 7))} aria-label="Next week">
          <IconChevronRight />
        </button>
      </div>

      <div className="wk-list">
        <p className="wk-date" aria-live="polite">
          <strong>{selected === today ? 'Today' : formatLongDate(selected).replace(/ \d{4}$/, '')}</strong>
          <span className="dim">
            {' · '}
            {count === 0 ? 'nothing planned' : `${count} ${count === 1 ? 'item' : 'items'}`}
          </span>
        </p>

        {dayProjects.length > 0 && (
          <ul className="wk-projects">
            {dayProjects.map((p) => (
              <li key={p.id}>
                <button type="button" className={`wk-project${p.status === 'done' ? ' is-done' : ''}`} onClick={() => onOpenProject?.(p.id)}>
                  <IconFlag width={14} height={14} />
                  <span className="wk-project-name">{p.name}</span>
                  <span className="wk-project-tag">{p.status === 'done' ? 'Done' : 'Project'}</span>
                  {p.assignees?.length > 0 && <AvatarStack ids={p.assignees} size={20} max={3} />}
                </button>
              </li>
            ))}
          </ul>
        )}

        {dayItems.length > 0 && <ItemCards items={dayItems} onOpen={onOpen} showBrand={showBrand} showPic={showPic} showDate={false} personName={personName} />}

        {onCreate && (
          <button type="button" className="btn btn-secondary wk-new" onClick={(e) => onCreate(e.currentTarget, selected)}>
            <IconPlus />
            New content on this day
          </button>
        )}

        {undated.length > 0 && (
          <details className="wk-nodate">
            <summary>
              No date <span className="mono">{undated.length}</span>
            </summary>
            <ItemCards items={undated} onOpen={onOpen} showBrand={showBrand} showPic={showPic} showDate={false} personName={personName} />
          </details>
        )}
      </div>
    </section>
  );
}
