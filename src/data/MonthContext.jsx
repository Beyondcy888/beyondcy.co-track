import { createContext, useContext, useMemo, useState } from 'react';
import { currentMonthWIB, isValidMonth, shiftMonth } from '../lib/time.js';

// One shared month for the whole app: the progress module, the table's month
// scope and the calendar always show the same month (02 §6).
const MonthContext = createContext(null);

export function MonthProvider({ children }) {
  const [month, setMonth] = useState(() => currentMonthWIB());
  const value = useMemo(
    () => ({
      month,
      setMonth,
      prev: () => setMonth((m) => shiftMonth(m, -1)),
      next: () => setMonth((m) => shiftMonth(m, 1)),
      goToday: () => setMonth(currentMonthWIB()),
    }),
    [month],
  );
  return <MonthContext.Provider value={value}>{children}</MonthContext.Provider>;
}

/**
 * The same month switcher for a page that keeps its month in the address (update v10: the Backoffice,
 * ?month=2026-12). No month in the address = the current month; the rest of the app keeps its own.
 */
export function PageMonthProvider({ asked, onChange, children }) {
  const month = isValidMonth(asked) ? asked : currentMonthWIB();
  const value = useMemo(
    () => ({
      month,
      setMonth: onChange,
      prev: () => onChange(shiftMonth(month, -1)),
      next: () => onChange(shiftMonth(month, 1)),
      goToday: () => onChange(currentMonthWIB()),
    }),
    [month, onChange],
  );
  return <MonthContext.Provider value={value}>{children}</MonthContext.Provider>;
}

export function useMonth() {
  const ctx = useContext(MonthContext);
  if (!ctx) throw new Error('useMonth must be used inside MonthProvider');
  return ctx;
}
