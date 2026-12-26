// The flying escorts: the whirr of their ducted rotors, heard from the ship to the player and back. Their guns are in guns.js.
import { Biquad } from './dsp.js';
import { TAU, clamp } from '../core/math.js';
import { escortAt, shipOver } from '../core/ship.js';
import { LOW } from './synth.js';

/** Generated samples for this module. */
export const ESCORT_SAMPLES = {
  // five blades beating in a duct, a thin turbine over them
  rotorWhirr: { ...LOW, seconds: 3, loop: 0.3, peak: 0.7, make([d], sr, rnd) {
    const wash = new Biquad(sr).set('bp', 620, 0.9), hiss = new Biquad(sr).set('bp', 2400, 1.4);
    for (let i = 0; i < d.length; i++) {
      const t = i / sr, beat = 0.72 + 0.28 * Math.sin(TAU * 19 * t);
      const blades = Math.sin(TAU * 95 * t) * 0.4 + Math.sin(TAU * 190 * t) * 0.24 + Math.sin(TAU * 286 * t) * 0.12;
      d[i] = (blades + wash.run(rnd()) * 0.55) * beat + Math.sin(TAU * 1140 * t) * 0.03 + hiss.run(rnd()) * 0.14;
    }
  } },
};

const at = {};

/** @param {{E: object, S: object}} ctx engine and SOUND */
export function createEscorts({ E, S }) {
  const B = S.escorts;
  const hums = new Map(); // craft -> loop

  function follow(ship, c) {
    if (!escortAt(ship, c, at)) return;
    let h = hums.get(c);
    if (!E.alive(h)) {
      h = E.loop('rotorWhirr', { x: at.x, y: at.z, h: at.y, range: S.ranges.small, prio: 2, level: B.level, er: 0.2 }, { fadeIn: B.fade });
      if (!h) return;
      hums.set(c, h);
    }
    h.v.x = at.x; h.v.y = at.z; h.v.h = at.y;
    const speed = clamp(Math.hypot(at.dx, at.dy, at.dz) / B.fast, 0, 1), own = 1 + ((c.id % 3) - 1) * B.apart; // no two whirr alike
    h.src.playbackRate.setTargetAtTime(own * (1 + speed * B.rise), E.ac.currentTime, B.ease);
  }

  return {
    update(world) {
      if (world.wings.length) {
        const ship = shipOver(world.arena);
        for (const wing of world.wings) for (const c of wing.craft) follow(ship, c);
      }
      for (const [c, h] of hums) if (!world.wings.some((w) => w.craft.includes(c))) { E.stopLoop(h, B.fade); hums.delete(c); }
    },
    clear() { for (const h of hums.values()) E.stopLoop(h, B.fade); hums.clear(); },
  };
}
