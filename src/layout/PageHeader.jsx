import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useAuth } from '../auth/AuthContext.js';
import { useMonth } from '../data/MonthContext.jsx';
import { useCurrentMonth, useNow } from '../data/useNow.js';
import { useMediaQuery } from '../data/useMediaQuery.js';
import { greetingWIB, monthLabel } from '../lib/time.js';
import { IconChevronLeft, IconChevronRight } from '../ui/icons.jsx';
import { DateTimeWidget } from './DateTimeWidget.jsx';
import { SidebarReveal } from './Sidebar.jsx';

/** The shared month switcher: ‹ November 2026 › Today */
export function MonthSwitcher() {
  const { month, prev, next, goToday } = useMonth();
  const current = useCurrentMonth();
  return (
    <div className="month-switcher" role="group" aria-label="Month">
      <button type="button" className="icon-btn" onClick={prev} aria-label="Previous month">
        <IconChevronLeft />
      </button>
      <span className="month-label" aria-live="polite">
        {monthLabel(month)}
      </span>
      <button type="button" className="icon-btn" onClick={next} aria-label="Next month">
        <IconChevronRight />
      </button>
      <button type="button" className="btn btn-secondary btn-sm" onClick={goToday} disabled={month === current}>
        Today
      </button>
    </div>
  );
}

/**
 * Page title, month switcher, the date/time widget (and an optional "⋯" menu); then the greeting.
 * `top` sits between the header and the greeting: the tracker's banner (or its quiet "Add banner").
 * On a phone (update v6, file 03) the title and the small date/time widget move into the top
 * bar, beside the menu button; what is left here is the month switcher (and the "⋯" menu).
 */
export function PageHeader({ crumb, title, showMonth = false, menu = null, top = null }) {
  const { profile } = useAuth();
  const now = useNow(30000);
  const phone = useMediaQuery('(max-width: 720px)');
  const [slot, setSlot] = useState(null);
  useEffect(() => {
    setSlot(phone ? document.getElementById('topbar-slot') : null);
  }, [phone]);

  if (phone && slot) {
    return (
      <>
        {createPortal(
          <>
            <div className="topbar-title">
              {crumb && <span className="topbar-crumb truncate">{crumb}</span>}
              <h1 className="truncate">{title}</h1>
            </div>
            <DateTimeWidget />
          </>,
          slot,
        )}
        {(showMonth || menu) && (
          <header className="page-header page-header--phone">
            {showMonth && <MonthSwitcher />}
            {menu}
          </header>
        )}
        <div className="page-top">
          {top}
          <p className="greeting truncate">
            {greetingWIB(now)}, {profile?.display_name}
          </p>
        </div>
      </>
    );
  }

  return (
    <>
      <header className="page-header">
        <div className="page-title">
          <SidebarReveal />
          {crumb && (
            <>
              <span className="page-crumb truncate">{crumb}</span>
              <span className="page-sep" aria-hidden="true">
                ·
              </span>
            </>
          )}
          <h1 className="truncate">{title}</h1>
        </div>
        <div className="page-tools">
          {showMonth && <MonthSwitcher />}
          {/* update v6 (file 06): today's date, hh:mm and the days left in the month */}
          <DateTimeWidget />
          {menu}
        </div>
      </header>
      <div className="page-top">
        {top}
        <p className="greeting truncate">
          {greetingWIB(now)}, {profile?.display_name}
        </p>
      </div>
    </>
  );
}
