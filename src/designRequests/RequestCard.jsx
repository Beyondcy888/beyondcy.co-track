// One design request as a card (update v8, file 03 §4; reference: cards-design-request.jpg).
// Everything shown was typed by the requester: React text only, never HTML or Markdown.
// The whole card opens the popup (a stretched button over the card).
import { formatDate } from '../lib/time.js';
import { IconCalendar, IconCheck } from '../ui/icons.jsx';
import { DR_STATUS_LABELS, initialOf, sizeText, typeLabel, urgencyOf } from './drText.js';

/** The urgency pill: Overdue · Urgent · Soon · Normal · Done · Rejected */
export function UrgencyPill({ request, today }) {
  const u = urgencyOf(request, today);
  return (
    <span className={`dr-urgency dr-urgency--${u.key}`}>
      {(u.key === 'overdue' || u.key === 'urgent') && <FlagMark />}
      {u.key === 'done' && <IconCheck width={13} height={13} strokeWidth={2.4} />}
      {u.label}
    </span>
  );
}

function FlagMark() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path fill="currentColor" d="M5 2v20h2v-8h11l-3-5 3-5H7V2z" />
    </svg>
  );
}

/** New: empty circle · In progress: half-filled, blue · Done: filled with a tick, green · Rejected: circle with a line, grey */
export function StatusMark({ status, size = 16 }) {
  const common = { width: size, height: size, viewBox: '0 0 20 20', 'aria-hidden': true, focusable: 'false' };
  if (status === 'in_progress') {
    return (
      <svg {...common} className="dr-mark dr-mark--in_progress">
        <circle cx="10" cy="10" r="7.5" fill="none" stroke="currentColor" strokeWidth="1.8" />
        <path d="M10 4.5a5.5 5.5 0 0 1 0 11z" fill="currentColor" />
      </svg>
    );
  }
  if (status === 'done') {
    return (
      <svg {...common} className="dr-mark dr-mark--done">
        <circle cx="10" cy="10" r="8.5" fill="currentColor" />
        <path d="m6.3 10.2 2.5 2.5 4.9-5.2" fill="none" stroke="var(--accent-ink)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  if (status === 'rejected') {
    return (
      <svg {...common} className="dr-mark dr-mark--rejected">
        <circle cx="10" cy="10" r="7.5" fill="none" stroke="currentColor" strokeWidth="1.8" />
        <path d="m5 15 10-10" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg {...common} className="dr-mark dr-mark--new">
      <circle cx="10" cy="10" r="7.5" fill="none" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  );
}

export function StatusLabel({ status }) {
  return (
    <span className={`dr-status dr-status--${status}`}>
      <StatusMark status={status} />
      {DR_STATUS_LABELS[status] ?? status}
    </span>
  );
}

/** The requester: a circle with the first letter (these are not accounts: no photo) + the typed name. */
export function Requester({ name, size = 28 }) {
  return (
    <span className="dr-person">
      <span className="dr-initial" style={{ '--sz': `${size}px` }} aria-hidden="true">
        {initialOf(name)}
      </span>
      <span className="dr-person-name truncate">{name}</span>
    </span>
  );
}

export function RequestCard({ request: r, today, fresh = false, onOpen }) {
  const kind = typeLabel(r);
  return (
    <article className={`dr-card${fresh ? ' is-fresh' : ''}`}>
      <div className="dr-card-top">
        <UrgencyPill request={r} today={today} />
        <span className="dr-card-date">
          <IconCalendar width={15} height={15} />
          {formatDate(r.deadline)}
        </span>
      </div>
      <h3 className="dr-card-title">
        <button type="button" className="dr-card-open" onClick={() => onOpen(r.id)}>
          {r.title}
        </button>
      </h3>
      <p className="dr-card-detail">{r.detail}</p>
      <ul className="dr-tags" aria-label="Tags">
        <li className="dr-tag" title={r.division}>
          # {r.division}
        </li>
        <li className="dr-tag" title={kind}>
          # {kind}
        </li>
        <li className="dr-tag">
          # {sizeText(r)}
        </li>
      </ul>
      <div className="dr-card-foot">
        <Requester name={r.requester_name} />
        <span className="dr-card-code mono">{r.code}</span>
        <StatusLabel status={r.status} />
      </div>
    </article>
  );
}
