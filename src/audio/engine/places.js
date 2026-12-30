// The spatial model: what distance, direction, air and walls do to a sound from a point of the world.
import { clamp, lerp, smoothstep } from '../../core/math.js';
import { rightward } from '../playback.js';

/**
 * L: the listener {x, y, z, yaw, fall}; room: how reverberant the place is (room.js).
 * @param {{S: object, L: object, room: object}} ctx S: SOUND
 */
export function createPlaces({ S, L, room }) {
  const SP = S.space;
  const where = { gain: 1, pan: 0, cut: 20000, wet: 0, er: 0, d: 0, occ: false }; // reused by every call
  let occluded = null; // fn(x, y) -> boolean, set by the space module when a world is present

  return {
    /** Spatial parameters of a world point (x, y), h above the ground, for a sound audible out to `range` units. */
    locate(x, y, range, occlusion = true, h = 0) {
      const dx = x - L.x, dy = y - L.y, d = Math.hypot(dx, dy, h - L.fall);
      const right = d > 1e-3 ? rightward(L.yaw, dx, dy) / d : 0;
      const front = d > 1e-3 ? (Math.cos(L.yaw) * dx + Math.sin(L.yaw) * dy) / d : 1;
      where.d = d;
      where.pan = clamp(right * SP.panWidth * smoothstep(0, SP.near, d), -1, 1);
      const ref = range * SP.refFrac;
      where.gain = (ref / (ref + Math.max(0, d - ref))) * (1 - smoothstep(range * SP.fadeFrom, range, d));
      let cut = Math.max(SP.air.floor, SP.air.full * Math.exp(-d / SP.air.len));
      if (front < 0) cut *= lerp(1, SP.rear, -front); // head shadow: sounds behind are a little darker
      where.wet = room.wet * lerp(SP.wet.near, SP.wet.far, d / (d + SP.wet.half));
      where.er = room.er;
      where.occ = false;
      if (occlusion && occluded && d > SP.occlusion.minDist && occluded(x, y)) {
        where.occ = true;
        cut = Math.min(cut, SP.occlusion.cut);
        where.gain *= SP.occlusion.gain;
        where.wet *= SP.occlusion.wet;
      }
      where.cut = cut;
      return where;
    },

    /** How far to the listener's right a world point lies: -1 (left) .. 1 (right); 0 without a point. */
    side(x, y) {
      if (x === undefined) return 0;
      const dx = x - L.x, dy = y - L.y, d = Math.hypot(dx, dy);
      return d > 1e-3 ? clamp(rightward(L.yaw, dx, dy) / d, -1, 1) : 0;
    },

    setOcclusion(fn) { occluded = fn; },
  };
}
