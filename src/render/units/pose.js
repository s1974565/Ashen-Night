// Per-instance pose of a unit, as the batches write it to the GPU.
import { VISUALS } from '../../config/index.js';
import { approach, clamp } from '../../core/math.js';

/** A reusable per-instance pose; positions are three.js world coordinates. `bare` is how much
 * a swarm unit is stripped of its armour (0..1); `rapt` how far a sound has it (0..1); `open` how far a giant's mouth is (0..1); `twist` turns an ally's torso, `tilt` raises its guns, `tint` colours its glow (or null). */
export function newPose() {
  return {
    x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, sx: 1, sy: 1, sz: 1, phase: 0, amp: 0, flash: 0, stun: 0, bare: 0, glow: 1, atk: 0, fold: 0, brk: 0, char: 0,
    rapt: 0, open: 0, twist: 0, tilt: 0, tint: null,
  };
}

/** Back to standing still and unhurt; place, size and facing are the caller's to write. */
export function resetPose(o) {
  o.pitch = o.roll = o.phase = o.amp = o.flash = o.stun = o.bare = o.atk = o.fold = o.brk = o.char = 0;
  o.rapt = o.open = o.twist = o.tilt = 0;
  o.tint = null;
  return o;
}

/** What a giant does with its body beside the common attack pose, as the unit shader reads it: act × 2 + how far (0..1). */
export const ACT = { attack: 0, rear: 2, gates: 4, stamp: 6 };

const M = VISUALS.material;
/** How strongly a body of this radius flashes: big ones less, or they fill the view with white. */
export const flashShare = (radius) => clamp((M.flashBody / radius) ** 2, M.flashLeast, 1);

/** Hit flash 0..1 of a unit of this body radius; one under constant fire stops glowing white and only flickers (t.struck: how long it has been hit). */
export function hitFlash(unit, t, dt, radius) {
  t.struck += ((unit.flash > 0 ? 1 : 0) - t.struck) * approach(M.flashTire.rate, dt);
  return Math.min(1, (unit.flash || 0) * M.flashGain) * flashShare(radius) * (1 - M.flashTire.most * t.struck);
}
