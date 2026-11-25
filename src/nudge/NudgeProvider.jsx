// Nudges (update v6, file 01), for the whole app:
//   the PIC   → their unseen nudges, live: the popup shows them one by one
//   admins    → send a nudge (the dialog), and the latest nudge of the items on screen, live
//               (so "Seen 10:42" appears the moment the PIC presses "Got it")
// Nudges are written only by the database (send_nudge / mark_nudge_seen).
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext.js';
import { useApi } from '../data/ApiContext.js';
import { useAppData } from '../data/AppDataProvider.jsx';
import { latestNudges } from '../lib/control.js';
import { friendlyError } from '../lib/errors.js';
import { useToast } from '../ui/Toast.jsx';
import { NudgeDialog } from './NudgeDialog.jsx';
import { NudgePopup } from './NudgePopup.jsx';

const NudgeContext = createContext(null);
const FOCUS_THROTTLE = 15 * 1000;

export function NudgeProvider({ children }) {
  const api = useApi();
  const app = useAppData();
  const { profile } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const me = profile?.id ?? null;
  const isAdmin = Boolean(profile?.role?.is_admin);

  const [unseen, setUnseen] = useState([]); // mine, oldest first
  const [latest, setLatest] = useState(() => new Map()); // admins: item id → its newest nudge
  const [dialogFor, setDialogFor] = useState(null); // the item Admin is about to nudge
  const [snoozed, setSnoozed] = useState(false); // "Open content" was pressed: wait until that item is closed
  const tracked = useRef(new Set());
  const lastLoad = useRef(0);

  // ------------------------------------------------------------ the PIC: unseen nudges, live
  const loadUnseen = useCallback(async () => {
    if (!me) return;
    lastLoad.current = Date.now();
    const r = await api.listUnseenNudges(me);
    if (!r.error && r.data) setUnseen(r.data);
  }, [api, me]);

  useEffect(() => {
    if (!me) return undefined;
    loadUnseen();
    // admins hear about every nudge (for "Seen"); everyone else only about their own
    const off = api.subscribeNudges(isAdmin ? null : me, (_event, row) => {
      if (!row?.id) return;
      if (row.recipient_id === me) {
        setUnseen((prev) => {
          const without = prev.filter((n) => n.id !== row.id);
          return row.seen_at ? without : [...without, row].sort((a, b) => (a.created_at < b.created_at ? -1 : 1));
        });
      }
      if (isAdmin) setLatest((prev) => latestNudges([row], prev));
    });
    const onBack = () => {
      if (document.visibilityState !== 'visible') return;
      if (Date.now() - lastLoad.current < FOCUS_THROTTLE) return;
      loadUnseen(); // anything missed while the tab was asleep
    };
    window.addEventListener('focus', onBack);
    document.addEventListener('visibilitychange', onBack);
    return () => {
      off();
      window.removeEventListener('focus', onBack);
      document.removeEventListener('visibilitychange', onBack);
    };
  }, [api, me, isAdmin, loadUnseen]);

  const markSeen = useCallback(
    async (nudge) => {
      setUnseen((prev) => prev.filter((n) => n.id !== nudge.id));
      const r = await api.markNudgeSeen(nudge.id);
      if (r.error) toast(friendlyError(r.error), { tone: 'danger' });
    },
    [api, toast],
  );

  /** "Open content": seen, then the item's drawer on the PIC's own tracker page. */
  const openNudge = useCallback(
    (nudge) => {
      markSeen(nudge);
      setSnoozed(true);
      navigate(`/t/${nudge.role_id}?item=${nudge.item_id}`);
    },
    [markSeen, navigate],
  );

  // the rest of the queue comes back once that item's drawer is closed
  const itemOpen = new URLSearchParams(location.search).has('item');
  useEffect(() => {
    if (snoozed && !itemOpen) {
      const timer = setTimeout(() => setSnoozed(false), 250);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [snoozed, itemOpen]);

  // ------------------------------------------------------------ admins: the latest nudge per item
  const track = useCallback(
    async (itemIds, { force = false } = {}) => {
      if (!isAdmin) return;
      const fresh = force ? itemIds : itemIds.filter((id) => !tracked.current.has(id));
      if (!fresh.length) return;
      fresh.forEach((id) => tracked.current.add(id));
      const r = await api.listNudgesFor(fresh);
      if (r.error) {
        fresh.forEach((id) => tracked.current.delete(id));
        return;
      }
      setLatest((prev) => latestNudges(r.data, prev));
    },
    [api, isAdmin],
  );

  /** → null when sent, else the message to show (the database's own words). */
  const send = useCallback(
    async (item, note) => {
      const r = await api.sendNudge(item.id, note);
      if (r.error) {
        track([item.id], { force: true }); // e.g. someone else nudged a minute ago: show "Nudge again at …"
        return friendlyError(r.error, { refused: 'Only admins can send a nudge.' });
      }
      const row = Array.isArray(r.data) ? r.data[0] : r.data;
      if (row?.id) {
        tracked.current.add(item.id);
        setLatest((prev) => latestNudges([row], prev));
      }
      const name = row?.recipient_name ?? app.peopleById[item.pic_id]?.display_name ?? 'the PIC';
      toast(`Nudge sent to ${name}.`);
      return null;
    },
    [api, app.peopleById, toast, track],
  );

  const value = useMemo(
    () => ({ isAdmin, latest, track, send, openDialog: setDialogFor, unseenCount: unseen.length }),
    [isAdmin, latest, track, send, unseen.length],
  );

  return (
    <NudgeContext.Provider value={value}>
      {children}
      {dialogFor && (
        <NudgeDialog
          key={dialogFor.id}
          item={dialogFor}
          picName={app.peopleById[dialogFor.pic_id]?.display_name ?? 'the PIC'}
          onSend={(note) => send(dialogFor, note)}
          onClose={() => setDialogFor(null)}
        />
      )}
      {unseen.length > 0 && !snoozed && <NudgePopup nudges={unseen} onSeen={markSeen} onOpen={openNudge} />}
    </NudgeContext.Provider>
  );
}

/** null outside the signed-in shell (e.g. bare screens). */
export function useNudges() {
  return useContext(NudgeContext);
}
