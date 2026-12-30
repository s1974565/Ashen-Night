// What the renderer remembers of a unit between frames.
import { VISUALS } from '../../config/index.js';
import { TAU, dist2 } from '../../core/math.js';
import { newStance } from '../../sim/enemies.js';
import { newPose } from './pose.js';

/**
 * Animation state per unit id (forgotten when the unit is gone): walk phase, spawn age, time in state, smoothed
 * attack/lean/torso twist/gun tilt, measured ground velocity, and the last pose written, so a kill can leave a wreck exactly where
 * the unit stood.
 */
export function createTrack() {
  const map = new Map();
  let frame = 0;
  return {
    get(id, state) {
      let t = map.get(id);
      if (!t) {
        t = {
          phase: Math.random() * TAU, stance: newStance(Math.random() * TAU, state), age: 0, state, stateT: 0, half: undefined, seen: 0, yaw: null, atk: 0,
          wade: 0, stride: 1, char: 0, taken: false,
          key: null, batch: null, px: null, py: null, vx: 0, vy: 0, twist: 0, tilt: 0, struck: 0, seed: Math.random(), pose: newPose(),
        };
        map.set(id, t);
      }
      if (t.state !== state) { t.state = state; t.stateT = 0; }
      t.seen = frame;
      return t;
    },
    /** The unit seen by the last sync with this id, if still unclaimed. */
    peek(id) {
      const t = id === undefined ? null : map.get(id);
      if (!t || t.taken || t.seen !== frame - 1) return null;
      t.taken = true;
      return t;
    },
    /** The still-unclaimed unit seen last frame nearest (x, y) (three.js X/Z), optionally of one type (key). */
    nearest(x, z, maxD2, key) {
      let best = null, bd = maxD2;
      for (const t of map.values()) {
        if (t.taken || t.seen !== frame - 1 || (key && t.key !== key)) continue; // seen by the last sync
        const d = dist2(t.pose.x, t.pose.z, x, z);
        if (d < bd) { bd = d; best = t; }
      }
      if (best) best.taken = true;
      return best;
    },
    tick() {
      frame++;
      if (frame % VISUALS.enemyAnim.deadSweepFrames) return;
      for (const [id, t] of map) if (t.seen < frame - 1) map.delete(id);
    },
  };
}
