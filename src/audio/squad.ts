// The allied machines around the player: their guns (guns.ts), rearming, servo legs in step with their weight, plates taking hits,
// a machine shutting down, and short data chirps over the radio for callouts. Nobody out there is human, and nothing sounds it.
// Also lends its radio to others.
import type { Sound, Range, Pair, Space, SoundContext } from './types.ts';
import type { Ally, EventPayloads, World } from '../sim/types.ts';
import type { Point } from '../core/math.ts';
import type { Recipes } from './synth.ts';
import { addBurst, addGrains, addThump, addModes, Biquad, ad, scatter } from './dsp.ts';
import { clamp, TAU } from '../core/math.ts';
import { mono } from './synth.ts';
import { createGuns } from './guns.ts';

/** Generated samples for this module. */
export const SQUAD_SAMPLES: Recipes = {
  // one step of a light machine: the geared drive of its leg whirs, a steel foot lands
  servoStep: mono(0.24, 5, (samples, sampleRate, random) => {
    const f0 = random.range(430, 540), count = Math.floor(0.08 * sampleRate), gear = new Biquad(sampleRate).set('bp', f0 * 2.3, 2.5);
    let phaseAngle = 0;
    for (let index = 0; index < count; index++) { // hardly a tone and hardly a rise: a clean one that climbs is a cork out of a bottle
      const fraction = index / count;
      phaseAngle += TAU * f0 * (1 + 0.22 * fraction) / sampleRate;
      samples[index] += (Math.sin(phaseAngle) * 0.1 + Math.sin(phaseAngle * 2.02) * 0.045 + gear.run(random()) * 0.2) * Math.sin(Math.PI * fraction);
    }
    const factor = random.range(0.9, 1.1);
    addModes(samples, sampleRate, 0.07, [[340 * factor, 0.012, 0.32], [890 * factor, 0.008, 0.2], [2100 * factor, 0.005, 0.2]]);
    addThump(samples, sampleRate, 0.07, { f: 170, f2: 90, glide: 0.01, decay: 0.025, gain: 0.95 });
    addBurst(samples, sampleRate, 0.07, { type: 'hp', f: 2600, attack: 0.0004, decay: 0.004, gain: 0.25, gen: random });
  }),
  // a blow on armour plate: a flat clank, loose bolts rattling after it
  plateHit: mono(0.4, 5, (samples, sampleRate, random) => {
    const factor = random.range(0.88, 1.14);
    addBurst(samples, sampleRate, 0, { type: 'bp', f: 1700, q: 0.8, attack: 0.0003, decay: 0.006, gain: 0.9, gen: random, drive: 2.5 });
    addModes(samples, sampleRate, 0, [[410 * factor, 0.05, 0.4], [733 * factor, 0.045, 0.35], [1290 * factor, 0.03, 0.25], [2380 * factor, 0.018, 0.15]]);
    addThump(samples, sampleRate, 0, { f: 200, f2: 95, glide: 0.012, decay: 0.03, gain: 0.6 });
    scatter(random, 4, 0.04, 0.16, 1.2, (time, index, fraction) => addModes(samples, sampleRate, time, [[random.range(1500, 3200), 0.007, (1 - fraction) * 0.18]]));
  }),
  // a machine going dark: a breaker trips, its drives run down, the frame sags and settles
  machineDown: mono(1.7, 3, (samples, sampleRate, random) => {
    addBurst(samples, sampleRate, 0, { type: 'bp', f: 2300, q: 0.8, attack: 0.0003, decay: 0.012, gain: 0.7, gen: random, drive: 3 });
    addGrains(samples, sampleRate, random, 16, 0, 0.5, 1.8, (fraction) => ({ type: 'hp', f: 3600, attack: 0.0002, decay: 0.002, gain: (1 - fraction) * 0.4 }));
    const f0 = random.range(330, 420), gear = new Biquad(sampleRate).set('bp', 1200, 1.5);
    let phaseAngle = 0;
    for (let index = 0; index < samples.length; index++) {
      const time = index / sampleRate, factor = Math.exp(-time * 2.6);
      phaseAngle += TAU * f0 * factor / sampleRate;
      samples[index] += (Math.sin(phaseAngle) * 0.3 + Math.sin(phaseAngle * 2) * 0.16 + Math.sin(phaseAngle * 5) * 0.05 + gear.run(random()) * 0.25 * factor) * ad(time, 0.02, 0.5);
    }
    const fall = random.range(0.5, 0.65);
    addThump(samples, sampleRate, fall, { f: 130, f2: 55, glide: 0.02, decay: 0.07, gain: 0.9, drive: 1.5 });
    for (const [time, levelGain] of [[0, 0.6], [0.11, 0.35], [0.19, 0.2]]) {
      addModes(samples, sampleRate, fall + time, [[262, 0.05, levelGain * 0.6], [618, 0.035, levelGain * 0.5], [1480, 0.018, levelGain * 0.3]]);
    }
  }),
  // radio: the squelch burst that opens and closes a transmission, band-limited like a handset
  radioSquelch: mono(0.12, 3, (samples, sampleRate, random) => {
    const hp = new Biquad(sampleRate).set('hp', 500, 0.7), lp = new Biquad(sampleRate).set('lp', 3400, 0.7);
    for (let index = 0; index < samples.length; index++) { const time = index / sampleRate; samples[index] = lp.run(hp.run(random())) * ad(time, 0.002, 0.03); }
    addModes(samples, sampleRate, 0, [[random.range(1100, 1300), 0.004, 0.3]]); // key click
  }),
  // one radio data chirp at 1 kHz (pitched by playbackRate): square-ish through the handset band
  radioChirp: mono(0.1, 1, (samples, sampleRate) => {
    const bp = new Biquad(sampleRate).set('bp', 1400, 0.8);
    for (let index = 0; index < samples.length; index++) {
      const time = index / sampleRate, sum = Math.sin(TAU * 1000 * time);
      samples[index] = (bp.run(Math.sign(sum)) * 0.7 + sum * 0.4) * Math.min(1, time * 400, Math.max(0, (0.08 - time) * 400)); // 80 ms, click-free
    }
  }),
};

/** What each kind of turret sounds like in guns.ts; the gatling (turret.ts) and the great guns (siegeguns.ts) have a voice of their own. */
const SENTRY_GUNS: Record<string, keyof Sound['squad']['guns']> = { rocket: 'turretRocket', light: 'townGun', turret: 'townGun' };

export function createSquad({ E: engine, S: sound, space }: SoundContext & { space: Space }) {
  const squadSettings = sound.squad, mech = sound.mech, guns = createGuns({ E: engine, S: sound });
  const phase = new Map<number, number>(); // ally id -> stride phase 0..1
  type Step = { rate: number; weight?: number; weightRate?: number; gain: number; ground: number; groundRate?: number; range: Range };
  const nearest: Ally[] = [];
  const distances = new Float64Array(squadSettings.maxSteps);
  let side = 1;

  /** A radio transmission on the helmet bus: squelch, chirps [[rate, at]...], squelch. pan: -1..1. */
  function radio(pattern: readonly Pair[], { gain = squadSettings.radio.gain, pan = 0, hiss = squadSettings.radio.hiss }: { gain?: number; pan?: number; hiss?: number } = {}) {
    const end = pattern.reduce((peak, [, time]) => Math.max(peak, time), 0) + squadSettings.radio.tail;
    const voice = engine.voice({ bus: 'ui', prio: 4, len: end + 0.2, pan });
    if (!voice) return null;
    for (const [bus, least] of Object.entries(squadSettings.radio.over)) engine.dip(bus as Parameters<typeof engine.dip>[0], least, end);
    engine.sample(voice, 'radioSquelch', voice.t, { gain: gain * squadSettings.radio.squelch });
    engine.noise(voice, voice.t, end, { color: 'pink', type: 'bandpass', freq: 1800, q: 0.9, peak: gain * hiss, attack: 0.01 });
    for (const [rate, time] of pattern) engine.sample(voice, 'radioChirp', voice.t + squadSettings.radio.lead + time, { gain, rate, vary: 0 });
    engine.sample(voice, 'radioSquelch', voice.t + squadSettings.radio.lead + end, { gain: gain * squadSettings.radio.squelch * 0.8, rate: 1.3 });
    return voice;
  }

  /** Several samples [[name, gain, rate]...] at (x, y) as one voice. */
  function at(event: Point, range: Range, priority: number, length: number, layers: readonly (readonly [string,number,number?])[]) {
    const voice = engine.voice({ x: event.x, y: event.y, range: sound.ranges[range], prio: priority, yields: true, len: length, er: 0.25 });
    if (voice) for (const [name, gain, rate] of layers) engine.sample(voice, name, voice.t, { gain, rate });
  }

  function step(ally: Ally, footsteps: Step) {
    const ground = mech.surfaces[space.surfaceAt(ally.x, ally.y) as keyof typeof mech.surfaces] || 'stepEarth';
    side = -side;
    const rate = footsteps.rate * (1 + side * 0.04);
    const weight: [string, number, number?][] = footsteps.weight ? [['mechStep', footsteps.gain * footsteps.weight, footsteps.weightRate]] : [];
    at(ally, footsteps.range, 1, 0.5, [['servoStep', footsteps.gain, rate], [ground, footsteps.gain * footsteps.ground, footsteps.groundRate], ...weight]);
  }

  /** Footfalls of the nearest moving allies, at a cadence that follows their speed. */
  function update(world: World, delta: number) {
    guns.update();
    nearest.length = 0;
    const radiusSquared = squadSettings.hear * squadSettings.hear;
    for (const ally of world.allies) {
      if (ally.dead) { phase.delete(ally.id); continue; }
      const distance = (ally.x - engine.L.x) ** 2 + (ally.y - engine.L.y) ** 2;
      if (!(distance < radiusSquared)) continue;
      // Insert after equal distances, retaining the original order of allies for step timing.
      let slot = nearest.length;
      while (slot > 0 && distance < distances[slot - 1]) {
        if (slot < squadSettings.maxSteps) {
          distances[slot] = distances[slot - 1];
          nearest[slot] = nearest[slot - 1];
        }
        slot--;
      }
      if (slot < squadSettings.maxSteps) {
        distances[slot] = distance;
        nearest[slot] = ally;
      }
    }
    for (const ally of nearest) {
      const footsteps = squadSettings.steps[ally.type as keyof typeof squadSettings.steps], speed = ally.speed ?? Math.hypot(ally.vx, ally.vy);
      if (speed < footsteps.minSpeed) { phase.set(ally.id, 0.5); continue; }
      const next = (phase.get(ally.id) ?? Math.random()) + clamp(speed / footsteps.stride, footsteps.cadence[0], footsteps.cadence[1]) * delta;
      if (next >= 1) step(ally, footsteps);
      phase.set(ally.id, next % 1);
    }
    if (phase.size > squadSettings.forgetAfter) for (const id of phase.keys()) if (!world.allies.some((ally) => ally.id === id)) phase.delete(id);
  }

  return {
    update, radio,
    clear() { phase.clear(); guns.clear(); },
    on: {
      allyShot(event: EventPayloads['allyShot']) { guns.fire(event.second ? 'walker' : event.allyType as keyof typeof squadSettings.guns, event.x, event.y); },
      wingShot(event: EventPayloads['wingShot']) { guns.fire('wing', event.x, event.y); },
      sentryShot(event: EventPayloads['sentryShot']) { if (SENTRY_GUNS[event.kind]) guns.fire(SENTRY_GUNS[event.kind], event.x, event.y); },
      telegraph(event: EventPayloads['telegraph']) { // an attack about to land near the player has to come through the gunfire
        if (Math.hypot(event.x - engine.L.x, event.y - engine.L.y) < squadSettings.hush.reach) engine.dip('guns', squadSettings.hush.level, squadSettings.hush.hold);
      },
      allyReload(event: EventPayloads['allyReload']) { at(event, 'tiny', 1, 1.2, squadSettings.reloads[event.allyType as keyof typeof squadSettings.reloads]); },
      allyHit(event: EventPayloads['allyHit']) { at(event, 'small', 2, 0.5, squadSettings.hit); },
      allyDown(event: EventPayloads['allyDown']) { at(
        event, 'medium', 3, 1.7,
        [['machineDown', squadSettings.down.gain, squadSettings.down.rate[event.allyType as keyof typeof squadSettings.down.rate]]]
      ); },
      allyCallout(event: EventPayloads['allyCallout']) {
        const callout: { chirps: readonly Pair[]; gain?: number } = squadSettings.callouts[event.kind as keyof typeof squadSettings.callouts] || squadSettings.callouts.contact;
        radio(callout.chirps, { gain: squadSettings.radio.gain * (callout.gain ?? 1), pan: engine.side(event.x, event.y) * squadSettings.radio.lean }); // leans toward the speaker
      },
    },
  };
}
