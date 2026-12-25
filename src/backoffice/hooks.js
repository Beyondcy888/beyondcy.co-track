// Small hooks and helpers of the Backoffice page (update v10).
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useApi } from '../data/ApiContext.js';
import { friendlyError } from '../lib/errors.js';
import { useConfirm } from '../ui/Confirm.jsx';
import { useToast } from '../ui/Toast.jsx';
import { undoSentence } from './lib/boText.js';
import { placeName } from './sections.js';

/**
 * Asks the database and keeps the answer: { data, error, loading, reload }. `key` says what is asked (null =
 * nothing yet); a late answer to an older question is ignored. While a new answer is on its way, the old one
 * stays on screen only if both are about the same thing (`scope`): the same account and month, say.
 */
export function useAsk(key, ask, { scope = key } = {}) {
  const [state, setState] = useState({ key: null, scope: null, data: null, error: null });
  const ticket = useRef(0);
  const asking = useRef(ask);
  asking.current = ask;

  const reload = useCallback(async () => {
    if (key == null) return;
    const mine = ++ticket.current;
    const r = await asking.current();
    if (mine !== ticket.current) return;
    setState((s) => ({ key, scope, data: r.error ? (s.scope === scope ? s.data : null) : r.data, error: r.error ? friendlyError(r.error) : null }));
  }, [key, scope]);

  useEffect(() => {
    reload();
    return () => {
      ticket.current += 1;
    };
  }, [reload]);

  const answered = key != null && state.key === key;
  return { data: key != null && state.scope === scope ? state.data : null, error: answered ? state.error : null, loading: key != null && !answered, reload };
}

// ------------------------------------------------------------------ files dragged over the page
const hasFiles = (e) => Array.from(e.dataTransfer?.types ?? []).includes('Files');
export const inDropZone = (el) => Boolean(el?.closest?.('[data-dropzone]'));

/** True while a file is dragged over the window. A file dropped outside a drop zone never opens in the browser. */
export function useFileDrag(onMiss) {
  const [dragging, setDragging] = useState(false);
  const miss = useRef(onMiss);
  miss.current = onMiss;
  useEffect(() => {
    let timer = null;
    const end = () => {
      clearTimeout(timer);
      setDragging(false);
    };
    const onOver = (e) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      setDragging(true);
      clearTimeout(timer);
      timer = setTimeout(end, 800); // dragged out of the window, or cancelled with Esc
    };
    const onDrop = (e) => {
      if (!hasFiles(e)) return;
      end();
      if (inDropZone(e.target)) return; // the zone takes it from here
      e.preventDefault();
      miss.current?.();
    };
    const onLeave = (e) => {
      if (!e.relatedTarget) end();
    };
    window.addEventListener('dragover', onOver, true);
    window.addEventListener('drop', onDrop, true);
    window.addEventListener('dragleave', onLeave, true);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('dragover', onOver, true);
      window.removeEventListener('drop', onDrop, true);
      window.removeEventListener('dragleave', onLeave, true);
    };
  }, []);
  return dragging;
}

// ------------------------------------------------------------------ typed but not saved
const LEAVE = { title: 'Leave without saving?', body: 'What you typed here is not saved yet.', confirmLabel: 'Leave without saving', tone: 'danger' };
const UnsavedContext = createContext(null);
export const UnsavedProvider = UnsavedContext.Provider;

/** For the page: `unsaved` goes into UnsavedProvider; `mayLeave()` asks first when something isn't saved. */
export function useLeaveGuard() {
  const confirm = useConfirm();
  const unsaved = useRef(false);
  const mayLeave = useCallback(async () => {
    if (!unsaved.current) return true;
    const ok = await confirm(LEAVE);
    if (ok) unsaved.current = false;
    return ok;
  }, [confirm]);
  return { unsaved, mayLeave };
}

/** For an editor: while `dirty`, links to other pages, closing the tab and the page's own controls ask first. */
export function useUnsaved(dirty) {
  const unsaved = useContext(UnsavedContext);
  const confirm = useConfirm();
  useEffect(() => {
    if (!unsaved) return undefined;
    unsaved.current = dirty;
    if (!dirty) return undefined;
    const onClick = async (e) => {
      const link = e.target.closest?.('a[href]');
      if (!link || link.target === '_blank' || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || !unsaved.current) return;
      e.preventDefault();
      e.stopPropagation();
      if (await confirm(LEAVE)) {
        unsaved.current = false;
        link.click();
      }
    };
    const onUnload = (e) => e.preventDefault();
    document.addEventListener('click', onClick, true);
    window.addEventListener('beforeunload', onUnload);
    return () => {
      unsaved.current = false;
      document.removeEventListener('click', onClick, true);
      window.removeEventListener('beforeunload', onUnload);
    };
  }, [dirty, unsaved, confirm]);
}

// ------------------------------------------------------------------ undo
/**
 * takeBack(upload, { ask }): asks first (unless ask is false), then takes back an upload.
 * upload: { id, section, platform, new, changed, removed }
 */
export function useTakeBack(onDone) {
  const api = useApi();
  const confirm = useConfirm();
  const toast = useToast();
  const [busy, setBusy] = useState(null); // the upload being taken back
  const done = useRef(onDone);
  done.current = onDone;
  const takeBack = useCallback(
    async (upload, { ask = true } = {}) => {
      if (ask && !(await confirm({ title: 'Take back this upload?', body: undoSentence(upload), confirmLabel: 'Take it back', tone: 'danger' }))) return false;
      setBusy(upload.id);
      const r = await api.boUndo(upload.id);
      setBusy(null);
      if (r.error) toast(friendlyError(r.error), { tone: 'danger', duration: 6000 });
      else toast(`Taken back. ${placeName(upload.section, upload.platform)} is as it was before.`);
      done.current?.();
      return !r.error;
    },
    [api, confirm, toast],
  );
  return { takeBack, busy };
}

/** The same upload from boHistory() and from boStatus().last, in one shape. */
export const uploadOf = (u) => ({ id: u.id, section: u.section, platform: u.platform, new: u.n_new ?? u.new ?? 0, changed: u.n_changed ?? u.changed ?? 0, removed: u.n_removed ?? u.removed ?? 0 });

/** Saves a text as a file. No BOM: Excel ignores the "sep=," line when there is one. */
export function download(name, text) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
