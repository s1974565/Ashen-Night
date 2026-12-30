// The great guns on the walls of a fortress (sim/siegeguns.ts), up to thirteen of them, a shot every few tenths of a second: a deep, short report one feels in the chest,
// and long after it the thunder of its shell far out on the plain. They fire all night beside everything else, so they keep below the sounds of the mech's own guns in
// pitch, never push those aside, and shots that follow close on one another are softer than the first. Who stands beside one hears it loaded, in step with what one sees of that
// (VISUALS.sentries.load). Also: the plates that come off any mounted gun, the end of one, and a giant that is struck.
import type { Range, SoundContext } from './types.ts';
import type { World, Sentry, EventPayloads } from '../sim/types.ts';
import type { Recipes } from './synth.ts';
import { addBurst, addThump, pinkGen, brownGen, onePole, Biquad, wander, ad, press } from './dsp.ts';
import { loadingOf } from '../sim/siegeguns.ts';
import { VISUALS } from '../config/index.ts';
import { clamp, lerp } from '../core/math.ts';
import { LOW, mono } from './synth.ts';

/** Generated samples for this module. */
export const SIEGE_GUN_SAMPLES: Recipes = {
  // the report: the tank's cannon grown up, without its bright edge; a hard push of air, short, so that the next one finds room, then the echo of the walls
  greatGun: mono(2.2, 3, (samples, sampleRate, random) => {
    const pink = pinkGen(random), brown = brownGen(random), factor = random.range(0.94, 1.06), dark = new Biquad(sampleRate).set('lp', 1500, 0.6), floor = new Biquad(sampleRate).set('hp', 42, 0.7);
    addBurst(samples, sampleRate, 0, { type: 'bp', f: 620 * factor, f2: 210, q: 0.45, attack: 0.0012, decay: 0.045, gain: 6, gen: pink, drive: 2.6 });
    addBurst(samples, sampleRate, 0, { type: 'bp', f: 190 * factor, f2: 95, q: 0.45, attack: 0.003, decay: 0.15, gain: 17, gen: pink, drive: 3 });
    addThump(samples, sampleRate, 0, { f: 190 * factor, f2: 46, glide: 0.045, attack: 0.002, decay: 0.17, gain: 2.4, drive: 2.8 });
    for (let stepIndex = 0; stepIndex < samples.length; stepIndex++) samples[stepIndex] = floor.run(dark.run(samples[stepIndex]));
    press(samples, 3);
    const air = onePole(sampleRate, 700), soft = onePole(sampleRate, 700), swell = wander(random, sampleRate, 7), echoes = [
      [0.02, 0.05, 0.24, 1], [random.range(0.26, 0.32), 0.03, 0.22, 0.7],
      [random.range(0.62, 0.74), 0.05, 0.3, 0.4]
    ];
    for (let stepIndex = 0; stepIndex < samples.length; stepIndex++) {
      const time = stepIndex / sampleRate;
      let level = 0;
      for (const [at, attack, decay, gain] of echoes) level += gain * ad(time - at, attack, decay);
      samples[stepIndex] += soft(air(pink() * 2.2 + brown() * 0.3)) * level * (0.6 + 0.8 * swell()) * 0.42;
    }
  }, LOW),
  // a heavy shell going off kilometres away: no blow left, a slow swell of low thunder that stumbles once or twice and rolls off
  farThunder: mono(3.4, 4, (samples, sampleRate, random) => {
    const pink = pinkGen(random), brown = brownGen(random), mid = new Biquad(sampleRate).set('bp', 185, 0.6), low = new Biquad(sampleRate).set('bp', 100, 0.8), floor = new Biquad(sampleRate).set('hp', 48, 0.7), swell = wander(random, sampleRate, 5);
    const rolls = [[0, 0.03, 0.4, 1], [random.range(0.25, 0.45), 0.06, 0.5, 0.75], [random.range(0.8, 1.2), 0.12, 0.7, 0.5]];
    for (let stepIndex = 0; stepIndex < samples.length; stepIndex++) {
      const time = stepIndex / sampleRate;
      let level = 0;
      for (const [at, attack, decay, gain] of rolls) level += gain * ad(time - at, attack, decay);
      samples[stepIndex] = floor.run(mid.run(pink()) * 3.4 + low.run(brown()) * 1.5) * level * (0.35 + 0.9 * swell());
    }
    press(samples, 1.5);
  }, LOW),
};

type SiegeCue = { range: Range; prio: number; len: number; gain: number; rate: number; vary?: number };
export function createSiegeGuns({ E: engine, S: sound, blast }: SoundContext & { blast: ReturnType<typeof import('./explosions.ts').createExplosions>['blast'] }) {
  const { report, landing, loading, plate, end: endSounds, struck: strikeHit } = sound.siegeGuns, { open, ram, shut } = VISUALS.sentries.load;
  const STEPS = [
    [open[0], 'breechOpen', loading.open], [ram[1], 'breechHome', loading.ram],
    [shut[1], 'breechHome', loading.shut]
  ] as const; // [share of the time between two shots of one barrel, sample, how]
  const loaded = new WeakMap<Sentry, ReturnType<typeof loadingOf>[]>(); // sentry -> that share of either barrel as it was last heard
  let firedAt = -9, landedAt = -9;

  /** 0 right after another one .. 1 once `gap` s have passed. */
  const rested = (since: number, gap: number) => clamp((engine.ac.currentTime - since) / gap, 0, 1);

  /** One sample at a place. */
  function strike(sample: string, x: number, y: number, { range, prio: priority, len: length, gain, rate, vary = 0.08 }: SiegeCue) {
    const voice = engine.voice({ x, y, range: sound.ranges[range], prio: priority, len: length, lag: true, er: 0.8, wet: 0.8 });
    if (voice) engine.sample(voice, sample, voice.t, { gain, rate, vary });
  }

  return {
    /** Loading, of those beside the listener. */
    update({ sentries }: World) {
      for (const sentry of sentries) {
        if (sentry.kind !== 'siege' || !sentry.load || Math.hypot(sentry.x - engine.L.x, sentry.y - engine.L.y) > loading.near) continue;
        const now = [-1, 1].map((side) => loadingOf(sentry, side)), was = loaded.get(sentry) ?? now;
        loaded.set(sentry, now);
        for (const [at, sample, how] of STEPS) if (now.some((fraction, stepIndex) => was[stepIndex] < at && fraction >= at)) strike(sample, sentry.x, sentry.y, { ...loading, ...how });
      }
    },
    on: {
      gunPlate({ kind, x, y }: EventPayloads['gunPlate']) {
        strike('metalCrash', x, y, kind === 'siege' ? plate.great : plate.small);
      },
      sentryEnd({ kind, x, y, town }: EventPayloads['sentryEnd']) {
        if (town && endSounds[kind as keyof typeof endSounds]) blast(x, y, endSounds[kind as keyof typeof endSounds]);
      },
      siegeHit({ x, y }: EventPayloads['siegeHit']) {
        strike('metalCrash', x, y, strikeHit);
      },
      sentryShot({ kind, x, y }: EventPayloads['sentryShot']) {
        if (kind !== 'siege') return;
        const rest = rested(firedAt, report.ease), near = Math.hypot(x - engine.L.x, y - engine.L.y) < report.near;
        if (rest * report.ease < report.gap && !near) return;
        firedAt = engine.ac.currentTime;
        const voice = engine.voice({
          x, y, range: sound.ranges[report.range], prio: report.prio, len: 2.2, lag: true, er: report.er,
          wet: report.wet, occlusion: false, level: lerp(report.least, 1, rest)
        });
        if (voice) engine.sample(voice, 'greatGun', voice.t, { gain: report.gain, vary: report.vary });
      },
      explosion({ source, x, y, radius }: EventPayloads['explosion']) {
        if (source !== 'siege') return;
        const distance = Math.hypot(x - engine.L.x, y - engine.L.y);
        if (distance < landing.far) { blast(x, y, { radius, big: true, kind: 'siege' }); return; }
        const rest = rested(landedAt, landing.ease);
        if (rest * landing.ease < landing.gap) return;
        landedAt = engine.ac.currentTime;
        const voice = engine.voice({
          x, y, range: sound.ranges[landing.range], prio: landing.prio, len: 3.4, lag: true,
          lagMax: landing.lagMax, wet: landing.wet, occlusion: false, yields: true,
          level: lerp(landing.least, 1, rest)
        });
        if (voice) engine.sample(voice, 'farThunder', voice.t, { gain: landing.gain, vary: landing.vary });
      },
    },
  };
}
