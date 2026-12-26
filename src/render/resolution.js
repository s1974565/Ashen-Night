import { RENDER } from '../config/index.js';

/**
 * Dynamic resolution: steps the pixel ratio inside the preset's [min, max] from the measured frame time. Drops quickly when
 * frames run long; probes back up after a steady stretch (a 60 Hz display never reports spare time), backing off when a probe fails.
 */
export function createDynamicResolution(apply) {
  const D = RENDER.dynamicRes;
  let range = [1, 1], scale = 1, avg = D.hold, frames = 0, timer = 0, last = 0, probeWait = D.probeWait, probed = false, streak = 0;
  return {
    get scale() { return scale; },
    reset(r) {
      range = r;
      scale = r[1];
      avg = D.hold;
      frames = timer = 0;
      probeWait = D.probeWait;
      probed = false;
    },
    tick(now) {
      const ft = (now - last) / 1000;
      last = now;
      if (range[0] === range[1] || ++frames < D.warmup || ft > D.pause) return;
      streak = ft > avg * D.hitch ? streak + 1 : 0;
      if (streak && streak < D.streak) return;
      avg += (ft - avg) * D.smooth;
      timer += ft;
      if (avg > D.drop && timer > D.settle && scale > range[0]) {
        if (probed && timer < probeWait) probeWait = Math.min(D.maxProbeWait, probeWait * 2); // the last step up did not hold
        scale = Math.max(range[0], scale - D.step);
        timer = 0;
        probed = false;
        apply();
      } else if (avg < D.hold && timer > probeWait && scale < range[1]) {
        scale = Math.min(range[1], scale + D.step);
        timer = 0;
        probed = true;
        apply();
      }
    },
  };
}
