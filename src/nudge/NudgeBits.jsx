// What admins see around a nudge (update v6, file 01): the Nudge button (Content Control rows
// and the item drawer) and the "Nudged by Yoan · 20 min ago · Seen 10:42" line.
import { useEffect } from 'react';
import { useNow, useToday } from '../data/useNow.js';
import { clockWIB, nudgeAgainAt, nudgeReason, overdueDays, overdueText, seenText } from '../lib/control.js';
import { RelativeTime } from '../ui/bits.jsx';
import { IconBell, IconCheck } from '../ui/icons.jsx';
import { useNudges } from './NudgeProvider.jsx';

const stop = (e) => e.stopPropagation();

/**
 * Nothing unless the person is Admin and the item is overdue or in Revision.
 * Within an hour of the last nudge it is disabled and says when it can be used again.
 */
export function NudgeButton({ item, className = '' }) {
  const n = useNudges();
  const today = useToday();
  const now = useNow(30000);
  const reason = nudgeReason(item, today);
  const show = Boolean(n?.isAdmin && reason);
  const track = n?.track;

  useEffect(() => {
    if (show) track?.([item.id]);
  }, [show, track, item.id]);

  if (!show) return null;
  const again = nudgeAgainAt(n.latest.get(item.id), now);
  const cls = `btn btn-sm btn-nudge ${className}`;

  if (!item.pic_id) {
    return (
      <button type="button" className={cls} disabled title="This content has no PIC to nudge.">
        <IconBell width={13} height={13} />
        Nudge
      </button>
    );
  }
  if (again) {
    return (
      <button type="button" className={`${cls} is-waiting`} disabled title="An item can be nudged once per hour.">
        Nudge again at {clockWIB(again)}
      </button>
    );
  }
  return (
    <button
      type="button"
      className={cls}
      onClick={(e) => {
        stop(e);
        n.openDialog(item);
      }}
      onPointerDown={stop}
    >
      <IconBell width={13} height={13} />
      Nudge
    </button>
  );
}

/** The item's latest nudge, if any: "Nudged by Yoan · 20 min ago · Seen 10:42" / "… · Not seen yet". */
export function NudgeLine({ itemId, className = '' }) {
  const n = useNudges();
  const now = useNow(30000);
  const nudge = n?.isAdmin ? n.latest.get(itemId) : null;
  if (!nudge) return null;
  return (
    <p className={`nudge-line ${className}`}>
      <IconBell width={12} height={12} />
      <span>
        Nudged by {nudge.sender_name || 'Admin'} · <RelativeTime value={nudge.created_at} /> ·{' '}
        {nudge.seen_at ? (
          <span className="nudge-seen">
            <IconCheck width={12} height={12} />
            Seen {seenText(nudge.seen_at, now)}
          </span>
        ) : (
          <span className="nudge-unseen">Not seen yet</span>
        )}
      </span>
    </p>
  );
}

/**
 * The item drawer, for admins, when the item can be nudged: how late it is, the latest nudge,
 * and the Nudge button. (Revision items already have their blue note above; this adds the nudge.)
 */
export function NudgeBar({ item }) {
  const n = useNudges();
  const today = useToday();
  const reason = nudgeReason(item, today);
  if (!n?.isAdmin || !reason) return null;
  const late = overdueDays(item, today);
  return (
    <section className={`nudge-bar${late > 0 ? ' is-late' : ''}`} aria-label="Nudge">
      <div className="nudge-bar-text">
        <p className="nudge-bar-state">
          {late > 0 ? overdueText(late) : 'Waiting for the revision'}
          {late > 0 && reason === 'revision' && ' · in Revision'}
        </p>
        <NudgeLine itemId={item.id} />
      </div>
      <NudgeButton item={item} />
    </section>
  );
}
