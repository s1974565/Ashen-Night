// The allied machines around the player: their guns (guns.js), rearming, servo legs in step with their weight, plates taking hits,
// a machine shutting down, and short data chirps over the radio for callouts. Nobody out there is human, and nothing sounds it.
// Also lends its radio to others.
import { addBurst, addGrains, addThump, addModes, Biquad, ad, scatter } from './dsp.js';
import { clamp, TAU } from '../core/math.js';
import { mono } from './synth.js';
import { createGuns } from './guns.js';

/** Generated samples for this module. */
export const SQUAD_SAMPLES = {
  // one step of a light machine: the geared drive of its leg whirs, a steel foot lands
  servoStep: mono(0.24, 5, (d, sr, rnd) => {
    const f0 = rnd.range(430, 540), n = Math.floor(0.08 * sr), gear = new Biquad(sr).set('bp', f0 * 2.3, 2.5);
    let ph = 0;
    for (let i = 0; i < n; i++) { // hardly a tone and hardly a rise: a clean one that climbs is a cork out of a bottle
      const u = i / n;
      ph += TAU * f0 * (1 + 0.22 * u) / sr;
      d[i] += (Math.sin(ph) * 0.1 + Math.sin(ph * 2.02) * 0.045 + gear.run(rnd()) * 0.2) * Math.sin(Math.PI * u);
    }
    const k = rnd.range(0.9, 1.1);
    addModes(d, sr, 0.07, [[340 * k, 0.012, 0.32], [890 * k, 0.008, 0.2], [2100 * k, 0.005, 0.2]]);
    addThump(d, sr, 0.07, { f: 170, f2: 90, glide: 0.01, decay: 0.025, gain: 0.95 });
    addBurst(d, sr, 0.07, { type: 'hp', f: 2600, attack: 0.0004, decay: 0.004, gain: 0.25, gen: rnd });
  }),
  // a blow on armour plate: a flat clank, loose bolts rattling after it
  plateHit: mono(0.4, 5, (d, sr, rnd) => {
    const k = rnd.range(0.88, 1.14);
    addBurst(d, sr, 0, { type: 'bp', f: 1700, q: 0.8, attack: 0.0003, decay: 0.006, gain: 0.9, gen: rnd, drive: 2.5 });
    addModes(d, sr, 0, [[410 * k, 0.05, 0.4], [733 * k, 0.045, 0.35], [1290 * k, 0.03, 0.25], [2380 * k, 0.018, 0.15]]);
    addThump(d, sr, 0, { f: 200, f2: 95, glide: 0.012, decay: 0.03, gain: 0.6 });
    scatter(rnd, 4, 0.04, 0.16, 1.2, (t, i, u) => addModes(d, sr, t, [[rnd.range(1500, 3200), 0.007, (1 - u) * 0.18]]));
  }),
  // a machine going dark: a breaker trips, its drives run down, the frame sags and settles
  machineDown: mono(1.7, 3, (d, sr, rnd) => {
    addBurst(d, sr, 0, { type: 'bp', f: 2300, q: 0.8, attack: 0.0003, decay: 0.012, gain: 0.7, gen: rnd, drive: 3 });
    addGrains(d, sr, rnd, 16, 0, 0.5, 1.8, (u) => ({ type: 'hp', f: 3600, attack: 0.0002, decay: 0.002, gain: (1 - u) * 0.4 }));
    const f0 = rnd.range(330, 420), gear = new Biquad(sr).set('bp', 1200, 1.5);
    let ph = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / sr, k = Math.exp(-t * 2.6);
      ph += TAU * f0 * k / sr;
      d[i] += (Math.sin(ph) * 0.3 + Math.sin(ph * 2) * 0.16 + Math.sin(ph * 5) * 0.05 + gear.run(rnd()) * 0.25 * k) * ad(t, 0.02, 0.5);
    }
    const fall = rnd.range(0.5, 0.65);
    addThump(d, sr, fall, { f: 130, f2: 55, glide: 0.02, decay: 0.07, gain: 0.9, drive: 1.5 });
    for (const [t, g] of [[0, 0.6], [0.11, 0.35], [0.19, 0.2]]) {
      addModes(d, sr, fall + t, [[262, 0.05, g * 0.6], [618, 0.035, g * 0.5], [1480, 0.018, g * 0.3]]);
    }
  }),
  // radio: the squelch burst that opens and closes a transmission, band-limited like a handset
  radioSquelch: mono(0.12, 3, (d, sr, rnd) => {
    const hp = new Biquad(sr).set('hp', 500, 0.7), lp = new Biquad(sr).set('lp', 3400, 0.7);
    for (let i = 0; i < d.length; i++) { const t = i / sr; d[i] = lp.run(hp.run(rnd())) * ad(t, 0.002, 0.03); }
    addModes(d, sr, 0, [[rnd.range(1100, 1300), 0.004, 0.3]]); // key click
  }),
  // one radio data chirp at 1 kHz (pitched by playbackRate): square-ish through the handset band
  radioChirp: mono(0.1, 1, (d, sr) => {
    const bp = new Biquad(sr).set('bp', 1400, 0.8);
    for (let i = 0; i < d.length; i++) {
      const t = i / sr, s = Math.sin(TAU * 1000 * t);
      d[i] = (bp.run(Math.sign(s)) * 0.7 + s * 0.4) * Math.min(1, t * 400, Math.max(0, (0.08 - t) * 400)); // 80 ms, click-free
    }
  }),
};

/**
 * @param {{E: object, S: object, space: object}} ctx
 */
/** What each kind of turret sounds like in guns.js; the gatling (turret.js) and the great guns (siegeguns.js) have a voice of their own. */
const SENTRY_GUNS = { rocket: 'turretRocket', light: 'townGun', turret: 'townGun' };

export function createSquad({ E, S, space }) {
  const Q = S.squad, P = S.mech, guns = createGuns({ E, S });
  const phase = new Map(); // ally id -> stride phase 0..1
  const near = []; // reused per frame: [dist², ally]
  let side = 1;

  /** A radio transmission on the helmet bus: squelch, chirps [[rate, at]...], squelch. pan: -1..1. */
  function radio(pattern, { gain = Q.radio.gain, pan = 0, hiss = Q.radio.hiss } = {}) {
    const end = pattern.reduce((m, [, t]) => Math.max(m, t), 0) + Q.radio.tail;
    const v = E.voice({ bus: 'ui', prio: 4, len: end + 0.2, pan });
    if (!v) return null;
    for (const [bus, least] of Object.entries(Q.radio.over)) E.dip(bus, least, end);
    E.sample(v, 'radioSquelch', v.t, { gain: gain * Q.radio.squelch });
    E.noise(v, v.t, end, { color: 'pink', type: 'bandpass', freq: 1800, q: 0.9, peak: gain * hiss, attack: 0.01 });
    for (const [rate, t] of pattern) E.sample(v, 'radioChirp', v.t + Q.radio.lead + t, { gain, rate, vary: 0 });
    E.sample(v, 'radioSquelch', v.t + Q.radio.lead + end, { gain: gain * Q.radio.squelch * 0.8, rate: 1.3 });
    return v;
  }

  /** Several samples [[name, gain, rate]...] at (x, y) as one voice. */
  function at(ev, range, prio, len, layers) {
    const v = E.voice({ x: ev.x, y: ev.y, range: S.ranges[range], prio, yields: true, len, er: 0.25 });
    if (v) for (const [name, gain, rate] of layers) E.sample(v, name, v.t, { gain, rate });
  }

  function step(a, st) {
    const ground = P.surfaces[space.surfaceAt(a.x, a.y)] || 'stepEarth';
    side = -side;
    const rate = st.rate * (1 + side * 0.04);
    const weight = st.weight ? [['mechStep', st.gain * st.weight, st.weightRate]] : [];
    at(a, st.range, 1, 0.5, [['servoStep', st.gain, rate], [ground, st.gain * st.ground, st.groundRate], ...weight]);
  }

  /** Footfalls of the nearest moving allies, at a cadence that follows their speed. */
  function update(world, dt) {
    guns.update();
    near.length = 0;
    const R2 = Q.hear * Q.hear;
    for (const a of world.allies) {
      if (a.dead) { phase.delete(a.id); continue; }
      const d2 = (a.x - E.L.x) ** 2 + (a.y - E.L.y) ** 2;
      if (d2 < R2) near.push([d2, a]);
    }
    near.sort((p, q) => p[0] - q[0]);
    for (let i = 0; i < near.length && i < Q.maxSteps; i++) {
      const a = near[i][1], st = Q.steps[a.type], speed = a.speed ?? Math.hypot(a.vx, a.vy);
      if (speed < st.minSpeed) { phase.set(a.id, 0.5); continue; }
      const next = (phase.get(a.id) ?? Math.random()) + clamp(speed / st.stride, ...st.cadence) * dt;
      if (next >= 1) step(a, st);
      phase.set(a.id, next % 1);
    }
    if (phase.size > Q.forgetAfter) for (const id of phase.keys()) if (!world.allies.some((a) => a.id === id)) phase.delete(id);
  }

  return {
    update, radio,
    clear() { phase.clear(); guns.clear(); },
    on: {
      allyShot(ev) { guns.fire(ev.second ? 'walker' : ev.allyType, ev.x, ev.y); },
      wingShot(ev) { guns.fire('wing', ev.x, ev.y); },
      sentryShot(ev) { if (SENTRY_GUNS[ev.kind]) guns.fire(SENTRY_GUNS[ev.kind], ev.x, ev.y); },
      telegraph(ev) { // an attack about to land near the player has to come through the gunfire
        if (Math.hypot(ev.x - E.L.x, ev.y - E.L.y) < Q.hush.reach) E.dip('guns', Q.hush.level, Q.hush.hold);
      },
      allyReload(ev) { at(ev, 'tiny', 1, 1.2, Q.reloads[ev.allyType]); },
      allyHit(ev) { at(ev, 'small', 2, 0.5, Q.hit); },
      allyDown(ev) { at(ev, 'medium', 3, 1.7, [['machineDown', Q.down.gain, Q.down.rate[ev.allyType]]]); },
      allyCallout(ev) {
        const c = Q.callouts[ev.kind] || Q.callouts.contact;
        radio(c.chirps, { gain: Q.radio.gain * (c.gain ?? 1), pan: E.side(ev.x, ev.y) * Q.radio.lean }); // leans toward the speaker
      },
    },
  };
}
