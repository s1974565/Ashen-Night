// The recipes of the fleet of the last night: horns, engines, guns and the air that a rail gun tears open. Nothing in here rings or crackles: what is
// to be felt as big lies between 60 and 600 Hz, low enough to weigh and high enough to be heard on any speaker.
import { addBurst, addThump, pinkGen, brownGen, onePole, Biquad, wander, ad, press, sat } from '../dsp.js';
import { TAU, smoothstep } from '../../core/math.js';
import { LOW, mono } from '../synth.js';

/** Reeds of a horn: [× its pitch, level]. */
const REEDS = [[0.5, 0.22], [1, 1], [1.0037, 0.85], [0.9968, 0.85], [2.003, 0.55], [2.997, 0.25]];
const HORN = 73.42; // Hz, the D of the score

/** Generated samples for this module. */
export const FLEET_SAMPLES = {
  // a ship's horn: great reeds that take their time to speak, sag into their note and let go of it slowly, with the breath that drives them
  shipHorn: mono(7, 1, (d, sr, rnd) => {
    const lp = new Biquad(sr), breath = new Biquad(sr).set('bp', 330, 0.7), pink = pinkGen(rnd), deep = onePole(sr, 95), phases = REEDS.map(() => rnd.next01()), sway = wander(rnd, sr, 3);
    for (let i = 0; i < d.length; i++) {
      const t = i / sr, open = smoothstep(0, 1.1, t) * (t < 4 ? 1 : Math.exp(-(t - 4) / 0.75)), f = HORN * (1 - 0.045 * Math.exp(-t / 0.3) - 0.02 * smoothstep(4, 6.5, t));
      if ((i & 31) === 0) lp.set('lp', 120 + 1400 * open ** 1.4, 0.9);
      let x = 0;
      REEDS.forEach(([k, level], n) => { phases[n] = (phases[n] + (f * k) / sr) % 1; x += (phases[n] * 2 - 1) * level; });
      x = lp.run(x * 0.36);
      d[i] = sat((x - deep(x) * 0.65 + breath.run(pink()) * 0.8) * open * (0.86 + 0.28 * sway()), 1.7);
    }
  }, LOW),
  // the drive of a ship: a slow, heavy throb with the ground of its hull under it
  shipDrive: { ...LOW, seconds: 6.5, loop: 0.6, peak: 0.85, make([d], sr, rnd) {
    const pink = pinkGen(rnd), brown = brownGen(rnd), hull = new Biquad(sr).set('bp', 190, 0.6), hum = new Biquad(sr).set('lp', 420, 0.7), low = new Biquad(sr).set('bp', 82, 0.9);
    const drift = wander(rnd, sr, 1.5), phases = [0, 0.4, 0.7];
    for (let i = 0; i < d.length; i++) {
      const t = i / sr, throb = 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(TAU * 2.2 * t)) ** 1.6;
      let saw = 0;
      for (const [n, f] of [55, 55.4, 82.1].entries()) { phases[n] = (phases[n] + f / sr) % 1; saw += phases[n] * 2 - 1; }
      d[i] = sat((hull.run(pink()) * 3.4 + hum.run(saw) * 0.2 + low.run(brown()) * 1) * throb * (0.75 + 0.5 * drift()), 1.6);
    }
  } },
  // the drive of a plane of the ark: a hoarse, fluttering roar, no whistle in it
  gunshipDrive: { ...LOW, seconds: 4, loop: 0.4, peak: 0.85, make([d], sr, rnd) {
    const pink = pinkGen(rnd), chest = new Biquad(sr).set('bp', 270, 0.6), jet = new Biquad(sr).set('bp', 720, 0.7), buzz = new Biquad(sr).set('lp', 520, 0.7), gust = wander(rnd, sr, 5);
    let ph = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / sr, flutter = 0.66 + 0.34 * Math.sin(TAU * 23 * t), p = pink();
      ph = (ph + 69 / sr) % 1;
      d[i] = sat((chest.run(p) * 2.6 + jet.run(p) * 1.1 * (0.6 + 0.7 * gust()) + buzz.run(ph * 2 - 1) * 0.35) * flutter, 1.5);
    }
  } },
  // the guns of a ship, turret after turret, from far away: blows without an edge that run into one another and roll off
  shipGuns: mono(3, 3, (d, sr, rnd) => {
    let t = 0;
    for (let n = 0; n < 6; n++) {
      const g = rnd.range(0.65, 1) * (n ? 0.8 : 1), low = rnd.range(56, 66);
      addThump(d, sr, t, { f: low * 3.4, f2: low, glide: 0.04, attack: 0.006, decay: 0.15, gain: 1.1 * g, drive: 2.2 });
      addBurst(d, sr, t, { type: 'bp', f: rnd.range(230, 330), f2: 130, q: 0.5, attack: 0.007, decay: 0.12, gain: 4.5 * g, gen: pinkGen(rnd), drive: 2 });
      t += rnd.range(0.07, 0.19);
    }
    const brown = brownGen(rnd), roll = new Biquad(sr).set('bp', 150, 0.5), swell = wander(rnd, sr, 5), dark = new Biquad(sr).set('lp', 900, 0.6);
    for (let i = 0; i < d.length; i++) d[i] = dark.run(d[i]) + roll.run(brown()) * 3 * ad(i / sr, 0.25, 0.7) * (0.4 + swell());
    press(d, 1.8);
  }, LOW),
  // a rail gun: one hard blow of the air, then the wound in the sky closing behind the shot, wide and sinking
  skyRent: mono(2.8, 2, (d, sr, rnd) => {
    const pink = pinkGen(rnd), brown = brownGen(rnd), air = new Biquad(sr), low = new Biquad(sr).set('bp', 130, 0.6), rough = wander(rnd, sr, 26), slow = onePole(sr, 40);
    addBurst(d, sr, 0, { type: 'bp', f: 820, f2: 300, q: 0.5, attack: 0.0008, decay: 0.04, gain: 3.2, gen: rnd, drive: 2.6 });
    addThump(d, sr, 0, { f: 260, f2: 62, glide: 0.035, attack: 0.002, decay: 0.2, gain: 1.5, drive: 2.6 });
    for (let i = 0; i < d.length; i++) {
      const t = i / sr;
      if ((i & 31) === 0) air.set('bp', 170 + 900 * Math.exp(-t / 0.42), 0.75);
      d[i] += air.run(pink()) * 5 * ad(t, 0.05, 0.6) * (0.45 + 0.9 * slow(rough())) + low.run(brown()) * 2.4 * ad(t, 0.12, 0.75);
    }
    press(d, 2);
  }, LOW),
  // one round of the ark, far and vast: no crack, a front that opens within some hundredths of a second. Loud is what is dense, not what has a high peak: the blow is driven into
  // saturation, which also gives its depths the overtones that small speakers can play, and only then shaped: a wall that stands for a good second, then falls away slowly;
  // the hills send it back, darker each time, from either side
  arkBlast: { ...LOW, seconds: 9.5, channels: 2, variants: 2, peak: 0.95, make(chs, sr, rnd) {
    const n = chs[0].length, core = new Float32Array(n), wall = 1.1, long = 2.3;
    const pink = pinkGen(rnd), low = new Biquad(sr).set('bp', 78, 0.7), mid = new Biquad(sr).set('bp', 215, 0.6), high = new Biquad(sr), rough = wander(rnd, sr, 11);
    let ph = 0;
    for (let i = 0; i < n; i++) {
      const t = i / sr, p = pink();
      if ((i & 31) === 0) high.set('bp', 300 + 350 * Math.exp(-t / 0.2), 0.5);
      ph += (TAU * (44 + 70 * Math.exp(-t / 0.09) + 24 * Math.exp(-t / 0.6))) / sr;
      const x = Math.sin(ph) * 1.6 * Math.exp(-t / 1.6) + low.run(p) * 7 + mid.run(p) * 5.5 * (0.6 + 0.8 * rough()) + high.run(p) * 1.6 * Math.exp(-t / 0.5);
      core[i] = Math.tanh(x * 1.7) * smoothstep(0, 0.035, t) * (t < wall ? 1 : 0.42 * Math.exp(-(t - wall) / long) + 0.58 * Math.exp(-(t - wall) / 0.55));
    }
    chs.forEach((d, side) => {
      const own = pinkGen(rnd), tail = new Biquad(sr).set('bp', 120, 0.5), floor = new Biquad(sr).set('hp', 34, 0.7), swell = wander(rnd, sr, 2.5);
      const back = [[1.5, 0.5, 700], [2.45, 0.34, 480], [3.7, 0.24, 340], [5.2, 0.14, 260]].map(([after, level, cut], k) => ({ at: Math.floor((after + 0.09 * side) * sr), level: level * (k % 2 === side ? 1 : 0.45), dark: new Biquad(sr).set('lp', cut, 0.6) }));
      for (let i = 0; i < n; i++) {
        const t = i / sr;
        let y = core[i];
        for (const e of back) if (i >= e.at) y += e.dark.run(core[i - e.at]) * e.level;
        d[i] = floor.run(y + tail.run(own()) * 2 * ad(t, 0.8, 2.6) * (0.3 + swell()));
      }
      for (let i = 0; i < n; i++) d[i] = sat(d[i], 1.4) * Math.min(1, (n - i) / sr);
    });
  } },
  // the roll of the ground under a great bombardment
  groundRoll: { ...LOW, seconds: 6.5, channels: 2, loop: 0.6, peak: 0.85, make(chs, sr, rnd) {
    for (const d of chs) {
      const pink = pinkGen(rnd), brown = brownGen(rnd), low = new Biquad(sr).set('bp', 85, 0.7), mid = new Biquad(sr).set('bp', 230, 0.6), swell = wander(rnd, sr, 3), beat = wander(rnd, sr, 9);
      for (let i = 0; i < d.length; i++) d[i] = sat((low.run(brown()) * 1.8 + mid.run(pink()) * 4) * (0.3 + 0.7 * swell()) * (0.4 + 0.9 * beat()), 1.8);
    }
  } },
};
