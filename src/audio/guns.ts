// The guns of the allied machines, and the rocket turret's launcher. Each shot is one sample with everything baked in (crack, chest
// body, mechanism, first slap off the ground). Guns of a kind that stand near each other share one lasting voice and one stream of
// shots, so forty machines cost a handful of voices: a crowd sounds denser and wider, not louder and louder. With distance the
// shots give way to dull thuds of body and echo, and one rolling tail per burst fills the air between them.
import type { Sound, Range, Stream, SoundContext } from './types.ts';
import type { Modes, RandomSource } from './dsp.ts';
import type { Point } from '../core/math.ts';
import type { Recipes } from './synth.ts';
import { addBurst, addGrains, addThump, addModes, brownGen, pinkGen, Biquad, onePole, wander, ad, press } from './dsp.ts';
import { smoothstep, TAU } from '../core/math.ts';
import { LOW, mono } from './synth.ts';

/** A bolt, breech or feed knocking at time `at`: metal modes [[Hz, decay s, gain]...] with a dry contact click. */
function knock(samples: Float32Array, sampleRate: number, random: RandomSource, at: number, modes: Modes, gain: number) {
  const factor = random.range(0.94, 1.06);
  addModes(samples, sampleRate, at, modes.map(([frequency, tau, levelGain]) => [frequency * factor, tau, levelGain]), gain);
  addBurst(samples, sampleRate, at, { type: 'hp', f: 3000, attack: 0.0002, decay: 0.0025, gain: gain * 0.4, gen: random });
}

/** The first echo off the ground and the nearest wall, right behind a shot. */
function slap(samples: Float32Array, sampleRate: number, random: RandomSource, at: number, frequency: number, decay: number, gain: number) {
  addBurst(samples, sampleRate, at * random.range(0.88, 1.14), { type: 'bp', f: frequency * random.range(0.88, 1.14), q: 0.6, attack: 0.004, decay, gain, gen: random });
}

/** Generated samples for this module. */
export const GUN_SAMPLES: Recipes = {
  // trooper: a light, quick machine gun, a snap and a short knock from the chest
  trooperShot: mono(0.2, 6, (samples, sampleRate, random) => {
    addBurst(samples, sampleRate, 0, { type: 'hp', f: random.range(2700, 3500), attack: 0.0001, decay: 0.0032, gain: 0.8, gen: random, drive: 2.5 });
    addBurst(samples, sampleRate, 0.0003, { type: 'bp', f: random.range(1100, 1500), q: 0.9, attack: 0.0003, decay: 0.011, gain: 0.7, gen: random, drive: 2 });
    addBurst(samples, sampleRate, 0, { type: 'lp', f: 950, f2: 260, q: 0.8, attack: 0.001, decay: 0.028, gain: 1.4, gen: random, drive: 2.5 });
    addThump(samples, sampleRate, 0, { f: random.range(280, 340), f2: random.range(140, 190), glide: 0.012, decay: random.range(0.02, 0.028), gain: 0.7, drive: 1.6 });
    knock(samples, sampleRate, random, 0.026, [[1450, 0.008, 0.5], [2600, 0.006, 0.3]], 0.22);
    slap(samples, sampleRate, random, 0.07, 620, 0.026, 0.22);
    press(samples, 2.2);
  }),
  // walker: a heavy gun, a deep slug with the breech and the feed chain behind it
  walkerShot: mono(0.32, 6, (samples, sampleRate, random) => {
    addBurst(samples, sampleRate, 0, { type: 'hp', f: 2100, attack: 0.0003, decay: 0.0048, gain: 0.85, gen: random, drive: 2.5 });
    addBurst(samples, sampleRate, 0.0005, { type: 'bp', f: random.range(750, 1000), q: 0.9, attack: 0.0006, decay: 0.018, gain: 0.8, gen: random, drive: 2.5 });
    addBurst(samples, sampleRate, 0, { type: 'lp', f: 1300, f2: 260, q: 0.8, attack: 0.001, decay: 0.045, gain: 5, gen: random, drive: 2.5 });
    addThump(samples, sampleRate, 0, { f: random.range(185, 225), f2: random.range(74, 98), glide: 0.018, decay: random.range(0.038, 0.05), gain: 0.95, drive: 2 });
    knock(samples, sampleRate, random, 0.034, [[430, 0.02, 0.5], [980, 0.014, 0.4], [1620, 0.009, 0.3]], 0.3);
    slap(samples, sampleRate, random, 0.1, 380, 0.045, 0.28);
    press(samples, 2.8);
  }, LOW),
  // a rocket leaving its tube: the hollow thump of the charge, back-blast, then the motor catching with a crackle
  launcherShot: mono(0.95, 3, (samples, sampleRate, random) => {
    addThump(samples, sampleRate, 0, { f: random.range(190, 220), f2: random.range(88, 100), glide: 0.028, decay: 0.075, gain: 0.9, drive: 2.2 });
    addBurst(samples, sampleRate, 0, { type: 'bp', f: random.range(1100, 1500), q: 0.7, attack: 0.0004, decay: 0.014, gain: 0.8, gen: random, drive: 3 });
    addModes(samples, sampleRate, 0.002, [[136, 0.08, 0.25], [262, 0.08, 0.36], [401, 0.06, 0.3], [775, 0.03, 0.14]]); // tube
    addBurst(samples, sampleRate, 0.004, { type: 'lp', f: 1700, f2: 300, q: 0.7, attack: 0.006, decay: 0.12, gain: 1.1, gen: random, drive: 2 });
    addBurst(samples, sampleRate, 0.05, { type: 'bp', f: 2600, f2: 1100, q: 0.8, attack: 0.02, decay: 0.12, gain: 0.55, gen: random, drive: 1.5 });
    addGrains(samples, sampleRate, random, 16, 0.05, 0.32, 1.4, (fraction) => ({ type: 'hp', f: 3200, attack: 0.0002, decay: 0.003, gain: (1 - fraction) * 0.35 }));
    slap(samples, sampleRate, random, 0.17, 420, 0.1, 0.3);
  }, LOW),
  // a tank's cannon: a hard muzzle blast that falls from bright to dark, a full, pressed body of noise over a thump that drops too fast to have a pitch,
  // then the echo of open air. All noise: anything that rings turns it into a bell. A shell that lands is deeper, longer, and shakes the ground
  tankShot: mono(1.3, 3, (samples, sampleRate, random) => {
    const pink = pinkGen(random), brown = brownGen(random), factor = random.range(0.93, 1.07);
    addBurst(samples, sampleRate, 0, { type: 'lp', f: 9000 * factor, f2: 420, q: 0.6, attack: 0.0002, decay: 0.026, gain: 1.6, gen: random, drive: 3 });
    addBurst(samples, sampleRate, 0, { type: 'bp', f: 900 * factor, f2: 260, q: 0.4, attack: 0.0006, decay: 0.05, gain: 3.5, gen: pink, drive: 2.5 });
    addBurst(samples, sampleRate, 0, { type: 'bp', f: 210 * factor, f2: 95, q: 0.4, attack: 0.0015, decay: 0.13, gain: 20, gen: pink, drive: 3 });
    addThump(samples, sampleRate, 0, { f: 210 * factor, f2: 42, glide: 0.03, attack: 0.001, decay: 0.13, gain: 2.2, drive: 2.5 });
    press(samples, 3.2);
    const air = onePole(sampleRate, 1500), soft = onePole(sampleRate, 1500), swell = wander(random, sampleRate, 9), echoes = [
      [0, 0.03, 0.19, 1], [random.range(0.17, 0.2), 0.02, 0.16, 0.8],
      [random.range(0.36, 0.44), 0.02, 0.16, 0.45]
    ];
    for (let index = 0; index < samples.length; index++) {
      const time = index / sampleRate;
      if ((index & 255) === 0) for (const lp of [air, soft]) lp.setF(1500 * Math.exp(-time * 1.6) + 160);
      let level = 0;
      for (const [at, attack, decay, gain] of echoes) level += gain * ad(time - at, attack, decay);
      samples[index] += soft(air(pink() * 2.2 + brown() * 0.25)) * level * (0.6 + 0.8 * swell()) * 0.41;
    }
  }),
  // any of them far off: no snap left, a dull knock and its first echoes
  gunFar: mono(0.5, 4, (samples, sampleRate, random) => {
    addThump(samples, sampleRate, 0, { f: random.range(200, 250), f2: random.range(125, 160), glide: 0.02, attack: 0.003, decay: 0.045, gain: 0.55, drive: 1.4 });
    addBurst(samples, sampleRate, 0, { type: 'lp', f: 900, f2: 240, q: 0.7, attack: 0.003, decay: 0.055, gain: 1.4, gen: random, drive: 2 });
    slap(samples, sampleRate, random, 0.1, 460, 0.06, 0.6);
    slap(samples, sampleRate, random, 0.21, 380, 0.08, 0.4);
  }, LOW),
  // the air after a burst: overlapping echoes off ground and walls sinking into a soft roll
  gunTail: mono(1.5, 4, (samples, sampleRate, random) => {
    const pink = pinkGen(random), body = new Biquad(sampleRate).set('bp', 330, 0.5), dark = onePole(sampleRate, 1500);
    for (let index = 0; index < samples.length; index++) {
      const time = index / sampleRate;
      if ((index & 255) === 0) dark.setF(1700 * Math.exp(-time * 2.2) + 220);
      samples[index] = dark(body.run(pink())) * ad(time, 0.05, 0.3) * 2.4;
    }
    addGrains(samples, sampleRate, random, 9, 0.06, 0.62, 1.2, (fraction) => ({
      type: 'bp', f: random.range(260, 780) * (1 - 0.4 * fraction), q: 0.7, attack: 0.008, decay: random.range(0.04, 0.08), gain: 0.55 * (1 - 0.7 * fraction),
    }));
  }, { ...LOW, fadeOut: 0.2 }),
  // a machine rearming itself: the drum unlocks, a servo turns it on, the feed seats and the bolt cycles
  drumSwap: mono(1.1, 3, (samples, sampleRate, random) => {
    knock(samples, sampleRate, random, 0.01, [[980, 0.014, 0.5], [2300, 0.009, 0.4]], 0.6);
    const motor = new Biquad(sampleRate).set('bp', 1500, 1.5), f0 = random.range(230, 290), length = random.range(0.42, 0.52);
    let phase = 0;
    for (let index = Math.floor(0.07 * sampleRate), offset = 0; offset < length * sampleRate; index++, offset++) {
      const fraction = offset / (length * sampleRate);
      phase += TAU * f0 * (1 + 1.4 * Math.sin(Math.PI * fraction)) / sampleRate;
      samples[index] += (Math.sin(phase) * 0.3 + Math.sin(phase * 3) * 0.12 + motor.run(random()) * 0.35) * Math.sin(Math.PI * fraction) ** 0.5 * 0.6;
    }
    for (let index = 0; index < 5; index++) knock(samples, sampleRate, random, 0.12 + index * length / 5.5, [[1750, 0.006, 0.5], [3100, 0.004, 0.3]], 0.22); // chambers passing
    knock(samples, sampleRate, random, length + 0.14, [[520, 0.022, 0.6], [1250, 0.014, 0.45], [2700, 0.008, 0.3]], 1);
    addThump(samples, sampleRate, length + 0.14, { f: 210, f2: 120, glide: 0.01, decay: 0.03, gain: 0.7 });
    knock(samples, sampleRate, random, length + 0.24, [[880, 0.014, 0.5], [2050, 0.01, 0.4]], 0.7);
  }),
  // the launcher: a rocket scraping down the tube, seating with a hollow clunk, the latch
  tubeLoad: mono(1.5, 2, (samples, sampleRate, random) => {
    const grit = new Biquad(sampleRate).set('bp', 950, 1.1), tube = new Biquad(sampleRate).set('bp', 270, 3), stutter = onePole(sampleRate, 24);
    for (let index = Math.floor(0.12 * sampleRate); index < 0.75 * sampleRate; index++) {
      const fraction = (index / sampleRate - 0.12) / 0.63, whiteSample = random();
      samples[index] += (grit.run(whiteSample) * 0.5 + tube.run(whiteSample)) * Math.sin(Math.PI * fraction) * Math.min(1, Math.abs(stutter(random())) * 14);
    }
    addThump(samples, sampleRate, 0.78, { f: 190, f2: 105, glide: 0.015, decay: 0.05, gain: 0.8 });
    knock(samples, sampleRate, random, 0.78, [[262, 0.06, 0.6], [401, 0.045, 0.5], [1150, 0.018, 0.35]], 0.8);
    knock(samples, sampleRate, random, 1.06, [[1350, 0.016, 0.5], [2650, 0.011, 0.4], [4400, 0.007, 0.25]], 0.8);
  }, LOW),
};

type GunKind = keyof Sound['squad']['guns'];
interface GunRow {
  range: Range; level: number; shot: string; rate: number; prio?: number; wet?: number;
  dip?: number; whoosh?: number; tail?: number; gap?: number; farRate?: number;
}
type GunGroup = Point & { kind: GunKind; h: Stream; shotAt: number; next: number; tailAt: number; flyAt: number };

export function createGuns({ E: engine, S: sound }: SoundContext) {
  const gunfire = sound.squad.fire;
  const groups: GunGroup[] = []; // guns of a kind firing side by side: {kind, x, y, h: their voice, shotAt, next, tailAt, flyAt}
  let crowd = 0, crowdAt = 0;

  /** How far one more shot is turned down: by the loudness of the last moments, so eight guns sound like more than one but not like eight. */
  function ease(now: number, loudness: number) {
    crowd = crowd * Math.exp((crowdAt - now) / gunfire.crowd.window) + loudness;
    crowdAt = now;
    return Math.max(1, crowd / gunfire.crowd.free) ** -gunfire.crowd.ease;
  }

  /** The group a gun of `kind` at (x, y) belongs to, opened if there is room for one more; otherwise the nearest of its kind, or null. */
  function groupAt(kind: GunKind, x: number, y: number) {
    let best = null, reach = Infinity, same = 0;
    for (const group of groups) {
      if (group.kind !== kind) continue;
      same++;
      const distance = Math.hypot(group.x - x, group.y - y);
      if (distance < reach) { reach = distance; best = group; }
    }
    if (reach < gunfire.groups.join || same >= gunfire.groups.perKind || groups.length >= gunfire.groups.max) return best;
    const row: GunRow = sound.squad.guns[kind];
    const handle = engine.stream({ x, y, range: sound.ranges[row.range], prio: gunfire.prio, yields: true, bus: 'guns', er: gunfire.er });
    if (!handle) return best;
    best = { kind, x, y, h: handle, shotAt: 0, next: 0, tailAt: -1, flyAt: -1 };
    groups.push(best);
    return best;
  }

  /**
   * A cannon: every shot in a voice of its own, which no crowd of small arms turns down or keeps out, while those step back.
   * From afar it is the same sound, only quieter.
   */
  function cannon(row: GunRow, x: number, y: number, distance: number) {
    const voice = engine.voice({ x, y, range: sound.ranges[row.range], prio: row.prio, len: 1.4, lag: true, er: gunfire.er, wet: row.wet, occlusion: false });
    if (!voice) return;
    voice.lp.frequency.value = 20000;
    if (distance < row.dip!) engine.dip('guns', gunfire.dip.level, gunfire.dip.hold);
    engine.sample(voice, row.shot, voice.t, { gain: row.level, rate: row.rate, vary: gunfire.vary / 2 });
  }

  /** One shot of gun `kind` (a row of SOUND.squad.guns) from (x, y). */
  function fire(kind: GunKind, x: number, y: number) {
    const row: GunRow = sound.squad.guns[kind], now = engine.ac.currentTime, distance = Math.hypot(x - engine.L.x, y - engine.L.y);
    if (distance > sound.ranges[row.range] * gunfire.earshot) return;
    if (row.prio) { cannon(row, x, y, distance); return; }
    const group = groupAt(kind, x, y);
    if (!group || !engine.alive(group.h)) return;
    const { v: voice } = group.h;
    group.shotAt = now;
    voice.x = group.x += (x - group.x) * gunfire.groups.drift;
    voice.y = group.y += (y - group.y) * gunfire.groups.drift;
    if (now < group.next) return;
    const gap = row.gap ?? gunfire.gap;
    group.next = now + gap * (0.7 + 0.6 * Math.random());
    const at = now + sound.voices.leadIn + Math.random() * gap * gunfire.jitter, far = smoothstep(gunfire.far.from, gunfire.far.full, distance);
    const level = row.level * ease(now, voice.spat.gain.value * row.level);
    if (Math.random() < far) engine.sample(voice, 'gunFar', at, { gain: level * gunfire.far.gain, rate: row.farRate });
    else engine.sample(voice, row.shot, at, { gain: level, rate: row.rate, vary: gunfire.vary });
    if (row.whoosh && now - group.flyAt > gunfire.whoosh.gap) {
      group.flyAt = now;
      const { f: filter } = engine.sample(voice, 'rocketWhoosh', at + gunfire.whoosh.delay, { gain: level * row.whoosh, lp: gunfire.whoosh.cut[0] });
      filter!.frequency.setValueAtTime(gunfire.whoosh.cut[0], at);
      filter!.frequency.exponentialRampToValueAtTime(gunfire.whoosh.cut[1], at + gunfire.whoosh.away); // the rocket races away
    }
    if (now - group.tailAt < gunfire.tail.gap) return;
    group.tailAt = now;
    engine.sample(voice, 'gunTail', at, { gain: level * row.tail! * (1 + far * gunfire.tail.far), rate: row.farRate });
  }

  /** Every frame: groups that fell silent give their voice back once the echo is gone. */
  function update() {
    for (let index = groups.length - 1; index >= 0; index--) {
      const group = groups[index];
      if (engine.alive(group.h) && engine.ac.currentTime - group.shotAt < gunfire.groups.rest) continue;
      engine.stopLoop(group.h, gunfire.groups.fade);
      groups.splice(index, 1);
    }
  }

  return { fire, update, clear() { for (const group of groups) engine.stopLoop(group.h, gunfire.groups.fade); groups.length = 0; } };
}
