import type { Shading } from './shader.ts';
import { PROPS } from '../../config/index.ts';
import { STATE_W, TEXELS, MODE } from './patterns.ts';

export type Slots = ReturnType<typeof createSlots>;

/**
 * Object slots in the state texture that moves and damages props (layout: patterns.ts); slot 0 is shared by everything static. Only changed
 * rows are uploaded.
 */
export function createSlots(shading: Shading) {
  const data = shading.data, tex = shading.texture, rows = new Set<number>();
  let localCount = 0, onGpu = false;
  tex.onUpdate = () => { onGpu = true; }; // the first upload has to be the whole texture
  const at = (side: number, progress: number) => (side * TEXELS + progress) * 4;
  /** Mark a slot for upload (its texels may straddle two rows). */
  const touch = (side: number) => { rows.add(Math.floor((side * TEXELS) / STATE_W)).add(Math.floor((side * TEXELS + TEXELS - 1) / STATE_W)); };
  const api = {
    get count() { return localCount; },
    /** New slot pivoted at (x, y, z) three.js space with height h; returns 0 when full. */
    alloc(posX: number, posY: number, posZ: number, height: number) {
      if (localCount >= shading.capacity) return 0;
      const side = localCount++;
      data.set([posX, posY, posZ, Math.max(1, height)], at(side, 0));
      data.set([-1, MODE.none, 0, 0], at(side, 1));
      data.set([-1000, 1, 0, 0], at(side, 2));
      touch(side);
      return side;
    },
    /** Moves the pivot of a slot whose object has moved since (before it collapses). */
    pivot(side: number, posX: number, posY: number, posZ: number) {
      if (!side) return;
      data.set([posX, posY, posZ], at(side, 0));
      touch(side);
    },
    setDamage(side: number, depth: number) {
      const index = at(side, 1) + 3;
      if (!side || data[index] === Math.fround(depth)) return;
      data[index] = depth;
      touch(side);
    },
    /** A hit flash; a weaker one starts partly faded. strength 0..1 */
    hit(side: number, time: number, strength = 1) {
      if (!side || !(strength > 0)) return;
      data[at(side, 2)] = time + Math.log(strength) / PROPS.flash.fade;
      touch(side);
    },
    /** Start a collapse: mode (MODE), start time, direction angle (three.js XZ, sim convention), duration, tilt, linger (topple: s it lies; crumble: s before `start` from which it glows hotter and hotter). */
    collapse(side: number, mode: number, start: number, dir: number, dur: number, tilt: number, linger = 0) {
      if (!side) return;
      data.set([start, mode, dir, data[at(side, 1) + 3]], at(side, 1));
      data[at(side, 2) + 1] = dur; data[at(side, 2) + 2] = tilt; data[at(side, 2) + 3] = linger;
      touch(side);
    },
    /** True once the object has started to go down (lights and halos go out). */
    gone(side: number, time: number) { const st = data[at(side, 1)]; return side > 0 && st > -0.5 && time >= st && data[at(side, 1) + 1] !== MODE.appear && data[at(side, 1) + 1] !== MODE.burst; },
    /** Send this frame's changes to the GPU. */
    flush() {
      if (!rows.size) return;
      if (onGpu) for (const radius of rows) tex.addUpdateRange(radius * STATE_W * 4, STATE_W * 4);
      rows.clear();
      tex.needsUpdate = true;
    },
  };
  api.alloc(0, 0, 0, 1);
  return api;
}
