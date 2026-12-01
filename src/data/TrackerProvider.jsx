import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useApi } from './ApiContext.js';
import { useAppData } from './AppDataProvider.jsx';
import { normalizeItem } from './api.js';
import { useAuth } from '../auth/AuthContext.js';
import { friendlyError } from '../lib/errors.js';
import { STAKEHOLDER } from '../lib/roles.js';
import { monthEnd, monthStart, todayWIB } from '../lib/time.js';
import { RevisionDialog } from '../review/RevisionDialog.jsx';
import { useToast } from '../ui/Toast.jsx';

const TrackerContext = createContext(null);

/** Is row b at least as new as row a? Unknown or unparseable timestamps count as newer. */
function newer(a, b) {
  const ta = Date.parse(a?.updated_at ?? '');
  const tb = Date.parse(b?.updated_at ?? '');
  if (Number.isNaN(ta) || Number.isNaN(tb)) return true;
  return tb >= ta;
}

/** Keep object identity for rows that didn't change (fewer re-renders after a refetch). */
function mergeRows(prev, next) {
  const byId = new Map(prev.map((r) => [r.id, r]));
  return next.map((row) => {
    const old = byId.get(row.id);
    return old && old.updated_at === row.updated_at && old.comment_count === row.comment_count ? old : row;
  });
}

/** Replace or add a row by id; DELETE removes it. */
function applyById(list, event, row) {
  if (!row?.id) return list;
  const rest = list.filter((x) => x.id !== row.id);
  if (event === 'DELETE') return rest.length === list.length ? list : rest;
  return [...rest, row];
}

/**
 * Everything for one open tracker: its items (all months; pages filter in the client),
 * targets and people, the mutations (including Admin's review steps, v4 file 01), and
 * live updates. Mounted with key={roleId}, so switching trackers starts clean.
 * (Banners belong to people since v4: see banner/useBanner.js.)
 *
 * Without a roleId it serves the Admin dashboard instead: every tracker's items for
 * `month` (plus undated ones), every target, and live updates from all trackers.
 * With scope="attention" (Content Control, update v6) it loads, from every tracker and any
 * month, what needs Admin's attention: Done, Revision and overdue content. No targets.
 */
export function TrackerProvider({ roleId = null, month = null, scope = null, children }) {
  const api = useApi();
  const { profile } = useAuth();
  const app = useAppData();
  const toast = useToast();
  const all = !roleId;
  const attention = all && scope === 'attention';

  const [items, setItems] = useState([]);
  const [targets, setTargets] = useState([]);
  const [revisionFor, setRevisionFor] = useState(null); // the Done item Admin is writing a revision note for
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState(null);
  const [live, setLive] = useState('connecting');
  const [loadedMonth, setLoadedMonth] = useState(null);
  const commentListeners = useRef(new Set());
  const countsTimer = useRef(null);
  const lastLoad = useRef(0);
  const monthRef = useRef(month);
  monthRef.current = month;

  const upsert = useCallback((row) => {
    if (!row?.id) return;
    setItems((prev) => {
      const i = prev.findIndex((x) => x.id === row.id);
      if (i === -1) return [...prev, normalizeItem(row)];
      if (!newer(prev[i], row)) return prev; // an older echo arriving late
      const next = prev.slice();
      next[i] = normalizeItem(row, prev[i]);
      return next;
    });
  }, []);

  const remove = useCallback((id) => {
    setItems((prev) => (prev.some((x) => x.id === id) ? prev.filter((x) => x.id !== id) : prev));
  }, []);

  const bumpComments = useCallback((itemId, delta) => {
    setItems((prev) =>
      prev.map((x) => (x.id === itemId ? { ...x, comment_count: Math.max(0, (x.comment_count ?? 0) + delta) } : x)),
    );
  }, []);

  const range = () => {
    const m = monthRef.current;
    return m ? { start: monthStart(m), end: monthEnd(m) } : null;
  };

  const load = useCallback(
    async ({ quiet = false, reportErrors = !quiet } = {}) => {
      lastLoad.current = Date.now();
      const m = monthRef.current;
      if (!quiet) setStatus('loading');
      const r = range();
      const [i, t] = await Promise.all([
        attention ? api.listAttentionItems(todayWIB()) : all ? api.listItemsForMonth(r.start, r.end) : api.listItems(roleId),
        attention ? Promise.resolve({ data: [], error: null }) : all ? api.listAllTargets() : api.listTargets(roleId),
      ]);
      if (all && m !== monthRef.current) return; // the month changed meanwhile: a newer load is coming
      const failed = i.error || t.error;
      if (failed) {
        if (reportErrors) {
          setError(friendlyError(failed));
          setStatus('error');
        }
        return;
      }
      setItems((prev) => mergeRows(prev, (i.data ?? []).map((row) => normalizeItem(row))));
      setTargets(t.data ?? []);
      setError(null);
      setStatus('ready');
      setLoadedMonth(m);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [api, roleId, all, attention],
  );

  // comment DELETE events carry only an id, so recount (debounced) on any comment event
  const refreshCounts = useCallback(() => {
    clearTimeout(countsTimer.current);
    if (attention) return; // no month to recount: the open drawer keeps its own count
    countsTimer.current = setTimeout(async () => {
      const r = await api.listCommentCounts(roleId, all ? range() : null);
      if (r.error || !r.data) return;
      const counts = new Map(r.data.map((x) => [x.id, x.comments?.[0]?.count ?? 0]));
      setItems((prev) =>
        prev.map((x) =>
          counts.has(x.id) && counts.get(x.id) !== x.comment_count ? { ...x, comment_count: counts.get(x.id) } : x,
        ),
      );
    }, 700);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, roleId, all, attention]);

  // initial load + realtime
  useEffect(() => {
    load();
    let dropped = false;
    const unsubscribe = api.subscribeTracker(roleId, {
      onItem: (event, row) => (event === 'DELETE' ? remove(row?.id) : upsert(row)),
      onComment: (event, row) => {
        refreshCounts();
        commentListeners.current.forEach((listener) => listener(event, row));
      },
      onTarget: (event, row) => setTargets((prev) => applyById(prev, event, row)),
      onStatus: (s) => {
        if (s === 'SUBSCRIBED') {
          setLive('live');
          if (dropped) load({ quiet: true }); // catch up on anything missed
          dropped = false;
        } else if (s === 'CHANNEL_ERROR' || s === 'TIMED_OUT') {
          setLive('offline');
          dropped = true;
        }
      },
    });
    return () => {
      unsubscribe();
      clearTimeout(countsTimer.current);
    };
  }, [api, roleId, load, upsert, remove, refreshCounts]);

  // v7: my brands changed (Admin, live): re-read, so a new brand's content appears
  const accessVersion = app.accessVersion;
  const seenAccess = useRef(accessVersion);
  useEffect(() => {
    if (seenAccess.current === accessVersion) return;
    seenAccess.current = accessVersion;
    load({ quiet: true });
  }, [accessVersion, load]);

  // dashboard: a new month means a new slice of items
  useEffect(() => {
    if (all && !attention && loadedMonth && month !== loadedMonth) load({ quiet: true, reportErrors: true });
  }, [all, attention, month, loadedMonth, load]);

  // if realtime dropped, refetch when the tab regains focus (throttled)
  useEffect(() => {
    const onBack = () => {
      if (document.visibilityState !== 'visible') return;
      if (Date.now() - lastLoad.current < 5000) return;
      load({ quiet: true });
    };
    window.addEventListener('focus', onBack);
    document.addEventListener('visibilitychange', onBack);
    return () => {
      window.removeEventListener('focus', onBack);
      document.removeEventListener('visibilitychange', onBack);
    };
  }, [load]);

  // ------------------------------------------------------------ mutations
  const createItem = useCallback(
    async ({ brandId, publishDate = null, picId = null }) => {
      const r = await api.createItem({ roleId, brandId, publishDate, picId });
      if (!r.error && r.data) upsert(r.data);
      return r;
    },
    [api, roleId, upsert],
  );

  const updateItem = useCallback(
    async (id, patch) => {
      const r = await api.updateItem(id, patch);
      if (!r.error && r.data) upsert(r.data);
      return r;
    },
    [api, upsert],
  );

  /**
   * Calendar drag (update v3, 05 §3): the chip moves at once, then the date is saved.
   * If the database refuses, the item goes back to where it was and the error is returned.
   * Removing the date from a Planned item makes it Not started (a date is required for Planned).
   */
  const moveItem = useCallback(
    async (id, publishDate) => {
      let before = null;
      setItems((prev) =>
        prev.map((x) => {
          if (x.id !== id) return x;
          before = x;
          const next = { ...x, publish_date: publishDate };
          if (!publishDate && x.status === 'planned') {
            next.status = 'not_started';
            next.missing_fields = [...new Set([...(x.missing_fields ?? []), 'publish_date'])];
          }
          return next;
        }),
      );
      const r = await api.updateItem(id, { publish_date: publishDate });
      if (r.error) {
        if (before) setItems((prev) => prev.map((x) => (x.id === id && x.updated_at === before.updated_at ? before : x)));
        return r;
      }
      if (r.data) upsert(r.data);
      return r;
    },
    [api, upsert],
  );

  const itemsRef = useRef(items);
  itemsRef.current = items;

  /** Deleting content also deletes its Notes pictures (v4, 02 §2: keep storage small). */
  const deleteItem = useCallback(
    async (id) => {
      const pictures = itemsRef.current.find((x) => x.id === id)?.note_images ?? [];
      const r = await api.deleteItem(id);
      if (!r.error) {
        remove(id);
        if (pictures.length) api.removeNoteImages(pictures);
      }
      return r;
    },
    [api, remove],
  );

  // ------------------------------------------------------------ review steps (v4, file 01)
  /** One review step = one update; the database refuses invalid steps with readable messages. */
  const reviewStep = useCallback(
    async (item, patch, done) => {
      const r = await api.updateItem(item.id, patch);
      if (r.error) {
        toast(friendlyError(r.error), { tone: 'danger', duration: 6500 });
        return r;
      }
      if (r.data) upsert(r.data);
      if (done) toast(done);
      return r;
    },
    [api, upsert, toast],
  );
  /** Admin: Done → Uploaded. */
  const approveItem = useCallback((item) => reviewStep(item, { review_state: 'approved' }, 'Marked as Uploaded'), [reviewStep]);
  /** Staff (or Admin): Revision → Done, back to Admin. */
  const markItemDone = useCallback((item) => reviewStep(item, { review_state: 'done' }, 'Marked as Done. Admin will review it.'), [reviewStep]);
  /** Admin: an Uploaded item that wasn't self-posted → back to Done. */
  const moveBackToDone = useCallback((item) => reviewStep(item, { review_state: 'done' }, 'Moved back to Done'), [reviewStep]);
  /** Admin: opens the "Request revision" dialog (the note is required). */
  const requestRevision = useCallback((item) => setRevisionFor(item.id), []);

  /** Admin: change a target's "Status & notes" (dashboard). */
  const updateTargetNote = useCallback(
    async (id, note) => {
      const r = await api.updateTargetNote(id, note);
      if (!r.error && r.data) setTargets((prev) => applyById(prev, 'UPDATE', r.data));
      return r;
    },
    [api],
  );

  const addComment = useCallback(
    async (itemId, body) => {
      const r = await api.addComment(itemId, body);
      if (!r.error && r.data) {
        bumpComments(itemId, 1);
        commentListeners.current.forEach((listener) => listener('INSERT', r.data));
      }
      return r;
    },
    [api, bumpComments],
  );

  const deleteComment = useCallback(
    async (comment) => {
      const r = await api.deleteComment(comment.id);
      if (!r.error) {
        bumpComments(comment.item_id, -1);
        commentListeners.current.forEach((listener) => listener('DELETE', { id: comment.id }));
      }
      return r;
    },
    [api, bumpComments],
  );

  /** Subscribe to comment events (the open drawer uses this). Returns an unsubscribe. */
  const onCommentEvent = useCallback((listener) => {
    commentListeners.current.add(listener);
    return () => commentListeners.current.delete(listener);
  }, []);

  const role = roleId ? app.rolesById[roleId] : null;
  // v7: only the tracker's brands this viewer has (Admin: all of them)
  const { visibleBrandsForRole, canSeeBrand, peopleOfBrands } = app;
  const brands = useMemo(() => (roleId ? visibleBrandsForRole(roleId) : app.brands), [roleId, visibleBrandsForRole, app.brands]);
  // the people who handle the page's tracker brands (v7); without a tracker (the Admin Dashboard)
  // everyone except stakeholders (v5)
  const team = useMemo(
    () => (roleId ? peopleOfBrands(brands.map((b) => b.id)) : app.people.filter((p) => p.role_id !== STAKEHOLDER)),
    [app.people, roleId, brands, peopleOfBrands],
  );
  // the database already returns only my brands' rows; this keeps the screen right in the moment
  // between a live brand change and the re-read (Admin: everything)
  const shownItems = useMemo(() => (app.isAdmin ? items : items.filter((i) => canSeeBrand(i.brand_id))), [items, app.isAdmin, canSeeBrand]);
  const shownTargets = useMemo(() => (app.isAdmin ? targets : targets.filter((r) => canSeeBrand(r.brand_id))), [targets, app.isAdmin, canSeeBrand]);
  const itemsById = useMemo(() => new Map(shownItems.map((i) => [i.id, i])), [shownItems]);
  /** The active staff of a tracker (anyone handling one of its brands). */
  const membersOf = useCallback(
    (rid) => peopleOfBrands(app.brandsForRole(rid).map((b) => b.id)).filter((p) => p.is_active),
    [peopleOfBrands, app],
  );

  const value = useMemo(
    () => ({
      roleId,
      all,
      role,
      brands,
      team,
      membersOf,
      /** v7: active staff who handle a brand: the PIC choices for its content */
      staffOf: app.staffOf,
      brandsForRole: app.brandsForRole,
      rolesById: app.rolesById,
      pillarsByBrand: app.pillarsByBrand,
      brandsById: app.brandsById,
      peopleById: app.peopleById,
      me: profile?.id,
      isAdmin: Boolean(profile?.role?.is_admin),
      items: shownItems,
      itemsById,
      targets: shownTargets,
      status,
      error,
      live,
      loadedMonth,
      reload: load,
      createItem,
      updateItem,
      moveItem,
      deleteItem,
      updateTargetNote,
      addComment,
      deleteComment,
      onCommentEvent,
      approveItem,
      markItemDone,
      moveBackToDone,
      requestRevision,
      api,
    }),
    [
      roleId, all, role, brands, team, membersOf, app.staffOf, app.brandsForRole, app.rolesById, app.pillarsByBrand, app.brandsById,
      app.peopleById, profile, shownItems, itemsById, shownTargets, status, error, live, loadedMonth, load,
      createItem, updateItem, moveItem, deleteItem, updateTargetNote, addComment, deleteComment, onCommentEvent,
      approveItem, markItemDone, moveBackToDone, requestRevision, api,
    ],
  );

  const revisionItem = revisionFor ? itemsById.get(revisionFor) : null;

  return (
    <TrackerContext.Provider value={value}>
      {children}
      {revisionItem && (
        <RevisionDialog
          key={revisionItem.id}
          item={revisionItem}
          picName={app.peopleById[revisionItem.pic_id]?.display_name}
          onClose={() => setRevisionFor(null)}
          onSubmit={async (note) => {
            const r = await api.updateItem(revisionItem.id, { review_state: 'revision', revision_note: note });
            if (r.error) return friendlyError(r.error);
            if (r.data) upsert(r.data);
            toast(`Sent back to ${app.peopleById[revisionItem.pic_id]?.display_name ?? 'the PIC'} for a revision`);
            return null;
          }}
        />
      )}
    </TrackerContext.Provider>
  );
}

export function useTracker() {
  const ctx = useContext(TrackerContext);
  if (!ctx) throw new Error('useTracker must be used inside TrackerProvider');
  return ctx;
}
