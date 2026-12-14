// The podium (update v8, file 05 §3): ONLY the top 3, ever. 1st in the middle (100% high),
// 2nd on the left (82%), 3rd on the right (66%). Three ways to show it:
//   entrance  the normal opening, "like a race": start lights, then everybody climbs at the same speed
//   takeover  plays once per person, the first time they open the page after somebody moved up
//   static    no animation (reduced motion, or a refresh where nothing changed: numbers just update)
// The timings are the reference's (reference-implementation/leaderboard.js); names are React text.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Avatar } from '../people/Avatar.jsx';
import { CountUp } from './CountUp.jsx';
import { hasTie, ordinal, plural } from './lbText.js';

const SLOT = { 1: 1, 2: 0, 3: 2 };
const HEIGHT = { 1: 100, 2: 82, 3: 66 };
const RISE = { 1: 1.5, 2: 1.2, 3: 0.95 }; // the same speed for everyone: the leader simply runs further
const CONFETTI = ['#9ECD59', '#FFFFFF', '#F2C76B', '#8F7CF7', '#FF9A57'];

function ReelsMark() {
  return (
    <svg viewBox="0 0 10 10" aria-hidden="true" focusable="false">
      <path d="M2 1.2v7.6L8.5 5z" fill="var(--type-reels)" />
    </svg>
  );
}
function FeedMark() {
  return (
    <svg viewBox="0 0 10 10" fill="var(--type-feed)" aria-hidden="true" focusable="false">
      <rect x="1" y="1" width="3.5" height="3.5" rx=".8" />
      <rect x="5.5" y="1" width="3.5" height="3.5" rx=".8" />
      <rect x="1" y="5.5" width="3.5" height="3.5" rx=".8" />
      <rect x="5.5" y="5.5" width="3.5" height="3.5" rx=".8" />
    </svg>
  );
}

/** ▶ 5  ▦ 4 (Reels in orange, Feed in violet); `words`: "2 reels  2 feed" */
export function Split({ reels, feed, words = false }) {
  return (
    <span className="lb-split">
      <span>
        <ReelsMark />
        {words ? plural(reels, 'reel') : reels}
        <span className="sr-only"> Reels</span>
      </span>
      <span>
        <FeedMark />
        {words ? `${feed} feed` : feed}
        <span className="sr-only"> Feed</span>
      </span>
    </span>
  );
}

function Laurel() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true" focusable="false">
      <path d="M7 20c-3-2-4.5-5-4.5-8.5S4 5.5 6 4M17 20c3-2 4.5-5 4.5-8.5S20 5.5 18 4" />
      <path d="M3 9.5c1.5 0 2.5.5 3 1.5M3.5 14c1.5-.5 2.6-.2 3.4.6M5.5 17.8c1.2-.8 2.3-.9 3.3-.4M21 9.5c-1.5 0-2.5.5-3 1.5M20.5 14c-1.5-.5-2.6-.2-3.4.6M18.5 17.8c-1.2-.8-2.3-.9-3.3-.4" />
    </svg>
  );
}

const STAR = 'M12 0c.9 6.6 4.5 10.2 12 12-7.5 1.8-11.1 5.4-12 12-.9-6.6-4.5-10.2-12-12C7.5 10.2 11.1 6.6 12 0z';
/** Sparkles and a little confetti behind the pillars: fixed places, quiet. */
function Sky() {
  return (
    <div className="lb-sky" aria-hidden="true">
      {[[30, 16, 22, 0], [86, 46, 16, 1.4], [6, 70, 20, 2.6], [70, 12, 12, 3.4]].map(([x, y, s, d], i) => (
        <svg key={`s${i}`} className="lb-sp" viewBox="0 0 24 24" style={{ left: `${x}%`, top: `${y}%`, width: s, height: s, animationDelay: `${d}s` }}>
          <path fill="currentColor" d={STAR} />
        </svg>
      ))}
      {[[8, 28, 16, 6, 30, 0], [14, 52, 6, 6, 0, 1], [90, 22, 18, 6, -35, 1], [80, 70, 8, 8, 0, 0], [93, 58, 14, 5, 60, 1], [58, 8, 4, 18, 12, 0], [4, 88, 10, 10, 0, 0], [76, 30, 6, 6, 0, 1]].map(([x, y, w, h, r, g], i) => (
        <i key={`b${i}`} className={`lb-bit${g ? ' is-green' : ''}`} style={{ left: `${x}%`, top: `${y}%`, width: w, height: h, '--r': `${r}deg`, animationDelay: `${-i * 1.3}s` }} />
      ))}
    </div>
  );
}

let laneSeq = 0;
const nextKey = () => `lane-${(laneSeq += 1)}`;

function Lane({ lane, meId, hideOpenName, photoRef }) {
  const { p, kind, rank } = lane;
  const cls = [
    'lb-lane',
    `r${rank}`,
    kind === 'empty' && 'is-empty',
    kind === 'ghost' && 'is-ghost',
    lane.rise && 'rise',
    lane.arrived && 'arrived',
    lane.mover && 'mover',
    lane.passed && 'passed',
    lane.sink && 'sink',
  ]
    .filter(Boolean)
    .join(' ');
  const label = p ? `${ordinal(rank)} place: ${p.display_name}, ${plural(p.uploaded, 'upload')}` : kind === 'empty' ? `${ordinal(rank)} place is open` : undefined;
  return (
    <div className={cls} style={{ '--slot': SLOT[rank], '--h': HEIGHT[rank], '--dur': lane.dur ?? '1.2s' }} role={label ? 'group' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <div className="lb-pillar" style={lane.delay ? { animationDelay: lane.delay } : undefined}>
        {kind !== 'empty' && (
          <>
            <div className="lb-streaks" aria-hidden="true">
              <i />
              <i />
              <i />
            </div>
            <div className="lb-photo" ref={photoRef} aria-hidden="true">
              {p ? <Avatar id={p.profile_id} name={p.display_name} size={88} /> : <span className="lb-ghost-mark">?</span>}
              <span className="lb-rank">{rank}</span>
              {p && (
                <span className="lb-laurel">
                  <Laurel />
                </span>
              )}
              {p && p.profile_id === meId && <span className="lb-you">You</span>}
            </div>
          </>
        )}
        <div className={`lb-who${kind === 'empty' ? ' is-open' : ''}`}>
          {p && (
            <>
              <span className="lb-name">{p.display_name}</span>
              <CountUp className="lb-count" value={p.uploaded} run={lane.run} />
              <span className="lb-label">{p.uploaded === 1 ? 'upload' : 'uploads'}</span>
              <Split reels={p.reels} feed={p.feed} />
            </>
          )}
          {kind === 'empty' && !hideOpenName && <span className="lb-name">{ordinal(rank)} place is open</span>}
        </div>
      </div>
    </div>
  );
}

/**
 * scene: { mode: 'entrance' | 'takeover' | 'static', top, seen, news, bannerText, token }
 */
export function Podium({ scene, meId }) {
  const [lanes, setLanes] = useState([]);
  const [lights, setLights] = useState({ show: false, go: false, on: [false, false, false] });
  const [banner, setBanner] = useState(null); // { text, bye }
  const [swap, setSwap] = useState(false);
  const [mute, setMute] = useState(false);
  const [bits, setBits] = useState([]);
  const lanesRef = useRef(lanes);
  lanesRef.current = lanes;
  const timers = useRef([]);
  const photos = useRef(new Map());
  const pod = useRef(null);

  const later = (ms, fn) => timers.current.push(setTimeout(fn, Math.max(0, ms)));
  const clear = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };
  /** Keep a person's lane (no re-animation on a refresh); a new key for anybody new. */
  const keyOf = (id, fresh = false) => (!fresh && lanesRef.current.find((l) => l.p?.profile_id === id)?.key) || nextKey();
  const personLane = (p, rank, extra = {}, fresh = false) => ({ key: keyOf(p.profile_id, fresh), p, kind: 'person', rank, ...extra });
  const emptyLane = (rank, extra = {}) => ({ key: `open-${rank}`, p: null, kind: 'empty', rank, ...extra });

  function burst(id) {
    const el = photos.current.get(id);
    const box = pod.current;
    if (!el || !box) return;
    const a = box.getBoundingClientRect();
    const b = el.getBoundingClientRect();
    const x0 = b.left - a.left + b.width / 2;
    const y0 = b.top - a.top + b.height / 2;
    const pieces = Array.from({ length: 22 }, (_, i) => {
      const ang = -Math.PI / 2 + (Math.random() - 0.5) * 2.6;
      const dist = 70 + Math.random() * 110;
      return {
        id: `${Date.now()}-${i}`,
        style: {
          background: CONFETTI[i % CONFETTI.length],
          borderRadius: i % 3 === 0 ? '50%' : undefined,
          '--x0': `${x0}px`,
          '--y0': `${y0}px`,
          '--dx': `${(Math.cos(ang) * dist).toFixed(0)}px`,
          '--dy': `${(Math.sin(ang) * dist + 60).toFixed(0)}px`,
          '--rot': `${(Math.random() * 540 - 270).toFixed(0)}deg`,
          animationDelay: `${(Math.random() * 0.12).toFixed(2)}s`,
        },
      };
    });
    setBits(pieces);
    later(1800, () => setBits([]));
  }

  function drawStatic(top, bannerText) {
    setSwap(false);
    setMute(false);
    setLights({ show: false, go: false, on: [false, false, false] });
    setBanner(bannerText ? { text: bannerText, bye: false } : null);
    setLanes([1, 2, 3].map((rank) => (top[rank - 1] ? personLane(top[rank - 1], rank, { arrived: true }) : emptyLane(rank, { arrived: true }))));
  }

  function playEntrance(top) {
    const START = top.length ? 0.62 : 0;
    const token = `${Date.now()}`;
    setSwap(false);
    setMute(false);
    setBanner(null);
    setLanes(
      [1, 2, 3].map((rank) => {
        const motion = { rise: true, dur: `${RISE[rank]}s`, delay: `${START}s` };
        const p = top[rank - 1];
        return p ? personLane(p, rank, { ...motion, run: { ms: RISE[rank] * 1000, delay: START * 1000, token } }, true) : { ...emptyLane(rank, motion), key: nextKey() };
      }),
    );
    if (top.length) {
      setLights({ show: true, go: false, on: [false, false, false] });
      [0, 1, 2].forEach((i) => later(60 + i * 150, () => setLights((l) => ({ ...l, on: l.on.map((v, j) => (j === i ? true : v)) }))));
      later(START * 1000 - 60, () => setLights((l) => ({ ...l, go: true })));
      later(START * 1000 + 700, () => setLights({ show: false, go: false, on: [false, false, false] }));
    }
    [1, 2, 3].forEach((rank) => later((START + RISE[rank]) * 1000 - 120, () => setLanes((list) => list.map((l) => (l.rank === rank ? { ...l, arrived: true } : l)))));
  }

  function playTakeover(seen, top, news) {
    const byId = Object.fromEntries(top.map((p) => [p.profile_id, p]));
    setSwap(false);
    setMute(true); // only the ORDER was remembered, not the old numbers: they stay hidden until everybody has landed
    setBanner(null);
    setLights({ show: false, go: false, on: [false, false, false] });
    // 0 s: the podium in the order this person saw last time. Somebody who has left the top 3 is
    // an anonymous pillar ("?"): the page never shows who is 4th.
    const start = seen.slice(0, 3).map((id, i) => (byId[id] ? personLane(byId[id], i + 1, { arrived: true }, true) : { key: nextKey(), p: null, kind: 'ghost', rank: i + 1, arrived: true }));
    for (let r = seen.length + 1; r <= 3; r += 1) start.push(emptyLane(r));
    setLanes(start);

    // 0.70 s: the banner drops in; whoever moved up glows and gets speed lines
    later(700, () => {
      setBanner({ text: news ? news.text : 'The order has changed', bye: false });
      setLanes((list) =>
        list.map((l) => {
          if (l.kind !== 'person') return l;
          const i = top.findIndex((p) => p.profile_id === l.p.profile_id);
          const was = seen.indexOf(l.p.profile_id);
          return { ...l, mover: was > i, passed: was < i };
        }),
      );
    });
    // 1.00 s: everybody slides to the new place and height (1.25 s); somebody new rises from the ground
    later(1000, () => {
      setSwap(true);
      setLanes((list) => {
        const next = list
          .map((l) => ({ ...l, arrived: false, sink: l.kind === 'ghost' ? true : l.sink }))
          .filter((l) => !(l.kind === 'empty' && top[l.rank - 1]));
        top.forEach((p, i) => {
          const at = next.findIndex((l) => l.kind === 'person' && l.p.profile_id === p.profile_id);
          if (at >= 0) next[at] = { ...next[at], rank: i + 1, p };
          else next.push(personLane(p, i + 1, { rise: true, mover: true, dur: '1.1s', delay: '.25s' }, true));
        });
        return next;
      });
    });
    // 2.30 s: landing: glow and dimming end, numbers count up, the laurel spins onto the leader, confetti
    later(2300, () => {
      const token = `${Date.now()}`;
      setLanes((list) =>
        list
          .filter((l) => l.kind !== 'ghost')
          .map((l) => ({ ...l, mover: false, passed: false, rise: false, delay: undefined, arrived: true, run: l.kind === 'person' ? { ms: 700, delay: 0, token } : l.run })),
      );
      setSwap(false);
      setMute(false);
      if (news) burst(news.id);
    });
    // 7.50 s: the banner leaves
    later(7500, () => setBanner((b) => (b ? { ...b, bye: true } : b)));
    later(8020, () => setBanner(null));
  }

  useLayoutEffect(() => {
    if (!scene) return undefined;
    clear();
    if (scene.mode === 'takeover') playTakeover(scene.seen, scene.top, scene.news);
    else if (scene.mode === 'entrance') playEntrance(scene.top);
    else drawStatic(scene.top, scene.bannerText);
    return clear;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene?.token]);

  useEffect(() => clear, []);

  const top = scene?.top ?? [];
  const tie = hasTie(top);
  return (
    <section ref={pod} className="lb-podium" aria-label="Top 3 this month">
      <Sky />
      <div className={`lb-lights${lights.show ? ' show' : ''}${lights.go ? ' go' : ''}`} aria-hidden="true">
        {lights.on.map((on, i) => (
          <i key={i} className={on ? 'on' : undefined} />
        ))}
      </div>
      {banner && (
        <div className={`lb-banner${banner.bye ? ' bye' : ''}`} role="status">
          <span className="lb-tag">Takeover</span>
          <b>{banner.text}</b>
        </div>
      )}
      <div className={`lb-lanes${swap ? ' swap' : ''}${mute ? ' mute' : ''}`}>
        {lanes.map((lane) => (
          <Lane
            key={lane.key}
            lane={lane}
            meId={meId}
            hideOpenName={!top.length}
            photoRef={(el) => {
              if (!lane.p) return;
              if (el) photos.current.set(lane.p.profile_id, el);
              else if (photos.current.get(lane.p.profile_id) === el) photos.current.delete(lane.p.profile_id);
            }}
          />
        ))}
      </div>
      {scene && !top.length && (
        <div className="lb-none">
          <b>No uploads yet this month</b>
          The first upload takes the lead.
        </div>
      )}
      {tie && <p className="lb-tie">Same number of uploads? Whoever reached it first stays in front.</p>}
      {bits.map((b) => (
        <i key={b.id} className="lb-confetti" style={b.style} aria-hidden="true" />
      ))}
    </section>
  );
}
