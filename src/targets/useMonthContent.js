// The content of the month for the Targets page (update v10, file 07 §1): every tracker, read again when the tab
// gets focus and every minute while it is visible. The numbers on screen stay until the new ones are here.
import { useCallback, useEffect, useRef, useState } from 'react';
import { useApi } from '../data/ApiContext.js';
import { friendlyError } from '../lib/errors.js';
import { monthEnd, monthStart } from '../lib/time.js';

const EVERY = 60000;
const AT_LEAST = 5000; // focus and visibilitychange come together

/** Calls `read` when the tab comes back and every minute while it is visible. */
export function useWhileVisible(read) {
  const latest = useRef(read);
  latest.current = read;
  useEffect(() => {
    let last = Date.now();
    const run = () => {
      if (document.visibilityState !== 'visible' || Date.now() - last < AT_LEAST) return;
      last = Date.now();
      latest.current();
    };
    const timer = setInterval(run, EVERY);
    window.addEventListener('focus', run);
    document.addEventListener('visibilitychange', run);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', run);
      document.removeEventListener('visibilitychange', run);
    };
  }, []);
}

/** { month: the month `items` are of (null: nothing yet), items, error, read }. The content without a date is in it too. */
export function useMonthContent(month) {
  const api = useApi();
  const [state, setState] = useState({ month: null, items: [], error: null });
  const ticket = useRef(0);
  const read = useCallback(async () => {
    const mine = (ticket.current += 1);
    const r = await api.listItemsForMonth(monthStart(month), monthEnd(month));
    if (mine !== ticket.current) return; // another month meanwhile, or a newer read
    setState((s) => (r.error ? { ...s, error: friendlyError(r.error) } : { month, items: r.data ?? [], error: null }));
  }, [api, month]);
  useEffect(() => {
    setState((s) => (s.error ? { ...s, error: null } : s)); // what went wrong was another month
    read();
    return () => {
      ticket.current += 1;
    };
  }, [read]);
  return { ...state, read };
}
