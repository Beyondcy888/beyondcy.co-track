// The details of one person (update v10, file 07 §4): every piece of the month in one bar, what to rush first, and
// the rest per status. Used in a popover beside the card, and inside the card on a phone.
import { useId, useState } from 'react';
import { Link } from 'react-router-dom';
import { SEGMENTS } from '../lib/targetBoard.js';
import { formatDayMonth } from '../lib/time.js';
import { NudgeButton } from '../nudge/NudgeBits.jsx';
import { IconChevronRight } from '../ui/icons.jsx';
import { count, rushWhy } from './boardText.js';
import { PieceBrand, pieceLink } from './pieces.jsx';

const FIRST = 6; // pieces in "Rush these" before "and 4 more"
const FOLDED = SEGMENTS.filter((s) => ['notStarted', 'planned', 'review', 'uploaded'].includes(s.key));

function Title({ item }) {
  return (
    <Link className={`tb-title truncate${item.content ? '' : ' dim'}`} to={pieceLink(item)}>
      {item.content || 'Untitled'}
    </Link>
  );
}

/** The whole month in one bar; every group says its number, and its name stands below with the same mark. */
function SplitBar({ groups }) {
  return (
    <div className="tb-split" role="img" aria-label={groups.map((g) => `${g.label}: ${g.n}`).join(', ')}>
      {groups.map((g) => (
        <span key={g.key} className={`tb-mark is-${g.key}`} style={{ flexGrow: g.n }}>
          {g.n}
        </span>
      ))}
    </div>
  );
}

function Fold({ group, items }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <li>
      <button type="button" className="tb-fold" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
        <i className={`tb-mark is-${group.key}`} aria-hidden="true" />
        {group.label}
        <strong>{items.length}</strong>
        <IconChevronRight width={14} height={14} />
      </button>
      {open && (
        <ul id={id} className="tb-fold-list">
          {items.map((i) => (
            <li key={i.id}>
              <PieceBrand id={i.brand_id} />
              <Title item={i} />
              <span className="tb-fold-date">{formatDayMonth(i.publish_date)}</span>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

export function StaffDetails({ card, today }) {
  const { seg, rush } = card;
  const [all, setAll] = useState(false);
  const groups = SEGMENTS.map((s) => ({ ...s, n: s.key === 'missing' ? seg.missing : seg[s.key].length })).filter((g) => g.n > 0);
  const urgent = groups.filter((g) => g.key === 'overdue' || g.key === 'revision');
  const shown = all ? rush : rush.slice(0, FIRST);
  return (
    <div className="tb-details">
      {groups.length > 0 && <SplitBar groups={groups} />}
      {rush.length > 0 && (
        <section>
          <h4>
            Rush these
            {urgent.map((g) => (
              <span key={g.key}>
                <i className={`tb-mark is-${g.key}`} aria-hidden="true" /> {g.n} {g.label.toLowerCase()}
              </span>
            ))}
          </h4>
          <ul className="tb-rush">
            {shown.map((r) => (
              <li key={r.item.id}>
                <PieceBrand id={r.item.brand_id} />
                <span className="tb-rush-what">
                  <Title item={r.item} />
                  <span className={r.late > 0 ? 'is-late' : undefined}>{rushWhy(r, today)}</span>
                </span>
                {r.reason !== 'soon' && <NudgeButton item={r.item} />}
              </li>
            ))}
          </ul>
          {rush.length > shown.length && (
            <button type="button" className="link-btn tb-more" onClick={() => setAll(true)}>
              and {rush.length - shown.length} more
            </button>
          )}
        </section>
      )}
      {FOLDED.some((s) => seg[s.key].length) && (
        <ul className="tb-folds">
          {FOLDED.filter((s) => seg[s.key].length).map((s) => (
            <Fold key={s.key} group={s} items={seg[s.key]} />
          ))}
        </ul>
      )}
      {(seg.missing > 0 || seg.undated > 0) && (
        <div className="tb-missing">
          {seg.missing > 0 && (
            <>
              <p>
                <i className="tb-mark is-missing" aria-hidden="true" /> Not made yet <strong>{seg.missing}</strong>
              </p>
              <p className="dim">These pieces of the target don’t exist in the tracker yet.</p>
            </>
          )}
          {seg.undated > 0 && (
            <p className="dim">
              {count(seg.undated, 'piece')} {seg.undated === 1 ? 'has' : 'have'} no date.
            </p>
          )}
        </div>
      )}
      {!groups.length && !seg.undated && <p className="dim">Nothing planned this month.</p>}
    </div>
  );
}
