// The water that falls from the great dam (sim/director/defence.ts): a deep roar far off at the first gates, close behind at the last.
import type { Loop, SoundContext } from './types.ts';
import type { Obstacle } from '../sim/terrain.ts';
import type { Recipes } from './synth.ts';
import type { World } from '../sim/types.ts';
import { pinkGen, brownGen, Biquad, wander } from './dsp.ts';
import { nearGround } from './playback.ts';
import { LOW } from './synth.ts';

/** Generated samples for this module. */
export const DAM_SAMPLES: Recipes = {
  // rivers falling two hundred metres: a weight of low noise that never rests nor repeats, the crash of the pool in it, hardly any hiss
  damRoar: { ...LOW, seconds: 9, loop: 1.2, peak: 0.8, make([samples], sampleRate, random) {
    const pink = pinkGen(random), brown = brownGen(random), deep = new Biquad(sampleRate).set('bp', 95, 0.6), body = new Biquad(sampleRate).set('bp', 260, 0.5), spray = new Biquad(sampleRate).set('bp', 1100, 0.5);
    const heave = wander(random, sampleRate, 0.9), churn = wander(random, sampleRate, 5);
    for (let index = 0; index < samples.length; index++) {
      const pinkSample = pink();
      samples[index] = deep.run(brown()) * 1.6 * (0.7 + 0.6 * heave()) + body.run(pinkSample) * 2.6 * (0.75 + 0.5 * churn()) + spray.run(pinkSample) * 0.5;
    }
  } },
};

export function createDam({ E: engine, S: sound }: SoundContext) {
  const waterSettings = sound.dam;
  let world: World | null = null, dam: Obstacle | null = null, water: Loop | null = null;

  return {
    /** Under the ambience's fader, so that every loud moment pushes it aside. */
    update(scene: World) {
      if (scene !== world) {
        world = scene;
        dam = scene.map.obstacles.find((obstacle) => obstacle.kind === 'dam') ?? null;
      }
      if (!dam) return;
      const level = waterSettings.level * nearGround(engine, sound);
      if (engine.alive(water)) { water.v.level = level; return; }
      if (level) water = engine.loop(
        'damRoar',
        { x: dam.x, y: dam.y - waterSettings.ahead, h: waterSettings.height, range: waterSettings.range, prio: waterSettings.prio, level, bus: 'amb', occlusion: false, wet: waterSettings.wet },
        { fadeIn: waterSettings.fade }
      );
    },
    on: {
      /** The dam gives way: a crack, and then all the water at once. */
      damBreaks() {
        const { voice, blow: [duration, note], noises } = waterSettings.breaks, soundVoice = engine.voice(voice);
        if (!soundVoice) return;
        engine.tone(soundVoice, soundVoice.t, duration, note);
        for (const [after, lasts, how] of noises) engine.noise(soundVoice, soundVoice.t + after, lasts, how);
      },
    },
    clear() {
      engine.stopLoop(water, waterSettings.fade / 4);
      world = dam = water = null;
    },
  };
}
