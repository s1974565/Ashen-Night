// The great guns on the walls of a fortress (sim/siegeguns.js), up to thirteen of them, a shot every few tenths of a second: a deep, short report one feels in the chest,
// and long after it the thunder of its shell far out on the plain. They fire all night beside everything else, so they keep below the sounds of the mech's own guns in
// pitch, never push those aside, and shots that follow close on one another are softer than the first. Who stands beside one hears it loaded, in step with what one sees of that
// (VISUALS.sentries.load). Also: the plates that come off any mounted gun, the end of one, and a giant that is struck.
import { addBurst, addThump, pinkGen, brownGen, onePole, Biquad, wander, ad, press } from './dsp.js';
import { loadingOf } from '../sim/siegeguns.js';
import { VISUALS } from '../config/index.js';
import { clamp, lerp } from '../core/math.js';
import { LOW, mono } from './synth.js';

/** Generated samples for this module. */
export const SIEGE_GUN_SAMPLES = {
  // the report: the tank's cannon grown up, without its bright edge; a hard push of air, short, so that the next one finds room, then the echo of the walls
  greatGun: mono(2.2, 3, (d, sr, rnd) => {
    const pink = pinkGen(rnd), brown = brownGen(rnd), k = rnd.range(0.94, 1.06), dark = new Biquad(sr).set('lp', 1500, 0.6), floor = new Biquad(sr).set('hp', 42, 0.7);
    addBurst(d, sr, 0, { type: 'bp', f: 620 * k, f2: 210, q: 0.45, attack: 0.0012, decay: 0.045, gain: 6, gen: pink, drive: 2.6 });
    addBurst(d, sr, 0, { type: 'bp', f: 190 * k, f2: 95, q: 0.45, attack: 0.003, decay: 0.15, gain: 17, gen: pink, drive: 3 });
    addThump(d, sr, 0, { f: 190 * k, f2: 46, glide: 0.045, attack: 0.002, decay: 0.17, gain: 2.4, drive: 2.8 });
    for (let i = 0; i < d.length; i++) d[i] = floor.run(dark.run(d[i]));
    press(d, 3);
    const air = onePole(sr, 700), soft = onePole(sr, 700), swell = wander(rnd, sr, 7), echoes = [[0.02, 0.05, 0.24, 1], [rnd.range(0.26, 0.32), 0.03, 0.22, 0.7], [rnd.range(0.62, 0.74), 0.05, 0.3, 0.4]];
    for (let i = 0; i < d.length; i++) {
      const t = i / sr;
      let level = 0;
      for (const [at, attack, decay, gain] of echoes) level += gain * ad(t - at, attack, decay);
      d[i] += soft(air(pink() * 2.2 + brown() * 0.3)) * level * (0.6 + 0.8 * swell()) * 0.42;
    }
  }, LOW),
  // a heavy shell going off kilometres away: no blow left, a slow swell of low thunder that stumbles once or twice and rolls off
  farThunder: mono(3.4, 4, (d, sr, rnd) => {
    const pink = pinkGen(rnd), brown = brownGen(rnd), mid = new Biquad(sr).set('bp', 185, 0.6), low = new Biquad(sr).set('bp', 100, 0.8), floor = new Biquad(sr).set('hp', 48, 0.7), swell = wander(rnd, sr, 5);
    const rolls = [[0, 0.03, 0.4, 1], [rnd.range(0.25, 0.45), 0.06, 0.5, 0.75], [rnd.range(0.8, 1.2), 0.12, 0.7, 0.5]];
    for (let i = 0; i < d.length; i++) {
      const t = i / sr;
      let level = 0;
      for (const [at, attack, decay, gain] of rolls) level += gain * ad(t - at, attack, decay);
      d[i] = floor.run(mid.run(pink()) * 3.4 + low.run(brown()) * 1.5) * level * (0.35 + 0.9 * swell());
    }
    press(d, 1.5);
  }, LOW),
};

/** @param {{E: object, S: object, blast: Function}} ctx engine, SOUND, a blast nearby (explosions.js) */
export function createSiegeGuns({ E, S, blast }) {
  const { report: R, landing: G, loading: L, plate: P, end: B, struck: H } = S.siegeGuns, { open, ram, shut } = VISUALS.sentries.load;
  const STEPS = [[open[0], 'breechOpen', L.open], [ram[1], 'breechHome', L.ram], [shut[1], 'breechHome', L.shut]]; // [share of the time between two shots of one barrel, sample, how]
  const loaded = new WeakMap(); // sentry -> that share of either barrel as it was last heard
  let firedAt = -9, landedAt = -9;

  /** 0 right after another one .. 1 once `gap` s have passed. */
  const rested = (since, gap) => clamp((E.ac.currentTime - since) / gap, 0, 1);

  /** One sample at a place. */
  function strike(sample, x, y, { range, prio, len, gain, rate, vary = 0.08 }) {
    const v = E.voice({ x, y, range: S.ranges[range], prio, len, lag: true, er: 0.8, wet: 0.8 });
    if (v) E.sample(v, sample, v.t, { gain, rate, vary });
  }

  return {
    /** Loading, of those beside the listener. */
    update({ sentries }) {
      for (const s of sentries) {
        if (s.kind !== 'siege' || !s.load || Math.hypot(s.x - E.L.x, s.y - E.L.y) > L.near) continue;
        const now = [-1, 1].map((side) => loadingOf(s, side)), was = loaded.get(s) ?? now;
        loaded.set(s, now);
        for (const [at, sample, how] of STEPS) if (now.some((u, i) => was[i] < at && u >= at)) strike(sample, s.x, s.y, { ...L, ...how });
      }
    },
    on: {
      gunPlate({ kind, x, y }) {
        strike('metalCrash', x, y, kind === 'siege' ? P.great : P.small);
      },
      sentryEnd({ kind, x, y, town }) {
        if (town && B[kind]) blast(x, y, B[kind]);
      },
      siegeHit({ x, y }) {
        strike('metalCrash', x, y, H);
      },
      sentryShot({ kind, x, y }) {
        if (kind !== 'siege') return;
        const rest = rested(firedAt, R.ease), near = Math.hypot(x - E.L.x, y - E.L.y) < R.near;
        if (rest * R.ease < R.gap && !near) return;
        firedAt = E.ac.currentTime;
        const v = E.voice({ x, y, range: S.ranges[R.range], prio: R.prio, len: 2.2, lag: true, er: R.er, wet: R.wet, occlusion: false, level: lerp(R.least, 1, rest) });
        if (v) E.sample(v, 'greatGun', v.t, { gain: R.gain, vary: R.vary });
      },
      explosion({ source, x, y, radius }) {
        if (source !== 'siege') return;
        const d = Math.hypot(x - E.L.x, y - E.L.y);
        if (d < G.far) { blast(x, y, { radius, big: true, kind: 'siege' }); return; }
        const rest = rested(landedAt, G.ease);
        if (rest * G.ease < G.gap) return;
        landedAt = E.ac.currentTime;
        const v = E.voice({ x, y, range: S.ranges[G.range], prio: G.prio, len: 3.4, lag: true, lagMax: G.lagMax, wet: G.wet, occlusion: false, yields: true, level: lerp(G.least, 1, rest) });
        if (v) E.sample(v, 'farThunder', v.t, { gain: G.gain, vary: G.vary });
      },
    },
  };
}
