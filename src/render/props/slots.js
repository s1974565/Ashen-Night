import { PROPS } from '../../config/index.js';
import { STATE_W, TEXELS, MODE } from './patterns.js';

/**
 * Object slots in the state texture that moves and damages props (layout: patterns.js); slot 0 is shared by everything static. Only changed
 * rows are uploaded.
 */
export function createSlots(shading) {
  const D = shading.data, tex = shading.texture, rows = new Set();
  let n = 0, onGpu = false;
  tex.onUpdate = () => { onGpu = true; }; // the first upload has to be the whole texture
  const at = (s, t) => (s * TEXELS + t) * 4;
  /** Mark a slot for upload (its texels may straddle two rows). */
  const touch = (s) => { rows.add(Math.floor((s * TEXELS) / STATE_W)).add(Math.floor((s * TEXELS + TEXELS - 1) / STATE_W)); };
  const api = {
    get count() { return n; },
    /** New slot pivoted at (x, y, z) three.js space with height h; returns 0 when full. */
    alloc(x, y, z, h) {
      if (n >= shading.capacity) return 0;
      const s = n++;
      D.set([x, y, z, Math.max(1, h)], at(s, 0));
      D.set([-1, MODE.none, 0, 0], at(s, 1));
      D.set([-1000, 1, 0, 0], at(s, 2));
      touch(s);
      return s;
    },
    /** Moves the pivot of a slot whose object has moved since (before it collapses). */
    pivot(s, x, y, z) {
      if (!s) return;
      D.set([x, y, z], at(s, 0));
      touch(s);
    },
    setDamage(s, d) {
      const i = at(s, 1) + 3;
      if (!s || D[i] === Math.fround(d)) return;
      D[i] = d;
      touch(s);
    },
    /** A hit flash; a weaker one starts partly faded. strength 0..1 */
    hit(s, time, strength = 1) {
      if (!s || !(strength > 0)) return;
      D[at(s, 2)] = time + Math.log(strength) / PROPS.flash.fade;
      touch(s);
    },
    /** Start a collapse: mode (MODE), start time, direction angle (three.js XZ, sim convention), duration, tilt, linger (topple: s it lies; crumble: s before `start` from which it glows hotter and hotter). */
    collapse(s, mode, start, dir, dur, tilt, linger = 0) {
      if (!s) return;
      D.set([start, mode, dir, D[at(s, 1) + 3]], at(s, 1));
      D[at(s, 2) + 1] = dur; D[at(s, 2) + 2] = tilt; D[at(s, 2) + 3] = linger;
      touch(s);
    },
    /** True once the object has started to go down (lights and halos go out). */
    gone(s, time) { const st = D[at(s, 1)]; return s > 0 && st > -0.5 && time >= st && D[at(s, 1) + 1] !== MODE.appear && D[at(s, 1) + 1] !== MODE.burst; },
    /** Send this frame's changes to the GPU. */
    flush() {
      if (!rows.size) return;
      if (onGpu) for (const r of rows) tex.addUpdateRange(r * STATE_W * 4, STATE_W * 4);
      rows.clear();
      tex.needsUpdate = true;
    },
  };
  api.alloc(0, 0, 0, 1);
  return api;
}
