// The four summary boxes: Total target · Uploaded · Remaining · Achievement.
// ONE shared component (update v3, 04 §1 and 05 §1): the Admin Dashboard shows it for every
// tracker, and each tracker page shows it for that page's scope. It takes the same numbers
// as the progress module (lib/progress.js), so the two always agree.
import { Link } from 'react-router-dom';
import { formatAchievement } from '../lib/progress.js';
import { daysInMonth } from '../lib/time.js';
import { TypeIcon } from '../ui/bits.jsx';
import { Gauge, IllusCards, IllusHourglass, IllusPhone } from './illustrations.jsx';

const fmt = (n) => Number(n).toLocaleString('en-US');

/**
 * One box. The illustration has one fixed size (from the box's height, boxes.css), the same
 * on every page whatever the number; the number is as big as fits beside it (it shrinks
 * only for long values), so the text never sits under the artwork (update v5, file 04 §1).
 */
function StatBox({ label, value, frac = null, unit = null, line, illus, className = '' }) {
  const text = String(value);

  return (
    <li className={`stat-box ${className}`}>
      <p className="stat-label">{label}</p>
      {/* --chars: how many characters must fit (the smaller parts count for less) */}
      <p className="stat-num mono" style={{ '--chars': Math.max(text.length + (frac ? frac.length * 0.56 : 0) + (unit ? unit.length * 0.42 + 0.3 : 0), 3) }}>
        <span className="stat-num-in">
          {text}
          {frac && <span className="stat-frac">{frac}</span>}
          {unit && <span className="stat-unit">{unit}</span>}
        </span>
      </p>
      <p className="stat-line">{line}</p>
      <span className="stat-illus" aria-hidden="true">
        {illus}
      </span>
    </li>
  );
}

function TypeWord({ type, children }) {
  return (
    <span className={`tw tw--${type}`}>
      <TypeIcon type={type} size={11} />
      {children}
    </span>
  );
}

/**
 * `stats` is a groupStats() result. `targetsHref` (Admin) links "Set targets" where there
 * is no target yet; staff read "No target yet" instead.
 * `reviewHref` (Admin, update v6): "N waiting for review" becomes a link to Content Control,
 * filtered to this page's brands. For staff it stays plain text.
 */
export function SummaryBoxes({ stats, month, today, targetsHref = null, reviewHref = null, label = 'This month in numbers', className = '' }) {
  const t = stats.target;
  const u = stats.uploaded;
  const todayMonth = today.slice(0, 7);
  const daysLeft = daysInMonth(month) - Number(today.slice(8));
  const when =
    month === todayMonth ? (daysLeft === 0 ? 'last day' : `${daysLeft} ${daysLeft === 1 ? 'day' : 'days'} left`) : month < todayMonth ? 'month ended' : 'not started yet';
  const status = stats.status;
  const paceText =
    status.key === 'on_track' ? 'On pace' : status.key === 'behind' ? `${status.behind} behind pace` : status.key === 'none' ? 'No targets set yet' : status.label;
  const noTarget = targetsHref ? <Link to={targetsHref}>Set targets</Link> : <span>No target yet</span>;
  // "41.8%" → big "41", smaller ".8%": the digits that matter stay big, and the gauge keeps its room
  const pct = stats.achievement == null ? null : formatAchievement(stats.achievement).match(/^([0-9]+)(.*)$/);

  return (
    <ul className={`stat-boxes ${className}`} aria-label={label}>
      <StatBox
        label="Total target"
        value={t ? fmt(t.total) : '–'}
        line={
          t ? (
            <>
              <TypeWord type="reels">{fmt(t.reels)} Reels</TypeWord>
              <TypeWord type="feed">{fmt(t.feed)} Feed</TypeWord>
            </>
          ) : (
            noTarget
          )
        }
        illus={<IllusCards />}
      />
      <StatBox
        label="Uploaded"
        value={fmt(u.total)}
        line={
          <>
            <TypeWord type="reels">
              {fmt(u.reels)}/{t ? fmt(t.reels) : '–'} Reels
            </TypeWord>
            <TypeWord type="feed">
              {fmt(u.feed)}/{t ? fmt(t.feed) : '–'} Feed
            </TypeWord>
            {/* Done counts only once Admin marks it Uploaded (v4, file 01) */}
            {stats.done > 0 &&
              (reviewHref ? (
                <Link className="stat-review" to={reviewHref} title="Open Content Control: review what's waiting">
                  <span className="stat-review-dot" aria-hidden="true" />
                  {fmt(stats.done)} waiting for review
                </Link>
              ) : (
                <span className="stat-review" title="Done: waiting for Admin's review. Counts once it's marked Uploaded.">
                  <span className="stat-review-dot" aria-hidden="true" />
                  {fmt(stats.done)} waiting for review
                </span>
              ))}
          </>
        }
        illus={<IllusPhone />}
      />
      <StatBox
        label="Remaining"
        value={!t ? '–' : stats.over > 0 ? `+${fmt(stats.over)}` : fmt(stats.remaining)}
        unit={t && stats.over > 0 ? 'over' : null}
        className={stats.over > 0 ? 'is-over' : ''}
        line={
          t ? (
            <>
              <span className="stat-togo">
                <TypeWord type="reels">{fmt(Math.max(t.reels - u.reels, 0))}</TypeWord>
                <TypeWord type="feed">{fmt(Math.max(t.feed - u.feed, 0))}</TypeWord>
                <span>to go</span>
              </span>
              <span>{when}</span>
            </>
          ) : (
            <span>{when}</span>
          )
        }
        illus={<IllusHourglass />}
      />
      <StatBox
        label="Achievement"
        value={pct ? pct[1] : '–'}
        frac={pct ? pct[2] : null}
        className={`stat-box--gauge${stats.achievement != null && stats.achievement >= 100 ? ' is-done' : ''}`}
        line={<span className={`stat-status stat-status--${status.key}`}>{paceText}</span>}
        illus={<Gauge value={stats.achievement} />}
      />
    </ul>
  );
}
