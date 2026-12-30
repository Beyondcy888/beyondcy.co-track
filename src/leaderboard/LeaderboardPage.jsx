// /leaderboard (update v8, file 05; the page was rebuilt in update v9, files 01–06): the whole
// team's race this month. Staff and admins (stakeholders never reach the tracker).
// Two calls return everything: get_leaderboard() gives the top 3, the caller's own numbers and
// team totals, get_activity_calendar() the caller's (or the team's) year of activity; neither says
// anything about anybody else. This page makes no other request than those two,
// mark_leaderboard_seen(), photos and brand logos.
import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '../auth/AuthContext.js';
import { useApi } from '../data/ApiContext.js';
import { useMediaQuery } from '../data/useMediaQuery.js';
import { PageHeader } from '../layout/PageHeader.jsx';
import { friendlyError } from '../lib/errors.js';
import { prefersReducedMotion } from '../lib/motion.js';
import { SkeletonBlock, SkeletonRegion } from '../components/skeleton/Skeleton.jsx';
import { ActivityCalendar } from './ActivityCalendar.jsx';
import { BusiestDay, LastMonth, OnTheWay, TeamUploads, YourMonth } from './cards.jsx';
import { FlipClock } from './FlipClock.jsx';
import { useWidth } from './lbBits.jsx';
import { headline } from './lbText.js';
import { Race } from './Race.jsx';
import { nextRace, rememberOrder } from './seen.js';
import { TugOfWar } from './TugOfWar.jsx';

const REFRESH_MS = 60000;

/** The calendar call never rejects: a failure is an answer with an error (the card is then hidden). */
const askCalendar = (api, scope) => Promise.resolve(api.getActivityCalendar(scope)).catch((e) => ({ data: null, error: e }));

/**
 * 01 §3: phone below a 700px window. Above that the layout follows the page's own width, because
 * the sidebar may be pinned, a rail or hidden: two columns (tablet) while the page is under
 * 860px, four columns (desktop) from there.
 */
const modeOf = (phone, width) => (phone ? 'phone' : width < 860 ? 'tablet' : 'desktop');

/** The loading state: the tracker's skeleton, in the shapes of the final cards (01 §6). */
function LeaderboardSkeleton({ staff }) {
  return (
    <SkeletonRegion label="Loading the leaderboard" className={`lb9-sk${staff ? '' : ' is-admin'}`}>
      {['clock', 'race', 'team', 'duel', 'way', 'busy', ...(staff ? ['me'] : []), 'last', 'cal'].map((name) => (
        <SkeletonBlock key={name} className={`lbc-${name}`} height="auto" radius={24} />
      ))}
    </SkeletonRegion>
  );
}

export function LeaderboardPage() {
  const api = useApi();
  const { profile } = useAuth();
  const meId = profile?.id ?? null;
  const isAdmin = Boolean(profile?.role?.is_admin);
  const root = useRef(null);
  const width = useWidth(root);
  const phone = useMediaQuery('(max-width: 699px)');
  const mode = modeOf(phone, width || 1000);

  const [data, setData] = useState(null); // { lb, offset }: offset = server time − device time, measured on arrival
  const [cal, setCal] = useState({ data: null, hidden: false, loading: true });
  const [scope, setScope] = useState('me');
  const scopeRef = useRef(scope);
  const [error, setError] = useState(null);
  const [scene, setScene] = useState(null);
  const race = useRef({ shown: null, watched: null, waiting: false }); // the orders on the screen and last watched (seen.js)
  const hasData = useRef(false);
  const warned = useRef(false);

  /** firstOpen: the page was just opened (or a new month began); otherwise a quiet refresh. */
  const open = useCallback(
    (d, firstOpen) => {
      const still = prefersReducedMotion();
      // a change is acted out once (02 §5); otherwise the entrance on every opening (02 §4); a refresh
      // that changes nothing only updates the numbers
      const { mode: sceneMode, seen, order, climbed, watched, waiting, remember } = nextRace({ d, firstOpen, still, ...race.current });
      const news = climbed ? headline(seen, d.top, meId) : null;
      setScene({ mode: sceneMode, top: d.top, seen, news, pill: still && climbed, first: firstOpen, token: `${Date.now()}-${Math.random()}` });
      race.current = { shown: order, watched, waiting };
      if (remember) rememberOrder(api, order);
      if (!(d.v >= 9) && !warned.current) {
        warned.current = true;
        console.warn('[leaderboard] 14_update_v9.sql has not been run yet: the cards that need its data are hidden.');
      }
      setData({ lb: d, offset: Date.parse(d.server_now) - Date.now() });
      hasData.current = true;
    },
    [api, meId],
  );

  /** The overtake has been on the screen: remember it, so it plays only once for this person (on any device). */
  const onWatched = useCallback(() => {
    const { shown, waiting } = race.current;
    if (!waiting) return;
    race.current = { shown, watched: shown, waiting: false };
    rememberOrder(api, shown);
  }, [api]);

  const takeCalendar = useCallback((r, asked) => {
    if (asked !== scopeRef.current) return; // the switch was pressed again meanwhile
    if (r.error || !r.data) {
      // before the v9 SQL the function does not exist: the card is hidden, the page carries on
      console.warn('[leaderboard] The activity calendar is not available:', r.error?.message ?? 'no answer');
      setCal((c) => (c.data ? { ...c, loading: false } : { data: null, hidden: true, loading: false }));
      return;
    }
    setCal({ data: r.data, hidden: false, loading: false });
  }, []);

  const load = useCallback(
    async (firstOpen, isAlive = () => true) => {
      const asked = scopeRef.current;
      // both in parallel; the calendar refreshes together with the leaderboard (01 §2)
      const [r, c] = await Promise.all([api.getLeaderboard(), askCalendar(api, asked)]);
      if (!isAlive()) return;
      if (r.error) {
        if (firstOpen || !hasData.current) setError(friendlyError(r.error, { refused: 'The leaderboard is for the tracker team.' }));
        return;
      }
      setError(null);
      open(r.data, firstOpen);
      takeCalendar(c, asked);
    },
    [api, open, takeCalendar],
  );

  useEffect(() => {
    let alive = true;
    load(true, () => alive);
    return () => {
      alive = false;
    };
  }, [load]);

  // while the page stays open: again when the tab becomes visible, and every 60 seconds
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === 'visible') load(false);
    };
    const timer = setInterval(refresh, REFRESH_MS);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [load]);

  // Me | Team (staff only; admins always get the team)
  const switchScope = useCallback(
    async (next) => {
      if (next === scopeRef.current) return;
      scopeRef.current = next;
      setScope(next);
      setCal((c) => ({ ...c, loading: true }));
      takeCalendar(await askCalendar(api, next), next);
    },
    [api, takeCalendar],
  );

  const lb = data?.lb ?? null;
  const v9 = Boolean(lb && lb.v >= 9);
  const staff = lb ? Boolean(lb.me) : !isAdmin;

  return (
    <div className="lb-page">
      <PageHeader title="Leaderboard" />
      <div ref={root} className={`lb9 is-${mode}${staff ? '' : ' is-admin'}${lb && !v9 ? ' is-v8' : ''}`}>
        {error && (
          <div className="notice notice-danger" role="alert">
            <div>
              <p>{error}</p>
              <button type="button" className="link-btn" onClick={() => load(true)}>
                Try again
              </button>
            </div>
          </div>
        )}
        {!lb && !error && <LeaderboardSkeleton staff={staff} />}
        {lb && width > 0 && (
          <div className="lb9-grid">
            <FlipClock key={lb.month} data={lb} offset={data.offset} mode={mode} onOver={() => load(true)} />
            <Race scene={scene} meId={meId} mode={mode} onWatched={onWatched} />
            {v9 && <TeamUploads data={lb} index={2} />}
            <TugOfWar data={lb} index={3} mode={mode} />
            <OnTheWay data={lb} index={4} mode={mode} />
            {v9 && <BusiestDay data={lb} index={5} />}
            {v9 && lb.me && <YourMonth data={lb} index={6} />}
            <LastMonth data={lb} index={7} wide={!lb.me && v9} compare={v9} />
            {v9 && !cal.hidden && (
              <ActivityCalendar cal={cal.data} loading={cal.loading && !cal.data} canSwitch={Boolean(lb.me)} scope={scope} onScope={switchScope} index={8} mode={mode} />
            )}
          </div>
        )}
      </div>
    </div>
  );
}
