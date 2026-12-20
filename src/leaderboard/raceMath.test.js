// The race's arithmetic (update v9, file 02 §3 and §5).
import { describe, expect, it } from 'vitest';
import { bezier, joints, planChange, runAngles, SIZE } from './raceMath.js';

const deg = Math.PI / 180;

describe('the race', () => {
  it('the run cycle is the formula of 02 §3', () => {
    const a = runAngles(Math.PI / 2); // the near leg is furthest forward, straight
    expect(a.near.thigh).toBeCloseTo(40, 6);
    expect(a.near.shin).toBeCloseTo(30, 6); // knee bend 10°
    expect(a.far.thigh).toBeCloseTo(-40, 6);
    expect(a.armNear.upper).toBeCloseTo(-35, 6); // each arm swings opposite to the leg on its own side
    expect(a.armNear.fore).toBeCloseTo(50, 6);
    expect(a.armFar.upper).toBeCloseTo(35, 6);
    const b = runAngles(0); // the near leg swings forward: bent 85°
    expect(b.near.thigh).toBeCloseTo(0, 6);
    expect(b.near.shin).toBeCloseTo(-85, 6);
    expect(b.far.shin).toBeCloseTo(-10, 6);
    expect(runAngles(Math.PI / 2).bob).toBeCloseTo(-5, 6); // two small rises per stride
    expect(runAngles(Math.PI).bob).toBeCloseTo(0, 6);
  });

  it('ground lock: the lower foot is never below the ground line, and limbs keep their lengths', () => {
    for (let i = 0; i < 48; i += 1) {
      const J = joints({ phase: (i / 48) * 2 * Math.PI });
      expect(Math.max(J.footNear[1], J.footFar[1])).toBeLessThanOrEqual(1e-9);
      expect(Math.hypot(J.kneeNear[0] - J.hip[0], J.kneeNear[1] - J.hip[1])).toBeCloseTo(SIZE.thigh, 6);
      expect(Math.hypot(J.footFar[0] - J.kneeFar[0], J.footFar[1] - J.kneeFar[1])).toBeCloseTo(SIZE.shin, 6);
      expect(Math.hypot(J.shoulder[0] - J.hip[0], J.shoulder[1] - J.hip[1])).toBeCloseTo(SIZE.torso, 6);
      // the torso leans 10° forward
      expect(Math.atan2(J.shoulder[0] - J.hip[0], J.hip[1] - J.shoulder[1]) / deg).toBeCloseTo(10, 6);
    }
  });

  it('the trophy arm does not swing: upper arm 130°, forearm 165°', () => {
    const at = (phase) => joints({ phase, hold: 1 });
    const a = at(0.3);
    const b = at(2.1);
    expect(a.handNear[0] - a.shoulder[0]).toBeCloseTo(b.handNear[0] - b.shoulder[0], 6);
    expect(a.handNear[1] - a.shoulder[1]).toBeCloseTo(b.handNear[1] - b.shoulder[1], 6);
    expect(a.handNear[1]).toBeLessThan(a.shoulder[1]); // held up, above the shoulder
    expect(Math.atan2(a.elbowNear[0] - a.shoulder[0], a.elbowNear[1] - a.shoulder[1]) / deg).toBeCloseTo(130, 6);
  });

  it('flat on the ground after the trip: nothing sinks under the track', () => {
    const J = joints({ phase: 1, pitch: 88, trip: 1 });
    for (const p of Object.values(J)) expect(p[1]).toBeLessThanOrEqual(1e-9);
    expect(J.head[0]).toBeGreaterThan(J.hip[0]); // fallen forward
  });

  it('who goes where when the order changes (02 §5)', () => {
    // 2nd takes 1st: a change of leader
    expect(planChange(['a', 'b', 'c'], ['b', 'a', 'c'])).toEqual({
      leaderChange: true, challenger: 'b', oldLeader: 'a',
      actors: [{ id: 'a', from: 0, to: 1 }, { id: 'b', from: 1, to: 0 }, { id: 'c', from: 2, to: 2 }],
    });
    // 3rd takes 2nd: a plain overtake, the leader keeps the trophy
    const over = planChange(['a', 'b', 'c'], ['a', 'c', 'b']);
    expect(over.leaderChange).toBe(false);
    expect(over.actors).toEqual([{ id: 'a', from: 0, to: 0 }, { id: 'b', from: 1, to: 2 }, { id: 'c', from: 2, to: 1 }]);
    // somebody new straight into 1st: whoever left the top 3 has no place any more (drawn as "?")
    const fresh = planChange(['a', 'b', 'c'], ['d', 'a', 'b']);
    expect(fresh.challenger).toBe('d');
    expect(fresh.actors).toEqual([{ id: 'a', from: 0, to: 1 }, { id: 'b', from: 1, to: 2 }, { id: 'c', from: 2, to: null }, { id: 'd', from: null, to: 0 }]);
    // a second runner joins a leader who was alone
    expect(planChange(['a'], ['a', 'b']).actors).toEqual([{ id: 'a', from: 0, to: 0 }, { id: 'b', from: null, to: 1 }]);
  });

  it('cubic-bezier easing', () => {
    const ease = bezier(0.22, 0.9, 0.3, 1);
    expect(ease(0)).toBe(0);
    expect(ease(1)).toBe(1);
    expect(ease(0.5)).toBeGreaterThan(0.85); // arrives fast, settles slowly
    expect(bezier(0, 0, 1, 1)(0.3)).toBeCloseTo(0.3, 3);
  });
});
