// The month at a glance (update v10, file 07 §2 and §3): the target as a number of blocks that fill up, what is
// still to upload, and the graph of every day.
import { useEffect, useRef, useState } from 'react';
import { useMediaQuery } from '../data/useMediaQuery.js';
import { SkeletonBlock, SkeletonLine, SkeletonRegion } from '../components/skeleton/Skeleton.jsx';
import { useOnScreen } from '../leaderboard/lbBits.jsx';
import { prefersReducedMotion } from '../lib/motion.js';
import { monthName, shiftMonth } from '../lib/time.js';
import { TypeIcon } from '../ui/bits.jsx';
import { BlockNumber } from './BlockNumber.jsx';
import { count, inDays } from './boardText.js';
import { DayGraph } from './DayGraph.jsx';

const OPENING = 900;

/** Right: what is left, in how many days, and the pace. A month without targets has nothing left to say. */
function StillToUpload({ total }) {
  const { pace, left, target, uploaded } = total;
  if (!target) return null;
  const extra = uploaded.total - target.total;
  const past = pace.phase === 'past';
  return (
    <div className="tb-left">
      <p className="tb-label">{past ? 'This month is over' : 'Still to upload'}</p>
      {pace.reached ? (
        <>
          <p className="tb-left-number">Target reached</p>
          <p className="is-good">{extra > 0 ? `${extra} more than the target` : 'Every piece is uploaded'}</p>
        </>
      ) : past ? (
        <p className="tb-left-number">{pace.sentence}</p>
      ) : (
        <>
          <p className="tb-left-number">
            {count(left, 'piece')} {pace.phase === 'current' && <span>{inDays(pace.daysLeft)}</span>}
          </p>
          <p className={pace.phase === 'current' ? (pace.onPace ? 'is-good' : 'is-behind') : undefined}>{pace.sentence}</p>
        </>
      )}
    </div>
  );
}

export function MonthPanel({ board, total, items, month, today, waiting = false }) {
  const small = useMediaQuery('(max-width: 720px)');
  const root = useRef(null);
  const onScreen = useOnScreen(root);
  const [phase, setPhase] = useState(() => (prefersReducedMotion() ? 'open' : 'closed'));
  const { target, uploaded } = total;
  const name = monthName(month);

  // once per visit: the light comes in from the left while the marker travels to today
  useEffect(() => {
    if (phase === 'open') return undefined;
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => setPhase('opening'));
    });
    const timer = setTimeout(() => setPhase('open'), OPENING + 100);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
    };
    // only when the panel comes on the page
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <section ref={root} className={`tb-month is-${phase}${onScreen ? ' is-live' : ''}${waiting ? ' is-waiting' : ''}`} aria-labelledby="tb-month-title" aria-busy={waiting || undefined}>
      <div className="tb-month-panel">
        <div className="tb-month-top">
          <div>
            <h2 id="tb-month-title" className="tb-label">
              Target for {name}
            </h2>
            <p className="tb-target">
              <BlockNumber
                small={small}
                value={target?.total ?? 0}
                share={target ? uploaded.total / target.total : 0}
                label={target ? `Target for ${name}: ${count(target.total, 'piece')}, ${uploaded.total} uploaded` : `No target for ${name}`}
              />
              {target && <span>pieces of content</span>}
            </p>
            {target ? (
              <p className="tb-line">
                <strong>{uploaded.total} uploaded</strong>
                <span>
                  {uploaded.reels} of {target.reels} Reels <TypeIcon type="reels" size={11} />
                </span>
                <span>
                  {uploaded.feed} of {target.feed} Feed <TypeIcon type="feed" size={11} />
                </span>
              </p>
            ) : (
              <p className="tb-line">
                {uploaded.total > 0 && <strong>{uploaded.total} uploaded</strong>}
                <span>
                  No targets for {name} yet. Type them below, or copy {monthName(shiftMonth(month, -1))}’s.
                </span>
              </p>
            )}
          </div>
          <StillToUpload total={total} />
        </div>
        <DayGraph board={board} items={items} month={month} today={today} phase={phase} noPic={total.noPic} />
      </div>
    </section>
  );
}

/** The panel and three cards while the month is read for the first time */
export function MonthSkeleton() {
  return (
    <SkeletonRegion label="Loading the month" className="tb-month">
      <div className="tb-month-panel">
        <SkeletonLine width={130} size="sm" />
        <SkeletonBlock width={186} height={61} radius={8} className="tb-sk-gap" />
        <SkeletonLine width={260} size="sm" />
        <SkeletonBlock width="100%" height={104} radius={8} className="tb-sk-graph" />
      </div>
      <div className="tb-cards tb-sk-cards">
        {[0, 1, 2].map((i) => (
          <SkeletonBlock key={i} width="100%" height={196} radius={26} />
        ))}
      </div>
    </SkeletonRegion>
  );
}
