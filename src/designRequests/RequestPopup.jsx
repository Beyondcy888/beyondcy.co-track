// The popup of one design request (update v8, file 03 §5): centred, a full-screen sheet on
// phones. Shows the whole request, the status (with a reason for Rejected), the linked project,
// internal notes and Delete. Everything the requester typed is plain text (React text,
// white-space: pre-wrap for the detail); only the entries of reference_links are links.
import { useId, useState } from 'react';
import { useToday } from '../data/useNow.js';
import { ProjectDialog } from '../projects/ProjectDialog.jsx';
import { useProjects } from '../projects/ProjectsProvider.jsx';
import { useConfirm } from '../ui/Confirm.jsx';
import { IconExternal, IconTrash, IconX } from '../ui/icons.jsx';
import { Modal } from '../ui/Modal.jsx';
import { useToast } from '../ui/Toast.jsx';
import { drError, useDesignRequests } from './DesignRequestsProvider.jsx';
import { DR_STATUS_LABELS, DR_STATUSES, deadlineText, hasHeight, linkParts, NOTES_COUNTER_FROM, NOTES_MAX, projectPrefill, REASON_MAX, REASON_MIN, sizeText, stampWIB, typeLabel } from './drText.js';
import { Requester, StatusMark, UrgencyPill } from './RequestCard.jsx';

function Block({ title, children, className = '' }) {
  return (
    <section className={`drp-block ${className}`}>
      <h3 className="drp-label">{title}</h3>
      {children}
    </section>
  );
}

/** A reference link: site name + the rest of the address in grey. Never loaded or previewed. */
function ReferenceLink({ value }) {
  const parts = linkParts(value);
  if (!parts) return <span className="drp-link is-plain">{String(value)}</span>;
  return (
    <a className="drp-link" href={parts.href} target="_blank" rel="noopener noreferrer nofollow">
      <span className="drp-link-host">{parts.host}</span>
      <span className="drp-link-rest">{parts.rest}</span>
      <IconExternal width={13} height={13} />
    </a>
  );
}

export function RequestPopup({ request: r, onClose }) {
  const dr = useDesignRequests();
  const ps = useProjects();
  const toast = useToast();
  const confirm = useConfirm();
  const today = useToday();
  const id = useId();
  const [busy, setBusy] = useState(null); // 'status' | 'notes' | 'delete'
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState(null);
  const [notes, setNotes] = useState(r.admin_notes ?? '');
  const [notesBase, setNotesBase] = useState(r.admin_notes ?? '');
  const [notesError, setNotesError] = useState(null);
  const [making, setMaking] = useState(false);

  // a teammate saved other notes while this popup was open and nothing was typed here: follow them
  if ((r.admin_notes ?? '') !== notesBase && notes === notesBase) {
    setNotesBase(r.admin_notes ?? '');
    setNotes(r.admin_notes ?? '');
  }
  const notesDirty = notes !== notesBase;
  const typing = notesDirty || (rejecting && reason.trim() !== '');

  const close = async () => {
    if (busy) return;
    if (typing && !(await confirm({ title: 'Discard what you typed?', body: 'Your unsaved notes or rejection reason will be lost.', confirmLabel: 'Discard', tone: 'danger' }))) return;
    onClose();
  };

  const changeStatus = async (next) => {
    if (busy) return;
    if (next === 'rejected') {
      setRejecting(true);
      setReason(r.status === 'rejected' ? r.rejected_reason ?? '' : '');
      setReasonError(null);
      return;
    }
    setRejecting(false);
    if (next === r.status) return;
    setBusy('status');
    const res = await dr.setRequestStatus(r.id, next);
    setBusy(null);
    if (res.error) toast(drError(res.error), { tone: 'danger' });
  };

  const reject = async (e) => {
    e.preventDefault();
    const why = reason.replace(/\s+/g, ' ').trim();
    if (why.length < REASON_MIN) return setReasonError('Write a short reason for rejecting this request.');
    if (why.length > REASON_MAX) return setReasonError('Keep the reason under 300 characters.');
    setBusy('status');
    const res = await dr.setRequestStatus(r.id, 'rejected', why);
    setBusy(null);
    if (res.error) return setReasonError(drError(res.error));
    setRejecting(false);
    setReason('');
    toast(`${r.code} rejected`);
  };

  const saveNotes = async (e) => {
    e.preventDefault();
    if (notes.length > NOTES_MAX) return setNotesError('Keep the notes under 2000 characters.');
    setBusy('notes');
    setNotesError(null);
    const res = await dr.setNotes(r.id, notes);
    setBusy(null);
    if (res.error) return setNotesError(drError(res.error));
    const saved = res.data?.admin_notes ?? '';
    setNotesBase(saved);
    setNotes(saved);
    toast('Notes saved');
  };

  const remove = async () => {
    if (busy) return;
    const yes = await confirm({ title: `Delete ${r.code}?`, body: 'A copy stays in the Activity Logs.', confirmLabel: 'Delete request', tone: 'danger' });
    if (!yes) return;
    setBusy('delete');
    const res = await dr.remove(r.id);
    setBusy(null);
    if (res.error) return toast(drError(res.error), { tone: 'danger' });
    onClose();
    toast(`${r.code} deleted`);
  };

  const project = r.project_id ? ps.byId.get(r.project_id) : null;
  const canMakeProject = !r.project_id && (r.status === 'new' || r.status === 'in_progress');
  const links = Array.isArray(r.reference_links) ? r.reference_links : [];
  const reasonLeft = REASON_MAX - reason.length;

  return (
    <>
      <Modal onClose={close} labelledBy={`${id}-title`} className="drp" sheet dismissable={!busy}>
        <header className="modal-head drp-head">
          <div className="drp-head-main">
            <div className="drp-head-row">
              <h2 id={`${id}-title`} className="modal-title mono">
                {r.code}
              </h2>
              <UrgencyPill request={r} today={today} />
            </div>
            <p className="drp-sent">Sent {stampWIB(r.created_at)}</p>
          </div>
          <button type="button" className="icon-btn modal-close" onClick={close} disabled={Boolean(busy)}>
            <IconX width={18} height={18} />
            <span className="sr-only">Close</span>
          </button>
        </header>

        <div className="drp-body">
          <Block title="From">
            <div className="drp-from">
              <Requester name={r.requester_name} size={32} />
              <span className="drp-division">{r.division}</span>
            </div>
            <p className="drp-quiet">Typed by the requester. Not a verified account.</p>
          </Block>

          <Block title="Request">
            <p className="drp-type">{typeLabel(r)}</p>
            <p className="drp-title">{r.title}</p>
            <p className="drp-detail">{r.detail}</p>
          </Block>

          <div className="drp-pair">
            <Block title="Size">
              <p className="drp-value">{sizeText(r)}</p>
              {!hasHeight(r) && <p className="drp-quiet">No height (flat design)</p>}
            </Block>
            <Block title="Deadline">
              <p className="drp-value">{deadlineText(r, today)}</p>
            </Block>
          </div>

          <Block title="References">
            {links.length ? (
              <>
                <p className="drp-quiet">Links were typed by the requester. Check the address before opening.</p>
                <ul className="drp-links">
                  {links.map((link, i) => (
                    <li key={`${i}-${link}`}>
                      <ReferenceLink value={link} />
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p className="drp-quiet">No reference links</p>
            )}
          </Block>

          <Block title="Status">
            <div className="drp-status" role="radiogroup" aria-label="Status">
              {DR_STATUSES.map((s) => {
                const on = rejecting ? s === 'rejected' : r.status === s;
                return (
                  <button
                    key={s}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    className={`drp-status-opt drp-status-opt--${s}${on ? ' is-on' : ''}`}
                    disabled={busy === 'status'}
                    onClick={() => changeStatus(s)}
                  >
                    <StatusMark status={s} size={15} />
                    {DR_STATUS_LABELS[s]}
                  </button>
                );
              })}
            </div>
            {rejecting ? (
              <form className="drp-reject" onSubmit={reject} noValidate>
                <label htmlFor={`${id}-reason`} className="drp-sub">
                  Reason (the team sees this)
                </label>
                <textarea
                  id={`${id}-reason`}
                  className="textarea"
                  rows={3}
                  maxLength={REASON_MAX}
                  value={reason}
                  autoFocus
                  aria-invalid={reasonError ? 'true' : undefined}
                  aria-describedby={`${id}-reason-help`}
                  onChange={(e) => {
                    setReason(e.target.value);
                    setReasonError(null);
                  }}
                />
                <div className="drp-row">
                  <span id={`${id}-reason-help`} className={`drp-count mono${reasonLeft < 40 ? ' is-near' : ''}`}>
                    {reason.length} / {REASON_MAX}
                  </span>
                  <span className="drp-row-actions">
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => setRejecting(false)} disabled={busy === 'status'}>
                      Cancel
                    </button>
                    <button type="submit" className="btn btn-danger-solid btn-sm" disabled={busy === 'status'}>
                      {busy === 'status' ? 'Saving…' : 'Reject request'}
                    </button>
                  </span>
                </div>
                {reasonError && (
                  <p className="field-error" role="alert">
                    {reasonError}
                  </p>
                )}
              </form>
            ) : (
              r.status === 'rejected' &&
              r.rejected_reason && (
                <p className="drp-reason">
                  <span className="drp-sub">Reason</span>
                  {r.rejected_reason}
                </p>
              )
            )}
            {r.status_changed_by_name && (
              <p className="drp-quiet">
                Changed by {r.status_changed_by_name}
                {r.status_changed_at ? `, ${stampWIB(r.status_changed_at)}` : ''}
              </p>
            )}
          </Block>

          <Block title="Project">
            {r.project_id ? (
              <>
                {project ? (
                  <button type="button" className="link-btn drp-project" onClick={() => ps.openProject(project.id)}>
                    {project.name}
                  </button>
                ) : (
                  <p className="drp-value">Linked project</p>
                )}
                <p className="drp-quiet">This request turns Done when the project is marked done.</p>
              </>
            ) : canMakeProject ? (
              <button type="button" className="btn btn-secondary" onClick={() => setMaking(true)} disabled={Boolean(busy)}>
                Create project from this request
              </button>
            ) : (
              <p className="drp-quiet">No project.</p>
            )}
          </Block>

          <Block title="Internal notes" className="drp-notes">
            <form onSubmit={saveNotes} noValidate>
              <label htmlFor={`${id}-notes`} className="drp-quiet">
                Only admins see these.
              </label>
              <textarea
                id={`${id}-notes`}
                className="textarea"
                rows={4}
                maxLength={NOTES_MAX}
                value={notes}
                aria-invalid={notesError ? 'true' : undefined}
                onChange={(e) => {
                  setNotes(e.target.value);
                  setNotesError(null);
                }}
              />
              <div className="drp-row">
                <span className={`drp-count mono${notes.length >= NOTES_COUNTER_FROM ? ' is-near' : ''}`}>
                  {notes.length >= NOTES_COUNTER_FROM ? `${notes.length} / ${NOTES_MAX}` : ''}
                </span>
                <button type="submit" className="btn btn-primary btn-sm" disabled={!notesDirty || busy === 'notes'}>
                  {busy === 'notes' ? 'Saving…' : 'Save notes'}
                </button>
              </div>
              {notesError && (
                <p className="field-error" role="alert">
                  {notesError}
                </p>
              )}
            </form>
          </Block>
        </div>

        <footer className="drp-foot">
          <button type="button" className="btn btn-danger btn-sm" onClick={remove} disabled={Boolean(busy)}>
            <IconTrash width={15} height={15} />
            {busy === 'delete' ? 'Deleting…' : 'Delete request'}
          </button>
        </footer>
      </Modal>

      {making && (
        <ProjectDialog
          heading={`New project from ${r.code}`}
          prefill={projectPrefill(r, today)}
          onCreate={async (input) => {
            const res = await dr.createProject(r, {
              name: input.name,
              description: input.description,
              dueDate: input.dueDate,
              assigneeIds: input.assignees,
            });
            if (!res.error) ps.reload({ quiet: true }); // the new project, for the link and the calendars
            return res;
          }}
          onClose={() => setMaking(false)}
        />
      )}
    </>
  );
}
