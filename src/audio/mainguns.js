// The mech's slower main guns, each known by its shape alone: the incendiary's hollow fwoomp and hiss, the scatter gun's wide boom and
// pump, the piercing round's slam and falling discharge, the autocannon's thunk-boom and falling case. Every shot is a score of samples
// (SOUND.weapons.guns) dropped into one lasting voice, and so is the reload of those with a magazine. The gatling, too fast for that, is cannon.js.
import { addBurst, addGrains, addThump, addModes, pinkGen, brownGen, Biquad, ad, press } from './dsp.js';
import { WEAPONS } from '../config/index.js';
import { TAU } from '../core/math.js';
import { LOW, mono } from './synth.js';

/** Generated samples for this module. */
export const MAIN_GUN_SAMPLES = {
  // a gulp of burning fuel pushed out of a wide tube: no crack at all, a breath that swells and closes
  flameFwoomp: mono(0.5, 5, (d, sr, rnd) => {
    const pink = pinkGen(rnd), tube = rnd.range(230, 290);
    addThump(d, sr, 0, { f: rnd.range(150, 175), f2: 62, glide: 0.035, attack: 0.007, decay: 0.05, gain: 0.55 });
    addBurst(d, sr, 0, { type: 'bp', f: tube * 1.7, f2: tube * 0.7, q: 2.2, attack: 0.014, decay: 0.045, gain: 5, gen: pink });
    addBurst(d, sr, 0.004, { type: 'lp', f: 1100, f2: 260, q: 0.7, attack: 0.018, decay: 0.05, gain: 1.6, gen: pink });
    addModes(d, sr, 0.004, [[tube, 0.04, 0.3], [tube * 2.03, 0.022, 0.12]]);
    press(d, 2.2);
  }, LOW),
  // the jet of it on its way: spray, thinning out
  flameHiss: mono(0.6, 4, (d, sr, rnd) => {
    addBurst(d, sr, 0, { type: 'bp', f: rnd.range(4200, 5200), f2: 2300, q: 0.6, attack: 0.05, decay: 0.12, gain: 0.8, gen: rnd });
    addGrains(d, sr, rnd, 14, 0.04, 0.45, 1.3, (u) => ({ type: 'hp', f: 3000, attack: 0.0003, decay: 0.003, gain: (1 - u) * 0.5 }));
  }),
  // a volley's worth at once: a torn slap left and right of the head and a chest-deep boom rolling out of it
  scatterBoom: { seconds: 1.3, variants: 4, channels: 2, make(chs, sr, rnd) {
    const low = rnd.range(44, 50);
    chs.forEach((d) => {
      const brown = brownGen(rnd), lp = new Biquad(sr).set('lp', 260, 0.7);
      addGrains(d, sr, rnd, 7, 0, 0.014, 1, () => ({ type: 'bp', f: rnd.range(900, 2400), q: 0.7, attack: 0.0003, decay: 0.012, gain: 1.2, drive: 2.5 }));
      addBurst(d, sr, 0, { type: 'bp', f: 1300, f2: 420, q: 0.6, attack: 0.001, decay: 0.07, gain: 3.2, gen: rnd, drive: 2.5 });
      addBurst(d, sr, 0, { type: 'bp', f: 420, f2: 210, q: 0.6, attack: 0.002, decay: 0.13, gain: 2.6, gen: rnd, drive: 2 });
      addThump(d, sr, 0, { f: low * 3, f2: low, glide: 0.03, attack: 0.001, decay: 0.13, gain: 0.75, drive: 1.6 });
      for (let i = 0; i < d.length; i++) d[i] += lp.run(brown()) * ad(i / sr, 0.02, 0.22) * 0.6;
      press(d, 3.2);
    });
  } },
  // the pump: back, and home with more weight
  pumpClack: mono(0.45, 4, (d, sr, rnd) => {
    const k = rnd.range(0.94, 1.06), slide = new Biquad(sr).set('bp', 2100, 1.2), home = rnd.range(0.12, 0.14);
    for (let i = 0; i < home * sr; i++) d[i] += slide.run(rnd()) * Math.sin(Math.PI * i / (home * sr)) * 0.12;
    for (const [t, g, f] of [[0, 0.7, 1.18], [home, 1, 1]]) {
      addBurst(d, sr, t, { type: 'bp', f: 1700 * f, q: 0.8, attack: 0.0003, decay: 0.007, gain: g, gen: rnd, drive: 2 });
      addModes(d, sr, t, [[410 * k * f, 0.024, 0.5 * g], [980 * k * f, 0.018, 0.4 * g], [2240 * k * f, 0.01, 0.25 * g]]);
      addThump(d, sr, t, { f: 230 * f, f2: 130, glide: 0.01, decay: 0.022, gain: 0.6 * g });
    }
  }),
  // a bolt slung out of its rails: a short edge, then all weight, a slam with torn air on it that sinks into the chest
  pierceCrack: mono(0.6, 5, (d, sr, rnd) => {
    const low = rnd.range(46, 52), k = rnd.range(0.96, 1.04);
    addBurst(d, sr, 0, { type: 'bp', f: 2100 * k, q: 0.7, attack: 0.0002, decay: 0.006, gain: 1.3, gen: rnd, drive: 3 });
    addBurst(d, sr, 0.0005, { type: 'bp', f: 880 * k, f2: 330, q: 0.7, attack: 0.0006, decay: 0.045, gain: 3.4, gen: rnd, drive: 3 });
    addBurst(d, sr, 0.001, { type: 'lp', f: 520, f2: 170, q: 0.7, attack: 0.002, decay: 0.09, gain: 1.8, gen: rnd, drive: 2 });
    addThump(d, sr, 0, { f: low * 4, f2: low, glide: 0.022, attack: 0.0008, decay: 0.09, gain: 1, drive: 2 });
    addModes(d, sr, 0.002, [[218 * k, 0.06, 0.4], [467 * k, 0.045, 0.3], [913 * k, 0.025, 0.16]]);
    press(d, 2.6);
  }, LOW),
  // the rails letting go of their charge: a growling note that drops through the floor, over a barrel that rings low
  pierceRing: mono(0.6, 4, (d, sr, rnd) => {
    const f0 = rnd.range(860, 980), air = new Biquad(sr);
    let ph = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / sr, f = f0 * (0.14 + 0.86 * Math.exp(-t * 11));
      if ((i & 31) === 0) air.set('bp', f * 1.6, 2.5);
      ph += TAU * f / sr;
      d[i] = (Math.sin(ph + 1.8 * Math.sin(ph * 0.5)) * 0.5 + air.run(rnd()) * 0.8) * (0.75 + 0.25 * Math.sin(TAU * 62 * t)) * ad(t, 0.004, 0.13);
    }
    const k = rnd.range(0.985, 1.015);
    addModes(d, sr, 0.001, [[311 * k, 0.15, 0.3], [522 * k, 0.11, 0.2], [986 * k, 0.05, 0.07]]);
  }),
  // a shell as thick as a post leaving a short heavy barrel: the breech's thunk first, the boom right behind it
  autoThunk: mono(1, 4, (d, sr, rnd) => {
    const brown = brownGen(rnd), lp = new Biquad(sr).set('lp', 190, 0.7), k = rnd.range(0.95, 1.05), low = rnd.range(38, 43), boom = 0.028;
    addModes(d, sr, 0, [[176 * k, 0.045, 0.7], [338 * k, 0.03, 0.5], [815 * k, 0.012, 0.3]]);
    addBurst(d, sr, 0, { type: 'bp', f: 700, q: 0.9, attack: 0.0006, decay: 0.014, gain: 2.4, gen: rnd, drive: 2 });
    addBurst(d, sr, boom, { type: 'bp', f: 560, f2: 230, q: 0.6, attack: 0.002, decay: 0.08, gain: 3.8, gen: rnd, drive: 2.4 });
    addThump(d, sr, boom, { f: low * 3.2, f2: low, glide: 0.035, attack: 0.002, decay: 0.11, gain: 0.85, drive: 1.8 });
    for (let i = Math.floor(boom * sr); i < d.length; i++) d[i] += lp.run(brown()) * ad(i / sr - boom, 0.01, 0.16) * 0.45;
    press(d, 2);
  }, LOW),
  // a hot breech thrown open: the latch, the block running back onto its stop, gas let go
  breechOpen: mono(0.5, 3, (d, sr, rnd) => {
    const k = rnd.range(0.95, 1.05), stop = rnd.range(0.055, 0.065);
    addBurst(d, sr, 0, { type: 'bp', f: 2300 * k, q: 1, attack: 0.0003, decay: 0.005, gain: 0.8, gen: rnd, drive: 2 });
    addModes(d, sr, 0, [[720 * k, 0.014, 0.3], [1580 * k, 0.009, 0.2]]);
    addModes(d, sr, stop, [[232 * k, 0.04, 0.6], [505 * k, 0.03, 0.45], [1210 * k, 0.016, 0.25]]);
    addThump(d, sr, stop, { f: 190, f2: 92, glide: 0.012, decay: 0.03, gain: 0.7 });
    addBurst(d, sr, stop, { type: 'hp', f: 3400, attack: 0.02, decay: 0.09, gain: 0.26, gen: rnd });
  }),
  // the block slamming home on the next round: one heavy knock that says ready
  breechHome: mono(0.5, 3, (d, sr, rnd) => {
    const k = rnd.range(0.96, 1.04);
    addBurst(d, sr, 0, { type: 'bp', f: 1500 * k, q: 0.8, attack: 0.0003, decay: 0.009, gain: 1.3, gen: rnd, drive: 2.5 });
    addModes(d, sr, 0, [[174 * k, 0.06, 0.7], [388 * k, 0.04, 0.5], [905 * k, 0.022, 0.32], [2080 * k, 0.012, 0.16]]);
    addThump(d, sr, 0, { f: 170, f2: 64, glide: 0.016, decay: 0.05, gain: 0.95, drive: 1.5 });
    press(d, 1.6);
  }),
  // the rails filling up: a hum climbing to a point
  railCharge: mono(0.75, 2, (d, sr, rnd) => {
    const air = new Biquad(sr), top = rnd.range(1180, 1240), long = 0.62;
    let ph = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / sr, u = Math.min(1, t / long), f = 260 * (top / 260) ** u;
      if ((i & 31) === 0) air.set('bp', f * 3, 5);
      ph += TAU * f / sr;
      const swell = u < 1 ? u * u : Math.exp(-(t - long) * 60);
      d[i] = (Math.sin(ph) * 0.35 + Math.sin(ph * 1.503) * 0.2 + air.run(rnd()) * 0.7) * swell;
    }
  }),
};

/**
 * @param {{E: object, S: object}} ctx engine and SOUND
 */
export function createMainGuns({ E, S }) {
  const W = S.weapons, { hot: HOT, rest, fade } = W.cannon;
  let row = null, gun = null, lastAt = -10, hot = false; // row: of the gun in hand; gun: its voice
  let loading = null, heard = null; // seconds its reload takes, share of the current one that has sounded (null: none)

  const cutoff = () => (hot ? HOT.cut : row.cut);

  /** The gun's voice, opened when it starts to fire; null when the pool is full. */
  function ready(next) {
    if (next !== row) clear();
    row = next;
    if (E.alive(gun)) return gun;
    gun = E.stream({ prio: W.prio, bus: 'cannon', er: row.er, wet: row.wet });
    if (gun) gun.v.lp.frequency.value = cutoff();
    return gun;
  }

  function clear() {
    E.stopLoop(gun, fade);
    gun = null;
  }

  /** The reload sounds as it goes on, so that it stops with the mech and waits while the game is held. */
  function load(p) {
    const on = p.reload > 0;
    if (p.mode !== 'mech' || !row?.reload || !E.alive(gun)) heard = null;
    else if (on || heard !== null) {
      const share = on ? 1 - p.reload / loading : 1, from = heard ?? -1, t = E.ac.currentTime + S.voices.leadIn;
      for (const [name, at, gain, rate] of row.reload) if (at > from && at <= share) E.sample(gun.v, name, t, { gain, rate });
      heard = on ? share : null;
      lastAt = E.ac.currentTime; // a held game doesn't close the voice
    }
  }

  return {
    /** One shot of gun `id` (a key of SOUND.weapons.guns) from the right (side 1) or left (-1) barrel. */
    shot(id, side = 1) {
      lastAt = E.ac.currentTime;
      loading = WEAPONS[id].reload;
      if (!ready(W.guns[id])) return;
      const t = lastAt + S.voices.leadIn, pan = side * W.cannon.pan;
      for (const [name, after, gain, rate] of row.score) E.sample(gun.v, name, t + after, { gain, rate, pan });
      if (hot) E.sample(gun.v, 'cannonHot', t, { gain: row.spark, rate: HOT.rate, pan });
    },
    /** Every frame; p: the player. */
    update(p) {
      const charged = p.overcharge > 0;
      if (charged !== hot) {
        hot = charged;
        if (E.alive(gun)) gun.v.lp.frequency.setTargetAtTime(cutoff(), E.ac.currentTime, 0.05);
      }
      load(p);
      if (gun && E.ac.currentTime - lastAt > rest) clear();
    },
    clear,
  };
}
