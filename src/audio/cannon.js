// The mech's gatling, a heavy rotary gun. Every round is one baked sample (crack, bark, blast, breech) dropped into a
// single lasting voice, so a held trigger costs two voices at any rate of fire; frames that bring several rounds spread them out.
// Under the rounds lie the roar of the blasts running into each other and the drive of the barrels. No two rounds are alike in
// pitch, weight or spacing, so the burst hammers instead of humming. When the trigger lets go the echo rolls out and the barrels
// coast down. Overcharged, the rounds snap brighter and spark.
import { addBurst, addGrains, addThump, addModes, pinkGen, brownGen, Biquad, onePole, wander, ad, press, sat } from './dsp.js';
import { clamp, lerp, TAU } from '../core/math.js';
import { WEAPONS } from '../config/index.js';
import { LOW, mono } from './synth.js';

const DRIVE = { gear: 124, turn: 11 }; // Hz: tooth mesh and rotation of the spinning barrels

/** The barrel drive at phase angles `tooth` and `turn`: gear mesh, its overtones and rattling clearance. */
const drive = (tooth, turn, rattle) => {
  const knock = 0.5 + 0.5 * Math.cos(turn) ** 6;
  return (Math.sin(tooth) * 0.45 + Math.sin(tooth * 2.01) * 0.25 + Math.sin(tooth * 5.03) * 0.08) * (0.6 + 0.4 * knock) + rattle * knock;
};

/** Generated samples for this module. */
export const CANNON_SAMPLES = {
  // one round: a blunt crack, the blast from the chest, a bark, the breech slamming behind it
  cannonRound: mono(0.3, 10, (d, sr, rnd) => {
    const low = rnd.range(50, 86);
    addBurst(d, sr, 0, { type: 'hp', f: rnd.range(1700, 2300), attack: 0.0002, decay: 0.0045, gain: 0.5, gen: rnd, drive: 2 });
    addBurst(d, sr, 0.0004, { type: 'bp', f: rnd.range(950, 1500), q: 0.8, attack: 0.0004, decay: 0.013, gain: 0.6, gen: rnd, drive: 2.5 });
    addBurst(d, sr, 0, {
      type: 'lp', f: rnd.range(1000, 1500), f2: 220, q: 0.8, attack: 0.0008, decay: rnd.range(0.011, 0.015), gain: 6.5, gen: rnd, drive: 2.8,
    });
    addBurst(d, sr, 0.001, { type: 'bp', f: rnd.range(330, 560), q: 0.8, attack: 0.001, decay: 0.012, gain: 11, gen: rnd, drive: 2 });
    addThump(d, sr, 0, { f: low * rnd.range(2.6, 3.4), f2: low, glide: 0.014, attack: 0.001, decay: rnd.range(0.018, 0.026), gain: 1.6, drive: 2.2 });
    const k = rnd.range(0.85, 1.15), at = rnd.range(0.016, 0.024);
    addModes(d, sr, at, [[520 * k, 0.012, 0.16], [1180 * k, 0.009, 0.14], [2300 * k, 0.005, 0.09]]);
    press(d, 2.6);
  }),
  // the overcharge leaving with a round: a hot spit of plasma and a few sparks
  cannonHot: mono(0.2, 5, (d, sr, rnd) => {
    const f0 = rnd.range(1900, 2500);
    let ph = 0, pm = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / sr, f = 260 + f0 * Math.exp(-t * 45);
      pm += TAU * f * 1.51 / sr;
      ph += TAU * f * (1 + Math.sin(pm) * 0.9) / sr;
      d[i] = Math.sin(ph) * ad(t, 0.0008, 0.022) * 0.55;
    }
    addBurst(d, sr, 0, { type: 'bp', f: rnd.range(2600, 3400), f2: 1300, q: 0.8, attack: 0.0004, decay: 0.03, gain: 0.8, gen: rnd, drive: 2 });
    addGrains(d, sr, rnd, 7, 0.01, 0.12, 1.4, (u) => ({ type: 'hp', f: 4200, attack: 0.0002, decay: 0.0018, gain: (1 - u) * 0.35 }));
  }),
  // blasts running into each other: a torn, uneven pressure roar without a beat of its own
  cannonRoar: { ...LOW, seconds: 3.4, loop: 0.3, peak: 0.85, make([d], sr, rnd) {
    const pink = pinkGen(rnd), brown = brownGen(rnd), body = new Biquad(sr).set('bp', 210, 0.5);
    const mid = new Biquad(sr).set('bp', 620, 0.7), deep = new Biquad(sr).set('bp', 85, 0.8);
    const tear = wander(rnd, sr, 34), swell = wander(rnd, sr, 5);
    for (let i = 0; i < d.length; i++) {
      const p = pink(), am = (0.35 + 1.1 * tear()) * (0.75 + 0.5 * swell());
      d[i] = sat((body.run(p) * 2.6 + mid.run(p) * 0.7 + deep.run(brown()) * 1.3) * am, 1.8);
    }
  } },
  // the burst rolling away over the ground once the trigger is let go
  cannonTail: mono(2.2, 3, (d, sr, rnd) => {
    const brown = brownGen(rnd), pink = pinkGen(rnd), body = new Biquad(sr).set('bp', 240, 0.5), dark = onePole(sr, 1400);
    for (let i = 0; i < d.length; i++) {
      const t = i / sr;
      if ((i & 255) === 0) dark.setF(1300 * Math.exp(-t * 2) + 150);
      d[i] = dark(body.run(pink()) * 1.9 + brown() * 0.5) * ad(t, 0.012, 0.42);
    }
    addGrains(d, sr, rnd, 11, 0.03, 0.8, 1.2, (u) => ({
      type: 'bp', f: rnd.range(180, 520) * (1 - 0.4 * u), q: 0.7, attack: 0.006, decay: rnd.range(0.04, 0.09), gain: 0.6 * (1 - 0.8 * u),
    }));
  }, { ...LOW, fadeOut: 0.3 }),
  // a spent case bouncing on the ground
  casing: mono(0.5, 5, (d, sr, rnd) => {
    const f = rnd.range(2100, 2900);
    [0, rnd.range(0.07, 0.1), rnd.range(0.13, 0.17), rnd.range(0.19, 0.22)].forEach((t, k) => {
      const g = 0.6 ** k;
      addModes(d, sr, t, [[f, 0.05, g], [f * 2.76, 0.03, g * 0.4], [f * 0.52, 0.03, g * 0.4]]);
      addBurst(d, sr, t, { type: 'hp', f: 4000, attack: 0.0002, decay: 0.002, gain: g * 0.3, gen: rnd });
    });
  }),
  spinLoop: { seconds: 2.1, loop: 0.1, peak: 0.8, make([d], sr, rnd) {
    const rattle = new Biquad(sr).set('bp', 1500, 1.4);
    for (let i = 0; i < d.length; i++) d[i] = drive(TAU * DRIVE.gear * i / sr, TAU * DRIVE.turn * i / sr, rattle.run(rnd()) * 0.8);
  } },
  // the barrels coasting to a stop, the pawl ticking slower and slower
  spinDown: mono(1.5, 2, (d, sr, rnd) => {
    const rattle = new Biquad(sr).set('bp', 1300, 1.4);
    let tooth = 0, turn = 0;
    for (let i = 0; i < d.length; i++) {
      const k = Math.exp(-i / sr * 2);
      tooth += TAU * DRIVE.gear * k / sr;
      turn += TAU * DRIVE.turn * k / sr;
      d[i] = drive(tooth, turn, rattle.run(rnd()) * k) * k;
    }
  }),
};

/**
 * @param {{E: object, S: object}} ctx engine and SOUND
 */
export function createCannon({ E, S }) {
  const C = S.weapons.cannon, usual = 1 / WEAPONS.gatling.rate;
  const between = ([lo, hi]) => lo + (hi - lo) * Math.random();
  let gun = null, body = null; // the voice of the rounds; the voice of roar and drive
  let lastAt = -10, since = 0, gap = usual, next = 0, toSub = 0, toCase = 0, hot = false, firing = false;

  function round(at, side, level) {
    const pan = side * C.pan, o = { vary: C.vary, gainVary: C.gainVary };
    E.sample(gun.v, 'cannonRound', at, { ...o, gain: C.round * level * (hot ? C.hot.gain : 1), rate: hot ? C.hot.rate : 1, pan });
    if (hot) E.sample(gun.v, 'cannonHot', at, { ...o, gain: C.hot.spark * level, pan });
    if (--toSub <= 0) {
      toSub = Math.round(between(C.sub.every));
      E.sample(gun.v, 'subThump', at, { gain: C.sub.gain * level, rate: between(C.sub.rate), dur: C.sub.dur, fadeOut: C.sub.dur * 0.6 });
    }
    if (--toCase <= 0) {
      toCase = Math.round(between(C.casing.every));
      E.sample(gun.v, 'casing', at + between(C.casing.delay), { gain: C.casing.gain, pan: side * C.casing.pan });
    }
  }

  /** One round from the right (side 1) or left (-1) barrel cluster. */
  function shot(side = 1) {
    const now = E.ac.currentTime, idle = now - lastAt;
    if (!E.alive(gun)) gun = E.stream({ prio: S.weapons.prio, bus: 'cannon', er: C.er, wet: C.wet });
    if (idle > C.hold) { since = now; toSub = 0; } else gap = lerp(gap, idle, C.follow); // learnt from burst to burst; rounds of one frame count 0
    lastAt = now;
    if (!gun) return;
    const at = Math.max(now + S.voices.leadIn, next);
    if (at > now + C.backlog) return;
    next = at + gap * C.squeeze;
    round(at + Math.random() * gap * C.jitter, side, lerp(1, C.settle.to, Math.min(1, (now - since) / C.settle.time)));
  }

  /** Roar and drive follow the trigger; both share a voice. */
  function sustain(now) {
    if (!E.alive(body)) body = firing ? E.layers(['cannonRoar', 'spinLoop'], { prio: S.weapons.prio, bus: 'cannon', er: C.er * 0.5 }) : null;
    if (!body) return;
    const [roar, spin] = body.layers, k = firing ? 1 : 0;
    roar.g.gain.setTargetAtTime(C.roar.gain * k * clamp(usual / gap, 0.7, 1.4), now, firing ? C.roar.rise : C.roar.fall);
    spin.g.gain.setTargetAtTime(C.spin.gain * k, now, firing ? C.spin.rise : C.spin.fall);
    spin.src.playbackRate.setTargetAtTime(firing ? clamp(usual / gap, 1, C.spin.top) : 0.6, now, C.spin.rise);
  }

  /** The trigger was let go: echo and barrels, by the length of the burst. */
  function release() {
    if (!E.alive(gun)) return;
    const t = Math.max(E.ac.currentTime, next), weight = clamp((lastAt - since) / C.tail.full, C.tail.least, 1);
    E.sample(gun.v, 'cannonTail', t, { gain: C.tail.gain * weight });
    if (weight > C.tail.least) E.sample(gun.v, 'spinDown', t, { gain: C.spin.down, vary: 0.01, fadeIn: 0.05 });
  }

  function clear() {
    for (const h of [gun, body]) E.stopLoop(h, C.fade);
    gun = body = null;
    firing = false;
    lastAt = -10;
  }

  /** Every frame; p: the player. */
  function update(p) {
    const now = E.ac.currentTime, was = firing;
    firing = now - lastAt < C.hold;
    const charged = p.overcharge > 0;
    if (E.alive(gun) && (charged !== hot || !was)) gun.v.lp.frequency.setTargetAtTime(charged ? C.hot.cut : C.cut, now, 0.05);
    hot = charged;
    if (was && !firing) release();
    sustain(now);
    if (now - lastAt > C.rest && gun) clear();
  }

  return { shot, update, clear };
}
