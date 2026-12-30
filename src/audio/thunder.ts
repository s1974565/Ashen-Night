// The thunder of a storm: every flash far behind the clouds (core/world/farflash.ts) is followed by it, late, low and soft.
import type { SoundContext } from './types.ts';
import type { Recipes } from './synth.ts';
import type { World } from '../sim/types.ts';
import { ad, Biquad, brownGen } from './dsp.ts';
import { farFlash } from '../core/world/farflash.ts';
import { lerp } from '../core/math.ts';
import { LOW } from './synth.ts';

/** Generated samples for this module. */
export const THUNDER_SAMPLES: Recipes = {
  thunderRoll: { ...LOW, seconds: 8, variants: 3, make([samples], sampleRate, random) {
    const brown = brownGen(random), roll = new Biquad(sampleRate).set('bp', 110, 0.5), mid = new Biquad(sampleRate).set('bp', 240, 0.5);
    const peaks = Array.from({ length: 5 }, () => [random.range(0.2, 5.5), random.range(0.3, 1), random.range(0.4, 1.2)]);
    let energy = 0;
    for (let index = 0; index < samples.length; index++) {
      const time = index / sampleRate;
      if ((index & 63) === 0) { energy = 0; for (const [pitch, gain, whiteSample] of peaks) energy += gain * Math.exp(-(((time - pitch) / whiteSample) ** 2)); energy *= ad(time, 0.1, 3); }
      samples[index] = (roll.run(brown()) * 1.5 + mid.run(random()) * 0.22) * energy;
    }
  } },
};

export function createThunder({ E: engine, S: sound }: SoundContext) {
  const thunder = sound.thunder;
  let world: World | null = null, seen = 0;
  return {
    update(scene: World) {
      const flash = scene === world && farFlash(scene.map, seen, scene.time);
      world = scene;
      seen = scene.time;
      if (!flash) return;
      const dist = lerp(...thunder.dist, flash.far), voice = engine.voice({ x: engine.L.x + Math.cos(flash.bearing) * dist, y: engine.L.y + Math.sin(flash.bearing) * dist, range: sound.ranges.sky, prio: thunder.prio, bus: 'amb',
        at: engine.ac.currentTime + lerp(...thunder.late, flash.far), len: thunder.len, wet: thunder.wet, occlusion: false });
      if (voice) engine.sample(voice, 'thunderRoll', voice.t, { gain: thunder.gain, rate: lerp(...thunder.rate, 1 - flash.far) });
    },
    clear() { world = null; },
  };
}
