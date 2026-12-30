// The mech's gatling, a heavy rotary gun. Every round is one baked sample (crack, bark, blast, breech) dropped into a
// single lasting voice, so a held trigger costs two voices at any rate of fire; frames that bring several rounds spread them out.
// Under the rounds lie the roar of the blasts running into each other and the drive of the barrels. No two rounds are alike in
// pitch, weight or spacing, so the burst hammers instead of humming. When the trigger lets go the echo rolls out and the barrels
// coast down. Overcharged, the rounds snap brighter and spark.
import type { Pair, Layers, Stream, SoundContext } from './types.ts';
import type { Player } from '../sim/types.ts';
import type { Recipes } from './synth.ts';
import { addBurst, addGrains, addThump, addModes, pinkGen, brownGen, Biquad, onePole, wander, ad, press, sat } from './dsp.ts';
import { clamp, lerp, TAU } from '../core/math.ts';
import { WEAPONS } from '../config/index.ts';
import { LOW, mono } from './synth.ts';

const DRIVE = { gear: 124, turn: 11 }; // Hz: tooth mesh and rotation of the spinning barrels

/** The barrel drive at phase angles `tooth` and `turn`: gear mesh, its overtones and rattling clearance. */
const drive = (tooth: number, turn: number, rattle: number) => {
  const knock = 0.5 + 0.5 * Math.cos(turn) ** 6;
  return (Math.sin(tooth) * 0.45 + Math.sin(tooth * 2.01) * 0.25 + Math.sin(tooth * 5.03) * 0.08) * (0.6 + 0.4 * knock) + rattle * knock;
};

/** Generated samples for this module. */
export const CANNON_SAMPLES: Recipes = {
  // one round: a blunt crack, the blast from the chest, a bark, the breech slamming behind it
  cannonRound: mono(0.3, 10, (samples, sampleRate, random) => {
    const low = random.range(50, 86);
    addBurst(samples, sampleRate, 0, { type: 'hp', f: random.range(1700, 2300), attack: 0.0002, decay: 0.0045, gain: 0.5, gen: random, drive: 2 });
    addBurst(samples, sampleRate, 0.0004, { type: 'bp', f: random.range(950, 1500), q: 0.8, attack: 0.0004, decay: 0.013, gain: 0.6, gen: random, drive: 2.5 });
    addBurst(samples, sampleRate, 0, {
      type: 'lp', f: random.range(1000, 1500), f2: 220, q: 0.8, attack: 0.0008, decay: random.range(0.011, 0.015), gain: 6.5, gen: random, drive: 2.8,
    });
    addBurst(samples, sampleRate, 0.001, { type: 'bp', f: random.range(330, 560), q: 0.8, attack: 0.001, decay: 0.012, gain: 11, gen: random, drive: 2 });
    addThump(samples, sampleRate, 0, { f: low * random.range(2.6, 3.4), f2: low, glide: 0.014, attack: 0.001, decay: random.range(0.018, 0.026), gain: 1.6, drive: 2.2 });
    const factor = random.range(0.85, 1.15), at = random.range(0.016, 0.024);
    addModes(samples, sampleRate, at, [[520 * factor, 0.012, 0.16], [1180 * factor, 0.009, 0.14], [2300 * factor, 0.005, 0.09]]);
    press(samples, 2.6);
  }),
  // the overcharge leaving with a round: a hot spit of plasma and a few sparks
  cannonHot: mono(0.2, 5, (samples, sampleRate, random) => {
    const f0 = random.range(1900, 2500);
    let phase = 0, pm = 0;
    for (let stepIndex = 0; stepIndex < samples.length; stepIndex++) {
      const time = stepIndex / sampleRate, frequency = 260 + f0 * Math.exp(-time * 45);
      pm += TAU * frequency * 1.51 / sampleRate;
      phase += TAU * frequency * (1 + Math.sin(pm) * 0.9) / sampleRate;
      samples[stepIndex] = Math.sin(phase) * ad(time, 0.0008, 0.022) * 0.55;
    }
    addBurst(samples, sampleRate, 0, { type: 'bp', f: random.range(2600, 3400), f2: 1300, q: 0.8, attack: 0.0004, decay: 0.03, gain: 0.8, gen: random, drive: 2 });
    addGrains(samples, sampleRate, random, 7, 0.01, 0.12, 1.4, (fraction) => ({ type: 'hp', f: 4200, attack: 0.0002, decay: 0.0018, gain: (1 - fraction) * 0.35 }));
  }),
  // blasts running into each other: a torn, uneven pressure roar without a beat of its own
  cannonRoar: { ...LOW, seconds: 3.4, loop: 0.3, peak: 0.85, make([samples], sampleRate, random) {
    const pink = pinkGen(random), brown = brownGen(random), body = new Biquad(sampleRate).set('bp', 210, 0.5);
    const mid = new Biquad(sampleRate).set('bp', 620, 0.7), deep = new Biquad(sampleRate).set('bp', 85, 0.8);
    const tear = wander(random, sampleRate, 34), swell = wander(random, sampleRate, 5);
    for (let stepIndex = 0; stepIndex < samples.length; stepIndex++) {
      const pinkSample = pink(), am = (0.35 + 1.1 * tear()) * (0.75 + 0.5 * swell());
      samples[stepIndex] = sat((body.run(pinkSample) * 2.6 + mid.run(pinkSample) * 0.7 + deep.run(brown()) * 1.3) * am, 1.8);
    }
  } },
  // the burst rolling away over the ground once the trigger is let go
  cannonTail: mono(2.2, 3, (samples, sampleRate, random) => {
    const brown = brownGen(random), pink = pinkGen(random), body = new Biquad(sampleRate).set('bp', 240, 0.5), dark = onePole(sampleRate, 1400);
    for (let stepIndex = 0; stepIndex < samples.length; stepIndex++) {
      const time = stepIndex / sampleRate;
      if ((stepIndex & 255) === 0) dark.setF(1300 * Math.exp(-time * 2) + 150);
      samples[stepIndex] = dark(body.run(pink()) * 1.9 + brown() * 0.5) * ad(time, 0.012, 0.42);
    }
    addGrains(samples, sampleRate, random, 11, 0.03, 0.8, 1.2, (fraction) => ({
      type: 'bp', f: random.range(180, 520) * (1 - 0.4 * fraction), q: 0.7, attack: 0.006, decay: random.range(0.04, 0.09), gain: 0.6 * (1 - 0.8 * fraction),
    }));
  }, { ...LOW, fadeOut: 0.3 }),
  // a spent case bouncing on the ground
  casing: mono(0.5, 5, (samples, sampleRate, random) => {
    const frequency = random.range(2100, 2900);
    [0, random.range(0.07, 0.1), random.range(0.13, 0.17), random.range(0.19, 0.22)].forEach((time, stepIndex) => {
      const gain = 0.6 ** stepIndex;
      addModes(samples, sampleRate, time, [[frequency, 0.05, gain], [frequency * 2.76, 0.03, gain * 0.4], [frequency * 0.52, 0.03, gain * 0.4]]);
      addBurst(samples, sampleRate, time, { type: 'hp', f: 4000, attack: 0.0002, decay: 0.002, gain: gain * 0.3, gen: random });
    });
  }),
  spinLoop: { seconds: 2.1, loop: 0.1, peak: 0.8, make([samples], sampleRate, random) {
    const rattle = new Biquad(sampleRate).set('bp', 1500, 1.4);
    for (let stepIndex = 0; stepIndex < samples.length; stepIndex++) samples[stepIndex] = drive(
      TAU * DRIVE.gear * stepIndex / sampleRate, TAU * DRIVE.turn * stepIndex / sampleRate,
      rattle.run(random()) * 0.8
    );
  } },
  // the barrels coasting to a stop, the pawl ticking slower and slower
  spinDown: mono(1.5, 2, (samples, sampleRate, random) => {
    const rattle = new Biquad(sampleRate).set('bp', 1300, 1.4);
    let tooth = 0, turn = 0;
    for (let stepIndex = 0; stepIndex < samples.length; stepIndex++) {
      const factor = Math.exp(-stepIndex / sampleRate * 2);
      tooth += TAU * DRIVE.gear * factor / sampleRate;
      turn += TAU * DRIVE.turn * factor / sampleRate;
      samples[stepIndex] = drive(tooth, turn, rattle.run(random()) * factor) * factor;
    }
  }),
};

export function createCannon({ E: engine, S: sound }: SoundContext) {
  const cannon = sound.weapons.cannon, usual = 1 / WEAPONS.gatling.rate;
  const between = ([lo, hi]: Pair) => lo + (hi - lo) * Math.random();
  let gun: Stream | null = null, body: Layers | null = null; // the voice of the rounds; the voice of roar and drive
  let lastAt = -10, since = 0, gap = usual, next = 0, toSub = 0, toCase = 0, hot = false, firing = false;

  function round(gun: Stream, at: number, side: number, level: number) {
    const pan = side * cannon.pan, options = { vary: cannon.vary, gainVary: cannon.gainVary };
    engine.sample(gun.v, 'cannonRound', at, { ...options, gain: cannon.round * level * (hot ? cannon.hot.gain : 1), rate: hot ? cannon.hot.rate : 1, pan });
    if (hot) engine.sample(gun.v, 'cannonHot', at, { ...options, gain: cannon.hot.spark * level, pan });
    if (--toSub <= 0) {
      toSub = Math.round(between(cannon.sub.every));
      engine.sample(gun.v, 'subThump', at, { gain: cannon.sub.gain * level, rate: between(cannon.sub.rate), dur: cannon.sub.dur, fadeOut: cannon.sub.dur * 0.6 });
    }
    if (--toCase <= 0) {
      toCase = Math.round(between(cannon.casing.every));
      engine.sample(gun.v, 'casing', at + between(cannon.casing.delay), { gain: cannon.casing.gain, pan: side * cannon.casing.pan });
    }
  }

  /** One round from the right (side 1) or left (-1) barrel cluster. */
  function shot(side = 1) {
    const now = engine.ac.currentTime, idle = now - lastAt;
    if (!engine.alive(gun)) gun = engine.stream({ prio: sound.weapons.prio, bus: 'cannon', er: cannon.er, wet: cannon.wet });
    if (idle > cannon.hold) { since = now; toSub = 0; } else gap = lerp(gap, idle, cannon.follow); // learnt from burst to burst; rounds of one frame count 0
    lastAt = now;
    if (!gun) return;
    const at = Math.max(now + sound.voices.leadIn, next);
    if (at > now + cannon.backlog) return;
    next = at + gap * cannon.squeeze;
    round(gun, at + Math.random() * gap * cannon.jitter, side, lerp(1, cannon.settle.to, Math.min(1, (now - since) / cannon.settle.time)));
  }

  /** Roar and drive follow the trigger; both share a voice. */
  function sustain(now: number) {
    if (!engine.alive(body)) body = firing ? engine.layers(['cannonRoar', 'spinLoop'], { prio: sound.weapons.prio, bus: 'cannon', er: cannon.er * 0.5 }) : null;
    if (!body) return;
    const [roar, spin] = body.layers, factor = firing ? 1 : 0;
    roar.g.gain.setTargetAtTime(cannon.roar.gain * factor * clamp(usual / gap, 0.7, 1.4), now, firing ? cannon.roar.rise : cannon.roar.fall);
    spin.g.gain.setTargetAtTime(cannon.spin.gain * factor, now, firing ? cannon.spin.rise : cannon.spin.fall);
    spin.src.playbackRate.setTargetAtTime(firing ? clamp(usual / gap, 1, cannon.spin.top) : 0.6, now, cannon.spin.rise);
  }

  /** The trigger was let go: echo and barrels, by the length of the burst. */
  function release() {
    if (!engine.alive(gun)) return;
    const time = Math.max(engine.ac.currentTime, next), weight = clamp((lastAt - since) / cannon.tail.full, cannon.tail.least, 1);
    engine.sample(gun.v, 'cannonTail', time, { gain: cannon.tail.gain * weight });
    if (weight > cannon.tail.least) engine.sample(gun.v, 'spinDown', time, { gain: cannon.spin.down, vary: 0.01, fadeIn: 0.05 });
  }

  function clear() {
    for (const handle of [gun, body]) engine.stopLoop(handle, cannon.fade);
    gun = body = null;
    firing = false;
    lastAt = -10;
  }

  /** Every frame; p: the player. */
  function update(player: Player) {
    const now = engine.ac.currentTime, was = firing;
    firing = now - lastAt < cannon.hold;
    const charged = player.overcharge > 0;
    if (engine.alive(gun) && (charged !== hot || !was)) gun.v.lp.frequency.setTargetAtTime(charged ? cannon.hot.cut : cannon.cut, now, 0.05);
    hot = charged;
    if (was && !firing) release();
    sustain(now);
    if (now - lastAt > cannon.rest && gun) clear();
  }

  return { shot, update, clear };
}
