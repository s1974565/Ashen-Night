import { RENDER } from '../config/index.ts';

/**
 * Dynamic resolution: steps the pixel ratio inside the preset's [min, max] from the measured frame time. Drops quickly when
 * frames run long; probes back up after a steady stretch (a 60 Hz display never reports spare time), backing off when a probe fails.
 */
export function createDynamicResolution(apply: () => void) {
  const dynamicResLook = RENDER.dynamicRes;
  let range: readonly number[] = [1, 1], scale = 1, avg = dynamicResLook.hold, frames = 0, timer = 0, last = 0, probeWait = dynamicResLook.probeWait, probed = false, streak = 0;
  return {
    get scale() { return scale; },
    reset(radius: readonly number[]) {
      range = radius;
      scale = radius[1];
      avg = dynamicResLook.hold;
      frames = timer = 0;
      probeWait = dynamicResLook.probeWait;
      probed = false;
    },
    tick(now: number) {
      const ft = (now - last) / 1000;
      last = now;
      if (range[0] === range[1] || ++frames < dynamicResLook.warmup || ft > dynamicResLook.pause) return;
      streak = ft > avg * dynamicResLook.hitch ? streak + 1 : 0;
      if (streak && streak < dynamicResLook.streak) return;
      avg += (ft - avg) * dynamicResLook.smooth;
      timer += ft;
      if (avg > dynamicResLook.drop && timer > dynamicResLook.settle && scale > range[0]) {
        if (probed && timer < probeWait) probeWait = Math.min(dynamicResLook.maxProbeWait, probeWait * 2); // the last step up did not hold
        scale = Math.max(range[0], scale - dynamicResLook.step);
        timer = 0;
        probed = false;
        apply();
      } else if (avg < dynamicResLook.hold && timer > probeWait && scale < range[1]) {
        scale = Math.min(range[1], scale + dynamicResLook.step);
        timer = 0;
        probed = true;
        apply();
      }
    },
  };
}
