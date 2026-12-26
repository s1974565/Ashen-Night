// The mech's slower main guns, each known by its shape alone: the incendiary's hollow fwoomp and hiss, the scatter gun's wide boom and
// pump, the piercing round's crack and whistle, the autocannon's thunk-boom and falling case. Every shot is a score of samples
// (SOUND.weapons.guns) dropped into one lasting voice. The gatling, too fast for that, is cannon.js.
import { addBurst, addGrains, addThump, addModes, pinkGen, brownGen, Biquad, ad, press } from './dsp.js';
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
  // sixteen barrels' worth at once: a torn slap left and right of the head and a chest-deep boom rolling out of it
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
  // a round faster than its own noise: nothing but edge, then a short hard knock of the breech
  pierceCrack: mono(0.35, 5, (d, sr, rnd) => {
    addBurst(d, sr, 0, { type: 'hp', f: rnd.range(2200, 2800), attack: 0.0001, decay: 0.006, gain: 1.1, gen: rnd, drive: 4 });
    addBurst(d, sr, 0.0006, { type: 'bp', f: rnd.range(1500, 1900), q: 0.9, attack: 0.0003, decay: 0.026, gain: 2.6, gen: rnd, drive: 3 });
    addBurst(d, sr, 0, { type: 'bp', f: 800, f2: 380, q: 0.7, attack: 0.0006, decay: 0.03, gain: 2.4, gen: rnd, drive: 2 });
    addThump(d, sr, 0, { f: 280, f2: 88, glide: 0.012, attack: 0.0006, decay: 0.035, gain: 0.6, drive: 1.6 });
    press(d, 2);
  }),
  // the air it leaves behind: a thin whistle falling away over a ringing barrel
  pierceRing: mono(0.6, 4, (d, sr, rnd) => {
    const f0 = rnd.range(3500, 3900), air = new Biquad(sr);
    let ph = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / sr, f = f0 * (0.42 + 0.58 * Math.exp(-t * 5.5));
      if ((i & 31) === 0) air.set('bp', f, 9);
      ph += TAU * f / sr;
      d[i] = (Math.sin(ph) * 0.4 + air.run(rnd()) * 1.6) * ad(t, 0.018, 0.11);
    }
    const k = rnd.range(0.985, 1.015);
    addModes(d, sr, 0.001, [[1244 * k, 0.14, 0.3], [1871 * k, 0.1, 0.2], [2989 * k, 0.06, 0.1]]);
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
};

/**
 * @param {{E: object, S: object}} ctx engine and SOUND
 */
export function createMainGuns({ E, S }) {
  const W = S.weapons, { hot: HOT, rest, fade } = W.cannon;
  let row = null, gun = null, lastAt = -10, hot = false; // row: of the gun in hand; gun: its voice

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

  return {
    /** One shot of gun `id` (a key of SOUND.weapons.guns) from the right (side 1) or left (-1) barrel. */
    shot(id, side = 1) {
      lastAt = E.ac.currentTime;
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
      if (gun && E.ac.currentTime - lastAt > rest) clear();
    },
    clear,
  };
}
