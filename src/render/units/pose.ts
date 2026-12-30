// Per-instance pose of a unit, as the batches write it to the GPU.
import type { Track } from './track.ts';
import { VISUALS } from '../../config/index.ts';
import { approach, clamp } from '../../core/math.ts';

/** A reusable per-instance pose; positions are three.js world coordinates. `bare` is how much
 * a swarm unit is stripped of its armour (0..1); `rapt` how far a sound has it (0..1); `open` how far a giant's mouth is (0..1); `twist` turns an ally's torso, `tilt` raises its guns, `tint` colours its glow (or null). */
export type Pose = ReturnType<typeof newPose>;

export function newPose() {
  return {
    x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, sx: 1, sy: 1, sz: 1, phase: 0, amp: 0, flash: 0, stun: 0, bare: 0, glow: 1, atk: 0, fold: 0, brk: 0, char: 0,
    rapt: 0, open: 0, twist: 0, tilt: 0, tint: null as import('three').Color | null,
  };
}

/** Back to standing still and unhurt; place, size and facing are the caller's to write. */
export function resetPose(pose: Pose) {
  pose.pitch = pose.roll = pose.phase = pose.amp = pose.flash = pose.stun = pose.bare = pose.atk = pose.fold = pose.brk = pose.char = 0;
  pose.rapt = pose.open = pose.twist = pose.tilt = 0;
  pose.tint = null;
  return pose;
}

/** What a giant does with its body beside the common attack pose, as the unit shader reads it: act × 2 + how far (0..1). */
export const ACT = { attack: 0, rear: 2, gates: 4, stamp: 6 };

const materialLook = VISUALS.material;
/** How strongly a body of this radius flashes: big ones less, or they fill the view with white. */
export const flashShare = (radius: number) => clamp((materialLook.flashBody / radius) ** 2, materialLook.flashLeast, 1);

/** Hit flash 0..1 of a unit of this body radius; one under constant fire stops glowing white and only flickers (track.struck: how long it has been hit). */
export function hitFlash(unit: { flash: number }, track: Track, dt: number, radius: number) {
  track.struck += ((unit.flash > 0 ? 1 : 0) - track.struck) * approach(materialLook.flashTire.rate, dt);
  if (!unit.flash) return 0;
  return Math.min(1, unit.flash * materialLook.flashGain) * flashShare(radius) * (1 - materialLook.flashTire.most * track.struck);
}
