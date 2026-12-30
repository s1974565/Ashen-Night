// The building sites of the power complex (world.works): hammers on steel, the crackle of welding, bulldozers that growl and beep as they back off, and the siren once the wall is broken. All but the siren, and what tells that something is finished, is heard only while it is still.
import { addBurst, addGrains, addModes, addThump, Biquad, onePole, wander } from './dsp.js';
import { TAU, clamp, lerp } from '../core/math.js';
import { mono } from './synth.js';
import { placedVoices } from './playback.js';

export const WORKS_SAMPLES = {
  // a sledge on a beam as thick as a man
  hammerSteel: mono(0.7, 5, (d, sr, rnd) => {
    const k = rnd.range(0.92, 1.08);
    addThump(d, sr, 0, { f: 150 * k, f2: 78, glide: 0.014, attack: 0.0008, decay: 0.055, gain: 1.1, drive: 2 });
    addBurst(d, sr, 0, { type: 'bp', f: 620 * k, q: 0.6, attack: 0.0006, decay: 0.018, gain: 2.6, gen: rnd });
    addBurst(d, sr, 0, { type: 'bp', f: 1900, q: 0.7, attack: 0.0004, decay: 0.005, gain: 0.8, gen: rnd });
    addModes(d, sr, 0, [[183 * k, 0.05, 0.4], [297 * k, 0.034, 0.28], [518 * k, 0.02, 0.16]]); // too thick to ring
  }),
  weldArc: { sr: 32000, seconds: 3, loop: 0.2, peak: 0.7, make([d], sr, rnd) {
    const hiss = new Biquad(sr).set('bp', 5200, 0.8), low = onePole(sr, 260), burst = wander(rnd, sr, 9);
    for (let i = 0; i < d.length; i++) {
      const t = i / sr, hum = Math.sign(Math.sin(TAU * 100 * t)) * 0.12, k = burst() > 0.25 ? 1 : 0.15;
      d[i] = (hiss.run(rnd()) * 0.7 + low(hum) * 0.9) * k;
    }
    addGrains(d, sr, rnd, 260, 0, 3, 1, () => ({ type: 'bp', f: rnd.range(2500, 8000), q: 1.4, attack: 0.0003, decay: rnd.range(0.001, 0.004), gain: rnd.range(0.2, 1) }));
  } },
  trackClatter: { sr: 32000, seconds: 2.4, loop: 0.15, peak: 0.7, make([d], sr, rnd) {
    for (let t = 0.02; t < 2.3; t += rnd.range(0.11, 0.14)) addModes(d, sr, t, [[rnd.range(420, 620), 0.03, 0.4], [rnd.range(1500, 2300), 0.02, 0.2], [rnd.range(140, 190), 0.05, 0.5]]);
    for (const t of [0.5, 1.7]) addModes(d, sr, t, [[rnd.range(2100, 2500), 0.12, 0.08]]); // a dry roller
  } },
  backingBeep: mono(0.5, 1, (d, sr) => {
    for (let i = 0; i < d.length; i++) { const t = i / sr; d[i] = Math.sin(TAU * 1240 * t + 0.8 * Math.sin(TAU * 2480 * t)) * Math.min(1, t * 200) * (t < 0.36 ? 1 : Math.max(0, 1 - (t - 0.36) * 40)); }
  }),
  // a siren on a roof, wound up by hand once and kept going: it climbs, holds, sinks, and climbs again
  airSiren: { sr: 32000, seconds: 7, loop: 0.3, peak: 0.85, make([d], sr, rnd) {
    const horn = new Biquad(sr).set('bp', 900, 0.7), air = wander(rnd, sr, 4);
    let ph = 0;
    for (let i = 0; i < d.length; i++) {
      const u = i / d.length, f = lerp(330, 560, (0.5 - 0.5 * Math.cos(TAU * u)) ** 0.7);
      ph = (ph + f / sr) % 1;
      const saw = ph < 0.42 ? 1 : -0.7, sub = Math.sin(TAU * ph * 2) * 0.25;
      d[i] = horn.run(saw + sub) * (0.86 + 0.14 * air());
    }
  } },
};

/** @param {{E: object, S: object, still: object}} ctx engine, SOUND, and how still it is (still.js) */
export function createWorksSounds({ E, S, still }) {
  const C = S.works, at = placedVoices(E, S, { er: 0.8, wet: 0.9 }), loops = new Map(); // key -> handle
  let nextBlow = 0, siren = 0, beeps = new WeakMap();
  const far = (p) => Math.hypot(p.x - E.L.x, p.y - E.L.y);

  /** Keep loop `key` going at p, or start it; `level` and `rate` follow. */
  function keep(key, name, p, spec, rate = 1) {
    let h = loops.get(key);
    if (!E.alive(h)) {
      h = E.loop(name, { x: p.x, y: p.y, prio: 2, er: 0.6, ...spec });
      if (!h) return;
      loops.set(key, h);
    }
    Object.assign(h.v, { x: p.x, y: p.y, level: spec.level });
    h.src.playbackRate.setTargetAtTime(rate, E.ac.currentTime, 0.3);
    h.kept = true;
  }

  return {
    on: {
      worksStep(ev) {
        const v = at(ev.x, ev.y, 'medium', 4, 2);
        if (v) for (const [name, after, gain, rate] of C.step) E.sample(v, name, v.t + after, { gain, rate });
      },
      siren(ev) { siren = E.ac.currentTime + ev.t; },
    },
    update(w) {
      const { works, people } = w, now = E.ac.currentTime;
      if (!works) return;
      for (const h of loops.values()) h.kept = false;
      const quiet = still.share();
      const hands = !quiet ? [] : people.list.filter((p) => p.state === 'work' && p.pose > 2 && !p.v && far(p) < C.hear).sort((a, b) => far(a) - far(b));
      hands.filter((p) => p.pose === 4).slice(0, C.weld.most).forEach((p, i) => keep(`weld${i}`, 'weldArc', p, { range: S.ranges.small, level: C.weld.level * quiet }));
      const smiths = hands.filter((p) => p.pose === 3);
      if (smiths.length && now >= nextBlow) {
        nextBlow = now + C.hammer.every / clamp(smiths.length, 1, 4) * (0.5 + Math.random());
        const p = smiths[Math.floor(Math.random() * Math.min(5, smiths.length))], v = at(p.x, p.y, 'small', 2, 0.8);
        if (v) E.sample(v, 'hammerSteel', v.t, { gain: C.hammer.level * quiet * (0.6 + Math.random() * 0.5), vary: 0.12 });
      }
      works.dozers.forEach((d, i) => {
        if (!quiet || works.stopped || far(d) > S.ranges.medium) return;
        const moves = Math.min(1, d.v / 30);
        keep(`dozer${i}`, 'truckEngine', d, { range: S.ranges.medium, level: C.dozer.engine * quiet }, C.dozer.rate * (0.85 + 0.3 * moves + (d.back ? 0 : 0.1)));
        if (moves > 0.1) keep(`track${i}`, 'trackClatter', d, { range: S.ranges.small, level: C.dozer.tracks * moves * quiet }, 0.7 + 0.5 * moves);
        if (d.back && d.v > 2 && now >= (beeps.get(d) ?? 0)) {
          beeps.set(d, now + C.dozer.beepEvery);
          const v = at(d.x, d.y, 'small', 1, 0.6);
          if (v) E.sample(v, 'backingBeep', v.t, { gain: C.dozer.beep * quiet, vary: 0 });
        }
      });
      if (now < siren) keep('siren', 'airSiren', w.structures[0], { range: S.ranges.huge, level: C.siren, prio: 5, h: 90 });
      for (const [key, h] of loops) if (!h.kept) { E.stopLoop(h, key === 'siren' ? 2.5 : 0.5); loops.delete(key); }
    },
    clear() {
      for (const h of loops.values()) E.stopLoop(h, 0.3);
      loops.clear();
      beeps = new WeakMap();
      nextBlow = siren = 0;
    },
  };
}
