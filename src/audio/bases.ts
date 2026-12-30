// What the swarm holds (sim/director/bases.ts, furnaces.ts): the roar of the furnaces and how one chokes out, the screen over a large
// base's core tearing open, the energy shield over it (struck, leaned on, bursting), a base that wakes, sends its own and falls, the
// heavier the larger it is. The screens of its gates are in gates.ts.
import type { Range, Score, SoundContext } from './types.ts';
import type { EventPayloads } from '../sim/types.ts';
import type { Point } from '../core/math.ts';
import type { Recipes } from './synth.ts';
import { addBurst, addGrains, addModes, addThump, ad, Biquad, brownGen, scatter, wander } from './dsp.ts';
import { TAU, lerp } from '../core/math.ts';
import { placedVoices, playScore } from './playback.ts';
import { LOW, mono } from './synth.ts';

/** Generated samples for this module. */
export const BASE_SAMPLES: Recipes = {
  // a furnace burning: a deep draught through its chimney, flames that flutter in it, embers cracking
  furnaceRoar: { ...LOW, seconds: 5, loop: 0.4, peak: 0.85, make([samples], sampleRate, random) {
    const brown = brownGen(random), deep = new Biquad(sampleRate).set('lp', 150, 0.8);
    const flames = new Biquad(sampleRate).set('bp', 380, 0.7), air = new Biquad(sampleRate).set('bp', 1100, 0.8);
    const draught = wander(random, sampleRate, 1.6), flutter = wander(random, sampleRate, 9);
    let pipe = 0;
    for (let index = 0; index < samples.length; index++) {
      const whiteSample = random(), pull = 0.65 + 0.7 * draught(), lick = 0.5 + flutter();
      pipe += TAU * (54 + 3 * pull) / sampleRate;
      samples[index] = deep.run(brown()) * 0.8 * pull + flames.run(whiteSample) * 1.5 * pull * lick
        + air.run(whiteSample) * 0.4 * lick * lick + (Math.sin(pipe) + Math.sin(pipe * 2) * 0.45) * 0.1 * pull;
    }
    addGrains(samples, sampleRate, random, 80, 0, 5, 1, () => ({
      type: 'bp', f: random.range(900, 3600), q: 1.4, attack: 0.0003, decay: random.range(0.002, 0.007), gain: 0.08 + 0.55 * random.next01() ** 3,
    }));
  } },
  // it goes out: the fire gutters in ever weaker gulps while the pressure leaves it in a hiss that falls, then the iron ticks as it cools
  furnaceChoke: mono(3.6, 2, (samples, sampleRate, random) => {
    addThump(samples, sampleRate, 0, { f: 105, f2: 36, glide: 0.09, decay: 0.3, gain: 0.8, drive: 1.6 });
    for (let index = 0, time = 0; index < 7; index++, time += 0.13 + index * 0.055) {
      const left = 1 - index / 7.5;
      addBurst(samples, sampleRate, time, { type: 'lp', f: 900 * left + 160, f2: 130, attack: 0.02, decay: 0.05 + 0.03 * left, gain: 1.6 * left, gen: random, drive: 1.4 });
      addThump(samples, sampleRate, time, { f: 90, f2: 48, glide: 0.04, attack: 0.012, decay: 0.07, gain: 0.45 * left });
    }
    const steam = new Biquad(sampleRate), draught = wander(random, sampleRate, 5);
    let phase = 0;
    for (let index = 0; index < samples.length; index++) {
      const time = index / sampleRate, fall = Math.exp(-time * 1.35);
      if ((index & 31) === 0) steam.set('bp', 420 + 5200 * fall, 0.9);
      phase += TAU * (30 + 130 * fall) / sampleRate;
      samples[index] += steam.run(random()) * 2.6 * ad(time, 0.1, 0.95) * (0.6 + 0.4 * draught()) + Math.sin(phase) * ad(time, 0.05, 0.6) * 0.35;
    }
    scatter(random, 9, 1.1, 3.3, 1.2, (time, index, fraction) => {
      addModes(samples, sampleRate, time, [[random.range(1500, 2600), 0.03, 0.14 * (1 - 0.6 * fraction)], [random.range(3400, 4800), 0.015, 0.06]]);
    });
  }),
  // the screen over a core tears: a rip that runs up through it, it gives way, and what is left of the field drains into the ground
  screenTear: mono(2.8, 1, (samples, sampleRate, random) => {
    const RIP = 0.6, cloth = new Biquad(sampleRate), sway = wander(random, sampleRate, 24);
    let phase = 0;
    for (let index = 0; index < samples.length; index++) {
      const time = index / sampleRate, fraction = Math.min(1, time / RIP), torn = Math.max(0, time - RIP);
      if ((index & 31) === 0) cloth.set('bp', 500 + 2300 * fraction * fraction, 1.3);
      phase += (torn ? 45 + 330 * Math.exp(-torn * 3) : 90 + 285 * fraction * fraction) / sampleRate;
      const field = Math.sin(TAU * phase) * 0.45 + Math.sin(TAU * phase * 1.5) * 0.25, teeth = Math.sin(TAU * phase * 0.5) > 0.2 ? 1 : 0.25;
      samples[index] = torn ? field * Math.exp(-torn / 0.5) : (cloth.run(random()) * teeth * (0.6 + 0.8 * sway()) * 3 + field * 0.5) * fraction;
    }
    addBurst(samples, sampleRate, RIP, { type: 'hp', f: 1500, attack: 0.0005, decay: 0.05, gain: 1, gen: random, drive: 2 });
    addThump(samples, sampleRate, RIP, { f: 130, f2: 36, glide: 0.08, decay: 0.38, gain: 1.1, drive: 1.6 });
    addGrains(samples, sampleRate, random, 70, RIP, 2.5, 1.8, (fraction) => ({ type: 'bp', f: random.range(1500, 5200), q: 2, attack: 0.0002, decay: 0.003, gain: (1 - fraction) * 0.55 }));
  }),
};

type BaseCue = { score: Score; range: Range; prio: number; len: number };

export function createBases({ E: engine, S: sound }: SoundContext) {
  const bases = sound.bases;
  const at = placedVoices(engine, sound, { lag: true, er: 1, wet: 1.4 });

  /** A row {score, range, prio, len} of SOUND.bases heard from where `ev` happened. */
  const tell = ({ score, range, prio: priority, len: length }: BaseCue, event: Point, how?: Parameters<typeof playScore>[3]) => playScore(engine, at(event.x, event.y, range, priority, length), score, how);
  const sizes: Record<string, Parameters<typeof playScore>[3]> = bases.sizes;
  const bySize = (row: BaseCue) => (event: Point & { size: string }) => tell(row, event, sizes[event.size]);

  return {
    on: {
      furnaceDown(event: EventPayloads['furnaceDown']) {
        tell(bases.furnaceDown, event, event.left ? undefined : bases.lastFurnace);
        if (event.takes) tell(bases.shieldBlow, event);
      },
      coreBared: (event: EventPayloads['coreBared']) => tell(bases.coreBared, event),
      shieldDown: (event: EventPayloads['shieldDown']) => tell(bases.shieldDown, event),
      shieldTouch: (event: EventPayloads['shieldTouch']) => tell(bases.shieldTouch, event),
      /** A zap where it was hit, the louder the harder; what the player shoots at it is never lost in the noise. */
      shieldWear(event: EventPayloads['shieldWear']) {
        const { gain, full, others } = bases.shieldWear, mine = event.owner === 'player';
        tell(bases.shieldWear, event, { gain: (mine ? 1 : others) * lerp(...gain, Math.min(1, event.amount / full)), rate: 0.7 + 0.3 * event.left });
      },
      baseAlert: bySize(bases.alert),
      raid: bySize(bases.raid),
      nestStirs: (event: EventPayloads['nestStirs']) => tell(bases.stirs, event),
      nestPours: (event: EventPayloads['nestPours']) => tell(bases.pours, event),
      baseDown: bySize(bases.down),
    },
  };
}
