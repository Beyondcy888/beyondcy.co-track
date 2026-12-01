import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { useTracker } from '../data/TrackerProvider.jsx';
import { friendlyError } from '../lib/errors.js';
import { fieldLabel, TYPE_LABELS, TYPE_ORDER } from '../lib/fields.js';
import { DateInput } from '../ui/DateInput.jsx';
import { Person } from '../people/Avatar.jsx';
import { PersonSelect } from '../people/PersonSelect.jsx';
import { NeedsPicBadge, TypeIcon } from '../ui/bits.jsx';
import { useToast } from '../ui/Toast.jsx';

const norm = (v) => (v == null ? '' : String(v)).trim();

/** Label above, control, then a hint or the database's error right next to the field. */
export function Field({ id, label, hint, error, children, action }) {
  return (
    <div className="field">
      <div className="field-top">
        <label className="field-label" htmlFor={id}>
          {label}
        </label>
        {action}
      </div>
      {children}
      {error ? (
        <p className="field-error" id={`${id}-error`} role="alert">
          {error}
        </p>
      ) : (
        hint && (
          <p className="field-hint" id={`${id}-hint`}>
            {hint}
          </p>
        )
      )}
    </div>
  );
}

function useAutosize(ref, value) {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || el.tagName !== 'TEXTAREA') return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight + 2, 360)}px`;
  }, [ref, value]);
}

/**
 * A text field that saves on blur, never on every keystroke (each save writes a
 * history entry). If a teammate changes this field while you're typing in it,
 * you get "Arum just changed Caption. Load their version?" instead of losing your text.
 */
export function TextDraftField({
  item,
  field,
  label,
  multiline = false,
  placeholder,
  hint,
  disabled = false,
  autoFocus = false,
  onSaved,
  children,
  inputMode,
  type = 'text',
  onPaste,
}) {
  const { updateItem, me } = useTracker();
  const toast = useToast();
  const id = useId();
  const server = item[field] ?? '';
  const [draft, setDraft] = useState(server);
  const [conflict, setConflict] = useState(null);
  const [error, setError] = useState(null);
  const ref = useRef(null);
  const draftRef = useRef(draft);
  const focusedRef = useRef(false);
  const prevServer = useRef(server);
  const conflictRef = useRef(null);
  const saving = useRef(false);
  draftRef.current = draft;
  conflictRef.current = conflict;

  useAutosize(ref, draft);

  // the server value changed (our save, or a teammate's edit arriving live)
  useEffect(() => {
    if (prevServer.current === server) return;
    const before = prevServer.current;
    prevServer.current = server;
    const typing = focusedRef.current && norm(draftRef.current) !== norm(before);
    if (typing && norm(draftRef.current) !== norm(server)) {
      if (item.updated_by && item.updated_by !== me) {
        setConflict({ value: server, by: item.updated_by_name || 'Someone' });
      }
      return; // never overwrite what the person is typing
    }
    setDraft(server);
    setConflict(null);
  }, [server, item.updated_by, item.updated_by_name, me]);

  const commit = useCallback(async () => {
    const value = draftRef.current;
    if (norm(value) === norm(prevServer.current)) {
      setError(null);
      return;
    }
    if (saving.current) return;
    saving.current = true;
    const result = await updateItem(item.id, { [field]: norm(value) === '' ? null : value });
    saving.current = false;
    if (result.error) {
      setError(friendlyError(result.error));
    } else {
      setError(null);
      setConflict(null);
      onSaved?.();
    }
  }, [updateItem, item.id, field, onSaved]);

  // Closing the drawer (Esc) or switching tabs unmounts without a blur: save anyway,
  // unless a teammate's change is still waiting for an answer (then say so, overwrite nothing).
  // Only on a real unmount, so refs hold the latest values.
  const commitRef = useRef(commit);
  commitRef.current = commit;
  const toastRef = useRef(toast);
  toastRef.current = toast;
  useEffect(
    () => () => {
      if (norm(draftRef.current) === norm(prevServer.current)) return;
      if (conflictRef.current) {
        toastRef.current(`Your ${fieldLabel(field)} edit wasn't saved: ${conflictRef.current.by} changed it first.`, {
          duration: 6000,
        });
        return;
      }
      commitRef.current();
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const restore = () => {
    setDraft(prevServer.current);
    setError(null);
  };

  const loadTheirs = () => {
    draftRef.current = conflict.value;
    setDraft(conflict.value);
    setConflict(null);
  };

  const keepMine = () => {
    conflictRef.current = null;
    setConflict(null);
    commit(); // the person chose their version: save it now
  };

  // the banner's buttons must not blur the field (blur would save before the choice is made)
  const keepFocus = (e) => e.preventDefault();

  const common = {
    id,
    ref,
    value: draft,
    disabled,
    placeholder,
    'data-autofocus': autoFocus || undefined, // the drawer focuses this after opening
    inputMode,
    'aria-invalid': error ? 'true' : undefined,
    'aria-describedby': error ? `${id}-error` : hint ? `${id}-hint` : undefined,
    onChange: (e) => setDraft(e.target.value),
    onPaste,
    onFocus: () => {
      focusedRef.current = true;
    },
    onBlur: () => {
      focusedRef.current = false;
      if (!conflictRef.current) commit(); // with a pending conflict, wait for the person's choice
    },
  };

  return (
    <Field
      id={id}
      label={label}
      hint={hint}
      error={error}
      action={
        error ? (
          <button type="button" className="link-btn field-restore" onClick={restore}>
            Restore saved
          </button>
        ) : null
      }
    >
      {conflict && (
        <div className="conflict" role="alert">
          <p>
            {conflict.by} just changed {fieldLabel(field)}. Load their version?
          </p>
          <div className="conflict-actions">
            <button type="button" className="btn btn-secondary btn-sm" onMouseDown={keepFocus} onClick={loadTheirs}>
              Load their version
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onMouseDown={keepFocus} onClick={keepMine}>
              Keep mine
            </button>
          </div>
        </div>
      )}
      {multiline ? (
        <textarea className="textarea" rows={2} {...common} />
      ) : (
        <input
          className="input"
          type={type}
          {...common}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              e.currentTarget.blur();
            }
          }}
        />
      )}
      {children}
    </Field>
  );
}

/** Dropdowns save immediately. */
export function SelectField({ item, field, label, options, placeholder, onSaved }) {
  const t = useTracker();
  const id = useId();
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const value = item[field] ?? '';

  async function change(e) {
    const next = e.target.value || null;
    setBusy(true);
    const result = await t.updateItem(item.id, { [field]: next });
    setBusy(false);
    if (result.error) setError(friendlyError(result.error));
    else {
      setError(null);
      onSaved?.();
    }
  }

  return (
    <Field id={id} label={label} error={error}>
      <select
        id={id}
        className="select"
        value={value}
        onChange={change}
        disabled={busy}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
      >
        {placeholder != null && <option value="">{placeholder}</option>}
        {options.map(([v, text]) => (
          <option key={v} value={v}>
            {text}
          </option>
        ))}
      </select>
    </Field>
  );
}

/** Type as two radio pills (▶ Reels / ▦ Feed, icon + colour); saves immediately. */
export function TypeField({ item, onSaved }) {
  const t = useTracker();
  const id = useId();
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  async function pick(type) {
    if (type === item.type || busy) return;
    setBusy(true);
    const result = await t.updateItem(item.id, { type });
    setBusy(false);
    if (result.error) setError(friendlyError(result.error));
    else {
      setError(null);
      onSaved?.();
    }
  }

  return (
    <div className="field">
      <p className="field-label" id={`${id}-label`}>
        Type
      </p>
      <div className="type-choice" role="radiogroup" aria-labelledby={`${id}-label`} aria-describedby={error ? `${id}-error` : undefined}>
        {TYPE_ORDER.map((type) => (
          <label key={type} className={`type-option type-option--${type}${item.type === type ? ' is-on' : ''}`}>
            <input
              type="radio"
              name={`${id}-type`}
              value={type}
              checked={item.type === type}
              disabled={busy}
              onChange={() => pick(type)}
            />
            <TypeIcon type={type} size={13} />
            {TYPE_LABELS[type]}
          </label>
        ))}
      </div>
      {!item.type && !error && <p className="field-hint">Choose Reels or Feed.</p>}
      {error && (
        <p className="field-error" id={`${id}-error`} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

/**
 * The PIC decides whose target an item counts toward (09 §6).
 * Admin: a dropdown of the tracker's active members. Staff: read-only.
 */
export function PicField({ item, onSaved }) {
  const t = useTracker();
  const id = useId();
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const current = item.pic_id ? t.peopleById[item.pic_id] : null;
  const currentName = item.pic_id === t.me ? `${current?.display_name ?? 'You'} (you)` : current?.display_name ?? 'Former member';

  if (!t.isAdmin) {
    return (
      <div className="field">
        <p className="field-label">PIC</p>
        <p className="field-static">
          {item.pic_id ? <Person id={item.pic_id} name={currentName} size={28} suffix={item.pic_id === t.me ? ' (you)' : null} /> : <NeedsPicBadge />}
        </p>
        <p className="field-hint">The PIC is who this content counts for. Only Admin Beyondcy changes it.</p>
      </div>
    );
  }

  // v7 §4: the active staff who handle the item's brand (the database refuses anyone else)
  const members = t.staffOf(item.brand_id);
  const formerPic = item.pic_id && !members.some((m) => m.id === item.pic_id);
  const brandName = t.brandsById[item.brand_id]?.name ?? 'this brand';

  async function change(next) {
    if (!next) return;
    setBusy(true);
    const result = await t.updateItem(item.id, { pic_id: next });
    setBusy(false);
    if (result.error) setError(friendlyError(result.error));
    else {
      setError(null);
      onSaved?.();
    }
  }

  return (
    <Field
      id={id}
      label="PIC"
      error={error}
      hint={
        members.length === 0
          ? `Nobody handles ${brandName} yet. Give someone this brand in People.`
          : item.pic_id
            ? 'Whose target this content counts toward.'
            : 'Needs a PIC: it counts toward no one until you choose.'
      }
    >
      <PersonSelect
        id={id}
        label="PIC"
        variant="field"
        className={item.pic_id ? '' : 'needs-pic'}
        value={item.pic_id ?? ''}
        onChange={change}
        disabled={busy}
        invalid={Boolean(error) || !item.pic_id}
        describedBy={error ? `${id}-error` : `${id}-hint`}
        width={300}
        options={[
          ...(item.pic_id ? [] : [{ value: '', label: 'Choose a PIC', disabled: true }]),
          ...(formerPic ? [{ value: item.pic_id, label: currentName, personId: item.pic_id, hint: `(doesn't handle ${brandName})`, disabled: true }] : []),
          ...members.map((p) => ({ value: p.id, label: p.display_name, personId: p.id })),
        ]}
      />
    </Field>
  );
}

/**
 * The brand, within the item's tracker (v7 §4): the PIC must handle the brand.
 *   - the PIC handles the new brand (or there is no PIC yet): it just saves
 *   - Admin, and the PIC doesn't: choose the new PIC in the same step (pre-selected when only
 *     one person handles that brand), then "Move"; brand and PIC are saved together
 *   - staff can't pick a brand the PIC doesn't handle (the option says why)
 * `options` are the brands this viewer may choose from.
 */
export function BrandField({ item, options, onSaved }) {
  const t = useTracker();
  const id = useId();
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState(null); // { brandId, pic }: Admin choosing the PIC for a new brand
  const picHandles = (brandId) => !item.pic_id || t.staffOf(brandId).some((p) => p.id === item.pic_id);
  const picName = item.pic_id ? t.peopleById[item.pic_id]?.display_name ?? 'The PIC' : null;
  const nameOf = (brandId) => t.brandsById[brandId]?.name ?? brandId;

  async function save(patch) {
    setBusy(true);
    const result = await t.updateItem(item.id, patch);
    setBusy(false);
    if (result.error) {
      setError(friendlyError(result.error));
      return;
    }
    setError(null);
    setPending(null);
    onSaved?.();
  }

  function change(e) {
    const next = e.target.value;
    setError(null);
    if (next === item.brand_id) {
      setPending(null);
      return;
    }
    if (picHandles(next)) {
      setPending(null);
      save({ brand_id: next });
      return;
    }
    const staff = t.staffOf(next);
    if (!staff.length) {
      setPending(null);
      setError(`Nobody handles ${nameOf(next)} yet. Give someone this brand in People first.`);
      return;
    }
    setPending({ brandId: next, pic: staff.length === 1 ? staff[0].id : '' });
  }

  const staff = pending ? t.staffOf(pending.brandId) : [];

  return (
    <Field id={id} label="Brand" error={error}>
      <select
        id={id}
        className="select"
        value={pending?.brandId ?? item.brand_id}
        onChange={change}
        disabled={busy}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
      >
        {options.map((b) => {
          const blocked = !t.isAdmin && !picHandles(b.id);
          return (
            <option key={b.id} value={b.id} disabled={blocked}>
              {b.name}
              {blocked ? ` (${picName} doesn't handle it)` : ''}
            </option>
          );
        })}
      </select>
      {pending && (
        <div className="brand-move" role="group" aria-label={`PIC for ${nameOf(pending.brandId)}`}>
          <p className="field-hint">
            {picName} doesn't handle {nameOf(pending.brandId)}. Choose its PIC:
          </p>
          <PersonSelect
            label={`PIC for ${nameOf(pending.brandId)}`}
            variant="field"
            value={pending.pic}
            onChange={(pic) => setPending((p) => ({ ...p, pic }))}
            width={300}
            options={[
              ...(pending.pic ? [] : [{ value: '', label: 'Choose a PIC', disabled: true }]),
              ...staff.map((p) => ({ value: p.id, label: p.display_name, personId: p.id })),
            ]}
          />
          <div className="brand-move-actions">
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setPending(null)} disabled={busy}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={busy || !pending.pic}
              onClick={() => save({ brand_id: pending.brandId, pic_id: pending.pic })}
            >
              Move to {nameOf(pending.brandId)}
            </button>
          </div>
        </div>
      )}
    </Field>
  );
}

/** Dates save as soon as a full date is picked or typed. */
export function DateField({ item, label, onSaved }) {
  const t = useTracker();
  const id = useId();
  const [error, setError] = useState(null);

  async function save(value) {
    const result = await t.updateItem(item.id, { publish_date: value });
    if (result.error) setError(friendlyError(result.error));
    else {
      setError(null);
      onSaved?.();
    }
    return result;
  }

  return (
    <Field id={id} label={label} error={error} hint={item.publish_date ? null : 'Leave empty while drafting: the item waits in the No date list.'}>
      <DateInput
        id={id}
        value={item.publish_date}
        onCommit={save}
        invalid={Boolean(error)}
        describedBy={error ? `${id}-error` : `${id}-hint`}
      />
    </Field>
  );
}

/** Homy8's content pillars: toggle chips, saved immediately. */
export function PillarChips({ item, options, onSaved }) {
  const t = useTracker();
  const id = useId();
  const [selected, setSelected] = useState(item.content_pillars ?? []);
  const [error, setError] = useState(null);

  useEffect(() => setSelected(item.content_pillars ?? []), [item.content_pillars]);

  async function toggle(name) {
    const before = selected;
    const next = before.includes(name) ? before.filter((n) => n !== name) : [...before, name];
    setSelected(next);
    const result = await t.updateItem(item.id, { content_pillars: next });
    if (result.error) {
      setSelected(before);
      setError(friendlyError(result.error));
    } else {
      setError(null);
      onSaved?.();
    }
  }

  return (
    <div className="field">
      <p className="field-label" id={id}>
        Content pillar
      </p>
      <div className="chips" role="group" aria-labelledby={id}>
        {options.map((name) => {
          const on = selected.includes(name);
          return (
            <button
              key={name}
              type="button"
              className={`chip-toggle${on ? ' is-on' : ''}`}
              aria-pressed={on}
              onClick={() => toggle(name)}
            >
              {name}
            </button>
          );
        })}
      </div>
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
