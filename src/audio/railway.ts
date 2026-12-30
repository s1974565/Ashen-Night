// The evacuation trains (sim/director/train.ts): wheels over the joints of the rails, louder and faster with their speed, the brakes as one comes in, its horn as it comes and as it leaves
// full.
import type { Loop, SampleOptions, SoundContext } from './types.ts';
import type { World, EventPayloads } from '../sim/types.ts';
import type { Train } from '../sim/director.ts';
import type { Recipes } from './synth.ts';
import { clamp, lerp, TAU } from '../core/math.ts';
import { Biquad, brownGen } from './dsp.ts';
import { LOW, mono } from './synth.ts';

export const RAILWAY_SAMPLES: Recipes = {
  // two axles over a joint, twice in the loop, on a bed of steel on steel
  trainRoll: { ...LOW, seconds: 1.6, loop: 0.06, peak: 0.85, make([samples], sampleRate, random) {
    const bed = brownGen(random), body = new Biquad(sampleRate).set('lp', 420, 0.7), clank = new Biquad(sampleRate).set('bp', 310, 2.2), beats = [0.1, 0.24, 0.9, 1.04];
    for (let index = 0; index < samples.length; index++) {
      const time = index / sampleRate;
      let hit = 0;
      for (const beat of beats) if (time >= beat) hit += Math.exp(-(time - beat) * 38);
      samples[index] = body.run(bed()) * 0.5 + clank.run(random() * hit) * 1.5 + Math.sin(TAU * 62 * time) * hit * 0.4;
    }
  } },
  // three pipes a little out of tune, swelling as the air comes
  trainHorn: mono(2.2, 1, (samples, sampleRate, random) => {
    const lp = new Biquad(sampleRate).set('lp', 1500, 0.8), tones = [311, 370, 466].map((frequency) => frequency * random.range(0.992, 1.008)), phase = tones.map(() => random.range(0, 1));
    for (let index = 0; index < samples.length; index++) {
      const time = index / sampleRate, environment = Math.min(1, time / 0.09) * (time < 1.5 ? 1 : Math.exp(-(time - 1.5) * 7));
      let x = 0;
      tones.forEach((frequency, stepIndex) => { phase[stepIndex] = (phase[stepIndex] + (frequency * (1 - 0.05 * Math.exp(-time * 18))) / sampleRate) % 1; x += phase[stepIndex] < 0.36 ? 1 : -0.56; });
      samples[index] = lp.run(x * 0.28) * environment;
    }
  }),
  // steel shoes on the wheels, sinking as it comes to rest, and the air let go
  trainBrake: mono(3.4, 1, (samples, sampleRate, random) => {
    const hiss = new Biquad(sampleRate).set('hp', 2600, 0.7);
    let lowPhase = 0, highPhase = 0;
    for (let index = 0; index < samples.length; index++) {
      const time = index / sampleRate, fall = 1 - 0.22 * Math.min(1, time / 2.6), rough = 1 + 0.02 * random();
      lowPhase = (lowPhase + (1480 * fall * rough) / sampleRate) % 1;
      highPhase = (highPhase + (2210 * fall * rough) / sampleRate) % 1;
      const squeal = Math.min(1, time / 0.5) * Math.max(0, 1 - time / 2.7) ** 0.7;
      samples[index] = (Math.sin(TAU * lowPhase) * 0.3 + Math.sin(TAU * highPhase) * 0.14) * squeal * (0.75 + 0.25 * Math.sin(TAU * 11 * time)) + hiss.run(random()) * (time > 2.6 ? 0.4 * Math.exp(-(time - 2.6) * 5) : 0.05 * squeal);
    }
  }),
};

export function createRailway({ E: engine, S: sound }: SoundContext) {
  const railway = sound.railway;
  const lines: { roll: Loop | null; braked: number }[] = []; // {roll (its loop), braked (the last one there whose brakes were heard)}
  const once = (x: number, y: number, name: string, gain: number, length: number, options?: SampleOptions & { after?: number }) => {
    const voice = engine.voice({ x, y, range: sound.ranges.large, prio: 6, len: length, er: 0.8 });
    if (voice) engine.sample(voice, name, voice.t + (options?.after ?? 0), { gain, rate: options?.rate ?? 1 });
  };
  /** Where of its whole length it is nearest to the ear. */
  const nearest = (train: Train) => clamp(engine.L.y, train.y - train.half, train.y + train.half);
  return {
    on: {
      trainIn: ({ x, y }: EventPayloads['trainIn']) => once(x, y + railway.from, 'trainHorn', railway.horn * 0.6, 6),
      trainOut({ x, y }: EventPayloads['trainOut']) {
        once(x, y, 'trainHorn', railway.horn, 3);
        once(x, y, 'trainHorn', railway.horn, 5, { after: 1.9 });
      },
    },
    update({ trains }: World) {
      for (const train of trains) {
        const line = lines[train.line] ??= { roll: null, braked: 0 }, fast = clamp(train.speed / railway.full, 0, 1);
        if (!(train.speed > 0) || train.state === 'away') {
          if (line.roll) engine.stopLoop(line.roll, 0.6);
          line.roll = null;
          continue;
        }
        if (!engine.alive(line.roll)) {
          line.roll = engine.loop('trainRoll', { x: train.x, y: nearest(train), range: sound.ranges.large, prio: 5, level: 0, er: 0.5 }, { fadeIn: 0.4 });
          if (!line.roll) continue;
        }
        if (train.state === 'in' && train.speed < railway.brakeAt && line.braked !== train.n) {
          line.braked = train.n;
          once(train.x, train.y - train.half, 'trainBrake', railway.brake, 4);
        }
        Object.assign(line.roll.v, { x: train.x, y: nearest(train), level: railway.roll * Math.sqrt(fast) });
        line.roll.src.playbackRate.setTargetAtTime(lerp(...railway.pace, fast), engine.ac.currentTime, 0.15);
      }
    },
    clear() {
      for (const line of lines) if (line?.roll) engine.stopLoop(line.roll, 0.3);
      lines.length = 0;
    },
  };
}
