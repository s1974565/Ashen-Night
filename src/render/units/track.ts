// What the renderer remembers of a unit between frames.
import type { Batch } from './batches.ts';
import { VISUALS } from '../../config/index.ts';
import { TAU, approach, dist2 } from '../../core/math.ts';
import { newStance } from '../../sim/enemies.ts';
import { newPose } from './pose.ts';

/**
 * Animation state per unit id (forgotten when the unit is gone): walk phase, stance, smoothed
 * attack/lean/torso twist/gun tilt, measured ground velocity, and the last pose written, so a kill can leave a wreck exactly where
 * the unit stood.
 */
export interface Track {
  phase: number; stance: ReturnType<typeof newStance>;
  half?: number; seen: number; yaw: number | null; wade: number; stride: number;
  char: number; taken: boolean; key: string; batch: Batch; px: number | null; py: number | null;
  vx: number; vy: number; twist: number; tilt: number; struck: number; seed: number; pose: ReturnType<typeof newPose>;
}

export type TrackStore = ReturnType<typeof createTrack>;

/** Measure displacement after pushes and collisions, so feet match the speed over the ground. */
export function groundVelocity(track: Pick<Track, 'px' | 'py' | 'vx' | 'vy'>, x: number, y: number, dt: number) {
  const { px, py } = track, { gait } = VISUALS;
  if (px !== null && py !== null && dt > 0 && dist2(x, y, px, py) <= gait.teleport ** 2) {
    const gain = approach(gait.velocityEase, dt);
    track.vx += ((x - px) / dt - track.vx) * gain;
    track.vy += ((y - py) / dt - track.vy) * gain;
  }
  track.px = x;
  track.py = y;
  return Math.hypot(track.vx, track.vy);
}

export function createTrack() {
  const map = new Map<number, Track>();
  let frame = 0;
  return {
    get(id: number, state: string, key: string, batch: Batch) {
      let track = map.get(id);
      if (!track) {
        track = {
          key, batch, seen: frame, taken: false, pose: newPose(),
          phase: Math.random() * TAU, stance: newStance(Math.random() * TAU, state), seed: Math.random(),
          wade: 0, stride: 1, char: 0, yaw: null, twist: 0, tilt: 0, struck: 0,
          px: null, py: null, vx: 0, vy: 0,
        };
        map.set(id, track);
      } else {
        track.key = key;
        track.batch = batch;
        track.seen = frame;
      }
      return track;
    },
    /** The unit seen by the last sync with this id, if still unclaimed. */
    peek(id?: number) {
      const track = id === undefined ? null : map.get(id);
      if (!track || track.taken || track.seen !== frame - 1) return null;
      track.taken = true;
      return track;
    },
    /** The still-unclaimed unit seen last frame nearest (x, y) (three.js X/Z), optionally of one type (key). */
    nearest(posX: number, posZ: number, maxD2: number, key?: string) {
      let best = null, nearestSquared = maxD2;
      for (const track of map.values()) {
        if (track.taken || track.seen !== frame - 1 || (key && track.key !== key)) continue; // seen by the last sync
        const distance2 = dist2(track.pose.x, track.pose.z, posX, posZ);
        if (distance2 < nearestSquared) { nearestSquared = distance2; best = track; }
      }
      if (best) best.taken = true;
      return best;
    },
    tick() {
      frame++;
      if (frame % VISUALS.enemyAnim.deadSweepFrames) return;
      for (const [id, track] of map) if (track.seen < frame - 1) map.delete(id);
    },
  };
}
