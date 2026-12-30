// Gatling turrets: the brrrt you know without looking. Each spinning turret is one positioned voice of three loops: the electric
// whine of the barrels, the tearing burst close by and the same burst from afar, dull and smeared by its echoes. The burst is far
// more regular than the player's cannon, so it has a pitch of its own, and pitch and whine follow the spin of the barrels.
import type { Layers, SoundContext } from './types.ts';
import type { Recipe, Recipes } from './synth.ts';
import type { RandomSource } from './dsp.ts';
import type { Sentry, EventPayloads, World } from '../sim/types.ts';
import { addBurst, addThump, addModes, Biquad, onePole, wander, sat } from './dsp.ts';
import { clamp, lerp, smoothstep, TAU } from '../core/math.ts';
import { SOUND } from '../config/presentation/audio.ts';
import { LOW } from './synth.ts';

const RATE = SOUND.turret.rate, FADE = 0.06; // rounds/s, s of loop cross-fade

/** `count` rounds as evenly as barrels bring them, plus the loop's cross-fade. */
const burst = (
  count: number, options: Partial<Recipe>,
  round: (data: Float32Array, rate: number, random: RandomSource, time: number, gain: number) => void,
  finish: (data: Float32Array, rate: number, random: RandomSource) => void
): Recipe => ({
  ...options, seconds: count / RATE + FADE, loop: FADE, peak: 0.88,
  make([samples], sampleRate, random) {
    for (let factor = -1; factor < count + 3; factor++) round(samples, sampleRate, random, (factor + random.range(0, 0.13)) / RATE + 0.004, random.range(0.72, 1));
    finish(samples, sampleRate, random);
  },
});

/** Generated samples for this module. */
export const TURRET_SAMPLES: Recipes = {
  gatlingNear: burst(101, {}, (samples, sampleRate, random, time, gain) => {
    addBurst(samples, sampleRate, time, { type: 'hp', f: random.range(2100, 2900), attack: 0.0002, decay: 0.0022, gain: 0.42 * gain, gen: random, drive: 2 });
    addBurst(samples, sampleRate, time, { type: 'bp', f: random.range(680, 1050), q: 0.9, attack: 0.0004, decay: 0.0065, gain: 1.7 * gain, gen: random, drive: 2.2 });
    addBurst(samples, sampleRate, time, { type: 'lp', f: 900, f2: 300, q: 0.8, attack: 0.0008, decay: 0.01, gain: 5 * gain, gen: random, drive: 2 });
    addThump(samples, sampleRate, time, { f: random.range(210, 260), f2: random.range(92, 124), glide: 0.006, attack: 0.0008, decay: 0.01, gain: 0.45 * gain, drive: 1.6 });
    addModes(samples, sampleRate, time + 0.003, [[430, 0.02, 0.07 * gain], [1240, 0.012, 0.05 * gain]]); // housing
  }, (samples, sampleRate, random) => {
    const breath = wander(random, sampleRate, 6);
    for (let index = 0; index < samples.length; index++) samples[index] = sat(samples[index] * (0.85 + 0.3 * breath()), 1.5);
  }),
  gatlingFar: burst(131, LOW, (samples, sampleRate, random, time, gain) => {
    addBurst(samples, sampleRate, time, { type: 'bp', f: random.range(330, 480), q: 0.8, attack: 0.001, decay: 0.009, gain: 6 * gain, gen: random, drive: 1.6 });
    addThump(samples, sampleRate, time, { f: 190, f2: random.range(95, 125), glide: 0.007, attack: 0.0015, decay: 0.011, gain: 0.45 * gain });
  }, (samples, sampleRate, random) => {
    const dry = samples.slice(), sampleCount = samples.length, dark = onePole(sampleRate, 1100), sway = wander(random, sampleRate, 3);
    for (let index = 0; index < sampleCount; index++) { // echoes off the ground and the houses, wrapped around the loop
      const echo = (sum: number) => dry[(index + sampleCount - Math.floor(sum * sampleRate)) % sampleCount];
      const wet = echo(0.031) * 0.5 + echo(0.083) * 0.4 + echo(0.149) * 0.3;
      samples[index] = dark(dry[index] + wet) * (0.8 + 0.4 * sway());
    }
  }),
  gatlingWhine: { seconds: 2.1, loop: 0.1, peak: 0.8, make([samples], sampleRate, random) {
    const gear = new Biquad(sampleRate).set('bp', 2300, 1.6), wob = wander(random, sampleRate, 5);
    let phase = 0;
    for (let index = 0; index < samples.length; index++) {
      phase += TAU * 410 * (1 + 0.006 * (wob() - 0.5)) / sampleRate;
      samples[index] = Math.sin(phase) * 0.45 + Math.sin(phase * 2) * 0.26 + Math.sin(phase * 3.01) * 0.12 + gear.run(random()) * 0.5 * (0.7 + 0.3 * Math.cos(phase / 24));
    }
  } },
};

export function createTurrets({ E: engine, S: sound }: SoundContext) {
  const turret = sound.turret;
  type TurretSound = { h: Layers | null; firing: boolean; d: number };
  const known = new Map<Sentry, TurretSound>(); // sentry -> {h: its voice, shotAt, firing, d: distance}
  const shotAt = new Map<number, number>(); // id -> when its last round was heard
  const near: [Sentry, TurretSound][] = []; // reused per frame: turrets that spin, as [sentry, state]

  /** Level, pitch and colour of one turret's voice. share: how much of itself it keeps beside the others. */
  function drive(sentry: Sentry, machine: TurretSound, now: number, share: number) {
    const { spin } = sentry, pace = clamp(sentry.def.rate! / turret.rate, ...turret.pace);
    const fires = now - (shotAt.get(sentry.id) ?? -1) < turret.hold, far = smoothstep(turret.far.from, turret.far.full, machine.d);
    if (!engine.alive(machine.h)) {
      const place = { x: sentry.x, y: sentry.y, range: sound.ranges[turret.range], prio: turret.prio, bus: 'guns' as const, er: turret.er, wet: turret.wet };
      machine.h = engine.layers(['gatlingNear', 'gatlingFar', 'gatlingWhine'], place);
    }
    if (!machine.h) return;
    const [close, away, whine] = machine.h.layers, level = fires ? share : 0, tc = fires ? turret.attack : turret.release;
    close.g.gain.setTargetAtTime(turret.gain * level * Math.sqrt(1 - far), now, tc);
    away.g.gain.setTargetAtTime(turret.gain * turret.far.gain * level * Math.sqrt(far), now, tc);
    whine.g.gain.setTargetAtTime(turret.whine * share * spin * spin, now, 0.05);
    for (const layer of [close, away]) layer.src.playbackRate.setTargetAtTime(pace * lerp(turret.slow, 1, spin), now, 0.04);
    whine.src.playbackRate.setTargetAtTime(lerp(turret.whineLow, 1, spin), now, 0.05);
    if (machine.firing && !fires) engine.sample(machine.h.v, 'gunTail', now, { gain: turret.tail * share, rate: turret.tailRate });
    machine.firing = fires;
  }

  function update(world: World) {
    const now = engine.ac.currentTime;
    near.length = 0;
    for (const sentry of world.sentries) {
      if (sentry.kind !== 'gun') continue;
      let machine = known.get(sentry);
      if (!machine) known.set(sentry, machine = { h: null, firing: false, d: 0 });
      machine.d = Math.hypot(sentry.x - engine.L.x, sentry.y - engine.L.y);
      if (sentry.spin > turret.still && machine.d < sound.ranges[turret.range]) near.push([sentry, machine]);
      else if (machine.h) { engine.stopLoop(machine.h, turret.fade); machine.h = null; machine.firing = false; }
    }
    near.sort((left, right) => left[1].d - right[1].d);
    const share = Math.min(near.length, turret.max) ** -turret.ease;
    near.forEach(([sentry, machine], index) => {
      if (index < turret.max) drive(sentry, machine, now, share);
      else if (machine.h) { engine.stopLoop(machine.h, turret.fade); machine.h = null; }
    });
    for (const [sentry, machine] of known) if (!world.sentries.includes(sentry)) { engine.stopLoop(machine.h, turret.fade); known.delete(sentry); shotAt.delete(sentry.id); }
  }

  return {
    update,
    clear() { for (const machine of known.values()) engine.stopLoop(machine.h, turret.fade); known.clear(); shotAt.clear(); },
    on: { sentryShot(event: EventPayloads['sentryShot']) { if (event.kind === 'gun') shotAt.set(event.id, engine.ac.currentTime); } },
  };
}
