// The world reacting: chips by material, buildings groaning and crumbling with glass and dust, trees and towers
// toppling, fuel tanks venting before they blow, chain blasts, car alarms, lightning and rolling thunder, supply caches,
// defended structures and the convoy's engines.
import { addBurst, addGrains, addThump, addModes, pinkGen, brownGen, Biquad, wander, ad, scatter, sat } from './dsp.js';
import { obstacleMaterial } from '../config/catalog.js';
import { clamp, smoothstep, TAU } from '../core/math.js';
import { placedVoices } from './playback.js';
import { LOW, mono } from './synth.js';

/** A short material impact: transient + modal ring + optional grit. */
function chip(modes, { hp = 3000, crack = 0.6, grit = 0, gritF = 1500 } = {}) {
  return (d, sr, rnd) => {
    const k = rnd.range(0.9, 1.1);
    addBurst(d, sr, 0, { type: 'hp', f: hp, attack: 0.0002, decay: 0.003, gain: crack, gen: rnd, drive: 2 });
    addModes(d, sr, 0.0005, modes.map(([f, tau, a]) => [f * k * rnd.range(0.97, 1.03), tau, a]));
    if (grit) {
      addGrains(d, sr, rnd, 8, 0.004, 0.12, 1.5, (u) => ({
        type: 'bp', f: gritF * rnd.range(0.7, 1.5), q: 1, attack: 0.0003, decay: 0.004, gain: grit * (1 - u),
      }));
    }
  };
}

/** Generated samples for this module. */
export const WORLD_SAMPLES = {
  chipStone: mono(0.35, 5, chip([[1200, 0.012, 0.5], [2300, 0.008, 0.3], [700, 0.015, 0.3]], { grit: 0.4, gritF: 1800 })),
  chipBrick: mono(0.35, 5, chip([[800, 0.014, 0.5], [1500, 0.01, 0.35], [450, 0.02, 0.3]], { grit: 0.5, gritF: 1200, crack: 0.5 })),
  chipWood: mono(0.4, 5, chip([[480, 0.03, 0.6], [1110, 0.015, 0.3], [2300, 0.008, 0.15]], { hp: 2000, crack: 0.4, grit: 0.25, gritF: 3500 })),
  chipMetal: mono(0.7, 5, chip([[620, 0.22, 0.35], [912, 0.18, 0.3], [1296, 0.14, 0.25], [1711, 0.1, 0.2], [2418, 0.07, 0.15]], { hp: 4000, crack: 0.5 })),
  chipGlass: mono(0.6, 4, (d, sr, rnd) => {
    addBurst(d, sr, 0, { type: 'hp', f: 4000, attack: 0.0002, decay: 0.006, gain: 0.7, gen: rnd });
    scatter(rnd, 40, 0.002, 0.4, 1.8, (t, k, u) => addModes(d, sr, t, [[rnd.range(2500, 9000), rnd.range(0.005, 0.03), (1 - u) * 0.25]]));
  }),
  chipFoliage: mono(0.45, 4, (d, sr, rnd) => {
    addGrains(d, sr, rnd, 60, 0, 0.3, 1.3, (u) => ({ type: 'bp', f: rnd.range(2500, 7000), q: 0.8, attack: 0.0005, decay: 0.004, gain: (1 - u) * 0.4 }));
    addModes(d, sr, 0.01, [[rnd.range(1500, 2500), 0.01, 0.4]]); // twig snap
  }),
  chipIce: mono(0.5, 4, chip([[2100, 0.05, 0.4], [3300, 0.035, 0.3], [5200, 0.02, 0.2]], { hp: 5000, crack: 0.8, grit: 0.3, gritF: 5000 })),
  chipSand: mono(0.35, 4, (d, sr, rnd) => {
    addThump(d, sr, 0, { f: 160, f2: 70, glide: 0.01, decay: 0.03, gain: 0.7 });
    addBurst(d, sr, 0, { type: 'lp', f: 600, attack: 0.001, decay: 0.03, gain: 0.6, gen: rnd });
    addBurst(d, sr, 0.01, { type: 'hp', f: 3000, attack: 0.02, decay: 0.08, gain: 0.25, gen: rnd });
  }),
  // a building's frame giving way: low friction groan through big resonances
  groanDeep: mono(2.6, 4, (d, sr, rnd) => {
    const r1 = new Biquad(sr).set('bp', rnd.range(110, 150), 8), r2 = new Biquad(sr).set('bp', rnd.range(240, 300), 9);
    const r3 = new Biquad(sr).set('bp', rnd.range(520, 640), 10);
    const rate = wander(rnd, sr, 3), dur = rnd.range(1.6, 2.4);
    let ph = 0;
    for (let i = 0; i < Math.min(d.length, dur * sr); i++) {
      const t = i / sr;
      ph += (14 + 40 * rate()) / sr;
      const x = (ph % 1 < 0.1 ? 1 : 0) * (0.5 + 0.5 * rnd());
      d[i] = sat((r1.run(x) * 1.4 + r2.run(x) + r3.run(x) * 0.5) * Math.sin(Math.PI * t / dur) ** 0.5 * 2, 1.5);
    }
  }, LOW),
  // masonry coming down: rumble plus a dense rain of chunks
  crumble: mono(3.8, 4, (d, sr, rnd) => {
    const brown = brownGen(rnd), lp = new Biquad(sr).set('lp', 600, 0.6), sw = wander(rnd, sr, 5);
    for (let i = 0; i < d.length; i++) {
      const t = i / sr;
      d[i] = lp.run(brown()) * ad(t, 0.08, 0.9) * (0.5 + 0.8 * sw()) * 1.5;
    }
    scatter(rnd, 260, 0.02, 3.2, 1.6, (t, k, u) => {
      const f = rnd.range(180, 1300), g = (1 - u * 0.9) * rnd.range(0.1, 0.6);
      addModes(d, sr, t, [[f, 0.02, g], [f * 2.2, 0.01, g * 0.4]]);
      addBurst(d, sr, t, { type: 'lp', f: f * 2, attack: 0.0005, decay: 0.01, gain: g * 0.6, gen: rnd });
    });
  }, LOW),
  glassShatter: mono(1.6, 4, (d, sr, rnd) => {
    addBurst(d, sr, 0, { type: 'hp', f: 3000, attack: 0.0003, decay: 0.02, gain: 0.8, gen: rnd, drive: 2 });
    scatter(rnd, 220, 0, 1.3, 2.2, (t, k, u) => addModes(d, sr, t, [[rnd.range(2500, 10500), rnd.range(0.004, 0.04), (1 - u * 0.9) * rnd.range(0.05, 0.3)]]));
  }),
  dustHiss: { ...LOW, seconds: 4.5, variants: 2, make([d], sr, rnd) {
    const pink = pinkGen(rnd), lp = new Biquad(sr);
    for (let i = 0; i < d.length; i++) {
      const t = i / sr;
      if ((i & 63) === 0) lp.set('lp', 600 + 2200 * Math.exp(-t * 0.8), 0.6);
      d[i] = lp.run(pink()) * ad(t, 0.3, 1.4);
    }
    addGrains(d, sr, rnd, 50, 0.4, 4, 1.4, (u) => ({ type: 'bp', f: rnd.range(1500, 4000), q: 1, attack: 0.0003, decay: 0.003, gain: (1 - u) * 0.3 }));
  } },
  // a trunk splitting: crack, then the fibres tearing
  woodSplinter: mono(1.6, 3, (d, sr, rnd) => {
    addBurst(d, sr, 0, { type: 'hp', f: 1500, attack: 0.0003, decay: 0.01, gain: 1, gen: rnd, drive: 3 });
    addModes(d, sr, 0, [[rnd.range(300, 420), 0.06, 0.5], [rnd.range(900, 1200), 0.03, 0.3]]);
    addGrains(d, sr, rnd, 70, 0.02, 0.9, 0.7, (u) => ({
      type: 'bp', f: rnd.range(1200, 4500), q: 1.5, attack: 0.0003, decay: rnd.range(0.002, 0.008), gain: (0.3 + u * 0.5) * rnd.range(0.3, 1),
    }));
  }),
  swish: mono(1.8, 3, (d, sr, rnd) => {
    const bp = new Biquad(sr), dur = 1.6;
    for (let i = 0; i < d.length; i++) {
      const t = i / sr, u = Math.min(1, t / dur);
      if ((i & 31) === 0) bp.set('bp', 250 + 1100 * u * u, 0.8);
      d[i] = bp.run(rnd()) * u ** 2 * (t < dur ? 1 : Math.exp(-(t - dur) * 40));
    }
  }),
  metalCrash: mono(2.6, 3, (d, sr, rnd) => {
    const k = rnd.range(0.85, 1.15);
    addModes(d, sr, 0, [[96 * k, 0.8, 0.4], [171 * k, 0.6, 0.35], [262 * k, 0.45, 0.3], [418 * k, 0.3, 0.25], [655 * k, 0.2, 0.2], [1033 * k, 0.12, 0.15]]);
    addBurst(d, sr, 0, { type: 'bp', f: 900, q: 0.6, attack: 0.0005, decay: 0.06, gain: 0.8, gen: rnd, drive: 3 });
    addThump(d, sr, 0, { f: 110, f2: 45, glide: 0.03, decay: 0.15, gain: 0.8 });
    scatter(rnd, 24, 0.05, 1.4, 1.5, (t, i, u) => addModes(d, sr, t, [[rnd.range(800, 3500), 0.05, (1 - u) * 0.2]])); // rattle
  }, LOW),
  // classic car alarm cycle: warble, whoop, chirps
  carAlarm: { seconds: 8, make([d], sr) {
    let ph = 0;
    const horn = new Biquad(sr).set('bp', 1800, 1.2);
    for (let i = 0; i < d.length; i++) {
      const t = i / sr, seg = Math.floor(t / 2.6) % 3, u = t % 2.6;
      let f;
      if (seg === 0) f = Math.floor(u * 6) % 2 ? 1250 : 1600;
      else if (seg === 1) f = 700 + 1400 * ((u * 1.5) % 1);
      else f = Math.floor(u * 12) % 2 ? 2200 : 0;
      ph += TAU * f / sr;
      const sq = f ? Math.sign(Math.sin(ph)) * 0.5 + Math.sin(ph) * 0.5 : 0;
      d[i] = horn.run(sq) * 1.5 + sq * 0.15;
    }
  } },
  // wailing siren (police cars, distant city sirens)
  siren: { seconds: 8, loop: 0.2, make([d], sr) {
    let ph = 0;
    const horn = new Biquad(sr).set('bp', 1200, 1);
    for (let i = 0; i < d.length; i++) {
      const t = i / sr, f = 950 + 380 * Math.sin(TAU * t / 3.9 - Math.PI / 2);
      ph += TAU * f / sr;
      d[i] = horn.run(Math.sin(ph) + Math.sin(ph * 2) * 0.3 + Math.sin(ph * 3) * 0.15) * 1.2;
    }
  } },
  thunderCrack: mono(1.6, 3, (d, sr, rnd) => {
    addGrains(d, sr, rnd, 9, 0, 0.18, 1, (u, k) => ({
      type: 'hp', f: rnd.range(1200, 3000), attack: 0.0003, decay: rnd.range(0.004, 0.015), gain: k ? rnd.range(0.4, 0.9) : 1, drive: 3,
    }));
    addThump(d, sr, 0.005, { f: 70, f2: 28, glide: 0.08, decay: 0.35, gain: 1, drive: 1.8 });
    addBurst(d, sr, 0.01, { type: 'lp', f: 1500, attack: 0.002, decay: 0.25, gain: 0.7, gen: rnd, drive: 2 });
  }),
  thunderRoll: { ...LOW, seconds: 8, variants: 3, make([d], sr, rnd) {
    const brown = brownGen(rnd), lp = new Biquad(sr).set('lp', 260, 0.6), mid = new Biquad(sr).set('bp', 500, 0.6);
    const peaks = Array.from({ length: 5 }, () => [rnd.range(0.2, 5.5), rnd.range(0.3, 1), rnd.range(0.4, 1.2)]);
    let e = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / sr;
      if ((i & 63) === 0) { e = 0; for (const [p, g, w] of peaks) e += g * Math.exp(-(((t - p) / w) ** 2)); e *= ad(t, 0.1, 3); }
      d[i] = (lp.run(brown()) * 1.5 + mid.run(rnd()) * 0.06) * e;
    }
  } },
  cacheSalvage: mono(0.8, 2, (d, sr, rnd) => {
    for (let k = 0; k < 5; k++) addModes(d, sr, k * 0.06 + rnd.range(0, 0.02), [[rnd.range(2400, 3400), 0.15, 0.3], [rnd.range(5000, 6000), 0.08, 0.15]]);
  }),
  cacheAmmo: mono(0.6, 2, (d, sr, rnd) => {
    for (const t of [0, 0.12]) addModes(d, sr, t, [[rnd.range(900, 1100), 0.03, 0.6], [2300, 0.02, 0.3]]);
    addBurst(d, sr, 0.25, { type: 'bp', f: 2000, q: 1, attack: 0.001, decay: 0.03, gain: 0.4, gen: rnd });
  }),
  cacheMed: mono(1, 2, (d, sr, rnd) => {
    addBurst(d, sr, 0, { type: 'hp', f: 4000, attack: 0.01, decay: 0.08, gain: 0.4, gen: rnd });
    addModes(d, sr, 0.1, [[1319, 0.4, 0.3], [1976, 0.3, 0.2]]);
  }),
  cacheIntel: mono(0.8, 2, (d, sr) => {
    for (let k = 0; k < 6; k++) addModes(d, sr, k * 0.05, [[1800 + 300 * ((k * 3) % 5), 0.02, 0.3]]);
  }),
  // diesel engine of a convoy truck (firing pulses through the block and exhaust)
  truckEngine: { ...LOW, seconds: 2, loop: 0.1, peak: 0.8, make([d], sr, rnd) {
    const lp = new Biquad(sr).set('lp', 500, 0.8), ex = new Biquad(sr).set('bp', 180, 1.5);
    let ph = 0;
    for (let i = 0; i < d.length; i++) {
      ph = (ph + 26 / sr) % 1;
      const pulse = Math.exp(-ph * 9) * (0.7 + 0.3 * rnd());
      d[i] = lp.run(pulse) * 1.6 + ex.run(rnd() * pulse) * 0.8;
    }
  } },
};

const CACHES = { salvage: 'cacheSalvage', ammo: 'cacheAmmo', medkit: 'cacheMed', intel: 'cacheIntel' }; // the sound of each kind

/**
 * @param {{E: object, S: object, space: object}} ctx
 */
export function createWorldSounds({ E, S, space }) {
  const D = S.destruction, M = S.materials;
  const alarmed = new Set();
  const alarms = new Map(); // obstacle id -> voice
  const trucks = new Map(); // truck -> loop
  const warns = new Map(); // lightning key -> loop

  const at = placedVoices(E, S, { lag: true, er: 0.6 });
  const glassy = (kind) => M.glassy.includes(kind);
  const sizeOf = (ev) => {
    const foot = ev.r ? Math.PI * ev.r * ev.r : 4 * (ev.hw || 20) * (ev.hh || 20);
    return clamp(Math.sqrt(foot * Math.max(10, ev.height || 40)) / D.sizeRef, 0.15, 3);
  };

  function obstacleHit(ev) {
    const o = space.obstacle(ev.id);
    const mat = obstacleMaterial(ev.kind, o?.style);
    const v = at(ev.x, ev.y, 'small', 1, 0.8, { lag: false, er: 0.4 });
    if (v) E.sample(v, M.chip[mat], v.t, { gain: D.chip * clamp(0.5 + (ev.amount || 10) / D.chipRef, 0.5, 1.5) });
    if (M.vehicles.includes(ev.kind) && !alarmed.has(ev.id)) {
      alarmed.add(ev.id);
      if (Math.random() < D.alarmChance && alarms.size < D.maxAlarms) carAlarm(ev.id, ev.x, ev.y, o?.style === 'police');
    }
  }

  function carAlarm(id, x, y, police) {
    const len = D.alarmLen * (0.7 + Math.random() * 0.6);
    const v = E.voice({ x, y, range: S.ranges.medium, prio: 2, len, er: 0.8, track: true });
    if (!v) return;
    E.sample(v, police ? 'siren' : 'carAlarm', v.t, { gain: D.alarm, dur: len, fadeOut: 0.3, loop: true, offset: police ? 'random' : 0 });
    v.onEnd = () => alarms.delete(id);
    alarms.set(id, v);
  }

  function collapse(ev) {
    const alarm = alarms.get(ev.id);
    if (alarm) E.release(alarm);
    const m = sizeOf(ev), mat = obstacleMaterial(ev.kind, ev.style);
    if (ev.topple) return topple(ev, mat, m);
    const v = at(ev.x, ev.y, m > 1 ? 'huge' : 'large', 3 + m * 2, 5 + m, { er: 1, wet: 1.3 });
    if (!v) return;
    const t = v.t, rate = clamp(D.rateFrom - D.rateK * m, 0.5, 1.3), lead = ev.explosive ? 0 : D.groanLead * Math.min(1, m);
    if (!ev.explosive) {
      if (mat === 'wood') E.sample(v, 'creak', t, { gain: D.groan, rate: 0.7 });
      else if (mat === 'metal') { E.sample(v, 'creak', t, { gain: D.groan, rate: 0.4 }); E.sample(v, 'groanDeep', t, { gain: D.groan * 0.6, rate: 1.4 }); }
      else E.sample(v, 'groanDeep', t, { gain: D.groan * Math.min(1, m), rate });
    }
    E.sample(v, mat === 'metal' ? 'metalCrash' : 'crumble', t + lead, { gain: D.crumble * Math.min(1.3, 0.4 + m * 0.5), rate });
    if (mat === 'metal') E.sample(v, 'crumble', t + lead + 0.1, { gain: D.crumble * 0.4, rate: rate * 1.2 });
    E.sample(v, 'subThump', t + lead, { gain: D.sub * Math.min(1.4, m), rate: rate * 0.55 });
    if (glassy(ev.kind) || mat === 'glass') E.sample(v, 'glassShatter', t + lead + 0.05, { gain: D.glass * Math.min(1.2, 0.5 + m * 0.4) });
    if (m > D.dustFrom) E.sample(v, 'dustHiss', t + lead + 0.6, { gain: D.dust * Math.min(1.3, m), rate: 0.9 + Math.random() * 0.2 });
    if (m > D.debrisFrom) E.sample(v, 'debrisRain', t + lead + 0.3, { gain: D.debris * Math.min(1.2, m), rate: rate * 1.1 });
    if (v.spat.gain.value * m > D.duckFrom) E.duck(S.duck.big, 0.3, 1.2);
  }

  /** Tall thin things: a crack, the fall (whoosh), and the landing where the top hits the ground. */
  function topple(ev, mat, m) {
    const tp = ev.topple, len = tp.len || ev.height || 150;
    const dir = typeof tp.dir === 'number' ? [Math.cos(tp.dir), Math.sin(tp.dir)] : Array.isArray(tp.dir) ? tp.dir : [tp.dir?.x ?? 1, tp.dir?.y ?? 0];
    const fall = clamp(Math.sqrt(len / D.fallK), 0.7, 2.6);
    const v = at(ev.x, ev.y, 'large', 3 + m, fall + 2);
    if (v) {
      E.sample(v, mat === 'wood' ? 'woodSplinter' : 'creak', v.t, { gain: D.topple, rate: mat === 'wood' ? 1 : 0.45 });
      E.sample(v, 'swish', v.t + 0.15, { gain: D.swish * Math.min(1.2, m + 0.3), rate: 1.6 / fall });
      if (ev.kind === 'tree') E.sample(v, 'chipFoliage', v.t + fall * 0.6, { gain: D.swish, rate: 0.6 });
    }
    const lx = ev.x + dir[0] * len * 0.65, ly = ev.y + dir[1] * len * 0.65;
    const w = at(lx, ly, 'large', 3 + m, 4, { at: E.ac.currentTime + 0.15 + fall, er: 1 });
    if (!w) return;
    E.sample(w, 'subThump', w.t, { gain: D.sub * Math.min(1.3, m + 0.4), rate: 0.6 });
    if (mat === 'metal') E.sample(w, 'metalCrash', w.t, { gain: D.crumble });
    else if (mat === 'wood') {
      E.sample(w, 'chipWood', w.t, { gain: D.crumble, rate: 0.5 });
      E.sample(w, 'chipFoliage', w.t, { gain: D.crumble * 0.8, rate: 0.7 });
    }
    else E.sample(w, 'crumble', w.t, { gain: D.crumble * 0.8, rate: 1.1 });
    E.sample(w, 'dustHiss', w.t + 0.2, { gain: D.dust * 0.6, rate: 1.2 });
  }

  /** A fuel tank about to blow: pressure venting, rising whistle, the shell creaking. */
  function tankWarn(ev) {
    const T = Math.max(0.3, ev.t || 1);
    const v = at(ev.x, ev.y, 'medium', 5, T + 0.3, { lag: false, track: true });
    if (!v) return;
    E.noise(v, v.t, 0.05, { freq: 3200, type: 'highpass', peak: D.tankHiss, attack: T });
    E.tone(v, v.t, 0.05, { freq: 420, type: 'triangle', peak: D.tankHiss * 0.35, attack: T, slide: 6 });
    for (let i = 0; i < 3; i++) E.sample(v, 'creak', v.t + T * (0.1 + 0.3 * i), { gain: D.tankHiss * 0.8, rate: 0.5 + i * 0.15, dur: T * 0.3, fadeOut: 0.05 });
  }

  function chainBlast(ev) {
    const r = ev.radius || 120, k = clamp(r / S.explosions.ref, 0.5, 2.5);
    const v = at(ev.x, ev.y, 'huge', 8, 6, { er: 1.2, wet: 1.4 });
    if (!v) return;
    const fuel = M.fuel.includes(ev.kind);
    if (fuel) E.sample(v, 'fireball', v.t, { gain: D.chainFire * Math.min(1.3, k) });
    E.sample(v, 'blastSub', v.t, { gain: D.chainSub * Math.min(1.4, k), rate: 0.7 });
    E.sample(v, 'debrisRain', v.t + 0.25, { gain: D.debris * Math.min(1.3, k), rate: 0.8 });
    E.sample(v, 'shrapnel', v.t + 0.05, { gain: D.debris * 0.7 });
    if (M.vehicles.includes(ev.kind)) {
      E.sample(v, 'metalCrash', v.t + 0.02, { gain: D.crumble });
      E.sample(v, 'glassShatter', v.t + 0.03, { gain: D.glass });
    }
    const pops = 2 + Math.floor(Math.random() * 3);
    for (let i = 0; i < pops; i++) E.sample(v, 'blastCrack', v.t + 0.3 + Math.random() * 1.2, { gain: D.chainPop, rate: 0.7 + Math.random() * 0.5, lp: 2500 });
    E.duck(S.duck.huge, 0.4, 1.4);
    const near = 1 - v.dist / (r * S.explosions.muffleReach);
    if (near > 0) E.muffle(near);
  }

  function lightning(ev) {
    const key = `${Math.round(ev.x)}:${Math.round(ev.y)}`;
    if (ev.phase === 'warn') {
      const T = ev.t || 1;
      const h = E.loop('arcBuzz', { x: ev.x, y: ev.y, range: S.ranges.medium, prio: 6, level: D.lightningWarn, er: 0.3 }, { fadeIn: T * 0.9 });
      if (h) { warns.get(key) && E.stopLoop(warns.get(key), 0.05); warns.set(key, h); }
      return;
    }
    const warn = warns.get(key);
    if (warn) { E.stopLoop(warn, 0.05); warns.delete(key); }
    const v = at(ev.x, ev.y, 'sky', 8, 9, { lagMax: D.thunderLag, er: 1.2, wet: 1.5, occlusion: false });
    if (!v) return;
    const near = 1 - smoothstep(0, D.thunderNear, v.dist);
    E.sample(v, 'thunderCrack', v.t, { gain: D.thunderCrack * (0.3 + 0.7 * near) });
    E.sample(v, 'thunderRoll', v.t + 0.05 + v.dist / D.rollSpread, { gain: D.thunderRoll, rate: 0.85 + Math.random() * 0.3 });
    if (near > 0.4) { E.duck(S.duck.huge, 0.3, 1.5); E.muffle(near * 0.8); }
  }

  /** Engines of the convoy trucks still driving (nearest few). */
  function update(world) {
    const live = world.trucks?.filter((t) => t.state === 'driving') || [];
    live.sort((a, b) => Math.hypot(a.x - E.L.x, a.y - E.L.y) - Math.hypot(b.x - E.L.x, b.y - E.L.y));
    const keep = new Set(live.slice(0, D.maxTrucks));
    for (const t of keep) {
      let h = trucks.get(t);
      if (!E.alive(h)) {
        h = E.loop('truckEngine', { x: t.x, y: t.y, range: S.ranges.medium, prio: 2, level: D.truck, er: 0.6 }, { rate: 0.9 + Math.random() * 0.2 });
        if (!h) continue;
        trucks.set(t, h);
      }
      h.v.x = t.x; h.v.y = t.y;
    }
    for (const [t, h] of trucks) if (!keep.has(t)) { E.stopLoop(h, 0.8); trucks.delete(t); }
  }

  return {
    update,
    clear() {
      for (const h of trucks.values()) E.stopLoop(h, 0.3);
      for (const h of warns.values()) E.stopLoop(h, 0.3);
      for (const v of alarms.values()) E.release(v);
      trucks.clear(); warns.clear(); alarms.clear(); alarmed.clear();
    },
    on: {
      obstacleHit, collapse, tankWarn, chainBlast, lightning,
      cache(ev) {
        const v = E.voice({ prio: 5, len: 1.2 });
        if (v) E.sample(v, CACHES[ev.kind] || 'cacheSalvage', v.t, { gain: D.cache });
      },
      zoneEnter(ev) { space.setZone(ev.kind, ev.name); },
      structureHit(ev) {
        if (ev.kind === 'gate') return; // gates.js
        const v = at(ev.x, ev.y, 'medium', 2, 0.8);
        if (!v) return;
        E.sample(v, 'chipMetal', v.t, { gain: D.chip, rate: 0.6 });
        E.sample(v, 'subThump', v.t, { gain: D.chip * 0.6, rate: 1.2 });
      },
      structureDown(ev) {
        if (ev.kind === 'gate') return;
        collapse({ ...ev, id: -1, hw: 70, hh: 70, height: 160 });
        const v = at(ev.x, ev.y, 'large', 5, 3);
        if (v) E.tone(v, v.t, 2.2, { freq: 120, type: 'sawtooth', peak: 0.08, slide: 0.25 }); // power dying
      },
      truckLost(ev) {
        const v = at(ev.x, ev.y, 'large', 4, 3);
        if (!v) return;
        E.sample(v, 'metalCrash', v.t, { gain: D.crumble });
        E.sample(v, 'glassShatter', v.t + 0.02, { gain: D.glass * 0.8 });
      },
    },
  };
}
