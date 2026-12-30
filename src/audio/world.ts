// The world reacting: chips by material, buildings groaning and crumbling with glass and dust, trees and towers
// toppling, fuel tanks venting before they blow, chain blasts, car alarms, supply caches,
// defended structures and the convoy's engines.
import type { Loop, Voice, Space, SoundContext } from './types.ts';
import type { Modes, RandomSource } from './dsp.ts';
import type { EventPayloads, World } from '../sim/types.ts';
import type { Point } from '../core/math.ts';
import type { Truck } from '../sim/director.ts';
import type { Recipes } from './synth.ts';
import { addBurst, addGrains, addThump, addModes, pinkGen, brownGen, Biquad, wander, ad, scatter, sat } from './dsp.ts';
import { obstacleMaterial } from '../config/world/catalog.ts';
import { CONVOY } from '../config/index.ts';
import { clamp, lerp, TAU } from '../core/math.ts';
import { placedVoices } from './playback.ts';
import { LOW, mono } from './synth.ts';

/** A short material impact: transient + modal ring + optional grit. */
function chip(modes: Modes, { hp = 3000, crack = 0.6, grit = 0, gritF = 1500 } = {}) {
  return (samples: Float32Array, sampleRate: number, noise: RandomSource) => {
    const factor = noise.range(0.9, 1.1);
    addBurst(samples, sampleRate, 0, { type: 'hp', f: hp, attack: 0.0002, decay: 0.003, gain: crack, gen: noise, drive: 2 });
    addModes(samples, sampleRate, 0.0005, modes.map(([frequency, tau, amplitude]) => [frequency * factor * noise.range(0.97, 1.03), tau, amplitude]));
    if (grit) {
      addGrains(samples, sampleRate, noise, 8, 0.004, 0.12, 1.5, (fraction) => ({
        type: 'bp', f: gritF * noise.range(0.7, 1.5), q: 1, attack: 0.0003, decay: 0.004, gain: grit * (1 - fraction),
      }));
    }
  };
}

/** Generated samples for this module. */
export const WORLD_SAMPLES: Recipes = {
  chipStone: mono(0.35, 5, chip([[1200, 0.012, 0.5], [2300, 0.008, 0.3], [700, 0.015, 0.3]], { grit: 0.4, gritF: 1800 })),
  chipBrick: mono(0.35, 5, chip([[800, 0.014, 0.5], [1500, 0.01, 0.35], [450, 0.02, 0.3]], { grit: 0.5, gritF: 1200, crack: 0.5 })),
  chipWood: mono(0.4, 5, chip([[480, 0.03, 0.6], [1110, 0.015, 0.3], [2300, 0.008, 0.15]], { hp: 2000, crack: 0.4, grit: 0.25, gritF: 3500 })),
  chipMetal: mono(0.7, 5, chip([[620, 0.22, 0.35], [912, 0.18, 0.3], [1296, 0.14, 0.25], [1711, 0.1, 0.2], [2418, 0.07, 0.15]], { hp: 4000, crack: 0.5 })),
  chipGlass: mono(0.6, 4, (samples, sampleRate, noise) => {
    addBurst(samples, sampleRate, 0, { type: 'hp', f: 4000, attack: 0.0002, decay: 0.006, gain: 0.7, gen: noise });
    scatter(noise, 40, 0.002, 0.4, 1.8, (time, stepIndex, fraction) => addModes(samples, sampleRate, time, [[noise.range(2500, 9000), noise.range(0.005, 0.03), (1 - fraction) * 0.25]]));
  }),
  chipFoliage: mono(0.45, 4, (samples, sampleRate, noise) => {
    addGrains(samples, sampleRate, noise, 60, 0, 0.3, 1.3, (fraction) => ({ type: 'bp', f: noise.range(2500, 7000), q: 0.8, attack: 0.0005, decay: 0.004, gain: (1 - fraction) * 0.4 }));
    addModes(samples, sampleRate, 0.01, [[noise.range(1500, 2500), 0.01, 0.4]]); // twig snap
  }),
  chipIce: mono(0.5, 4, chip([[2100, 0.05, 0.4], [3300, 0.035, 0.3], [5200, 0.02, 0.2]], { hp: 5000, crack: 0.8, grit: 0.3, gritF: 5000 })),
  chipSand: mono(0.35, 4, (samples, sampleRate, noise) => {
    addThump(samples, sampleRate, 0, { f: 160, f2: 70, glide: 0.01, decay: 0.03, gain: 0.7 });
    addBurst(samples, sampleRate, 0, { type: 'lp', f: 600, attack: 0.001, decay: 0.03, gain: 0.6, gen: noise });
    addBurst(samples, sampleRate, 0.01, { type: 'hp', f: 3000, attack: 0.02, decay: 0.08, gain: 0.25, gen: noise });
  }),
  // a building's frame giving way: low friction groan through big resonances
  groanDeep: mono(2.6, 4, (samples, sampleRate, noise) => {
    const r1 = new Biquad(sampleRate).set('bp', noise.range(110, 150), 8), r2 = new Biquad(sampleRate).set('bp', noise.range(240, 300), 9);
    const r3 = new Biquad(sampleRate).set('bp', noise.range(520, 640), 10);
    const rate = wander(noise, sampleRate, 3), duration = noise.range(1.6, 2.4);
    let phase = 0;
    for (let stepIndex = 0; stepIndex < Math.min(samples.length, duration * sampleRate); stepIndex++) {
      const time = stepIndex / sampleRate;
      phase += (14 + 40 * rate()) / sampleRate;
      const x = (phase % 1 < 0.1 ? 1 : 0) * (0.5 + 0.5 * noise());
      samples[stepIndex] = sat((r1.run(x) * 1.4 + r2.run(x) + r3.run(x) * 0.5) * Math.sin(Math.PI * time / duration) ** 0.5 * 2, 1.5);
    }
  }, LOW),
  // masonry coming down: rumble plus a dense rain of chunks
  crumble: mono(3.8, 4, (samples, sampleRate, noise) => {
    const brown = brownGen(noise), lp = new Biquad(sampleRate).set('lp', 600, 0.6), sw = wander(noise, sampleRate, 5);
    for (let stepIndex = 0; stepIndex < samples.length; stepIndex++) {
      const time = stepIndex / sampleRate;
      samples[stepIndex] = lp.run(brown()) * ad(time, 0.08, 0.9) * (0.5 + 0.8 * sw()) * 1.5;
    }
    scatter(noise, 260, 0.02, 3.2, 1.6, (time, stepIndex, fraction) => {
      const frequency = noise.range(180, 1300), gain = (1 - fraction * 0.9) * noise.range(0.1, 0.6);
      addModes(samples, sampleRate, time, [[frequency, 0.02, gain], [frequency * 2.2, 0.01, gain * 0.4]]);
      addBurst(samples, sampleRate, time, { type: 'lp', f: frequency * 2, attack: 0.0005, decay: 0.01, gain: gain * 0.6, gen: noise });
    });
  }, LOW),
  // panes that break and lie down: a crash with short hard bits in it, no chimes
  glassShatter: mono(1.6, 4, (samples, sampleRate, noise) => {
    addBurst(samples, sampleRate, 0, { type: 'hp', f: 3000, attack: 0.0003, decay: 0.02, gain: 0.8, gen: noise, drive: 2 });
    scatter(
      noise, 220, 0, 1.3, 2.2,
      (time, stepIndex, fraction) => addModes(samples, sampleRate, time, [[noise.range(1800, 6500), noise.range(0.002, 0.007), (1 - fraction * 0.9) * noise.range(0.05, 0.3)]])
    );
  }),
  dustHiss: { ...LOW, seconds: 4.5, variants: 2, make([samples], sampleRate, noise) {
    const pink = pinkGen(noise), lp = new Biquad(sampleRate);
    for (let stepIndex = 0; stepIndex < samples.length; stepIndex++) {
      const time = stepIndex / sampleRate;
      if ((stepIndex & 63) === 0) lp.set('lp', 600 + 2200 * Math.exp(-time * 0.8), 0.6);
      samples[stepIndex] = lp.run(pink()) * ad(time, 0.3, 1.4);
    }
    addGrains(samples, sampleRate, noise, 50, 0.4, 4, 1.4, (fraction) => ({ type: 'bp', f: noise.range(1500, 4000), q: 1, attack: 0.0003, decay: 0.003, gain: (1 - fraction) * 0.3 }));
  } },
  // a trunk splitting: crack, then the fibres tearing
  woodSplinter: mono(1.6, 3, (samples, sampleRate, noise) => {
    addBurst(samples, sampleRate, 0, { type: 'hp', f: 1500, attack: 0.0003, decay: 0.01, gain: 1, gen: noise, drive: 3 });
    addModes(samples, sampleRate, 0, [[noise.range(300, 420), 0.06, 0.5], [noise.range(900, 1200), 0.03, 0.3]]);
    addGrains(samples, sampleRate, noise, 70, 0.02, 0.9, 0.7, (fraction) => ({
      type: 'bp', f: noise.range(1200, 4500), q: 1.5, attack: 0.0003, decay: noise.range(0.002, 0.008), gain: (0.3 + fraction * 0.5) * noise.range(0.3, 1),
    }));
  }),
  swish: mono(1.8, 3, (samples, sampleRate, noise) => {
    const bp = new Biquad(sampleRate), duration = 1.6;
    for (let stepIndex = 0; stepIndex < samples.length; stepIndex++) {
      const time = stepIndex / sampleRate, fraction = Math.min(1, time / duration);
      if ((stepIndex & 31) === 0) bp.set('bp', 250 + 1100 * fraction * fraction, 0.8);
      samples[stepIndex] = bp.run(noise()) * fraction ** 2 * (time < duration ? 1 : Math.exp(-(time - duration) * 40));
    }
  }),
  metalCrash: mono(2.6, 3, (samples, sampleRate, noise) => {
    const factor = noise.range(0.85, 1.15);
    addModes(
      samples, sampleRate, 0,
      [[96 * factor, 0.8, 0.4], [171 * factor, 0.6, 0.35], [262 * factor, 0.45, 0.3], [418 * factor, 0.3, 0.25], [655 * factor, 0.2, 0.2], [1033 * factor, 0.12, 0.15]]
    );
    addBurst(samples, sampleRate, 0, { type: 'bp', f: 900, q: 0.6, attack: 0.0005, decay: 0.06, gain: 0.8, gen: noise, drive: 3 });
    addThump(samples, sampleRate, 0, { f: 110, f2: 45, glide: 0.03, decay: 0.15, gain: 0.8 });
    scatter(noise, 24, 0.05, 1.4, 1.5, (time, stepIndex, fraction) => addModes(samples, sampleRate, time, [[noise.range(800, 3500), 0.05, (1 - fraction) * 0.2]])); // rattle
  }, LOW),
  // classic car alarm cycle: warble, whoop, chirps
  carAlarm: { seconds: 8, make([samples], sampleRate) {
    let phase = 0;
    const horn = new Biquad(sampleRate).set('bp', 1800, 1.2);
    for (let stepIndex = 0; stepIndex < samples.length; stepIndex++) {
      const time = stepIndex / sampleRate, seg = Math.floor(time / 2.6) % 3, fraction = time % 2.6;
      let frequency;
      if (seg === 0) frequency = Math.floor(fraction * 6) % 2 ? 1250 : 1600;
      else if (seg === 1) frequency = 700 + 1400 * ((fraction * 1.5) % 1);
      else frequency = Math.floor(fraction * 12) % 2 ? 2200 : 0;
      phase += TAU * frequency / sampleRate;
      const sq = frequency ? Math.sign(Math.sin(phase)) * 0.5 + Math.sin(phase) * 0.5 : 0;
      samples[stepIndex] = horn.run(sq) * 1.5 + sq * 0.15;
    }
  } },
  // wailing siren (police cars, distant city sirens)
  siren: { seconds: 8, loop: 0.2, make([samples], sampleRate) {
    let phase = 0;
    const horn = new Biquad(sampleRate).set('bp', 1200, 1);
    for (let stepIndex = 0; stepIndex < samples.length; stepIndex++) {
      const time = stepIndex / sampleRate, frequency = 950 + 380 * Math.sin(TAU * time / 3.9 - Math.PI / 2);
      phase += TAU * frequency / sampleRate;
      samples[stepIndex] = horn.run(Math.sin(phase) + Math.sin(phase * 2) * 0.3 + Math.sin(phase * 3) * 0.15) * 1.2;
    }
  } },
  cacheSalvage: mono(0.8, 2, (samples, sampleRate, noise) => {
    for (let stepIndex = 0; stepIndex < 5; stepIndex++) addModes(
      samples, sampleRate, stepIndex * 0.06 + noise.range(0, 0.02),
      [[noise.range(2400, 3400), 0.15, 0.3], [noise.range(5000, 6000), 0.08, 0.15]]
    );
  }),
  cacheAmmo: mono(0.6, 2, (samples, sampleRate, noise) => {
    for (const time of [0, 0.12]) addModes(samples, sampleRate, time, [[noise.range(900, 1100), 0.03, 0.6], [2300, 0.02, 0.3]]);
    addBurst(samples, sampleRate, 0.25, { type: 'bp', f: 2000, q: 1, attack: 0.001, decay: 0.03, gain: 0.4, gen: noise });
  }),
  cacheMed: mono(1, 2, (samples, sampleRate, noise) => {
    addBurst(samples, sampleRate, 0, { type: 'hp', f: 4000, attack: 0.01, decay: 0.08, gain: 0.4, gen: noise });
    addModes(samples, sampleRate, 0.1, [[1319, 0.4, 0.3], [1976, 0.3, 0.2]]);
  }),
  cacheIntel: mono(0.8, 2, (samples, sampleRate) => {
    for (let stepIndex = 0; stepIndex < 6; stepIndex++) addModes(samples, sampleRate, stepIndex * 0.05, [[1800 + 300 * ((stepIndex * 3) % 5), 0.02, 0.3]]);
  }),
  // a lorry's two-tone air horn, slightly out of tune
  truckHorn: { seconds: 1.5, variants: 2, make([samples], sampleRate, noise) {
    const lp = new Biquad(sampleRate).set('lp', 1700, 0.9), tones = [233, 277, 349].map((frequency) => frequency * noise.range(0.985, 1.015)), phase = tones.map(() => noise.range(0, 1));
    for (let stepIndex = 0; stepIndex < samples.length; stepIndex++) {
      const time = stepIndex / sampleRate, environment = Math.min(1, time / 0.04) * (time < 1.1 ? 1 : Math.exp(-(time - 1.1) * 14));
      let x = 0;
      tones.forEach((frequency, toneIndex) => { phase[toneIndex] = (phase[toneIndex] + frequency * (1 - 0.03 * Math.exp(-time * 30)) / sampleRate) % 1; x += phase[toneIndex] < 0.3 ? 1 : -0.43; });
      samples[stepIndex] = lp.run(x * 0.3) * environment;
    }
  } },
  // diesel engine of a convoy truck (firing pulses through the block and exhaust)
  truckEngine: { ...LOW, seconds: 2, loop: 0.1, peak: 0.8, make([samples], sampleRate, noise) {
    const lp = new Biquad(sampleRate).set('lp', 500, 0.8), ex = new Biquad(sampleRate).set('bp', 180, 1.5);
    let phase = 0;
    for (let stepIndex = 0; stepIndex < samples.length; stepIndex++) {
      phase = (phase + 26 / sampleRate) % 1;
      const pulse = Math.exp(-phase * 9) * (0.7 + 0.3 * noise());
      samples[stepIndex] = lp.run(pulse) * 1.6 + ex.run(noise() * pulse) * 0.8;
    }
  } },
};

const CACHES = { salvage: 'cacheSalvage', ammo: 'cacheAmmo', medkit: 'cacheMed', intel: 'cacheIntel' }; // the sound of each kind

export function createWorldSounds({ E: engine, S: sound, space }: SoundContext & { space: Space }) {
  const destruction = sound.destruction, materials = sound.materials;
  type Collapse = Pick<EventPayloads['collapse'], 'id' | 'kind' | 'x' | 'y' | 'height'> &
    Partial<Pick<EventPayloads['collapse'], 'r' | 'hw' | 'hh' | 'style' | 'stands' | 'explosive' | 'topple'>>;
  const alarmed = new Set<number>();
  const alarms = new Map<number, Voice>(); // obstacle id -> voice
  const trucks = new Map<Truck, Loop>(); // truck -> loop

  const at = placedVoices(engine, sound, { lag: true, er: 0.6 });
  const glassy = (kind: string) => (materials.glassy as readonly string[]).includes(kind);
  const sizeOf = (event: Collapse) => {
    const foot = event.r ? Math.PI * event.r * event.r : 4 * (event.hw || 20) * (event.hh || 20);
    return clamp(Math.sqrt(foot * Math.max(10, event.height || 40)) / destruction.sizeRef, 0.15, 3);
  };

  function obstacleHit(event: EventPayloads['obstacleHit']) {
    const options = space.obstacle(event.id);
    const mat = obstacleMaterial(event.kind, options?.style);
    const voice = at(event.x, event.y, 'small', 1, 0.8, { lag: false, er: 0.4 });
    if (voice) engine.sample(
      voice, materials.chip[mat as keyof typeof materials.chip], voice.t,
      { gain: destruction.chip * clamp(0.5 + (event.amount || 10) / destruction.chipRef, 0.5, 1.5) }
    );
    if ((materials.vehicles as readonly string[]).includes(event.kind) && !alarmed.has(event.id)) {
      alarmed.add(event.id);
      if (Math.random() < destruction.alarmChance && alarms.size < destruction.maxAlarms) carAlarm(event.id, event.x, event.y, options?.style === 'police');
    }
  }

  function carAlarm(id: number, x: number, y: number, police: boolean) {
    const length = destruction.alarmLen * (0.7 + Math.random() * 0.6);
    const voice = engine.voice({ x, y, range: sound.ranges.medium, prio: 2, len: length, er: 0.8, track: true });
    if (!voice) return;
    engine.sample(voice, police ? 'siren' : 'carAlarm', voice.t, { gain: destruction.alarm, dur: length, fadeOut: 0.3, loop: true, offset: police ? 'random' : 0 });
    voice.onEnd = () => alarms.delete(id);
    alarms.set(id, voice);
  }

  function collapse(event: Collapse) {
    const alarm = alarms.get(event.id);
    if (alarm) engine.release(alarm);
    if (event.stands) return; // it is heard with its blast
    const size = sizeOf(event), mat = obstacleMaterial(event.kind, event.style);
    if (event.topple) return topple(event, event.topple, mat, size);
    const voice = at(event.x, event.y, size > 1 ? 'huge' : 'large', 3 + size * 2, 5 + size, { er: 1, wet: 1.3 });
    if (!voice) return;
    const time = voice.t, rate = clamp(destruction.rateFrom - destruction.rateK * size, 0.5, 1.3), lead = event.explosive ? 0 : destruction.groanLead * Math.min(1, size);
    if (!event.explosive) {
      if (mat === 'wood') engine.sample(voice, 'creak', time, { gain: destruction.groan, rate: 0.7 });
      else if (mat === 'metal') { engine.sample(voice, 'creak', time, { gain: destruction.groan, rate: 0.4 }); engine.sample(voice, 'groanDeep', time, { gain: destruction.groan * 0.6, rate: 1.4 }); }
      else engine.sample(voice, 'groanDeep', time, { gain: destruction.groan * Math.min(1, size), rate });
    }
    engine.sample(voice, mat === 'metal' ? 'metalCrash' : 'crumble', time + lead, { gain: destruction.crumble * Math.min(1.3, 0.4 + size * 0.5), rate });
    if (mat === 'metal') engine.sample(voice, 'crumble', time + lead + 0.1, { gain: destruction.crumble * 0.4, rate: rate * 1.2 });
    engine.sample(voice, 'subThump', time + lead, { gain: destruction.sub * Math.min(1.4, size), rate: rate * 0.55 });
    if (glassy(event.kind) || mat === 'glass') engine.sample(voice, 'glassShatter', time + lead + 0.05, { gain: destruction.glass * Math.min(1.2, 0.5 + size * 0.4) });
    if (size > destruction.dustFrom) engine.sample(voice, 'dustHiss', time + lead + 0.6, { gain: destruction.dust * Math.min(1.3, size), rate: 0.9 + Math.random() * 0.2 });
    if (size > destruction.debrisFrom) engine.sample(voice, 'debrisRain', time + lead + 0.3, { gain: destruction.debris * Math.min(1.2, size), rate: rate * 1.1 });
    if (voice.spat.gain.value * size > destruction.duckFrom) engine.duck(sound.duck.big, 0.3, 1.2);
  }

  /** Tall thin things: a crack, the fall (whoosh), and the landing where the top hits the ground. */
  function topple(event: Collapse, impact: NonNullable<Collapse['topple']>, mat: string, size: number) {
    const length = impact.len || event.height || 150;
    const fall = clamp(Math.sqrt(length / destruction.fallK), 0.7, 2.6);
    const voice = at(event.x, event.y, 'large', 3 + size, fall + 2);
    if (voice) {
      engine.sample(voice, mat === 'wood' ? 'woodSplinter' : 'creak', voice.t, { gain: destruction.topple, rate: mat === 'wood' ? 1 : 0.45 });
      engine.sample(voice, 'swish', voice.t + 0.15, { gain: destruction.swish * Math.min(1.2, size + 0.3), rate: 1.6 / fall });
      if (event.kind === 'tree') engine.sample(voice, 'chipFoliage', voice.t + fall * 0.6, { gain: destruction.swish, rate: 0.6 });
    }
    const lx = event.x + Math.cos(impact.dir) * length * 0.65, ly = event.y + Math.sin(impact.dir) * length * 0.65;
    const impactVoice = at(lx, ly, 'large', 3 + size, 4, { at: engine.ac.currentTime + 0.15 + fall, er: 1 });
    if (!impactVoice) return;
    engine.sample(impactVoice, 'subThump', impactVoice.t, { gain: destruction.sub * Math.min(1.3, size + 0.4), rate: 0.6 });
    if (mat === 'metal') engine.sample(impactVoice, 'metalCrash', impactVoice.t, { gain: destruction.crumble });
    else if (mat === 'wood') {
      engine.sample(impactVoice, 'chipWood', impactVoice.t, { gain: destruction.crumble, rate: 0.5 });
      engine.sample(impactVoice, 'chipFoliage', impactVoice.t, { gain: destruction.crumble * 0.8, rate: 0.7 });
    }
    else engine.sample(impactVoice, 'crumble', impactVoice.t, { gain: destruction.crumble * 0.8, rate: 1.1 });
    engine.sample(impactVoice, 'dustHiss', impactVoice.t + 0.2, { gain: destruction.dust * 0.6, rate: 1.2 });
  }

  /** A fuel tank about to blow: pressure venting, rising whistle, the shell knocking. */
  function tankWarn(event: EventPayloads['tankWarn']) {
    const duration = Math.max(0.3, event.t || 1);
    const voice = at(event.x, event.y, 'medium', 5, duration + 0.3, { lag: false, track: true });
    if (!voice) return;
    engine.noise(voice, voice.t, 0.05, { freq: 3200, type: 'highpass', peak: destruction.tankHiss, attack: duration });
    engine.tone(voice, voice.t, 0.05, { freq: 420, type: 'triangle', peak: destruction.tankHiss * 0.35, attack: duration, slide: 6 });
    for (let stepIndex = 0; stepIndex < 3; stepIndex++) engine.sample(
      voice, 'ironSettle', voice.t + duration * (0.1 + 0.3 * stepIndex),
      { gain: destruction.tankHiss * 1.2, rate: 0.9 + stepIndex * 0.2 }
    );
  }

  function chainBlast(event: EventPayloads['chainBlast']) {
    const radius = event.radius || 120, factor = clamp(radius / sound.explosions.ref, 0.5, 2.5);
    const voice = at(event.x, event.y, 'huge', 8, 6, { er: 1.2, wet: 1.4 });
    if (!voice) return;
    const fuel = (materials.fuel as readonly string[]).includes(event.kind);
    if (fuel) engine.sample(voice, 'fireball', voice.t, { gain: destruction.chainFire * Math.min(1.3, factor) });
    engine.sample(voice, 'blastSub', voice.t, { gain: destruction.chainSub * Math.min(1.4, factor), rate: 0.7 });
    engine.sample(voice, 'debrisRain', voice.t + 0.25, { gain: destruction.debris * Math.min(1.3, factor), rate: 0.8 });
    engine.sample(voice, 'shrapnel', voice.t + 0.05, { gain: destruction.debris * 0.7 });
    if (fuel) engine.sample(voice, 'metalCrash', voice.t + 0.02, { gain: destruction.crumble });
    if ((materials.vehicles as readonly string[]).includes(event.kind)) engine.sample(voice, 'glassShatter', voice.t + 0.03, { gain: destruction.glass });
    const pops = 2 + Math.floor(Math.random() * 3);
    for (let stepIndex = 0; stepIndex < pops; stepIndex++) engine.sample(
      voice, 'blastCrack', voice.t + 0.3 + Math.random() * 1.2,
      { gain: destruction.chainPop, rate: 0.7 + Math.random() * 0.5, lp: 2500 }
    );
    engine.duck(sound.duck.huge, 0.4, 1.4);
    const near = 1 - voice.dist / (radius * sound.explosions.muffleReach);
    if (near > 0) engine.muffle(near);
  }

  /** A carrier's horn; the one behind answers. */
  function horn({ x, y }: Point) {
    const voice = at(x, y, 'large', 5, 3);
    if (!voice) return;
    engine.sample(voice, 'truckHorn', voice.t, { gain: destruction.horn });
    engine.sample(voice, 'truckHorn', voice.t + 0.7, { gain: destruction.horn * 0.5, rate: 0.89 });
  }

  /** Engines of the convoy trucks still driving (nearest few). */
  function update(world: World) {
    const live = world.trucks?.filter((truck) => truck.state === 'driving') || [];
    live.sort((left, right) => Math.hypot(left.x - engine.L.x, left.y - engine.L.y) - Math.hypot(right.x - engine.L.x, right.y - engine.L.y));
    const keep = new Set(live.slice(0, destruction.maxTrucks));
    for (const truck of keep) {
      let handle = trucks.get(truck) ?? null;
      if (!engine.alive(handle)) {
        handle = engine.loop('truckEngine', { x: truck.x, y: truck.y, range: sound.ranges.medium, prio: 2, level: destruction.truck, er: 0.6 });
        if (!handle) continue;
        trucks.set(truck, handle);
      }
      handle.v.x = truck.x; handle.v.y = truck.y;
      handle.src.playbackRate.setTargetAtTime(
        (0.94 + (truck.n % 3) * 0.06) * lerp(...destruction.revs, Math.abs(truck.v) / CONVOY.drive.speed),
        engine.ac.currentTime, 0.4
      ); // no two alike, and they labour as they pull away
    }
    for (const [truck, handle] of trucks) if (!keep.has(truck)) { engine.stopLoop(handle, 0.8); trucks.delete(truck); }
  }

  return {
    update,
    clear() {
      for (const handle of trucks.values()) engine.stopLoop(handle, 0.3);
      for (const voice of alarms.values()) engine.release(voice);
      trucks.clear(); alarms.clear(); alarmed.clear();
    },
    on: {
      obstacleHit, collapse, tankWarn, chainBlast,
      cache(event: EventPayloads['cache']) {
        const voice = engine.voice({ prio: 5, len: 1.2 });
        if (voice) engine.sample(voice, CACHES[event.kind as keyof typeof CACHES] || 'cacheSalvage', voice.t, { gain: destruction.cache });
      },
      zoneEnter(event: EventPayloads['zoneEnter']) { space.setZone(event.kind); },
      structureHit(event: EventPayloads['structureHit']) {
        if (event.kind === 'gate') return; // gates.ts
        const voice = at(event.x, event.y, 'medium', 2, 0.8);
        if (!voice) return;
        engine.sample(voice, 'chipMetal', voice.t, { gain: destruction.chip, rate: 0.6 });
        engine.sample(voice, 'subThump', voice.t, { gain: destruction.chip * 0.6, rate: 1.2 });
      },
      structureDown(event: EventPayloads['structureDown']) {
        if (event.kind === 'gate') return;
        collapse({ ...event, id: -1, hw: 70, hh: 70, height: 160 });
        const voice = at(event.x, event.y, 'large', 5, 3);
        if (voice) engine.tone(voice, voice.t, 2.2, { freq: 120, type: 'sawtooth', peak: 0.08, slide: 0.25 }); // power dying
      },
      /** The first of them sounds its horn as they pull away: from the start, and from a block that has fallen; and one that finds itself on marked ground. */
      truck: horn, convoyGo: horn, convoyFlees: horn,
      truckLost(event: EventPayloads['truckLost']) {
        const voice = at(event.x, event.y, 'large', 4, 3);
        if (!voice) return;
        engine.sample(voice, 'metalCrash', voice.t, { gain: destruction.crumble });
        engine.sample(voice, 'glassShatter', voice.t + 0.02, { gain: destruction.glass * 0.8 });
      },
    },
  };
}
