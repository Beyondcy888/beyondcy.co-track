// The race (update v9, file 02): ONLY the top 3, ever, as three stick-figure runners whose heads
// are the people's photos. They run in place while the world moves past: 1st in front (furthest
// right) carrying the trophy, 2nd in the middle, 3rd at the back. Four ways to show it:
//   entrance  every time the page opens: the runners run in from the left
//   change    plays once per person, when somebody stands higher than they last saw: a change of
//             leader is the trip and the trophy (5a), anything behind the leader a plain overtake (5b).
//             It waits until the race is really in view, and only then counts as watched (v11)
//   quiet     a refresh where nothing moved up: everybody simply stands at their place, running
//   still     reduced motion: one picture, mid-stride
// One requestAnimationFrame loop draws everything and stops while the card is off-screen or the tab
// is hidden. The choreography is a GSAP timeline over plain numbers, stepped by that same loop.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { gsap } from 'gsap';
import { useAppDataOptional } from '../data/AppDataProvider.jsx';
import { initialOf, toneIndex } from '../lib/avatar.js';
import { prefersReducedMotion } from '../lib/motion.js';
import { TrophyShape } from './art.jsx';
import { Card, Num, Split, useOnScreen, useWidth } from './lbBits.jsx';
import { hasTie, ordinal, plural } from './lbText.js';
import { bezier, joints, PLACE_X, planChange, SIZE, START_PHASE, STRIDE } from './raceMath.js';

const TEXT = '#EEECF4';
const DIM = '#9A96AB';
const TWO_PI = Math.PI * 2;
const RACE_EASE = bezier(0.22, 0.9, 0.3, 1);
// the letter avatars' tones (avatar.css), for a head without a photo
const TONES = [['#4d2c3a', '#f3c8d6'], ['#1d4442', '#a8e2d9'], ['#4b401d', '#ecdba0'], ['#4d2745', '#f1c1e2'], ['#4e2e25', '#f1cabb'], ['#45403a', '#e8dfd0']];
const mix = (a, b, w) => a + (b - a) * w;
/** A change starts after everybody has been running at their old place for this long, in view (s). */
const LEAD_IN = 0.7;
/** Is (nearly) all of the scene on the screen? */
function inView(el) {
  if (!el) return false;
  const r = el.getBoundingClientRect();
  return Math.min(r.bottom, window.innerHeight) - Math.max(r.top, 0) >= 0.92 * Math.min(r.height, window.innerHeight * 0.9);
}

/** The scene's own measures: a 1000-wide picture on desktop and tablet, real pixels on phones (02 §8). */
function geometry(mode, width) {
  if (mode === 'phone') {
    const W = Math.max(260, Math.round(width || 360));
    return { mode, W, H: 232, G: 206, k: 0.72, xs: [0.78 * W, 0.5 * W, 0.22 * W], tags: false, shapes: 2, lines: 3 };
  }
  if (mode === 'tablet') return { mode, W: 1000, H: 302, G: 270, k: 1, xs: PLACE_X, tags: false, shapes: 3, lines: 5 };
  return { mode, W: 1000, H: 340, G: 270, k: 1, xs: PLACE_X, tags: true, shapes: 3, lines: 5 };
}

const pt = (p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`;

function Head({ person, ghost, url, isMe }) {
  const [failed, setFailed] = useState(false);
  const tone = TONES[toneIndex(person?.profile_id ?? '?')];
  return (
    <>
      <circle r={SIZE.head} fill={ghost ? '#4b4959' : tone[0]} />
      <text className="rc-initial" y="9" textAnchor="middle" fill={ghost ? '#9a96ab' : tone[1]}>
        {ghost ? '?' : initialOf(person?.display_name)}
      </text>
      {!ghost && url && !failed && <image href={url} x={-SIZE.head} y={-SIZE.head} width={SIZE.head * 2} height={SIZE.head * 2} clipPath="url(#rc-head-clip)" preserveAspectRatio="xMidYMid slice" onError={() => setFailed(true)} />}
      <circle className="rc-ring" r={SIZE.head + 1.5} />
      {isMe && !ghost && (
        <g className="rc-you" transform={`translate(0 ${-SIZE.head - 16})`}>
          <rect x="-19" y="-10" width="38" height="20" rx="10" />
          <text y="4.500" textAnchor="middle">
            You
          </text>
        </g>
      )}
    </>
  );
}

/**
 * scene: { mode: 'entrance' | 'change' | 'quiet' | 'still' | 'update', top, seen, news, first, token }
 * ('update': the same order as on screen, only the numbers may differ; 'first': the page was just opened.)
 * onWatched(): the change has just been acted out in view.
 */
export function Race({ scene, meId, mode, onWatched }) {
  const app = useAppDataOptional();
  const card = useRef(null);
  const stage = useRef(null);
  const width = useWidth(stage);
  const onScreen = useOnScreen(card);
  const geo = geometry(mode, width);
  const geoKey = `${geo.mode}-${geo.W}`;

  // who is drawn: list [{ key, id, ghost }]; `plan` when a change is to be acted out; `resized` when only the scene's size changed
  const [cast, setCast] = useState({ v: 0, list: [], plan: null, scene: null, resized: false });
  const [people, setPeople] = useState({}); // id → the person, as in `top`
  const [order, setOrder] = useState([]); // the order shown by the tags and chips: [{ id, ghost }]
  const [mute, setMute] = useState(false); // numbers hidden while a change plays (only the order was remembered)
  const [pill, setPill] = useState(null); // { text, bye }

  const els = useRef(new Map()); // actor key → { g, body, far, mid, arm, head, ring, streak, tag, count }
  const fx = useRef({}); // the shared pieces: trophy, dust, lines, …
  const st = useRef({ actors: new Map(), trophy: {}, t: 0, tl: null, tl0: 0, tlEnd: 0, last: 0, boost: 1, dust: [], lines: [], spark: null, bump: null, raf: 0, waiting: false, seenFor: 0 });
  const timers = useRef([]);
  const sceneRef = useRef(scene);
  sceneRef.current = scene;
  const watchedRef = useRef(onWatched);
  watchedRef.current = onWatched;

  const later = (ms, fn) => timers.current.push(setTimeout(fn, ms));
  const reg = (key, name) => (el) => {
    if (!el) return;
    const o = els.current.get(key) ?? {};
    o[name] = el;
    els.current.set(key, o);
  };

  // ------------------------------------------------------------------ drawing one frame
  function drawActor(a) {
    const e = els.current.get(a.key);
    if (!e?.g) return;
    const J = joints(a);
    a.J = J;
    const g = st.current.geo;
    e.g.setAttribute('transform', `translate(${a.x.toFixed(1)} ${(g.G + a.y).toFixed(1)}) scale(${g.k})`);
    e.body.setAttribute('opacity', (a.alpha * a.dim).toFixed(2));
    e.far.setAttribute('d', `M${pt(J.shoulder)}L${pt(J.elbowFar)}L${pt(J.handFar)}M${pt(J.hip)}L${pt(J.kneeFar)}L${pt(J.footFar)}`);
    e.mid.setAttribute('d', `M${pt(J.hip)}L${pt(J.shoulder)}M${pt(J.hip)}L${pt(J.kneeNear)}L${pt(J.footNear)}`);
    e.arm.setAttribute('d', `M${pt(J.shoulder)}L${pt(J.elbowNear)}L${pt(J.handNear)}`);
    const shake = a.shake ? Math.sin(a.shake * Math.PI * 6) * 5 * a.shake : 0;
    e.head.setAttribute('transform', `translate(${(J.head[0] + shake).toFixed(1)} ${J.head[1].toFixed(1)})`);
    e.streak.setAttribute('opacity', a.streak.toFixed(2));
    const first = a.ring > 0.5;
    if (e.ringOn !== first) {
      e.ringOn = first;
      e.ring?.classList.toggle('is-first', first);
    }
    if (e.tag) {
      const px = (a.x / g.W) * (stage.current?.clientWidth ?? g.W);
      e.tag.style.transform = `translateX(${px.toFixed(1)}px) translateX(-50%)`;
      e.tag.style.opacity = a.tagW.toFixed(2);
    }
    if (e.count) {
      const n = String(Math.round(a.count));
      if (e.countText !== n) {
        e.countText = n;
        e.count.textContent = n;
      }
    }
  }

  function handOf(a) {
    const g = st.current.geo;
    const J = a.J ?? joints(a);
    return { x: a.x + J.handNear[0] * g.k, y: g.G + a.y + J.handNear[1] * g.k };
  }

  function drawTrophy() {
    const s = st.current;
    const tr = s.trophy;
    const el = fx.current.trophy;
    if (!el) return;
    const g = s.geo;
    let x = tr.x;
    let y = tr.y;
    let rot = tr.rot + tr.wob;
    let sx = 1;
    if (tr.fly) {
      // the arc: up and forward, one full tumble and then half a spin, so it lands upright
      const u = tr.u;
      x = mix(tr.x0, tr.x1, u);
      y = mix(tr.y0, g.G, u) - 4 * 165 * g.k * u * (1 - u);
      rot = Math.min(1, u / 0.7) * 360;
      sx = Math.cos(Math.max(0, (u - 0.7) / 0.3) * Math.PI);
    } else if (tr.holder) {
      const a = s.actors.get(tr.holder);
      if (a) {
        const h = handOf(a);
        x = mix(tr.x, h.x, tr.attach);
        y = mix(tr.y, h.y, tr.attach);
        rot = (a.lean - 10) * 0.5 * tr.attach;
      }
    } else if (tr.turn) {
      sx = 0.66 + 0.34 * Math.cos(s.t * 0.9); // nobody yet: the trophy stands on the track, turning slowly
    }
    el.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${rot.toFixed(1)}) scale(${(g.k * sx).toFixed(3)} ${g.k})`);
    el.setAttribute('opacity', tr.alpha);
  }

  function spawnDust(x, big = false) {
    const s = st.current;
    const d = s.dust.find((p) => !p.on) ?? s.dust[0];
    if (!d) return;
    Object.assign(d, { on: true, t: 0, x, r: big ? 9 : 4, life: big ? 0.6 : 0.4, big });
  }
  function sparkle() {
    const s = st.current;
    const el = fx.current.trophy;
    if (!el) return;
    const m = /translate\(([-\d.]+) ([-\d.]+)\)/.exec(el.getAttribute('transform') ?? '');
    if (m) s.spark = { t: 0, x: Number(m[1]), y: Number(m[2]) - 22 * s.geo.k };
  }

  function drawWorld(dt) {
    const s = st.current;
    const g = s.geo;
    const f = fx.current;
    f.bg?.setAttribute('transform', `translate(${(-((s.t * 30) % (g.W + 360))).toFixed(1)} 0)`);
    f.dashes?.setAttribute('transform', `translate(${(-((s.t * 240) % 64)).toFixed(1)} 0)`);
    s.lines.forEach((l, i) => {
      const el = f.lines?.[i];
      if (!el) return;
      l.x -= l.v * dt;
      if (l.x + l.len < 0) Object.assign(l, { x: g.W + (Math.random() * g.W * 0.9) / s.boost, y: 26 + Math.random() * (g.G - 70), len: 40 + Math.random() * 80, v: (420 + Math.random() * 180) * (g.mode === 'phone' ? 0.6 : 1) });
      el.setAttribute('x1', l.x.toFixed(1));
      el.setAttribute('x2', (l.x + l.len).toFixed(1));
      el.setAttribute('y1', l.y.toFixed(1));
      el.setAttribute('y2', l.y.toFixed(1));
    });
    s.dust.forEach((d, i) => {
      const el = f.dust?.[i];
      if (!el) return;
      if (!d.on) return el.setAttribute('opacity', 0);
      d.t += dt;
      if (d.t >= d.life) {
        d.on = false;
        return el.setAttribute('opacity', 0);
      }
      const p = d.t / d.life;
      el.setAttribute('cx', (d.x - p * 26).toFixed(1));
      el.setAttribute('cy', (g.G - 3 - p * (d.big ? 10 : 5)).toFixed(1));
      el.setAttribute('r', (d.r * (0.6 + p)).toFixed(1));
      return el.setAttribute('opacity', ((1 - p) * 0.42).toFixed(2));
    });
    if (f.spark) {
      const sp = s.spark;
      if (sp) {
        sp.t += dt;
        const p = Math.min(1, sp.t / 0.6);
        f.spark.setAttribute('opacity', (1 - p).toFixed(2));
        f.spark.setAttribute('transform', `translate(${sp.x.toFixed(1)} ${sp.y.toFixed(1)}) scale(${(g.k * (0.35 + p * 1.15)).toFixed(2)})`);
        if (p >= 1) s.spark = null;
      } else f.spark.setAttribute('opacity', 0);
    }
    if (f.bump) {
      const b = s.bump;
      if (b) {
        b.t += dt;
        const p = Math.min(1, b.t / 0.45);
        f.bump.setAttribute('opacity', (1 - p).toFixed(2));
        f.bump.setAttribute('transform', `translate(${(b.x - p * 60).toFixed(1)} ${g.G}) scale(${(g.k * (0.7 + p * 0.6)).toFixed(2)})`);
        if (p >= 1) s.bump = null;
      } else f.bump.setAttribute('opacity', 0);
    }
  }

  function draw(dt) {
    const s = st.current;
    s.t += dt;
    if (s.waiting) {
      // a change waits for its viewer: everybody runs at the old places until the race is in view
      s.seenFor = inView(stage.current) ? s.seenFor + dt : 0;
      s.waiting = s.seenFor < LEAD_IN;
      s.tl0 = s.t;
    }
    if (s.tl) s.tl.time(s.t - s.tl0);
    drawWorld(dt);
    s.actors.forEach((a) => {
      const before = a.phase;
      a.phase += ((dt * TWO_PI) / a.T) * a.speed;
      // a puff at the back foot each time a leg pushes off (its phase passes π/2)
      if (a.speed > 0.2 && a.x > 0 && a.x < s.geo.W) {
        const lap = (p) => Math.floor((p - Math.PI / 2) / Math.PI);
        if (lap(a.phase) !== lap(before)) spawnDust(a.x - 22 * s.geo.k);
      }
      drawActor(a);
    });
    drawTrophy();
  }

  // ------------------------------------------------------------------ the loop (paused off-screen)
  useEffect(() => {
    const s = st.current;
    if (prefersReducedMotion() || !onScreen) return undefined;
    s.last = 0;
    const frame = (now) => {
      const dt = s.last ? Math.min(0.05, (now - s.last) / 1000) : 0;
      s.last = now;
      draw(dt);
      s.raf = requestAnimationFrame(frame);
    };
    s.raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(s.raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onScreen]);

  // ------------------------------------------------------------------ a new scene: who is drawn
  useLayoutEffect(() => {
    if (!scene) return;
    const top = scene.top;
    setPeople(Object.fromEntries(top.map((p) => [p.profile_id, p])));
    if (scene.mode === 'update') {
      // the same order: the numbers roll to their new values, nothing else moves
      st.current.actors.forEach((a) => {
        const p = top.find((x) => x.profile_id === a.id);
        if (p && !a.ghost) gsap.to(a, { count: p.uploaded, duration: 0.5, ease: 'power2.out', overwrite: 'auto' });
      });
      return;
    }
    const ids = top.map((p) => p.profile_id);
    let list;
    let plan = null;
    if (scene.mode === 'change') {
      plan = planChange(scene.seen, ids);
      // whoever moves up runs past on the near side: drawn last, in front
      const up = (x) => (x.from === null || (x.to !== null && x.to < x.from) ? 1 : 0);
      list = [...plan.actors].sort((a, b) => up(a) - up(b)).map((x) => ({ key: `${scene.token}:${x.id}`, id: x.id, ghost: x.to === null }));
    } else {
      list = [...ids].reverse().map((id) => ({ key: `${scene.token}:${id}`, id, ghost: false }));
    }
    els.current = new Map();
    setCast((c) => ({ v: c.v + 1, list, plan, scene, resized: false }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene?.token]);

  // a different size of scene (phone ↔ desktop, or a phone turned): everybody at their place, quietly
  const lastGeo = useRef(geoKey);
  useLayoutEffect(() => {
    if (lastGeo.current === geoKey) return;
    lastGeo.current = geoKey;
    setCast((c) => ({ ...c, v: c.v + 1, resized: true }));
  }, [geoKey]);

  // ------------------------------------------------------------------ … and what they do
  useLayoutEffect(() => {
    const s = st.current;
    const sc = cast.scene;
    if (!sc || !cast.v) return undefined;
    // a resize while a scene is still playing starts that scene again at the new size; afterwards
    // everybody simply stands at their place
    const settled = cast.resized && s.tl && s.t - s.tl0 > s.tlEnd;
    const g = geometry(mode, stage.current?.clientWidth ?? width);
    s.geo = g;
    s.tl?.kill();
    s.tl = null;
    timers.current.forEach(clearTimeout);
    timers.current = [];
    s.actors = new Map();
    s.boost = 1;
    s.spark = null;
    s.bump = null;
    s.dust = Array.from({ length: 12 }, () => ({ on: false }));
    s.lines = Array.from({ length: g.lines }, () => ({ x: Math.random() * g.W, y: 26 + Math.random() * (g.G - 70), len: 40 + Math.random() * 80, v: (420 + Math.random() * 180) * (g.mode === 'phone' ? 0.6 : 1) }));
    // a refresh since then has the same order (or this would be a new scene), but maybe newer numbers
    const top = sceneRef.current?.mode === 'update' ? sceneRef.current.top : sc.top;
    const k = g.k;
    const off = -130 * k;
    const still = prefersReducedMotion();
    const modeNow = still ? 'still' : settled ? 'quiet' : sc.mode;
    s.waiting = modeNow === 'change' && Boolean(cast.plan);
    s.seenFor = 0;
    const person = (id) => top.find((p) => p.profile_id === id);
    const actor = (c, place) => {
      const a = { key: c.key, id: c.id, ghost: c.ghost, T: STRIDE[place] ?? 0.56, phase: START_PHASE[place] ?? 0, speed: 1, x: g.xs[place] ?? off, y: 0, lean: 10, pitch: 0, trip: 0, hold: 0, scoop: 0, dim: 1, alpha: 1, streak: 0, tagW: 0, count: 0, shake: 0, ring: 0 };
      s.actors.set(c.key, a);
      return a;
    };
    const tr = (s.trophy = { holder: null, x: g.W / 2, y: g.G, rot: 0, wob: 0, attach: 1, alpha: 1, fly: 0, u: 0, turn: false });
    const tl = gsap.timeline({ paused: true });
    const newOrder = top.map((p) => ({ id: p.profile_id, ghost: false }));

    if (!top.length && modeNow !== 'change') {
      // nobody yet: no runners; the trophy stands on the track in the middle
      tr.turn = !still;
      setOrder([]);
      setMute(false);
    } else if (modeNow === 'change' && cast.plan) {
      const plan = cast.plan;
      const P = g.xs;
      const by = new Map();
      cast.list.forEach((c) => {
        const pa = plan.actors.find((x) => x.id === c.id);
        const a = actor(c, pa.from ?? pa.to);
        if (pa.from === null) a.x = off;
        by.set(c.id, { a, pa });
      });
      setOrder(sc.seen.slice(0, 3).map((id) => ({ id, ghost: !person(id) })));
      setMute(true);
      const settleAt = plan.leaderChange ? 3.6 : 2.3;
      const begin = plan.leaderChange ? 0.6 : 0.5;
      /** A plain move to the new place (5b): up = faster and leaning, back = drifting and dimmed, gone = off the left edge. */
      const move = ({ a, pa }) => {
        const toX = pa.to === null ? off * 1.5 : P[pa.to];
        const up = pa.from === null || (pa.to !== null && pa.to < pa.from);
        if (pa.to === null) {
          tl.to(a, { speed: 0.8, dim: 0.6, duration: 0.3 }, begin);
          tl.to(a, { x: toX, duration: 1.9 - begin + 0.3, ease: 'power1.in' }, begin);
        } else if (up) {
          tl.to(a, { lean: 18, speed: 1.25, streak: 1, duration: 0.2 }, begin);
          tl.to(a, { x: toX, duration: 1.9 - begin, ease: 'power1.inOut' }, begin);
          tl.to(a, { lean: 10, speed: 1, streak: 0, duration: 0.4 }, 1.9);
        } else if (toX !== a.x) {
          tl.to(a, { dim: 0.7, speed: 0.92, duration: 0.3 }, begin);
          tl.to(a, { x: toX, duration: 1.9 - begin, ease: 'power1.inOut' }, begin);
          tl.to(a, { dim: 1, speed: 1, duration: 0.4 }, 1.9);
        }
      };

      if (plan.leaderChange) {
        // 5a: the trip and the trophy
        const L = by.get(plan.oldLeader);
        const C = by.get(plan.challenger);
        by.forEach((x) => x !== L && x !== C && move(x));
        const l = L.a;
        const c = C.a;
        const lToX = L.pa.to === null ? off * 1.5 : P[L.pa.to];
        l.hold = 1;
        l.ring = 1;
        tr.holder = l.key;
        const landX = P[0] + 92 * k; // where the trophy comes down, a little ahead
        const fallX = Math.min(P[0] - 16 * k, g.W - 192 * k); // a phone is narrow: fall further back, so the head stays in the picture
        // 0.6: the challenger leans in, strides 25% faster and comes level with the leader by 1.6
        tl.to(c, { lean: 18, speed: 1.25, streak: 1, duration: 0.2 }, 0.6);
        tl.to(c, { x: P[0] - 26 * k, duration: 1.0, ease: 'power1.inOut' }, 0.6);
        // 1.6 → 2.1: the leader trips; the trophy leaves the hand and flies up and forward
        tl.call(() => (s.bump = { t: 0, x: P[0] + 20 * k }), [], 1.6);
        tl.call(() => (l.speed = 0), [], 1.6);
        tl.to(l, { trip: 1, duration: 0.18 }, 1.6);
        tl.to(l, { pitch: 75, duration: 0.5, ease: 'power2.in' }, 1.6);
        tl.to(l, { x: fallX, duration: 0.5, ease: 'power1.out' }, 1.6);
        tl.to(l, { hold: 0, ring: 0, duration: 0.12 }, 1.6);
        tl.call(
          () => {
            const h = handOf(l);
            Object.assign(tr, { holder: null, fly: 1, u: 0, x0: h.x, y0: h.y, x1: landX, x: landX, y: g.G, rot: 0, wob: 0 });
          },
          [],
          1.6,
        );
        tl.to(tr, { u: 1, duration: 0.5, ease: 'none' }, 1.6);
        // 2.1: flat on the ground (a bigger puff, a tiny bounce); the trophy lands upright and wobbles twice
        tl.call(
          () => {
            tr.fly = 0;
            spawnDust(l.x + 44 * k, true);
            spawnDust(landX - 8 * k);
          },
          [],
          2.1,
        );
        tl.to(l, { pitch: 88, duration: 0.06 }, 2.1);
        tl.fromTo(l, { y: -7 * k }, { y: 0, duration: 0.32, ease: 'bounce.out', immediateRender: false }, 2.1);
        tl.fromTo(tr, { wob: 11 }, { wob: 0, duration: 0.5, ease: 'elastic.out(1.2, 0.28)', immediateRender: false }, 2.1);
        tl.to(tr, { x: landX - 46 * k, duration: 0.3, ease: 'none' }, 2.1); // the ground carries both back
        tl.to(l, { x: P[0] - 112 * k, duration: 0.5, ease: 'none' }, 2.1);
        // 2.1 → 2.7: the challenger passes, dips to scoop the trophy up without stopping, lifts it overhead
        tl.to(c, { x: P[0] - 12 * k, duration: 0.8, ease: 'power1.inOut' }, 1.6);
        tl.to(c, { lean: 45, scoop: 1, duration: 0.14, ease: 'power2.out' }, 2.2);
        tl.call(() => Object.assign(tr, { holder: c.key, attach: 0 }), [], 2.36);
        tl.to(tr, { attach: 1, duration: 0.1 }, 2.36);
        tl.to(c, { lean: 12, scoop: 0, hold: 1, duration: 0.25, ease: 'power2.out' }, 2.45); // the torso was at 45° for 0.25 s
        // 2.7 → 3.4: the new leader runs on to 1st; sparkles; the head ring turns green
        tl.call(sparkle, [], 2.7);
        tl.to(c, { ring: 1, duration: 0.2 }, 2.7);
        tl.to(c, { x: P[0], lean: 10, speed: 1, streak: 0, duration: 0.7, ease: RACE_EASE }, 2.7);
        // 2.6 → 3.6: the old leader pushes up, shakes it off and runs again, settling into the new place
        tl.to(l, { pitch: 0, duration: 0.45, ease: 'back.out(1.6)' }, 2.6);
        tl.to(l, { trip: 0, duration: 0.4 }, 2.65);
        tl.call(() => (l.speed = 1.2), [], 2.85);
        tl.fromTo(l, { shake: 1 }, { shake: 0, duration: 0.36, ease: 'none', immediateRender: false }, 3.0);
        tl.to(l, { x: lToX, duration: 0.75, ease: 'power2.out' }, 2.85);
        tl.to(l, { speed: 1, dim: L.pa.to === null ? 0.6 : 1, duration: 0.3 }, 3.3);
      } else {
        // 5b / 5c: plain overtakes behind the leader; the leader keeps the trophy
        by.forEach(move);
        const lead = by.get(ids0(top));
        if (lead) {
          lead.a.hold = 1;
          lead.a.ring = 1;
          tr.holder = lead.a.key;
        }
      }
      // the overtake itself has been seen: from here on it counts as watched
      tl.call(() => watchedRef.current?.(), [], plan.leaderChange ? 2.7 : 1.9);
      // name tags reappear in the new places; the numbers count up
      tl.call(
        () => {
          setOrder(newOrder);
          setMute(false);
        },
        [],
        settleAt,
      );
      by.forEach(({ a, pa }) => {
        if (pa.to === null) return;
        tl.to(a, { tagW: 1, duration: 0.3 }, settleAt);
        tl.to(a, { count: person(a.id)?.uploaded ?? 0, duration: 0.7, ease: 'power2.out' }, settleAt);
      });
      s.boost = 1.4;
      tl.to(s, { boost: 1, duration: 0.4 }, settleAt - 0.4);
    } else {
      // entrance / quiet / still: everybody at (or running in to) their own place
      setOrder(newOrder);
      setMute(false);
      cast.list.forEach((c) => {
        const place = top.findIndex((p) => p.profile_id === c.id);
        if (place < 0) {
          actor(c, 2).x = off * 1.5; // somebody who has left the top 3: out of the picture
          return;
        }
        const a = actor(c, place);
        const p = top[place];
        if (place === 0) {
          a.hold = 1;
          a.ring = 1;
          tr.holder = a.key;
        }
        if (modeNow === 'entrance') {
          // 3rd runs in first, 2nd passes 3rd's place, 1st comes last and furthest (02 §4)
          const [t0, t1] = [[0.4, 2.1], [0.3, 1.8], [0.2, 1.5]][place];
          a.x = off;
          a.speed = 1.15;
          tl.to(a, { x: g.xs[place], duration: t1 - t0, ease: RACE_EASE }, t0);
          tl.to(a, { speed: 1, duration: 0.3 }, t1 - 0.3);
          tl.to(a, { tagW: 1, duration: 0.35 }, t1 - 0.45);
          tl.to(a, { count: p.uploaded, duration: t1 - t0, ease: 'power2.out' }, t0);
        } else {
          a.tagW = 1;
          a.count = p.uploaded;
          if (still) a.phase = 0.9 + place * 1.3; // one picture, mid-stride
        }
      });
      if (modeNow === 'entrance') {
        s.boost = 1.7; // denser speed lines while they run in
        tl.to(s, { boost: 1, duration: 0.4 }, 2.1);
        tl.call(sparkle, [], 2.1);
      }
    }

    // the one sentence in the scene: a pill at the top, for 7 seconds
    const tell = () => {
      setPill({ text: sc.news.text, bye: false });
      later(7000, () => setPill((p) => (p ? { ...p, bye: true } : p)));
      later(7500, () => setPill(null));
    };
    if (!(sc.news && (s.waiting || (still && sc.pill)))) setPill(null);
    else if (still) tell();
    else {
      setPill(null);
      tl.call(tell, [], 0.05); // together with the change, not while it waits
      // the page was just opened and the race is (partly) below the edge of the screen: bring it into view
      if (sc.first) later(500, () => s.waiting && !inView(stage.current) && card.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }));
    }

    s.tl = tl;
    s.tl0 = s.t;
    s.tlEnd = tl.duration();
    draw(0);
    return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cast.v]);

  useEffect(
    () => () => {
      st.current.tl?.kill();
      timers.current.forEach(clearTimeout);
    },
    [],
  );

  const top = scene?.top ?? [];
  const tie = hasTie(top);
  const placeOf = (id) => order.findIndex((o) => o.id === id);
  const lineH = geo.H - geo.G;

  return (
    <Card name="race" index={1} innerRef={card} className={`is-${geo.mode}`} aria-label="Top 3 this month">
      <div className="rc-stage" ref={stage} style={{ aspectRatio: `${geo.W} / ${geo.H}` }}>
        <svg className="rc-svg" viewBox={`0 0 ${geo.W} ${geo.H}`} aria-hidden="true" focusable="false">
          <defs>
            <clipPath id="rc-head-clip">
              <circle r={SIZE.head} />
            </clipPath>
            <linearGradient id="rc-glass" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#8F7CF7" />
              <stop offset="1" stopColor="#4F5BD5" />
            </linearGradient>
          </defs>
          {/* far background: a glass panel, a round blob, a thick arc, drifting slowly (file 06, no. 8) */}
          <g ref={(el) => (fx.current.bg = el)} className="rc-bg">
            {[0, 1].map((n) => (
              <g key={n} transform={`translate(${n * (geo.W + 360)} 0)`}>
                <rect x={geo.W * 0.12} y={geo.G - 190 * geo.k} width={150 * geo.k} height={130 * geo.k} rx={26 * geo.k} fill="url(#rc-glass)" opacity=".3" transform={`rotate(-9 ${geo.W * 0.12 + 75} ${geo.G - 120})`} />
                <circle cx={geo.W * 0.56} cy={geo.G - 150 * geo.k} r={54 * geo.k} fill="#9ECD59" opacity=".25" />
                {geo.shapes > 2 && <path d={`M${geo.W * 0.92 - 70} ${geo.G - 86}a70 70 0 01140 0`} fill="none" stroke="#9ECD59" strokeWidth="20" strokeLinecap="round" opacity=".25" />}
              </g>
            ))}
          </g>
          {/* the track: the ground line, and under it two rows of lane dashes that move right to left */}
          <line className="rc-ground" x1="0" y1={geo.G} x2={geo.W} y2={geo.G} />
          <g ref={(el) => (fx.current.dashes = el)} className="rc-dashes">
            <line x1="0" y1={geo.G + lineH * 0.14 + 3} x2={geo.W + 128} y2={geo.G + lineH * 0.14 + 3} />
            <line x1="32" y1={geo.G + lineH * 0.32 + 5} x2={geo.W + 160} y2={geo.G + lineH * 0.32 + 5} opacity=".6" />
          </g>
          <g className="rc-lines">
            {Array.from({ length: geo.lines }, (_, i) => (
              <line key={`${geoKey}-${i}`} ref={(el) => ((fx.current.lines ??= [])[i] = el)} />
            ))}
          </g>
          <g className="rc-dust">
            {Array.from({ length: 12 }, (_, i) => (
              <circle key={i} ref={(el) => ((fx.current.dust ??= [])[i] = el)} opacity="0" />
            ))}
          </g>
          <path ref={(el) => (fx.current.bump = el)} className="rc-bump" d="M-9 -3l-7 -8M0 -5v-11M9 -3l7 -8" opacity="0" />
          {cast.list.map((c) => {
            const p = people[c.id];
            return (
              <g key={c.key} ref={reg(c.key, 'g')} className={`rc-runner${c.ghost ? ' is-ghost' : ''}`}>
                <g ref={reg(c.key, 'streak')} className="rc-streaks" opacity="0">
                  <line x1="-118" y1="-96" x2="-52" y2="-96" />
                  <line x1="-140" y1="-70" x2="-62" y2="-70" />
                  <line x1="-108" y1="-44" x2="-46" y2="-44" />
                </g>
                <g ref={reg(c.key, 'body')}>
                  <path ref={reg(c.key, 'far')} className="rc-limb" stroke={DIM} />
                  <path ref={reg(c.key, 'mid')} className="rc-limb" stroke={TEXT} />
                  <g ref={reg(c.key, 'head')}>
                    <g ref={reg(c.key, 'ring')} className="rc-head">
                      <Head person={p} ghost={c.ghost} url={c.ghost ? null : app?.photoUrls?.[c.id] ?? null} isMe={c.id === meId} />
                    </g>
                  </g>
                  <path ref={reg(c.key, 'arm')} className="rc-limb" stroke={TEXT} />
                </g>
              </g>
            );
          })}
          <g ref={(el) => (fx.current.trophy = el)} className="rc-trophy">
            <TrophyShape />
          </g>
          <g ref={(el) => (fx.current.spark = el)} className="rc-spark" opacity="0">
            {Array.from({ length: 8 }, (_, i) => (
              <rect key={i} x="-2" y="-30" width="4" height="9" rx="2" transform={`rotate(${i * 45})`} fill={i % 2 ? '#F2C76B' : '#EEECF4'} />
            ))}
          </g>
        </svg>

        {/* name tags under the runners (desktop): they follow their runner */}
        {geo.tags && (
          <div className={`rc-tags${mute ? ' is-mute' : ''}`} style={{ top: `${((geo.G + 16) / geo.H) * 100}%` }}>
            {cast.list
              .filter((c) => !c.ghost && people[c.id])
              .map((c) => {
                const p = people[c.id];
                const place = placeOf(c.id);
                return (
                  <div key={c.key} ref={reg(c.key, 'tag')} className={`rc-tag${place === 0 ? ' is-first' : ''}`}>
                    <div className="rc-tag-who">
                      <span className="rc-place mono">{place >= 0 ? place + 1 : ''}</span>
                      <span className="rc-name">{p.display_name}</span>
                    </div>
                    <div className="rc-tag-n">
                      <b ref={reg(c.key, 'count')} className="rc-count mono" />
                      <Split reels={p.reels} feed={p.feed} />
                    </div>
                  </div>
                );
              })}
          </div>
        )}

        {pill && (
          <div className={`rc-pill${pill.bye ? ' is-bye' : ''}`} role="status">
            {pill.text}
          </div>
        )}
        {scene && !top.length && <p className="rc-none">No uploads yet this month</p>}
      </div>

      {/* phones and tablets: a row of three equal chips under the scene, 1st · 2nd · 3rd */}
      {!geo.tags && order.length > 0 && (
        <ol className={`rc-chips${mute ? ' is-mute' : ''}`} style={{ '--slots': 3 }}>
          {order.map((o, i) => {
            const p = o.ghost ? null : people[o.id];
            return (
              <li key={o.id} className={`rc-chip${i === 0 ? ' is-first' : ''}`} style={{ transform: `translateX(${i * 100}%)` }} aria-label={p ? `${ordinal(i + 1)} place: ${p.display_name}, ${plural(p.uploaded, 'upload')}` : undefined}>
                <span className="rc-chip-in">
                  <span className="rc-place mono">{i + 1}</span>
                  <span className="rc-name">{p ? (o.id === meId ? `${p.display_name} (you)` : p.display_name) : '?'}</span>
                  {p && <Num className="rc-count mono" value={p.uploaded} run={!mute} ms={700} />}
                </span>
              </li>
            );
          })}
        </ol>
      )}

      {/* for screen readers: the order in words (the scene itself is a picture) */}
      <ol className="sr-only">
        {top.map((p, i) => (
          <li key={p.profile_id}>
            {ordinal(i + 1)} place: {p.profile_id === meId ? `${p.display_name} (you)` : p.display_name}, {plural(p.uploaded, 'upload')}, {plural(p.reels, 'reel')} and {p.feed} feed
          </li>
        ))}
      </ol>
      {tie && <p className="rc-tie">Same number of uploads? Whoever reached it first stays in front.</p>}
    </Card>
  );
}

const ids0 = (top) => top[0]?.profile_id;
