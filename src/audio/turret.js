// Gatling turrets: the brrrt you know without looking. Each spinning turret is one positioned voice of three loops: the electric
// whine of the barrels, the tearing burst close by and the same burst from afar, dull and smeared by its echoes. The burst is far
// more regular than the player's cannon, so it has a pitch of its own, and pitch and whine follow the spin of the barrels.
import { addBurst, addThump, addModes, Biquad, onePole, wander, sat } from './dsp.js';
import { clamp, lerp, smoothstep, TAU } from '../core/math.js';
import { SOUND } from '../config/audio.js';
import { LOW } from './synth.js';

const RATE = SOUND.turret.rate, FADE = 0.06; // rounds/s, s of loop cross-fade

/** `count` rounds as evenly as barrels bring them, plus the loop's cross-fade. */
const burst = (count, opts, round, finish) => ({
  ...opts, seconds: count / RATE + FADE, loop: FADE, peak: 0.88,
  make([d], sr, rnd) {
    for (let k = -1; k < count + 3; k++) round(d, sr, rnd, (k + rnd.range(0, 0.13)) / RATE + 0.004, rnd.range(0.72, 1));
    finish(d, sr, rnd);
  },
});

/** Generated samples for this module. */
export const TURRET_SAMPLES = {
  gatlingNear: burst(101, {}, (d, sr, rnd, t, g) => {
    addBurst(d, sr, t, { type: 'hp', f: rnd.range(2100, 2900), attack: 0.0002, decay: 0.0022, gain: 0.42 * g, gen: rnd, drive: 2 });
    addBurst(d, sr, t, { type: 'bp', f: rnd.range(680, 1050), q: 0.9, attack: 0.0004, decay: 0.0065, gain: 1.7 * g, gen: rnd, drive: 2.2 });
    addBurst(d, sr, t, { type: 'lp', f: 900, f2: 300, q: 0.8, attack: 0.0008, decay: 0.01, gain: 5 * g, gen: rnd, drive: 2 });
    addThump(d, sr, t, { f: rnd.range(210, 260), f2: rnd.range(92, 124), glide: 0.006, attack: 0.0008, decay: 0.01, gain: 0.45 * g, drive: 1.6 });
    addModes(d, sr, t + 0.003, [[430, 0.02, 0.07 * g], [1240, 0.012, 0.05 * g]]); // housing
  }, (d, sr, rnd) => {
    const breath = wander(rnd, sr, 6);
    for (let i = 0; i < d.length; i++) d[i] = sat(d[i] * (0.85 + 0.3 * breath()), 1.5);
  }),
  gatlingFar: burst(131, LOW, (d, sr, rnd, t, g) => {
    addBurst(d, sr, t, { type: 'bp', f: rnd.range(330, 480), q: 0.8, attack: 0.001, decay: 0.009, gain: 6 * g, gen: rnd, drive: 1.6 });
    addThump(d, sr, t, { f: 190, f2: rnd.range(95, 125), glide: 0.007, attack: 0.0015, decay: 0.011, gain: 0.45 * g });
  }, (d, sr, rnd) => {
    const dry = d.slice(), n = d.length, dark = onePole(sr, 1100), sway = wander(rnd, sr, 3);
    for (let i = 0; i < n; i++) { // echoes off the ground and the houses, wrapped around the loop
      const echo = (s) => dry[(i + n - Math.floor(s * sr)) % n];
      const wet = echo(0.031) * 0.5 + echo(0.083) * 0.4 + echo(0.149) * 0.3;
      d[i] = dark(dry[i] + wet) * (0.8 + 0.4 * sway());
    }
  }),
  gatlingWhine: { seconds: 2.1, loop: 0.1, peak: 0.8, make([d], sr, rnd) {
    const gear = new Biquad(sr).set('bp', 2300, 1.6), wob = wander(rnd, sr, 5);
    let ph = 0;
    for (let i = 0; i < d.length; i++) {
      ph += TAU * 410 * (1 + 0.006 * (wob() - 0.5)) / sr;
      d[i] = Math.sin(ph) * 0.45 + Math.sin(ph * 2) * 0.26 + Math.sin(ph * 3.01) * 0.12 + gear.run(rnd()) * 0.5 * (0.7 + 0.3 * Math.cos(ph / 24));
    }
  } },
};

/**
 * @param {{E: object, S: object}} ctx engine and SOUND
 */
export function createTurrets({ E, S }) {
  const T = S.turret;
  const known = new Map(); // sentry -> {h: its voice, shotAt, firing, d: distance}
  const shotAt = new Map(); // id -> when its last round was heard
  const near = []; // reused per frame: turrets that spin, as [sentry, state]

  /** Level, pitch and colour of one turret's voice. share: how much of itself it keeps beside the others. */
  function drive(s, m, now, share) {
    const { spin } = s, pace = clamp(s.def.rate / T.rate, ...T.pace);
    const fires = now - (shotAt.get(s.id) ?? -1) < T.hold, far = smoothstep(T.far.from, T.far.full, m.d);
    if (!E.alive(m.h)) {
      const place = { x: s.x, y: s.y, range: S.ranges[T.range], prio: T.prio, bus: 'guns', er: T.er, wet: T.wet };
      m.h = E.layers(['gatlingNear', 'gatlingFar', 'gatlingWhine'], place);
    }
    if (!m.h) return;
    const [close, away, whine] = m.h.layers, level = fires ? share : 0, tc = fires ? T.attack : T.release;
    close.g.gain.setTargetAtTime(T.gain * level * Math.sqrt(1 - far), now, tc);
    away.g.gain.setTargetAtTime(T.gain * T.far.gain * level * Math.sqrt(far), now, tc);
    whine.g.gain.setTargetAtTime(T.whine * share * spin * spin, now, 0.05);
    for (const l of [close, away]) l.src.playbackRate.setTargetAtTime(pace * lerp(T.slow, 1, spin), now, 0.04);
    whine.src.playbackRate.setTargetAtTime(lerp(T.whineLow, 1, spin), now, 0.05);
    if (m.firing && !fires) E.sample(m.h.v, 'gunTail', now, { gain: T.tail * share, rate: T.tailRate });
    m.firing = fires;
  }

  function update(world) {
    const now = E.ac.currentTime;
    near.length = 0;
    for (const s of world.sentries) {
      if (s.kind !== 'gun') continue;
      let m = known.get(s);
      if (!m) known.set(s, m = { h: null, firing: false, d: 0 });
      m.d = Math.hypot(s.x - E.L.x, s.y - E.L.y);
      if (s.spin > T.still && m.d < S.ranges[T.range]) near.push([s, m]);
      else if (m.h) { E.stopLoop(m.h, T.fade); m.h = null; m.firing = false; }
    }
    near.sort((a, b) => a[1].d - b[1].d);
    const share = Math.min(near.length, T.max) ** -T.ease;
    near.forEach(([s, m], i) => {
      if (i < T.max) drive(s, m, now, share);
      else if (m.h) { E.stopLoop(m.h, T.fade); m.h = null; }
    });
    for (const [s, m] of known) if (!world.sentries.includes(s)) { E.stopLoop(m.h, T.fade); known.delete(s); shotAt.delete(s.id); }
  }

  return {
    update,
    clear() { for (const m of known.values()) E.stopLoop(m.h, T.fade); known.clear(); shotAt.clear(); },
    on: { sentryShot(ev) { if (ev.kind === 'gun') shotAt.set(ev.id, E.ac.currentTime); } },
  };
}
