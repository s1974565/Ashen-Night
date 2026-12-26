// The place: looping beds (wind, howl, rain, rain on roofs and metal, rain on the canopy, city hum, industrial drone,
// crickets, frogs, ash crackle, forest, water) mixed from biome, weather, time of day, zone and what is near the
// listener, cross-faded as they move; plus spot sounds at a distance (sirens, crows, owls, a bell, far battles,
// steam, creaks, distant thunder) so the world goes on beyond the arena.
import { addBurst, addGrains, addDrop, addModes, pinkGen, brownGen, Biquad, wander, scatter, onePole } from './dsp.js';
import { clamp, TAU } from '../core/math.js';
import { between } from './playback.js';
import { LOW } from './synth.js';

const stereo = (seconds, fn, extra = {}) => ({
  seconds, channels: 2, loop: 0.4, peak: 0.85, ...extra,
  make: (chs, sr, rnd) => chs.forEach((d, ch) => fn(d, sr, rnd, ch)),
});

/** Generated samples for this module. */
export const AMBIENCE_SAMPLES = {
  windBed: stereo(9, (d, sr, rnd) => {
    const pink = pinkGen(rnd), brown = brownGen(rnd);
    const b1 = new Biquad(sr), b2 = new Biquad(sr), lo = new Biquad(sr).set('lp', 140, 0.6);
    const c1 = wander(rnd, sr, 0.25), c2 = wander(rnd, sr, 0.4), gust = wander(rnd, sr, 0.18);
    for (let i = 0; i < d.length; i++) {
      if ((i & 63) === 0) { b1.set('bp', 220 + 500 * c1(), 1.2); b2.set('bp', 600 + 900 * c2(), 1.8); }
      else { c1(); c2(); }
      const p = pink(), g = 0.35 + 0.9 * gust() ** 1.5;
      d[i] = (b1.run(p) * 1.2 + b2.run(p) * 0.6) * g + lo.run(brown()) * 0.5 * (0.6 + 0.4 * g);
    }
  }, LOW),
  windHowl: stereo(9, (d, sr, rnd) => {
    const pink = pinkGen(rnd), bs = [0, 1, 2].map(() => new Biquad(sr)), cs = [0.2, 0.31, 0.43].map((r) => wander(rnd, sr, r)), gust = wander(rnd, sr, 0.15);
    const base = [rnd.range(480, 620), rnd.range(800, 1000), rnd.range(1200, 1500)];
    for (let i = 0; i < d.length; i++) {
      const p = pink();
      let y = 0;
      for (let k = 0; k < 3; k++) {
        const c = cs[k]();
        if ((i & 63) === 0) bs[k].set('bp', base[k] * (0.85 + 0.3 * c), 18);
        y += bs[k].run(p) * (0.4 + 0.6 * c);
      }
      d[i] = y * (0.3 + gust() ** 2 * 1.4);
    }
  }, LOW),
  rainBed: stereo(6, (d, sr, rnd) => {
    const pink = pinkGen(rnd), hp = new Biquad(sr).set('hp', 1100, 0.6), lp = new Biquad(sr).set('lp', 9000, 0.6);
    for (let i = 0; i < d.length; i++) d[i] = lp.run(hp.run(pink())) * 0.6;
    addGrains(d, sr, rnd, 3600, 0, 6, 1, () => ({
      type: 'hp', f: rnd.range(2000, 7000), attack: 0.0002, decay: rnd.range(0.0005, 0.002), gain: rnd.range(0.03, 0.3),
    }));
  }),
  // rain drumming on roofs, gutters and car bodies
  rainMetal: stereo(6, (d, sr, rnd) => {
    scatter(rnd, 520, 0, 6, 1, (t) => addModes(d, sr, t, [[rnd.range(1800, 6500), rnd.range(0.008, 0.04), rnd.range(0.02, 0.15)]]));
    addGrains(d, sr, rnd, 900, 0, 6, 1, () => ({ type: 'bp', f: rnd.range(350, 900), q: 3, attack: 0.0004, decay: 0.006, gain: rnd.range(0.05, 0.3) }));
  }),
  // big drops on the cockpit glass, right at your ears
  canopyRain: stereo(5, (d, sr, rnd) => {
    scatter(rnd, 260, 0, 5, 1, (t) => {
      const g = rnd.range(0.15, 0.8) ** 1.5;
      addModes(d, sr, t, [[rnd.range(1500, 3200), 0.006, g * 0.6]]);
      addDrop(d, sr, t, { f: rnd.range(500, 900), gain: g * 0.4 });
    });
  }),
  cityHum: stereo(9, (d, sr, rnd) => {
    const brown = brownGen(rnd), lp = new Biquad(sr).set('lp', 380, 0.6), w = wander(rnd, sr, 0.2), bp = new Biquad(sr).set('bp', 1700, 4);
    for (let i = 0; i < d.length; i++) {
      const t = i / sr;
      const mains = Math.sin(TAU * 50 * t) * 0.08 + Math.sin(TAU * 100 * t) * 0.05 + Math.sin(TAU * 150 * t) * 0.03;
      d[i] = lp.run(brown()) * (0.6 + 0.6 * w()) + mains + bp.run(rnd()) * 0.03;
    }
  }, LOW),
  industrialDrone: stereo(8, (d, sr, rnd) => {
    const vent = new Biquad(sr).set('bp', 800, 0.8), brown = brownGen(rnd), lo = new Biquad(sr).set('lp', 90, 0.8);
    for (let i = 0; i < d.length; i++) {
      const t = i / sr, pump = Math.exp(-((t % 1.25) * 9));
      d[i] = Math.sin(TAU * 55 * t) * 0.18 + Math.sin(TAU * 110.4 * t) * 0.12 + Math.sin(TAU * 165.9 * t) * 0.06 * (0.6 + 0.4 * Math.sin(TAU * 0.3 * t))
        + vent.run(rnd()) * 0.15 + lo.run(brown()) * pump * 1.2;
    }
    scatter(rnd, 10, 0, 8, 1, (t) => addModes(d, sr, t, [[rnd.range(300, 900), 0.2, 0.06], [rnd.range(1200, 2200), 0.1, 0.03]])); // far clanks
  }, LOW),
  crickets: stereo(6, (d, sr, rnd) => {
    for (let c = 0; c < 9; c++) {
      const f = rnd.range(3800, 5200), period = rnd.range(0.45, 1.1), pulses = 3 + Math.floor(rnd.next01() * 3);
      const rate = rnd.range(20, 30), amp = rnd.range(0.05, 0.3);
      for (let t0 = rnd.range(0, period); t0 < 6; t0 += period * rnd.range(0.93, 1.07)) {
        for (let k = 0; k < pulses; k++) {
          const i0 = Math.floor((t0 + k / rate) * sr), n = Math.floor(0.018 * sr);
          for (let i = 0; i < n && i0 + i < d.length; i++) d[i0 + i] += Math.sin(TAU * f * i / sr) * Math.sin(Math.PI * i / n) * amp;
        }
      }
    }
  }),
  frogs: stereo(9, (d, sr, rnd) => {
    for (let fr = 0; fr < 5; fr++) {
      const bp = new Biquad(sr).set('bp', rnd.range(350, 900), 3), pr = rnd.range(30, 55), amp = rnd.range(0.3, 1);
      for (let t0 = rnd.range(0, 1.5); t0 < 8.6; t0 += rnd.range(0.8, 2.2)) {
        const dur = rnd.range(0.12, 0.3), i0 = Math.floor(t0 * sr), n = Math.floor(dur * sr);
        let ph = 0;
        for (let i = 0; i < n && i0 + i < d.length; i++) {
          ph = (ph + pr * (1 + 0.2 * i / n) / sr) % 1;
          d[i0 + i] += bp.run(Math.exp(-ph * 12)) * Math.sin(Math.PI * i / n) * amp;
        }
      }
    }
  }, LOW),
  ashCrackle: stereo(6, (d, sr, rnd) => {
    const lp = new Biquad(sr).set('lp', 400, 0.6), brown = brownGen(rnd), w = wander(rnd, sr, 0.5);
    for (let i = 0; i < d.length; i++) d[i] = lp.run(brown()) * 0.25 * w();
    addGrains(d, sr, rnd, 380, 0, 6, 1, () => ({
      type: rnd.next01() < 0.6 ? 'hp' : 'bp', f: rnd.range(1500, 6000), q: 1.2, attack: 0.0002,
      decay: rnd.range(0.0008, 0.004), gain: rnd.range(0.05, 0.7) ** 2,
    }));
  }),
  forestBed: stereo(9, (d, sr, rnd) => {
    const hp = new Biquad(sr).set('hp', 2200, 0.6), lp = new Biquad(sr).set('lp', 8000, 0.6), gust = wander(rnd, sr, 0.3), flick = onePole(sr, 25);
    for (let i = 0; i < d.length; i++) {
      const g = gust() ** 1.6;
      d[i] = lp.run(hp.run(rnd())) * (0.15 + 0.9 * g) * (0.6 + 0.8 * Math.abs(flick(rnd())));
    }
  }, LOW),
  waterBed: stereo(6, (d, sr, rnd) => {
    const lp = new Biquad(sr).set('lp', 700, 0.6), pink = pinkGen(rnd);
    for (let i = 0; i < d.length; i++) d[i] = lp.run(pink()) * 0.5;
    scatter(rnd, 1400, 0, 6, 1, (t) => {
      const f = rnd.range(300, 1500), n = Math.floor(rnd.range(0.006, 0.02) * sr), i0 = Math.floor(t * sr), g = rnd.range(0.02, 0.2);
      let ph = 0;
      for (let i = 0; i < n && i0 + i < d.length; i++) { ph += TAU * f * (1 + 1.5 * i / n) / sr; d[i0 + i] += Math.sin(ph) * Math.sin(Math.PI * i / n) * g; }
    });
  }, LOW),
  crowCaw: { seconds: 1.4, variants: 4, make([d], sr, rnd) {
    const caws = 1 + Math.floor(rnd.next01() * 3);
    for (let k = 0; k < caws; k++) {
      const t0 = k * rnd.range(0.32, 0.42), f0 = rnd.range(420, 540), n = Math.floor(0.25 * sr), i0 = Math.floor(t0 * sr);
      const f1 = new Biquad(sr).set('bp', 1300, 3), f2 = new Biquad(sr).set('bp', 2600, 4);
      let ph = 0;
      for (let i = 0; i < n && i0 + i < d.length; i++) {
        const u = i / n;
        ph = (ph + f0 * (1 - 0.15 * u) / sr) % 1;
        const src = (2 * ph - 1) + rnd() * 0.6;
        d[i0 + i] += (f1.run(src) + f2.run(src) * 0.6) * Math.sin(Math.PI * u) ** 0.6;
      }
    }
  } },
  owlHoot: { seconds: 1.6, variants: 2, make([d], sr, rnd) {
    for (const [t0, len, f] of [[0, 0.32, 380], [0.5, 0.18, 360], [0.75, 0.5, 372]]) {
      const i0 = Math.floor(t0 * sr), n = Math.floor(len * sr), k = rnd.range(0.95, 1.05);
      for (let i = 0; i < n; i++) d[i0 + i] += (Math.sin(TAU * f * k * i / sr) + rnd() * 0.05) * Math.sin(Math.PI * i / n) ** 1.5;
    }
  } },
  birdChirp: { seconds: 0.6, variants: 4, make([d], sr, rnd) {
    const notes = 2 + Math.floor(rnd.next01() * 4);
    for (let k = 0; k < notes; k++) {
      const i0 = Math.floor(k * rnd.range(0.07, 0.11) * sr), n = Math.floor(0.05 * sr), f0 = rnd.range(3000, 5000), f1 = f0 * rnd.range(0.7, 1.4);
      let ph = 0;
      for (let i = 0; i < n && i0 + i < d.length; i++) { ph += TAU * (f0 + (f1 - f0) * i / n) / sr; d[i0 + i] += Math.sin(ph) * Math.sin(Math.PI * i / n); }
    }
  } },
  // a church bell: inharmonic partials (hum, prime, tierce, quint, nominal) with long decays
  bellToll: { seconds: 7, make([d], sr) {
    const f = 196;
    addModes(d, sr, 0, [
      [f * 0.5, 4, 0.3], [f, 3, 0.5], [f * 1.19, 2.5, 0.35], [f * 1.5, 2, 0.25], [f * 2, 1.8, 0.4], [f * 2.52, 1.2, 0.2], [f * 3.01, 0.9, 0.15],
    ]);
  } },
  steamBurst: { seconds: 2.8, variants: 2, make([d], sr, rnd) {
    addBurst(d, sr, 0, { type: 'hp', f: 2200, attack: 0.25, decay: 0.5, gain: 0.8, gen: rnd });
    addBurst(d, sr, 0, { type: 'bp', f: 700, q: 1, attack: 0.3, decay: 0.4, gain: 0.3, gen: rnd });
  } },
};

/**
 * @param {{E: object, S: object, space: object}} ctx
 */
export function createAmbience({ E, S, space }) {
  const A = S.ambience;
  const beds = new Map(); // bed key -> {h, quietAt}
  const level = {};
  let nextAt = 0, cockpit = true, active = false;

  /** Bed levels for the listener's current place. */
  function targets(st) {
    for (const k in A.beds) level[k] = 0;
    const add = (tbl, mul = 1) => { if (tbl) for (const k in tbl) level[k] = (level[k] || 0) + tbl[k] * mul; };
    add(A.biome[st.biome] || A.biome.ashplain);
    if (st.zoneKind) add(A.zone[st.zoneKind]);
    const wx = A.weather[st.weather];
    if (wx) {
      add(wx.add, 0.4 + 0.6 * st.intensity);
      for (const k in wx.mul) level[k] *= wx.mul[k];
    }
    for (const k in A.time[st.time] || {}) level[k] *= A.time[st.time][k];
    const wet = st.weather === 'rain' || st.weather === 'storm';
    if (wet) level.rainMetal = (level.rain || 0) * clamp(st.roofs * A.roofGain + A.rainMetalBase, 0, 1);
    level.canopy = wet && cockpit ? (level.rain || 0) * A.canopy : 0;
    level.water = Math.max(level.water || 0, st.water * A.waterNear);
    if (st.time !== 'dusk' && !['snow'].includes(st.weather) && st.biome !== 'frost') level.frogs = (level.frogs || 0) + st.water * A.frogsNearWater;
    level.forest = (level.forest || 0) + st.trees * A.treesGain;
    level.city = (level.city || 0) + (['metro', 'township'].includes(st.biome) ? st.density * A.densityHum : 0);
    const windK = A.windFloor + clamp(st.wind / A.windRef, 0, 1) * (1 - A.windFloor);
    level.wind *= windK * (cockpit ? 1 : A.exposed);
    level.howl *= windK;
    return level;
  }

  function apply(st, dt) {
    const now = E.ac.currentTime;
    targets(st);
    for (const k in A.beds) {
      const g = level[k] * A.gain;
      let b = beds.get(k);
      if (g > A.minGain && !b) {
        const h = E.bed(A.beds[k], { gain: 0 });
        if (h) { b = { h, quiet: 0 }; beds.set(k, b); }
      }
      if (!b) continue;
      b.h.g.gain.setTargetAtTime(g, now, A.fade);
      b.quiet = g > A.minGain ? 0 : b.quiet + dt;
      if (b.quiet > A.dropAfter) { b.h.stop(1); beds.delete(k); }
    }
  }

  function spots(st, dt) {
    for (const name in A.spots) {
      const sp = A.spots[name];
      if (sp.biomes && !sp.biomes.includes(st.biome) && !(sp.zones && sp.zones.includes(st.zoneKind))) continue;
      if (sp.times && !sp.times.includes(st.time)) continue;
      if (sp.weathers && !sp.weathers.includes(st.weather)) continue;
      if (sp.notWeathers && sp.notWeathers.includes(st.weather)) continue;
      if (Math.random() > (sp.perMin / 60) * dt) continue;
      const a = Math.random() * TAU, dist = between(sp.dist);
      const v = E.voice({ x: E.L.x + Math.cos(a) * dist, y: E.L.y + Math.sin(a) * dist, range: S.ranges.sky, prio: 0.3, bus: 'amb',
        len: sp.dur || 4, wet: sp.wet ?? 1.4, er: 0.2, occlusion: false });
      if (!v) continue;
      const { gain, dur, fadeIn, rate = [0.9, 1.1] } = sp;
      for (const s of [].concat(sp.sample)) {
        E.sample(v, s, v.t, { gain, rate: between(rate), dur, fadeOut: dur ? 1 : undefined, fadeIn });
      }
    }
  }

  return {
    /** Per-frame: re-mix beds a few times a second, roll the dice for spot sounds. inMech: the cockpit shell is around us. */
    update(dt, inMech) {
      active = true;
      cockpit = inMech;
      const st = space.state;
      if (E.ac.currentTime >= nextAt) {
        nextAt = E.ac.currentTime + A.every;
        apply(st, A.every);
      }
      spots(st, dt);
    },
    /** Fade every bed out (mission end, menus). */
    clear(fade = 2) {
      if (!active) return;
      active = false;
      for (const b of beds.values()) b.h.stop(fade);
      beds.clear();
    },
  };
}
