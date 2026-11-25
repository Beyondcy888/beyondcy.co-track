// "Nudge Dika about …?" (update v6, file 01): a small centred dialog with an OPTIONAL note.
// The PIC gets a popup in the tracker and an instant push notification.
import { useId, useState } from 'react';
import { NUDGE_NOTE_MAX } from '../lib/control.js';
import { IconBell, IconX } from '../ui/icons.jsx';
import { Modal } from '../ui/Modal.jsx';

/** `onSend(note | null)` resolves to null (sent) or the message to show. */
export function NudgeDialog({ item, picName, onSend, onClose }) {
  const id = useId();
  const [note, setNote] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const title = item.content || 'Untitled';

  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    const problem = await onSend(note.trim() || null);
    setBusy(false);
    if (problem) setError(problem);
    else onClose();
  }

  return (
    <Modal onClose={onClose} labelledBy={`${id}-title`} className="nd-dialog" dismissable={!busy}>
      <form onSubmit={submit} noValidate>
        <header className="modal-head">
          <h2 id={`${id}-title`} className="modal-title nd-title">
            Nudge <strong>{picName}</strong> about <span className="nd-item">“{title}”</span>?
          </h2>
          <button type="button" className="icon-btn modal-close" onClick={onClose} disabled={busy}>
            <IconX width={18} height={18} />
            <span className="sr-only">Cancel</span>
          </button>
        </header>
        <div className="nd-body">
          <p className="nd-sub">{picName} sees a popup in the tracker and gets a notification right away.</p>
          <label className="field-label" htmlFor={`${id}-note`}>
            Note <span className="dim">(optional)</span>
          </label>
          <textarea
            id={`${id}-note`}
            className="textarea nd-note"
            rows={3}
            maxLength={NUDGE_NOTE_MAX}
            aria-invalid={error ? 'true' : undefined}
            aria-describedby={`${id}-count${error ? ` ${id}-error` : ''}`}
            data-autofocus
            value={note}
            placeholder="e.g. Please post this today!"
            onChange={(e) => {
              setNote(e.target.value);
              if (error) setError(null);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) submit(e);
            }}
          />
          <p className="nd-count mono" id={`${id}-count`}>
            {note.length}/{NUDGE_NOTE_MAX}
          </p>
          {error && (
            <p className="field-error" id={`${id}-error`} role="alert">
              {error}
            </p>
          )}
        </div>
        <footer className="modal-actions">
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            <IconBell width={15} height={15} />
            {busy ? 'Sending…' : 'Send'}
          </button>
        </footer>
      </form>
    </Modal>
  );
}
