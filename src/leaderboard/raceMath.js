// The race's arithmetic (update v9, file 02): the run cycle, the figure's joints, and who goes
// where when the order changes. Pure functions, tested in raceMath.test.js; Race.jsx draws them.

const D = Math.PI / 180;
const mix = (a, b, w) => a + (b - a) * w;

/** Sizes of a runner at scale 1 (02 §2). */
export const SIZE = { head: 26, torso: 52, thigh: 34, shin: 34, upperArm: 26, foreArm: 24, hip: 62, neck: 30 };
/** x of 1st, 2nd, 3rd in the 1000-wide scene, and their stride times (02 §1). */
export const PLACE_X = [720, 480, 250];
export const STRIDE = [0.52, 0.56, 0.6];
/** The three must not be in step: 0, 0.33 and 0.66 of a stride. */
export const START_PHASE = [0, 0.33, 0.66].map((f) => f * 2 * Math.PI);

/** cubic-bezier(x1, y1, x2, y2) as a function of time 0 → 1 (the CSS timing function). */
export function bezier(x1, y1, x2, y2) {
  const curve = (t, a, b) => 3 * a * (1 - t) * (1 - t) * t + 3 * b * (1 - t) * t * t + t * t * t;
  return (x) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 24; i += 1) {
      const mid = (lo + hi) / 2;
      if (curve(mid, x1, x2) < x) lo = mid;
      else hi = mid;
    }
    return curve((lo + hi) / 2, y1, y2);
  };
}

/**
 * The run cycle, exactly as written in 02 §3. Angles in degrees from "straight down", positive =
 * toward the front. `phi` is the near-side leg's phase; the far-side leg is half a stride later.
 */
export function runAngles(phi) {
  const leg = (p) => {
    const thigh = 40 * Math.sin(p);
    const knee = 10 + 75 * Math.max(0, Math.cos(p)); // bent while the leg swings forward, almost straight while it pushes
    return { thigh, shin: thigh - knee };
  };
  // each arm swings opposite to the leg on its own side
  const arm = (p) => {
    const upper = 35 * Math.sin(p + Math.PI);
    return { upper, fore: upper + 85 };
  };
  return {
    near: leg(phi),
    far: leg(phi + Math.PI),
    armNear: arm(phi),
    armFar: arm(phi + Math.PI),
    bob: -5 * (0.5 - 0.5 * Math.cos(2 * phi)), // two small rises per stride
  };
}

/** The trophy is held up in the near-side hand: that arm does not swing (02 §2). */
const HOLD = { upper: 130, fore: 165 };
/** Tripped: arms flung out, legs trailing. */
const TRIP = { near: { thigh: 28, shin: 6 }, far: { thigh: -42, shin: -96 }, armNear: { upper: 112, fore: 150 }, armFar: { upper: -72, fore: -14 } };
/** Scooping the trophy up: a deep knee bend, the near hand down and forward. */
const SCOOP = { knee: 48, arm: { upper: 34, fore: 22 } };

/**
 * Where every joint is, in the runner's own space: x forward, y DOWN, (0, 0) = the ground under
 * the hip. `a`: { phase, lean (deg forward, 10 normally), pitch (deg the whole body has fallen
 * forward), trip, hold, scoop (0 → 1 blends into those poses) }.
 * Ground lock: after the pose the whole figure is lifted by however far its lowest point is below
 * the ground line (for a run that is the lower foot).
 */
export function joints(a) {
  const R = runAngles(a.phase);
  const pose = { near: { ...R.near }, far: { ...R.far }, armNear: { ...R.armNear }, armFar: { ...R.armFar }, bob: R.bob };
  const trip = a.trip ?? 0;
  const scoop = a.scoop ?? 0;
  const hold = a.hold ?? 0;
  if (trip > 0) {
    for (const part of ['near', 'far', 'armNear', 'armFar']) for (const k of Object.keys(TRIP[part])) pose[part][k] = mix(pose[part][k], TRIP[part][k], trip);
    pose.bob = mix(pose.bob, 0, trip);
  }
  if (scoop > 0) {
    pose.near.shin -= SCOOP.knee * scoop;
    pose.far.shin -= SCOOP.knee * scoop;
    pose.armNear.upper = mix(pose.armNear.upper, SCOOP.arm.upper, scoop);
    pose.armNear.fore = mix(pose.armNear.fore, SCOOP.arm.fore, scoop);
  }
  if (hold > 0) {
    pose.armNear.upper = mix(pose.armNear.upper, HOLD.upper, hold);
    pose.armNear.fore = mix(pose.armNear.fore, HOLD.fore, hold);
  }

  const lean = (a.lean ?? 10) * D;
  const up = [Math.sin(lean), -Math.cos(lean)];
  const limb = (from, deg, len) => [from[0] + len * Math.sin(deg * D), from[1] + len * Math.cos(deg * D)];
  const hip = [0, -SIZE.hip + pose.bob];
  const shoulder = [hip[0] + SIZE.torso * up[0], hip[1] + SIZE.torso * up[1]];
  const head = [shoulder[0] + SIZE.neck * up[0], shoulder[1] + SIZE.neck * up[1]];
  const kneeNear = limb(hip, pose.near.thigh, SIZE.thigh);
  const footNear = limb(kneeNear, pose.near.shin, SIZE.shin);
  const kneeFar = limb(hip, pose.far.thigh, SIZE.thigh);
  const footFar = limb(kneeFar, pose.far.shin, SIZE.shin);
  const elbowNear = limb(shoulder, pose.armNear.upper, SIZE.upperArm);
  const handNear = limb(elbowNear, pose.armNear.fore, SIZE.foreArm);
  const elbowFar = limb(shoulder, pose.armFar.upper, SIZE.upperArm);
  const handFar = limb(elbowFar, pose.armFar.fore, SIZE.foreArm);
  const J = { hip, shoulder, head, kneeNear, footNear, kneeFar, footFar, elbowNear, handNear, elbowFar, handFar };

  const pitch = (a.pitch ?? 0) * D;
  if (pitch) {
    // the body pitches forward about the toes
    const px = 16;
    const cos = Math.cos(pitch);
    const sin = Math.sin(pitch);
    for (const p of Object.values(J)) {
      const dx = p[0] - px;
      const dy = p[1];
      p[0] = px + dx * cos - dy * sin;
      p[1] = dx * sin + dy * cos;
    }
  }
  let lowest = head[1] + SIZE.head - 4;
  for (const key of ['footNear', 'footFar', 'kneeNear', 'kneeFar', 'handNear', 'handFar', 'elbowNear', 'elbowFar', 'hip', 'shoulder']) lowest = Math.max(lowest, J[key][1]);
  const lift = Math.max(0, lowest);
  if (lift) for (const p of Object.values(J)) p[1] -= lift;
  return J;
}

/**
 * Who goes where when the order has changed (02 §5). `seen`: the ids in the order the person last
 * saw; `top`: the ids now. Each actor: { id, from, to } as place indexes (0 = 1st); from null =
 * new in the top 3 (runs in from the left); to null = left the top 3 (drawn with a plain grey head
 * and a "?", slides off: the page never shows who is 4th).
 * A change of leader (5a) has a `challenger` (the new 1st) and an `oldLeader`.
 */
export function planChange(seen, top) {
  const old = seen.slice(0, 3);
  const actors = old.map((id, from) => ({ id, from, to: top.includes(id) ? top.indexOf(id) : null }));
  top.forEach((id, to) => {
    if (!old.includes(id)) actors.push({ id, from: null, to });
  });
  const leaderChange = old.length > 0 && top.length > 0 && old[0] !== top[0];
  return { actors, leaderChange, challenger: leaderChange ? top[0] : null, oldLeader: leaderChange ? old[0] : null };
}
