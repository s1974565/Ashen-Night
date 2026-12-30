// The flying escorts: the whirr of their ducted rotors, heard from the ship to the player and back. Their guns are in guns.ts.
import type { Loop, SoundContext } from './types.ts';
import type { Wing, World } from '../sim/types.ts';
import type { Recipes } from './synth.ts';
import { Biquad } from './dsp.ts';
import { TAU, clamp } from '../core/math.ts';
import { escortAt } from '../core/flight/ship.ts';
import { LOW } from './synth.ts';

/** Generated samples for this module. */
export const ESCORT_SAMPLES: Recipes = {
  // five blades beating in a duct, a thin turbine over them
  rotorWhirr: { ...LOW, seconds: 3, loop: 0.3, peak: 0.7, make([samples], sampleRate, random) {
    const wash = new Biquad(sampleRate).set('bp', 620, 0.9), hiss = new Biquad(sampleRate).set('bp', 2400, 1.4);
    for (let index = 0; index < samples.length; index++) {
      const time = index / sampleRate, beat = 0.72 + 0.28 * Math.sin(TAU * 19 * time);
      const blades = Math.sin(TAU * 95 * time) * 0.4 + Math.sin(TAU * 190 * time) * 0.24 + Math.sin(TAU * 286 * time) * 0.12;
      samples[index] = (blades + wash.run(random()) * 0.55) * beat + Math.sin(TAU * 1140 * time) * 0.03 + hiss.run(random()) * 0.14;
    }
  } },
};

const at = { x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: 0 };

export function createEscorts({ E: engine, S: sound }: SoundContext) {
  const escorts = sound.escorts;
  const hums = new Map<Wing['craft'][number], Loop>(); // craft -> loop

  function follow(ship: World['ship'], craft: Wing['craft'][number]) {
    if (!escortAt(ship, craft, at)) return;
    let handle = hums.get(craft) ?? null;
    if (!engine.alive(handle)) {
      handle = engine.loop('rotorWhirr', { x: at.x, y: at.z, h: at.y, range: sound.ranges.small, prio: 2, level: escorts.level, er: 0.2 }, { fadeIn: escorts.fade });
      if (!handle) return;
      hums.set(craft, handle);
    }
    handle.v.x = at.x; handle.v.y = at.z; handle.v.h = at.y;
    const speed = clamp(Math.hypot(at.dx, at.dy, at.dz) / escorts.fast, 0, 1), own = 1 + ((craft.id % 3) - 1) * escorts.apart; // no two whirr alike
    handle.src.playbackRate.setTargetAtTime(own * (1 + speed * escorts.rise), engine.ac.currentTime, escorts.ease);
  }

  return {
    update(world: World) {
      if (world.wings.length) {
        const { ship } = world;
        for (const wing of world.wings) for (const craft of wing.craft) follow(ship, craft);
      }
      for (const [craft, handle] of hums) if (!world.wings.some((wing) => wing.craft.includes(craft))) { engine.stopLoop(handle, escorts.fade); hums.delete(craft); }
    },
    clear() { for (const handle of hums.values()) engine.stopLoop(handle, escorts.fade); hums.clear(); },
  };
}
