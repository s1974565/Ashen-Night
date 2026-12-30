// Explosions and heavy impacts: crack + body + sub + debris rain + rolling tail, scaled by blast radius. Big ones
// arrive late from far away, duck the music and the gunfire, and very close ones briefly muffle hearing. In a long bombardment the
// blasts lean on one another: each is a little softer and shorter, and one roll of thunder carries on under them all.
import type { Range, Pair, Bus, Voice, SampleOptions, SoundContext } from './types.ts';
import type { EventPayloads } from '../sim/types.ts';
import type { Recipes } from './synth.ts';
import { addBurst, addGrains, addThump, addModes, pinkGen, brownGen, Biquad, wander, ad, press, scatter, sat } from './dsp.ts';
import { TAU, clamp, lerp } from '../core/math.ts';
import { STRIKES } from '../config/index.ts';
import { LOW } from './synth.ts';

/** Generated samples for this module. */
export const EXPLOSION_SAMPLES: Recipes = {
  blastCrack: { seconds: 0.35, variants: 4, make([samples], sampleRate, random) {
    addBurst(samples, sampleRate, 0, { type: 'hp', f: 1200, attack: 0.0003, decay: 0.008, gain: 1, gen: random, drive: 4 });
    addBurst(samples, sampleRate, 0.001, { type: 'bp', f: random.range(2000, 3000), q: 0.9, attack: 0.0005, decay: 0.03, gain: 0.6, gen: random, drive: 2 });
    addBurst(samples, sampleRate, 0, { type: 'lp', f: 3000, attack: 0.001, decay: 0.05, gain: 0.6, gen: random });
  } },
  // high explosive close to the point of impact: a hard double slap and steel tearing, on top of the blast
  blastPunch: { seconds: 0.5, variants: 4, make([samples], sampleRate, random) {
    for (const [time, levelGain] of [[0, 1], [random.range(0.011, 0.017), 0.75]]) {
      addBurst(samples, sampleRate, time, { type: 'bp', f: random.range(650, 900), q: 0.7, attack: 0.0003, decay: 0.014, gain: levelGain, gen: random, drive: 3 });
      addThump(samples, sampleRate, time, { f: random.range(190, 230), f2: 62, glide: 0.018, attack: 0.0008, decay: 0.06, gain: 1.1 * levelGain, drive: 2.5 });
    }
    const factor = random.range(0.88, 1.14);
    addModes(samples, sampleRate, 0.004, [[287 * factor, 0.07, 0.22], [521 * factor, 0.05, 0.18], [1130 * factor, 0.03, 0.12]]);
    addBurst(samples, sampleRate, 0.02, { type: 'lp', f: 1500, f2: 260, attack: 0.004, decay: 0.07, gain: 0.8, gen: random, drive: 2 });
  } },
  // the blow of a heavy shell or bomb itself, before anything rolls or rumbles: a deep, dense boom from the chest that opens within a few
  // milliseconds instead of cracking; nothing of a gunshot in it, whose edge lies above 1 kHz
  blastSlam: { seconds: 0.9, variants: 4, make([samples], sampleRate, random) {
    const low = random.range(50, 57), factor = random.range(0.92, 1.08), brown = brownGen(random), pink = pinkGen(random), dark = new Biquad(sampleRate).set('lp', 2200, 0.6);
    addThump(samples, sampleRate, 0, { f: low * 4, f2: low, glide: 0.035, attack: 0.0025, decay: 0.13, gain: 1.4, drive: 3 });
    addThump(samples, sampleRate, 0.001, { f: 330 * factor, f2: 128 * factor, glide: 0.03, attack: 0.003, decay: 0.075, gain: 1, drive: 2.4 });
    addBurst(samples, sampleRate, 0, { type: 'lp', f: 1500, f2: 260, q: 0.7, attack: 0.003, decay: 0.06, gain: 4.2, gen: pink, drive: 2.6 });
    addBurst(samples, sampleRate, 0, { type: 'bp', f: 430 * factor, f2: 190, q: 0.5, attack: 0.004, decay: 0.088, gain: 8, gen: pink, drive: 2.6 });
    addBurst(samples, sampleRate, 0.004, { type: 'lp', f: 240, q: 0.7, attack: 0.008, decay: 0.16, gain: 1.1, gen: brown });
    for (let stepIndex = 0; stepIndex < samples.length; stepIndex++) samples[stepIndex] = dark.run(samples[stepIndex]);
    press(samples, 2.4);
  } },
  // the fireball roar: darkening, rumbling, saturated
  blastBody: { ...LOW, seconds: 2.4, variants: 4, make([samples], sampleRate, random) {
    const pink = pinkGen(random), brown = brownGen(random);
    const lp = new Biquad(sampleRate), lo = new Biquad(sampleRate).set('lp', 420, 0.6), rum = wander(random, sampleRate, 14);
    const f0 = random.range(3500, 4800);
    for (let stepIndex = 0; stepIndex < samples.length; stepIndex++) {
      const time = stepIndex / sampleRate;
      if ((stepIndex & 31) === 0) lp.set('lp', 170 + f0 * Math.exp(-time * 3.2), 0.7);
      const am = 0.55 + 0.9 * rum();
      const x = lp.run(pink()) * 2.2 * ad(time, 0.004, 0.32) * am + lo.run(brown()) * ad(time, 0.02, 0.7) * 0.9;
      samples[stepIndex] = sat(x, 2.2);
    }
  } },
  blastSub: { ...LOW, seconds: 1.8, variants: 3, make([samples], sampleRate, random) {
    const brown = brownGen(random), lp = new Biquad(sampleRate).set('lp', 90, 0.7);
    addThump(samples, sampleRate, 0, { f: random.range(58, 66), f2: 26, glide: 0.12, attack: 0.004, decay: 0.34, gain: 1, drive: 1.8 });
    for (let stepIndex = 0; stepIndex < samples.length; stepIndex++) samples[stepIndex] += lp.run(brown()) * ad(stepIndex / sampleRate, 0.01, 0.5) * 1.4;
  } },
  // the ground heaving under a heavy hit: a deep blow, then the earth trembling some ten times a second as it settles. Most of it lies between 50 and
  // 300 Hz and what is below 40 is left out: that is hardly heard on any speaker, but takes the room of everything else in the mix
  blastQuake: { ...LOW, seconds: 3, variants: 4, make([samples], sampleRate, random) {
    const brown = brownGen(random), pink = pinkGen(random), deep = new Biquad(sampleRate).set('bp', random.range(72, 86), 0.8), earth = new Biquad(sampleRate).set('bp', random.range(150, 200), 0.8);
    const floor = new Biquad(sampleRate).set('hp', 42, 0.8), shudder = wander(random, sampleRate, 7), beat = random.range(9, 12);
    addThump(samples, sampleRate, 0, { f: random.range(125, 140), f2: 52, glide: 0.07, attack: 0.002, decay: 0.34, gain: 1.4, drive: 3 });
    let phase = 0;
    for (let stepIndex = 0; stepIndex < samples.length; stepIndex++) {
      const time = stepIndex / sampleRate;
      phase += (TAU * beat * (1 - 0.12 * time) * (0.85 + 0.3 * shudder())) / sampleRate;
      const am = 0.3 + 1.4 * (0.5 - 0.5 * Math.cos(phase)) ** 1.5;
      samples[stepIndex] = floor.run(sat(samples[stepIndex] + deep.run(brown()) * ad(time, 0.02, 0.7) * am * 7 + earth.run(pink()) * ad(time, 0.01, 0.5) * am * 3.4, 2.4));
    }
  } },
  // the long roll after a big blast (also carpet bombing and far artillery)
  blastTail: { ...LOW, seconds: 5, variants: 3, make([samples], sampleRate, random) {
    const brown = brownGen(random), lp = new Biquad(sampleRate).set('lp', 340, 0.6), swell = wander(random, sampleRate, 1.1), grit = new Biquad(sampleRate).set('bp', 900, 0.8);
    for (let stepIndex = 0; stepIndex < samples.length; stepIndex++) {
      const time = stepIndex / sampleRate;
      const envelope = ad(time, 0.25, 1.5) * (0.35 + 0.9 * swell());
      samples[stepIndex] = (lp.run(brown()) * 1.6 + grit.run(random()) * 0.08) * envelope;
    }
  } },
  // earth, stone and concrete raining back down: dull and heavy, nothing in it rings (a ringing bit is a cartridge case)
  debrisRain: { seconds: 3.2, variants: 4, make([samples], sampleRate, random) {
    scatter(random, 120, 0.05, 2.9, 1.7, (time, stepIndex, fraction) => {
      const levelGain = (1 - fraction * 0.85) * random.range(0.2, 1), kind = random.next01();
      if (kind < 0.58) { // clods
        addBurst(samples, sampleRate, time, { type: 'lp', f: random.range(320, 850), attack: 0.0015, decay: random.range(0.018, 0.035), gain: levelGain * 0.9, gen: random });
      } else if (kind < 0.84) { // stones
        const frequency = random.range(150, 300);
        addThump(samples, sampleRate, time, { f: frequency, f2: frequency * 0.55, glide: 0.01, decay: 0.022, gain: levelGain * 0.45 });
        addBurst(samples, sampleRate, time, { type: 'bp', f: frequency * 3, q: 0.7, attack: 0.0008, decay: 0.011, gain: levelGain * 0.8, gen: random });
      } else if (kind < 0.91) { // a chip of concrete
        addBurst(samples, sampleRate, time, { type: 'bp', f: random.range(1000, 1700), q: 0.8, attack: 0.0004, decay: 0.005, gain: levelGain * 0.45, gen: random });
      } else { // a heavy chunk
        addThump(samples, sampleRate, time, { f: random.range(95, 150), f2: 52, glide: 0.02, decay: 0.06, gain: levelGain });
        addBurst(samples, sampleRate, time, { type: 'lp', f: 700, attack: 0.001, decay: 0.04, gain: levelGain * 0.7, gen: random });
      }
    });
  } },
  // splinters that fly past: short breaths of air
  shrapnel: { ...LOW, seconds: 1.3, variants: 3, make([samples], sampleRate, random) {
    scatter(random, 9, 0.01, 1, 1.4, (time) => {
      const filter = new Biquad(sampleRate), count = Math.floor(0.2 * sampleRate), i0 = Math.floor(time * sampleRate), f0 = random.range(1100, 2200);
      for (let stepIndex = 0; stepIndex < count && i0 + stepIndex < samples.length; stepIndex++) {
        if ((stepIndex & 31) === 0) filter.set('bp', f0 * (1 - 0.6 * stepIndex / count), 1.6);
        samples[i0 + stepIndex] += filter.run(random()) * ad(stepIndex / sampleRate, 0.02, 0.05) * 0.5;
      }
    });
  } },
  // fuel fireball: a swelling whoomph with crackle
  fireball: { ...LOW, seconds: 3, variants: 3, make([samples], sampleRate, random) {
    const filter = new Biquad(sampleRate), lo = new Biquad(sampleRate).set('lp', 250, 0.7), brown = brownGen(random), flick = wander(random, sampleRate, 9);
    for (let stepIndex = 0; stepIndex < samples.length; stepIndex++) {
      const time = stepIndex / sampleRate;
      if ((stepIndex & 31) === 0) filter.set('bp', 260 + 700 * ad(time, 0.15, 0.6), 0.9);
      const envelope = ad(time, 0.12, 0.75);
      samples[stepIndex] = sat((filter.run(random()) * 1.5 + lo.run(brown()) * 1.2) * envelope * (0.6 + 0.8 * flick()), 1.6);
    }
    addGrains(samples, sampleRate, random, 60, 0.2, 2.8, 1.3, (fraction) => ({ type: 'hp', f: 2500, attack: 0.0002, decay: 0.003, gain: (1 - fraction) * random.range(0.1, 0.5) }));
  } },
};

/** The bus of a blast: by whose fader it is under, what the mech fires, what is called in (the great bombardment on its own), or the rest (its stomp and the ship that picks it up among them). */
const busOf = ({ owner, source }: EventPayloads['explosion']) => (source === 'fleet' ? 'siege' : owner === 'player' && source !== 'stomp' ? 'weapons' : owner === 'strike' && source !== 'dropship' ? 'strikes' : 'sfx');

interface BlastOptions {
  radius: number; big?: boolean; gain?: number; fire?: boolean; noDebris?: boolean; kind?: string; bus?: Bus;
}
interface BlastProfile {
  level: number; prio: number; rate: number; crack: number; sub: number; muffle: number;
  range?: Range; dense?: number; length?: Pair; slam?: Pair; body?: number; floor?: number;
  reach?: number; after?: number; punch?: number; quake?: number; layers?: readonly (readonly [string, number, number?])[];
}

export function createExplosions({ E: engine, S: sound }: SoundContext) {
  const explosions = sound.explosions;
  const profiles: Record<string, BlastProfile> = explosions.kinds;
  let tailAt = -1; // salvos: blasts close together share one debris/tail layer
  let quakeAt = -1; // and one shudder of the ground
  let busy = 0, busyAt = 0; // blasts of the last moments, fading

  /** 0 for a blast on its own .. 1 in the middle of a bombardment. */
  function crowding(now: number) {
    busy = busy * Math.exp((busyAt - now) / explosions.crowd.window) + 1;
    busyAt = now;
    return clamp((busy - 1) / explosions.crowd.full, 0, 1);
  }

  /**
   * One explosion at (x, y). o: {radius, big, gain, fire (fuel fireball), noDebris, kind (row of SOUND.explosions.kinds), bus ('sfx')}. Returns the voice or null.
   */
  function blast(x: number, y: number, options: BlastOptions) {
    const radius = options.radius || 60, factor = clamp(radius / explosions.ref, 0.3, 2.4), big = options.big || radius > explosions.bigFrom;
    const own = profiles[options.kind!] ?? explosions.kinds.any, range = sound.ranges[own.range ?? (factor > 1 ? 'huge' : factor > 0.55 ? 'large' : 'medium')];
    const crowd = crowding(engine.ac.currentTime), level = own.level * lerp(1, own.dense ?? explosions.crowd.level, crowd), bus = options.bus ?? 'sfx';
    const voice = engine.voice({ x, y, range, prio: 3 + 2 * factor + own.prio, bus, len: 0.5, lag: true, er: 1, wet: 1.2, level: (options.gain ?? 1) * level });
    if (!voice) return null;
    const time = voice.t, distance = voice.dist, rate = clamp(explosions.rateFrom - explosions.rateK * factor, 0.55, 1.3) * own.rate;
    const [alone, dense] = own.length ?? explosions.crowd.length, durationSeconds = lerp(alone, dense, crowd);
    const ring = (o2: SampleOptions) => ({ ...o2, dur: durationSeconds, fadeOut: durationSeconds * 0.6 });
    engine.sample(voice, 'blastCrack', time, { gain: explosions.crack * own.crack * Math.min(1, factor + 0.3), rate: own.rate });
    if (own.slam) engine.sample(voice, 'blastSlam', time, { gain: own.slam[0] * lerp(1, explosions.crowd.slam, crowd), rate: own.slam[1] });
    engine.sample(voice, 'blastBody', time, ring({ gain: explosions.body * (own.body ?? 1), rate, hp: own.floor }));
    engine.sample(voice, 'blastSub', time + (own.after ?? 0), ring({ gain: explosions.sub * own.sub * Math.min(1.3, factor), rate: rate * 1.05 }));
    if (own.punch) engine.sample(voice, 'blastPunch', time, { gain: own.punch, rate: own.rate });
    if (own.quake && time - quakeAt > explosions.quakeGap) quake(x, y, own, factor, time, bus);
    if (own.layers) for (const [name, gain, r2] of own.layers) engine.sample(voice, name, time, { gain, rate: r2 });
    const layered = time - tailAt > explosions.tailGap;
    if (layered) tailAt = time;
    if (layered && !options.noDebris && factor > explosions.debrisFrom) {
      engine.sample(voice, 'debrisRain', time + 0.1 + Math.random() * 0.1, { gain: explosions.debris * Math.min(1.2, factor) * lerp(1, explosions.crowd.falls, crowd), rate });
    }
    if (layered && (big || distance > explosions.farFrom)) {
      const gain = explosions.tail * Math.min(1.3, factor) * (distance > explosions.farFrom ? 1.4 : 1);
      engine.sample(voice, 'blastTail', time + 0.05, { gain, rate: 0.9 + Math.random() * 0.2 });
    }
    if (factor > explosions.shrapnelFrom && !own.layers && Math.random() < 0.6) engine.sample(voice, 'shrapnel', time + 0.02, { gain: explosions.shrapnel * lerp(1, explosions.crowd.falls, crowd) });
    if (options.fire) engine.sample(voice, 'fireball', time + 0.03, { gain: explosions.fire, rate: rate * 1.1 });
    impactFeel(voice, radius, factor, big, own);
    return voice;
  }

  /** The ground shakes under a heavy blast. In a voice of its own: the blasts of a bombardment make room for one another, the shaking goes on under all of them. */
  function quake(x: number, y: number, own: BlastProfile, stepIndex: number, time: number, bus: Bus) {
    quakeAt = time;
    const { range, prio: priority, er, wet, vary } = explosions.quake, voice = engine.voice({
      x, y, range: sound.ranges[range], prio: priority, bus, len: 3, lag: true, er, wet,
      level: own.quake! * Math.min(1.2, stepIndex)
    });
    if (voice) engine.sample(voice, 'blastQuake', voice.t + (own.after ?? 0), { rate: 1 + (Math.random() - 0.5) * vary });
  }

  /** Loud moments feel loud: duck the score and ambience; at point-blank range, muffle. */
  function impactFeel(voice: Voice, radius: number, stepIndex: number, big: boolean, own: BlastProfile) {
    const loud = voice.spat.gain.value * stepIndex, guns = explosions.guns;
    if (loud > guns.from) {
      const k2 = clamp((loud - guns.from) / guns.full, 0, 1);
      engine.dip('guns', lerp(1, guns.allies, k2), guns.hold, voice.bus);
      engine.dip('cannon', lerp(1, guns.cannon, k2), guns.hold, voice.bus);
    }
    if (loud > explosions.duckFrom) engine.duck(lerp(sound.duck.big, sound.duck.huge, clamp((loud - explosions.duckFrom) / explosions.duckFull, 0, 1)), undefined, undefined, voice.bus);
    if (big && voice.dist < radius * explosions.muffleReach) engine.muffle((1 - voice.dist / (radius * explosions.muffleReach)) * Math.min(1, stepIndex) * own.muffle);
  }

  /** Enemy area attacks landing: distinct by what made them. */
  function impact(event: EventPayloads['impact']) {
    const radius = event.r || 40, x = event.x, y = event.y;
    switch (event.source) {
      case 'quake':
      case 'slam': {
        const voice = blast(x, y, { radius: radius * 0.8, big: true, noDebris: false });
        if (voice) engine.sample(voice, 'subThump', voice.t, { gain: explosions.slamSub, rate: 0.45 });
        return;
      }
      case 'leap': case 'charge': {
        const voice = engine.voice({ x, y, range: sound.ranges.medium, prio: 3, len: 1.2, lag: true, er: 0.6 });
        if (!voice) return;
        engine.sample(voice, 'subThump', voice.t, { gain: explosions.thud, rate: event.source === 'charge' ? 0.75 : 1 });
        engine.sample(voice, 'blastBody', voice.t, { gain: explosions.thud * 0.35, rate: 1.7, lp: 900 });
        engine.sample(voice, 'chitinHit', voice.t, { gain: explosions.thud * 0.6, rate: 0.6 });
        return;
      }
      case 'bolt': {
        const voice = engine.voice({ x, y, range: sound.ranges.small, prio: 2, len: 0.6, er: 0.3 });
        if (voice) engine.sample(voice, 'boltSplash', voice.t, { gain: explosions.bolt });
        return;
      }
      case 'spit': {
        const voice = engine.voice({ x, y, range: sound.ranges.medium, prio: 2, len: 1, er: 0.4 });
        if (voice) engine.sample(voice, 'spitSplat', voice.t, { gain: explosions.spit });
        return;
      }
      default:
        blast(x, y, { radius: radius * 1.2, big: radius > explosions.bigFrom });
    }
  }

  return {
    blast,
    on: {
      explosion(event: EventPayloads['explosion']) {
        if (STRIKES[event.source]?.kind === 'strafe' || (explosions.apart as readonly string[]).includes(event.source)) return; // rounds with an impact of their own (strafe event, strikes/fleet.ts, siegeguns.ts)
        const kind = event.roof ? 'roof' : event.source === 'rocket' && event.owner !== 'player' ? 'support' : event.source;
        if (Math.hypot(event.x - engine.L.x, event.y - engine.L.y) > (profiles[kind]?.reach ?? Infinity)) return;
        blast(event.x, event.y, { radius: event.radius, big: event.big, fire: event.source === 'napalm' && !event.roof, noDebris: event.roof, kind, bus: busOf(event) });
      },
      impact,
    },
  };
}
