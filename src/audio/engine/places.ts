// The spatial model: what distance, direction, air and walls do to a sound from a point of the world.
import type { Sound, Listener, Room } from '../types.ts';
import { clamp, lerp, smoothstep } from '../../core/math.ts';
import { rightward } from '../playback.ts';

/**
 * L: the listener {x, y, z, yaw, fall}; room: how reverberant the place is (room.ts).
 */
export function createPlaces({ S: sound, L: listener, room }: { S: Sound; L: Listener; room: Room }) {
  const spatial = sound.space;
  const where = { gain: 1, pan: 0, cut: 20000, wet: 0, er: 0, d: 0, occ: false }; // reused by every call
  let occluded: ((x: number, y: number) => boolean) | null = null; // fn(x, y) -> boolean, set by the space module when a world is present

  return {
    /** Spatial parameters of a world point (x, y), h above the ground, for a sound audible out to `range` units. */
    locate(x: number, y: number, range: number, occlusion = true, height = 0) {
      const dx = x - listener.x, dy = y - listener.y, distance = Math.hypot(dx, dy, height - listener.fall);
      const right = distance > 1e-3 ? rightward(listener.yaw, dx, dy) / distance : 0;
      const front = distance > 1e-3 ? (Math.cos(listener.yaw) * dx + Math.sin(listener.yaw) * dy) / distance : 1;
      where.d = distance;
      where.pan = clamp(right * spatial.panWidth * smoothstep(0, spatial.near, distance), -1, 1);
      const ref = range * spatial.refFrac;
      where.gain = (ref / (ref + Math.max(0, distance - ref))) * (1 - smoothstep(range * spatial.fadeFrom, range, distance));
      let cut = Math.max(spatial.air.floor, spatial.air.full * Math.exp(-distance / spatial.air.len));
      if (front < 0) cut *= lerp(1, spatial.rear, -front); // head shadow: sounds behind are a little darker
      where.wet = room.wet * lerp(spatial.wet.near, spatial.wet.far, distance / (distance + spatial.wet.half));
      where.er = room.er;
      where.occ = false;
      if (occlusion && occluded && distance > spatial.occlusion.minDist && occluded(x, y)) {
        where.occ = true;
        cut = Math.min(cut, spatial.occlusion.cut);
        where.gain *= spatial.occlusion.gain;
        where.wet *= spatial.occlusion.wet;
      }
      where.cut = cut;
      return where;
    },

    /** How far to the listener's right a world point lies: -1 (left) .. 1 (right); 0 without a point. */
    side(x: number | undefined, y: number | undefined) {
      if (x === undefined || y === undefined) return 0;
      const dx = x - listener.x, dy = y - listener.y, distance = Math.hypot(dx, dy);
      return distance > 1e-3 ? clamp(rightward(listener.yaw, dx, dy) / distance, -1, 1) : 0;
    },

    setOcclusion(test: typeof occluded) { occluded = test; },
  };
}
