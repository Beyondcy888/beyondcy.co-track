// The Content Control badge in the sidebar (update v6, file 01): how many unique items are
// overdue or waiting for review, across every tracker. Admins only; live.
// (The Content Control page itself loads the full rows; this keeps just what the count needs.)
import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { useAuth } from '../auth/AuthContext.js';
import { useApi } from '../data/ApiContext.js';
import { useToday } from '../data/useNow.js';
import { attentionCount } from '../lib/control.js';

const AttentionContext = createContext(0);
const slim = (row) => ({ id: row.id, status: row.status, publish_date: row.publish_date });

export function AttentionProvider({ children }) {
  const api = useApi();
  const { profile } = useAuth();
  const isAdmin = Boolean(profile?.role?.is_admin);
  const today = useToday();
  const [rows, setRows] = useState(() => new Map());

  useEffect(() => {
    if (!isAdmin) return undefined;
    let alive = true;
    let dropped = false;
    let last = 0;
    const load = async () => {
      last = Date.now();
      const r = await api.listAttentionItems(today);
      if (alive && !r.error && r.data) setRows(new Map(r.data.map((row) => [row.id, slim(row)])));
    };
    load();
    const off = api.subscribeTracker(null, {
      onItem: (event, row) => {
        if (!row?.id) return;
        setRows((prev) => {
          const next = new Map(prev);
          if (event === 'DELETE') next.delete(row.id);
          else next.set(row.id, slim(row));
          return next;
        });
      },
      onStatus: (s) => {
        if (s === 'SUBSCRIBED') {
          if (dropped) load();
          dropped = false;
        } else if (s === 'CHANNEL_ERROR' || s === 'TIMED_OUT') {
          dropped = true;
        }
      },
    });
    const onBack = () => {
      if (document.visibilityState === 'visible' && Date.now() - last > 30000) load();
    };
    window.addEventListener('focus', onBack);
    document.addEventListener('visibilitychange', onBack);
    return () => {
      alive = false;
      off();
      window.removeEventListener('focus', onBack);
      document.removeEventListener('visibilitychange', onBack);
    };
  }, [api, isAdmin, today]); // a new day: yesterday's unfinished content is overdue now

  const count = useMemo(() => (isAdmin ? attentionCount(rows.values(), today) : 0), [isAdmin, rows, today]);
  return <AttentionContext.Provider value={count}>{children}</AttentionContext.Provider>;
}

/** How many items are overdue or waiting for review (0 for staff). */
export function useAttentionCount() {
  return useContext(AttentionContext);
}
