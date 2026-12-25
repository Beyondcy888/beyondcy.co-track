// What the three ways of editing by hand share (update v10, file 01 §4.3): the bar with Back, and saving.
import { useCallback, useEffect, useRef, useState } from 'react';
import { useApi } from '../data/ApiContext.js';
import { friendlyError } from '../lib/errors.js';
import { monthLabel } from '../lib/time.js';
import { SkeletonBlock, SkeletonRegion } from '../components/skeleton/Skeleton.jsx';
import { Spinner } from '../ui/bits.jsx';
import { IconChevronLeft } from '../ui/icons.jsx';
import { BrandMark, Failed } from './bits.jsx';
import { useUnsaved } from './hooks.js';
import { placeName } from './sections.js';

/**
 * Saving by hand is an upload too: it appears in History as "Typed by hand" and can be undone.
 *   save(rows) → null when it is saved, or { errors, message } to show
 */
export function useSaveByHand({ account, section, platform, onSaved }) {
  const api = useApi();
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);
  const save = useCallback(
    async (rows) => {
      if (busy.current) return { errors: [], message: null };
      busy.current = true;
      setSaving(true);
      const r = await api.boPublish({ brandId: account.id, section, platform, rows, publish: true, source: 'manual' });
      busy.current = false;
      setSaving(false);
      if (r.error) return { errors: [], message: friendlyError(r.error) };
      if (!r.data.ok) return { errors: r.data.errors ?? [], message: r.data.message ?? null };
      onSaved(r.data);
      return null;
    },
    [api, account, section, platform, onSaved],
  );
  return { save, saving };
}

/**
 * A full-width panel in the place of the cards. Esc or Back closes it; the page asks first when something isn't
 * saved. `bar`: what stands left of Save in the bar at the bottom.
 */
export function EditorPanel({ account, section, platform, month, state, dirty, saving, canSave = true, saveLabel = 'Save', message, bar, onSave, onBack, children }) {
  useUnsaved(dirty);
  const back = useRef(onBack);
  back.current = onBack;
  useEffect(() => {
    const onKey = (e) => {
      // a cell, a menu or a dialog that uses Esc itself has already said so
      if (e.key !== 'Escape' || e.defaultPrevented || document.querySelector('dialog[open], .popover')) return;
      e.preventDefault();
      back.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const heading = useRef(null);
  useEffect(() => heading.current?.focus({ preventScroll: true }), []);

  return (
    <section className="bo-editor" aria-labelledby="bo-editor-title">
      <div className="bo-editor-head">
        <button type="button" className="btn btn-secondary btn-sm" onClick={onBack} disabled={saving}>
          <IconChevronLeft width={16} height={16} /> Back
        </button>
        <BrandMark id={account.id} name={account.name} box={[34, 20]} />
        <h2 id="bo-editor-title" ref={heading} tabIndex={-1}>
          {placeName(section, platform)}
        </h2>
        <span className="dim">
          {account.name} · {monthLabel(month)}
        </span>
      </div>
      {state.error && state.data == null ? (
        <Failed message={state.error} onRetry={state.reload} />
      ) : state.data == null ? (
        <SkeletonRegion label="Loading the numbers">
          <SkeletonBlock height={320} radius={14} />
        </SkeletonRegion>
      ) : (
        <>
          {children}
          <div className="bo-savebar">
            {message && (
              <p className="bo-savebar-error" role="alert">
                {message}
              </p>
            )}
            <div className="bo-savebar-row">
              {bar}
              <button type="button" className="btn btn-primary bo-push" onClick={onSave} disabled={saving || !dirty || !canSave}>
                {saving && <Spinner label="" />}
                {saving ? 'Saving…' : saveLabel}
              </button>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
