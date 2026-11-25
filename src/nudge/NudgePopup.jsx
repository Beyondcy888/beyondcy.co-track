// "You've been nudged!" (update v6, file 01): a centred popup with a dimmed backdrop, like the
// project popup (never the side drawer). It waits until it has been seen: on load, or the
// moment the nudge arrives while the tracker is open. Several nudges show one after another
// ("1 of 3", with Next). "Open content" and "Got it" both mark it seen; Esc counts as "Got it".
import { useId, useRef } from 'react';
import { useAppData } from '../data/AppDataProvider.jsx';
import { TYPE_LABELS } from '../lib/fields.js';
import { nudgeStateText } from '../lib/control.js';
import { formatWeekdayDate } from '../lib/time.js';
import { Avatar } from '../people/Avatar.jsx';
import { RelativeTime, TypeIcon } from '../ui/bits.jsx';
import { Modal } from '../ui/Modal.jsx';
import { BrandChip } from '../control/BrandChip.jsx';
import { NudgeArt } from './NudgeArt.jsx';

/** `nudges`: the unseen ones, oldest first. The first is on screen. */
export function NudgePopup({ nudges, onSeen, onOpen }) {
  const id = useId();
  const app = useAppData();
  const done = useRef(0); // how many of this batch were already answered
  const nudge = nudges[0];
  const total = done.current + nudges.length;
  const position = done.current + 1;
  const more = nudges.length > 1;
  const brand = app.brandsById[nudge.brand_id];
  const late = nudge.reason === 'overdue' || nudge.overdue_days > 0;

  const gotIt = () => {
    done.current += 1;
    onSeen(nudge);
  };
  const open = () => {
    done.current += 1;
    onOpen(nudge);
  };

  return (
    <Modal onClose={gotIt} labelledBy={`${id}-title`} describedBy={`${id}-who`} className="nudge-pop" sheet>
      {/* key: each nudge animates in and is announced as a new message */}
      <div className="nudge-body" key={nudge.id}>
        {total > 1 && (
          <p className="nudge-count mono" aria-label={`Nudge ${position} of ${total}`}>
            {position} of {total}
          </p>
        )}
        <NudgeArt />
        <h2 id={`${id}-title`} className="nudge-title">
          You&apos;ve been nudged!
        </h2>
        <p id={`${id}-who`} className="nudge-who">
          <Avatar id={nudge.sender_id} name={nudge.sender_name} size={28} />
          <span>
            <strong>{nudge.sender_name || 'Admin'}</strong> nudged you
            <span className="nudge-when">
              {' · '}
              <RelativeTime value={nudge.created_at} />
            </span>
          </span>
        </p>

        <div className="nudge-card">
          <p className="nudge-card-top">
            {brand && <BrandChip brandId={nudge.brand_id} />}
            {nudge.item_type && (
              <span className={`nudge-type tw tw--${nudge.item_type}`}>
                <TypeIcon type={nudge.item_type} size={11} />
                {TYPE_LABELS[nudge.item_type] ?? nudge.item_type}
              </span>
            )}
          </p>
          <p className="nudge-card-title">{nudge.item_title || 'Untitled'}</p>
          {nudge.publish_date && <p className="nudge-card-date mono">{formatWeekdayDate(nudge.publish_date)}</p>}
        </div>

        <p className={`nudge-state${late ? ' is-late' : ''}`}>{nudgeStateText(nudge.reason, nudge.overdue_days)}</p>

        {nudge.note && (
          <blockquote className="nudge-note">
            <p>{nudge.note}</p>
          </blockquote>
        )}

        <div className="nudge-actions">
          <button type="button" className="btn btn-primary nudge-btn" data-autofocus onClick={open}>
            Open content
          </button>
          <button type="button" className="btn btn-secondary nudge-btn" onClick={gotIt}>
            {more ? 'Got it · Next' : 'Got it'}
          </button>
        </div>
      </div>
    </Modal>
  );
}
