// Design requests (update v8, file 03): ADMINS ONLY. Loaded once for the whole app so the
// sidebar badge (requests with status New) and the "new request" toast work on every page.
// Staff and stakeholders get nothing from here: no query, no realtime subscription, no toast
// (the database would return nothing to them anyway; this is tidiness, not the lock).
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext.js';
import { useApi } from '../data/ApiContext.js';
import { friendlyError } from '../lib/errors.js';
import { useToast } from '../ui/Toast.jsx';

const EMPTY = { isAdmin: false, rows: [], status: 'idle', error: null, newCount: 0, fresh: new Set() };
const DesignRequestsContext = createContext(EMPTY);

/** A refusal from one of the admin functions: the database's message is already a sentence. */
export const drError = (err) => friendlyError(err, { refused: 'Only admins can manage design requests.' });

export function DesignRequestsProvider({ children }) {
  const api = useApi();
  const { profile } = useAuth();
  const isAdmin = Boolean(profile?.role?.is_admin);
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [rows, setRows] = useState([]);
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState(null);
  // requests that arrived while the tracker was open: their cards slide in at the top
  const [fresh, setFresh] = useState(() => new Set());
  const onPage = useRef(false);
  onPage.current = location.pathname.startsWith('/design-requests');
  const lastLoad = useRef(0);

  const put = useCallback((row) => {
    if (!row?.id) return;
    setRows((prev) => {
      const old = prev.find((r) => r.id === row.id);
      return old ? prev.map((r) => (r.id === row.id ? { ...old, ...row } : r)) : [...prev, row];
    });
  }, []);
  const drop = useCallback((id) => setRows((prev) => prev.filter((r) => r.id !== id)), []);

  const load = useCallback(
    async ({ quiet = false } = {}) => {
      lastLoad.current = Date.now();
      if (!quiet) setStatus('loading');
      const r = await api.listDesignRequests();
      if (r.error) {
        if (!quiet) {
          setError(drError(r.error));
          setStatus('error');
        }
        return;
      }
      setRows(r.data ?? []);
      setError(null);
      setStatus('ready');
    },
    [api],
  );

  // first load + live updates (admins only)
  useEffect(() => {
    if (!isAdmin) return undefined;
    load();
    const off = api.subscribeDesignRequests((event, row) => {
      if (event === 'DELETE') {
        if (row?.id) drop(row.id);
        return;
      }
      put(row);
      if (event !== 'INSERT') return;
      setFresh((prev) => new Set(prev).add(row.id));
      // on the Design Request page the new card appearing is enough
      if (onPage.current) return;
      toast(
        <span className="dr-toast">
          <span>New design request · {row.code}</span>
          <span className="dr-toast-title">{row.title}</span>
        </span>,
        { duration: 8000, action: { label: 'Open', onClick: () => navigate(`/design-requests?open=${encodeURIComponent(row.id)}`) } },
      );
    });
    return off;
  }, [api, isAdmin, load, put, drop, toast, navigate]);

  // realtime may drop (phone asleep, network change): catch up when the tab comes back
  useEffect(() => {
    if (!isAdmin) return undefined;
    const onBack = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastLoad.current > 30000) load({ quiet: true });
    };
    window.addEventListener('focus', onBack);
    document.addEventListener('visibilitychange', onBack);
    return () => {
      window.removeEventListener('focus', onBack);
      document.removeEventListener('visibilitychange', onBack);
    };
  }, [isAdmin, load]);

  // ------------------------------------------------------------ actions (each answer updates the screen at once)
  const setRequestStatus = useCallback(
    async (id, next, reason = null) => {
      const r = await api.setDesignRequestStatus(id, next, reason);
      if (!r.error && r.data) put(r.data);
      return r;
    },
    [api, put],
  );
  const setNotes = useCallback(
    async (id, notes) => {
      const r = await api.setDesignRequestNotes(id, notes);
      if (!r.error && r.data) put(r.data);
      return r;
    },
    [api, put],
  );
  const remove = useCallback(
    async (id) => {
      const r = await api.deleteDesignRequest(id);
      if (!r.error) drop(id);
      return r;
    },
    [api, drop],
  );
  const createProject = useCallback(
    async (request, input) => {
      const r = await api.createProjectFromDesignRequest({ requestId: request.id, ...input });
      if (!r.error && r.data) put({ id: request.id, project_id: r.data, status: 'in_progress' });
      return r;
    },
    [api, put],
  );

  const newCount = useMemo(() => (isAdmin ? rows.filter((r) => r.status === 'new').length : 0), [isAdmin, rows]);
  const value = useMemo(
    () => (isAdmin ? { isAdmin, rows, status, error, newCount, fresh, reload: load, setRequestStatus, setNotes, remove, createProject } : EMPTY),
    [isAdmin, rows, status, error, newCount, fresh, load, setRequestStatus, setNotes, remove, createProject],
  );
  return <DesignRequestsContext.Provider value={value}>{children}</DesignRequestsContext.Provider>;
}

export function useDesignRequests() {
  return useContext(DesignRequestsContext);
}
