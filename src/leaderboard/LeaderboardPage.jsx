// /leaderboard (update v8, file 05): the whole team's race this month. Staff and admins
// (stakeholders never reach the tracker). ONE call returns everything: get_leaderboard() gives the
// top 3, the caller's own numbers and team totals, and nothing about anybody else. This page makes
// no other request than that, mark_leaderboard_seen() and photos (the shared avatar component).
import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '../auth/AuthContext.js';
import { useApi } from '../data/ApiContext.js';
import { PageHeader } from '../layout/PageHeader.jsx';
import { friendlyError } from '../lib/errors.js';
import { prefersReducedMotion } from '../lib/motion.js';
import { Avatar } from '../people/Avatar.jsx';
import { SkeletonBlock, SkeletonRegion } from '../components/skeleton/Skeleton.jsx';
import { CountUp } from './CountUp.jsx';
import { compareOrder, headline, monthElapsed, monthName, plural, seenOrder, standingParts, WEEKDAY_LETTERS, WEEKDAY_PLURAL } from './lbText.js';
import { Podium, Split } from './Podium.jsx';
import { RaceClock } from './RaceClock.jsx';

const REFRESH_MS = 60000;

/** Reveals a card (and runs its numbers and bars) when it scrolls into view. */
function useReveal() {
  const ref = useRef(null);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    if (prefersReducedMotion() || typeof IntersectionObserver === 'undefined') {
      setShown(true);
      return undefined;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setShown(true);
          io.disconnect();
        }
      },
      { threshold: 0.25 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return [ref, shown];
}

/** A bar that grows to `pct` once shown, with a thin white mark where the month is today. */
function Bar({ pct, pace = null, shown = true, className = '' }) {
  return (
    <div className={`lb-bar ${className}`}>
      <i style={{ width: shown ? `${Math.max(0, Math.min(100, pct))}%` : 0 }} />
      {pace != null && <span className="lb-pace" style={{ left: `${(pace * 100).toFixed(1)}%` }} title="Where the month is today" />}
    </div>
  );
}

function Parts({ parts }) {
  return parts.map((x, i) => (x.strong ? <b key={i}>{x.strong}</b> : <span key={i}>{x.text}</span>));
}

// ------------------------------------------------------------------ Your month (§4)
function MeCard({ data, run }) {
  const me = data.me;
  // the target bar grows as soon as the card is there (one frame after mounting, so it animates)
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setShown(true));
    return () => cancelAnimationFrame(id);
  }, []);
  if (!me) {
    return (
      <section className="lb-me is-admin" aria-label="Your month">
        <h2>You are not in the race</h2>
        <p>Admins do not compete. You see the same podium and the same team numbers as everyone else.</p>
      </section>
    );
  }
  const s = standingParts(me, data.top);
  const pace = monthElapsed(data);
  return (
    <section className="lb-me" aria-label="Your month">
      <h2>Your month</h2>
      <div className="lb-me-top">
        <CountUp className="lb-me-num" value={me.uploaded} run={run ? { ms: 1100, delay: 300, token: run } : null} />
        <p>
          {me.uploaded === 1 ? 'upload' : 'uploads'}
          <br />
          <Split reels={me.reels} feed={me.feed} words />
        </p>
      </div>
      <p className={`lb-me-rank${s.quiet ? ' is-quiet' : ''}`}>
        <Parts parts={s.parts} />
      </p>
      <div className="lb-me-row">
        <span>{me.target ? 'Your target' : 'No target set for you this month'}</span>
        {me.target > 0 && (
          <b>
            {me.uploaded} / {me.target}
          </b>
        )}
      </div>
      {me.target > 0 && <Bar pct={(me.uploaded / me.target) * 100} pace={pace} shown={shown} />}
      <div className="lb-mini">
        {[
          [me.first_try, 'first try'],
          [me.last_month, 'last month'],
          [me.all_time, 'all time'],
        ].map(([n, label]) => (
          <div key={label}>
            <b>{n}</b>
            <span>{label}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

// ------------------------------------------------------------------ Fun facts (§5)
function Fact({ k, value, word = false, text = null, viz = null, index }) {
  const [ref, shown] = useReveal();
  return (
    <article ref={ref} className={`lb-fact${shown ? ' show' : ''}`} style={{ '--i': index % 3 }}>
      <div className="lb-k">{k}</div>
      <div className={`lb-v${word ? ' is-word' : ''}`}>{typeof value === 'number' ? <CountUp value={value} run={shown ? { ms: 1000, delay: 150, token: 'shown' } : { token: 'hidden', ms: 0 }} /> : value}</div>
      {text && (
        <div className="lb-t">
          <Parts parts={text} />
        </div>
      )}
      {viz && <div className="lb-viz">{viz(shown)}</div>}
    </article>
  );
}

function factsOf(data) {
  const t = data.team;
  const me = data.me;
  const pace = monthElapsed(data);
  const list = [];
  list.push({
    k: 'Team uploads this month',
    value: t.uploaded,
    text: t.target ? [{ text: 'of a team target of ' }, { strong: String(t.target) }, { text: '. The white mark is today.' }] : [{ text: 'live so far this month.' }],
    viz: t.target ? (shown) => <Bar pct={(t.uploaded / t.target) * 100} pace={pace} shown={shown} /> : null,
  });
  const sum = Math.max(1, t.reels + t.feed);
  list.push({
    k: 'Reels and Feed',
    value: t.reels + t.feed ? (t.reels === t.feed ? 'Even' : t.reels > t.feed ? 'Reels lead' : 'Feed leads') : 'Nothing yet',
    word: true,
    viz: (shown) => (
      <div>
        <div className="lb-duo">
          <i className="r" style={{ width: shown ? `${(t.reels / sum) * 100}%` : 0 }} />
          <i className="f" style={{ width: shown ? `${(t.feed / sum) * 100}%` : 0 }} />
        </div>
        <div className="lb-legend">
          <span>
            Reels <b>{t.reels}</b>
          </span>
          <span>
            Feed <b>{t.feed}</b>
          </span>
        </div>
      </div>
    ),
  });
  list.push({
    k: 'On the way',
    value: t.pipeline,
    text: [{ text: 'planned, done or in revision, not live yet.' }],
    viz: () => (
      <div className="lb-belt">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <i key={i} style={{ animationDelay: `${-i * 0.83}s` }} />
        ))}
      </div>
    ),
  });
  if (t.busiest_weekday) {
    const day = t.busiest_weekday.isodow;
    list.push({
      k: 'Busiest day',
      value: WEEKDAY_PLURAL[day - 1],
      word: true,
      text: [{ strong: plural(t.busiest_weekday.uploaded, 'upload') }, { text: ' went live on that day of the week.' }],
      viz: () => (
        <div className="lb-week">
          {WEEKDAY_LETTERS.map((n, i) => (
            <div key={n} className={i + 1 === day ? 'is-top' : undefined}>
              <i />
              {n.charAt(0)}
            </div>
          ))}
        </div>
      ),
    });
  }
  if (t.top_brand) {
    list.push({ k: 'Brand in front', value: t.top_brand.name, word: true, text: [{ strong: plural(t.top_brand.uploaded, 'upload') }, { text: ' this month, more than any other brand.' }] });
  }
  if (t.record) {
    const isRecord = t.record.month === data.month;
    const max = Math.max(1, t.record.uploaded);
    list.push({
      k: 'Record to beat',
      value: t.record.uploaded,
      text: isRecord
        ? [{ text: 'This month is already the best one yet.' }]
        : [{ text: 'set in ' }, { strong: monthName(t.record.month, true) }, { text: '. ' }, { strong: String(Math.max(0, t.record.uploaded - t.uploaded + 1)) }, { text: ' more would beat it.' }],
      viz: (shown) => (
        <div className="lb-vs">
          {[
            ['This month', t.uploaded, ''],
            ['Record', t.record.uploaded, 'is-rec'],
          ].map(([label, n, cls]) => (
            <div key={label} className={cls || undefined}>
              <span>{label}</span>
              <Bar pct={(n / max) * 100} shown={shown} />
              <b>{n}</b>
            </div>
          ))}
        </div>
      ),
    });
  }
  list.push({
    k: 'On the board',
    value: `${t.racers} / ${t.staff}`,
    text: [{ text: 'teammates have at least one upload live this month.' }],
    viz: () => (
      <div className="lb-people">
        {Array.from({ length: t.staff }, (_, n) => (
          <i key={n} className={n < t.racers ? 'on' : undefined} style={{ '--n': n }} />
        ))}
      </div>
    ),
  });
  if (me) {
    list.push({ k: 'Your first tries', value: `${me.first_try} / ${me.uploaded}`, text: [{ text: 'of your uploads this month went live without a revision.' }] });
    if (me.best_month) {
      const same = me.best_month.month === data.month;
      list.push({
        k: 'Your best month',
        value: monthName(me.best_month.month, true),
        word: true,
        text: [{ strong: plural(me.best_month.uploaded, 'upload') }, { text: same ? '. That is this month.' : `. ${Math.max(0, me.best_month.uploaded - me.uploaded + 1)} more this month would beat it.` }],
      });
    }
  }
  return list;
}

function Facts({ data }) {
  const list = factsOf(data);
  const row = useRef(null);
  const [active, setActive] = useState(0);
  // phones: the dots under "Fun facts" follow the swipe
  const onScroll = () => {
    const el = row.current;
    const first = el?.firstElementChild;
    if (!el || !first) return;
    setActive(Math.min(list.length - 1, Math.round(el.scrollLeft / (first.offsetWidth + 12))));
  };
  return (
    <section className="lb-facts-wrap" aria-label="Fun facts">
      <div className="lb-facts-head">
        <h2>Fun facts</h2>
        <span className="lb-dots" aria-hidden="true">
          {list.map((f, i) => (
            <i key={f.k} className={i === active ? 'on' : undefined} />
          ))}
        </span>
      </div>
      <div className="lb-facts" ref={row} onScroll={onScroll}>
        {list.map((f, i) => (
          <Fact key={f.k} index={i} {...f} />
        ))}
      </div>
    </section>
  );
}

// ------------------------------------------------------------------ Last month's podium (§6)
function LastMonth({ data, meId }) {
  const lm = data.last_month;
  return (
    <section className="lb-last" aria-label="Last month's podium">
      <h2>{monthName(lm.month)} podium</h2>
      {lm.top.length ? (
        <ol>
          {lm.top.map((p, i) => (
            <li key={p.profile_id}>
              <span className="lb-medal">{i + 1}</span>
              <Avatar id={p.profile_id} name={p.display_name} size={32} />
              <span className="lb-n">{p.profile_id === meId ? `${p.display_name} (you)` : p.display_name}</span>
              <span className="lb-c">
                {p.uploaded} <small>{p.uploaded === 1 ? 'upload' : 'uploads'}</small>
              </span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="lb-empty">Nobody uploaded in {monthName(lm.month)}.</p>
      )}
    </section>
  );
}

function LeaderboardSkeleton() {
  return (
    <SkeletonRegion label="Loading the leaderboard" className="lb-skeleton">
      <SkeletonBlock height={150} radius={22} />
      <div className="lb-skeleton-row">
        <SkeletonBlock height={420} radius={22} />
        <SkeletonBlock height={300} radius={22} />
      </div>
    </SkeletonRegion>
  );
}

export function LeaderboardPage() {
  const api = useApi();
  const { profile } = useAuth();
  const meId = profile?.id ?? null;
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [scene, setScene] = useState(null);
  const [run, setRun] = useState(null); // a new token on each full opening: "Your month" counts up
  const shownOrder = useRef(null);
  const hasData = useRef(false);

  /** firstOpen: the page was just opened (or a new month began); otherwise a quiet refresh. */
  const open = useCallback(
    (d, firstOpen) => {
      const order = d.top.map((p) => p.profile_id);
      let seen = seenOrder(d);
      if (!firstOpen && shownOrder.current) seen = shownOrder.current; // page already open: compare with what is on screen
      const { changed, climbed } = compareOrder(seen, order);
      const reduce = prefersReducedMotion();
      const news = climbed ? headline(seen, d.top, meId) : null;
      const mode = !reduce && climbed ? 'takeover' : !reduce && firstOpen ? 'entrance' : 'static';
      setScene({ mode, top: d.top, seen, news, bannerText: reduce && climbed ? news?.text ?? 'The order has changed' : null, token: `${Date.now()}-${Math.random()}` });
      shownOrder.current = order;
      // remember what this person has now seen, so the takeover plays only once (on any device)
      if (!d.seen || d.seen.month !== d.month || changed) api.markLeaderboardSeen(order);
      if (firstOpen) setRun(`${Date.now()}`);
      setData(d);
      hasData.current = true;
    },
    [api, meId],
  );

  const load = useCallback(
    async (firstOpen, isAlive = () => true) => {
      const r = await api.getLeaderboard();
      if (!isAlive()) return;
      if (r.error) {
        if (firstOpen || !hasData.current) setError(friendlyError(r.error, { refused: 'The leaderboard is for the tracker team.' }));
        return;
      }
      setError(null);
      open(r.data, firstOpen);
    },
    [api, open],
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

  return (
    <div className="lb-page">
      <PageHeader title="Leaderboard" />
      <div className="lb">
        <div className="lb-intro">
          <p>Uploads that went live this month, credited to the person in charge.</p>
          <span className="lb-live">
            <i aria-hidden="true" />
            Live
          </span>
        </div>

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
        {!data && !error && <LeaderboardSkeleton />}
        {data && (
          <>
            <RaceClock key={data.month} data={data} onOver={() => load(true)} />
            <div className="lb-grid">
              <Podium scene={scene} meId={meId} />
              <MeCard data={data} run={run} />
              <Facts data={data} />
              <LastMonth data={data} meId={meId} />
            </div>
          </>
        )}
      </div>
    </div>
  );
}
