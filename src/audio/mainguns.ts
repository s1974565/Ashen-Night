// The mech's slower main guns, each known by its shape alone: the scatter gun's wide boom and
// pump, the piercing round's sharp crack and the air falling shut behind it, the autocannon's four heavy blows in a row. Every shot is a score of samples
// (SOUND.weapons.guns) dropped into one lasting voice, and so is the reload of those with a magazine. The gatling, too fast for that, is cannon.ts.
import type { Score, Stream, SoundContext } from './types.ts';
import type { Player } from '../sim/types.ts';
import type { Recipes } from './synth.ts';
import { addBurst, addGrains, addThump, addModes, brownGen, pinkGen, Biquad, ad, press, wander } from './dsp.ts';
import { WEAPONS } from '../config/index.ts';
import { TAU } from '../core/math.ts';
import { LOW, mono } from './synth.ts';

/** Generated samples for this module. */
export const MAIN_GUN_SAMPLES: Recipes = {
  // a volley's worth at once: a torn slap left and right of the head and a chest-deep boom rolling out of it
  scatterBoom: { seconds: 1.3, variants: 4, channels: 2, make(channels, sampleRate, random) {
    const low = random.range(44, 50);
    channels.forEach((samples) => {
      const brown = brownGen(random), lp = new Biquad(sampleRate).set('lp', 260, 0.7);
      addGrains(samples, sampleRate, random, 7, 0, 0.014, 1, () => ({ type: 'bp', f: random.range(900, 2400), q: 0.7, attack: 0.0003, decay: 0.012, gain: 1.2, drive: 2.5 }));
      addBurst(samples, sampleRate, 0, { type: 'bp', f: 1300, f2: 420, q: 0.6, attack: 0.001, decay: 0.07, gain: 3.2, gen: random, drive: 2.5 });
      addBurst(samples, sampleRate, 0, { type: 'bp', f: 420, f2: 210, q: 0.6, attack: 0.002, decay: 0.13, gain: 2.6, gen: random, drive: 2 });
      addThump(samples, sampleRate, 0, { f: low * 3, f2: low, glide: 0.03, attack: 0.001, decay: 0.13, gain: 0.75, drive: 1.6 });
      for (let stepIndex = 0; stepIndex < samples.length; stepIndex++) samples[stepIndex] += lp.run(brown()) * ad(stepIndex / sampleRate, 0.02, 0.22) * 0.6;
      press(samples, 3.2);
    });
  } },
  // the pump: back, and home with more weight
  pumpClack: mono(0.45, 4, (samples, sampleRate, random) => {
    const factor = random.range(0.94, 1.06), slide = new Biquad(sampleRate).set('bp', 2100, 1.2), home = random.range(0.12, 0.14);
    for (let stepIndex = 0; stepIndex < home * sampleRate; stepIndex++) samples[stepIndex] += slide.run(random()) * Math.sin(Math.PI * stepIndex / (home * sampleRate)) * 0.12;
    for (const [time, levelGain, frequency] of [[0, 0.7, 1.18], [home, 1, 1]]) {
      addBurst(samples, sampleRate, time, { type: 'bp', f: 1700 * frequency, q: 0.8, attack: 0.0003, decay: 0.007, gain: levelGain, gen: random, drive: 2 });
      addModes(
        samples, sampleRate, time,
        [[410 * factor * frequency, 0.024, 0.5 * levelGain], [980 * factor * frequency, 0.018, 0.4 * levelGain], [2240 * factor * frequency, 0.01, 0.25 * levelGain]]
      );
      addThump(samples, sampleRate, time, { f: 230 * frequency, f2: 130, glide: 0.01, decay: 0.022, gain: 0.6 * levelGain });
    }
  }),
  // the edge of a bolt slung out of its rails, twice within a hundredth of a second, and the air it has cut open closing behind it, lower and lower
  pierceCut: mono(1, 5, (samples, sampleRate, random) => {
    const factor = random.range(0.96, 1.04), air = new Biquad(sampleRate), wide = new Biquad(sampleRate), pink = pinkGen(random), flutter = wander(random, sampleRate, 30);
    for (const [time, levelGain] of [[0, 1], [0.009, 0.7]]) {
      addBurst(samples, sampleRate, time, { type: 'bp', f: 2400 * factor, q: 0.6, attack: 0.0002, decay: 0.006, gain: 2.8 * levelGain, gen: random, drive: 3 });
      addBurst(samples, sampleRate, time, { type: 'bp', f: 1050 * factor, f2: 380, q: 0.6, attack: 0.0006, decay: 0.028, gain: 2.6 * levelGain, gen: random, drive: 2.4 });
    }
    addThump(samples, sampleRate, 0, { f: 230, f2: 74, glide: 0.014, attack: 0.0008, decay: 0.06, gain: 1, drive: 1.8 });
    for (let stepIndex = 0; stepIndex < samples.length; stepIndex++) {
      const time = stepIndex / sampleRate;
      if ((stepIndex & 31) === 0) { air.set('bp', 750 + 2600 * Math.exp(-time / 0.17), 1.5); wide.set('bp', 420 + 900 * Math.exp(-time / 0.2), 0.7); }
      samples[stepIndex] += (air.run(pink()) * 5.2 + wide.run(pink()) * 1.6) * (0.75 + 0.5 * flutter()) * ad(time, 0.014, 0.2);
    }
    press(samples, 2);
  }, LOW),
  // the edge of a heavy round: short, then all weight, a slam with torn air on it that sinks into the chest
  heavyCrack: mono(0.6, 5, (samples, sampleRate, random) => {
    const low = random.range(46, 52), factor = random.range(0.96, 1.04);
    addBurst(samples, sampleRate, 0, { type: 'bp', f: 2100 * factor, q: 0.7, attack: 0.0002, decay: 0.006, gain: 1.3, gen: random, drive: 3 });
    addBurst(samples, sampleRate, 0.0005, { type: 'bp', f: 880 * factor, f2: 330, q: 0.7, attack: 0.0006, decay: 0.045, gain: 3.4, gen: random, drive: 3 });
    addBurst(samples, sampleRate, 0.001, { type: 'lp', f: 520, f2: 170, q: 0.7, attack: 0.002, decay: 0.09, gain: 1.8, gen: random, drive: 2 });
    addThump(samples, sampleRate, 0, { f: low * 4, f2: low, glide: 0.022, attack: 0.0008, decay: 0.09, gain: 1, drive: 2 });
    addModes(samples, sampleRate, 0.002, [[218 * factor, 0.06, 0.4], [467 * factor, 0.045, 0.3], [913 * factor, 0.025, 0.16]]);
    press(samples, 2.6);
  }, LOW),
  // the rails letting go of their charge: a growling note that drops through the floor, over a barrel that rings low
  pierceRing: mono(0.6, 4, (samples, sampleRate, random) => {
    const f0 = random.range(860, 980), air = new Biquad(sampleRate);
    let phase = 0;
    for (let stepIndex = 0; stepIndex < samples.length; stepIndex++) {
      const time = stepIndex / sampleRate, frequency = f0 * (0.14 + 0.86 * Math.exp(-time * 11));
      if ((stepIndex & 31) === 0) air.set('bp', frequency * 1.6, 2.5);
      phase += TAU * frequency / sampleRate;
      samples[stepIndex] = (Math.sin(phase + 1.8 * Math.sin(phase * 0.5)) * 0.5 + air.run(random()) * 0.8) * (0.75 + 0.25 * Math.sin(TAU * 62 * time)) * ad(time, 0.004, 0.13);
    }
    const factor = random.range(0.985, 1.015);
    addModes(samples, sampleRate, 0.001, [[311 * factor, 0.15, 0.3], [522 * factor, 0.11, 0.2], [986 * factor, 0.05, 0.07]]);
  }),
  // a shell as thick as a post leaving a short heavy barrel: a hard edge a few milliseconds long, and a boom from the chest that fills the time until the next one
  autoBoom: mono(1.1, 4, (samples, sampleRate, random) => {
    const brown = brownGen(random), pink = pinkGen(random), lp = new Biquad(sampleRate).set('lp', 170, 0.7), factor = random.range(0.96, 1.04), low = random.range(46, 51);
    addBurst(samples, sampleRate, 0, { type: 'bp', f: 1500 * factor, q: 0.6, attack: 0.0003, decay: 0.007, gain: 2.2, gen: random, drive: 3 });
    addBurst(samples, sampleRate, 0.001, { type: 'bp', f: 620 * factor, f2: 240, q: 0.55, attack: 0.001, decay: 0.05, gain: 4.4, gen: pink, drive: 2.8 });
    addBurst(samples, sampleRate, 0.002, { type: 'bp', f: 260 * factor, f2: 120, q: 0.5, attack: 0.003, decay: 0.12, gain: 8, gen: pink, drive: 2.6 });
    addThump(samples, sampleRate, 0, { f: low * 4, f2: low, glide: 0.035, attack: 0.0015, decay: 0.17, gain: 1.7, drive: 3 });
    addThump(samples, sampleRate, 0.001, { f: 290 * factor, f2: 112 * factor, glide: 0.03, attack: 0.002, decay: 0.08, gain: 1.1, drive: 2.4 });
    for (let stepIndex = 0; stepIndex < samples.length; stepIndex++) samples[stepIndex] += lp.run(brown()) * ad(stepIndex / sampleRate, 0.015, 0.2) * 0.6;
    press(samples, 2.6);
  }, LOW),
  // a hot breech thrown open: the latch, the block running back onto its stop, gas let go
  breechOpen: mono(0.5, 3, (samples, sampleRate, random) => {
    const factor = random.range(0.95, 1.05), stop = random.range(0.055, 0.065);
    addBurst(samples, sampleRate, 0, { type: 'bp', f: 2300 * factor, q: 1, attack: 0.0003, decay: 0.005, gain: 0.8, gen: random, drive: 2 });
    addModes(samples, sampleRate, 0, [[720 * factor, 0.014, 0.3], [1580 * factor, 0.009, 0.2]]);
    addModes(samples, sampleRate, stop, [[232 * factor, 0.04, 0.6], [505 * factor, 0.03, 0.45], [1210 * factor, 0.016, 0.25]]);
    addThump(samples, sampleRate, stop, { f: 190, f2: 92, glide: 0.012, decay: 0.03, gain: 0.7 });
    addBurst(samples, sampleRate, stop, { type: 'hp', f: 3400, attack: 0.02, decay: 0.09, gain: 0.26, gen: random });
  }),
  // the block slamming home on the next round: one heavy knock that says ready
  breechHome: mono(0.5, 3, (samples, sampleRate, random) => {
    const factor = random.range(0.96, 1.04);
    addBurst(samples, sampleRate, 0, { type: 'bp', f: 1500 * factor, q: 0.8, attack: 0.0003, decay: 0.009, gain: 1.3, gen: random, drive: 2.5 });
    addModes(samples, sampleRate, 0, [[174 * factor, 0.06, 0.7], [388 * factor, 0.04, 0.5], [905 * factor, 0.022, 0.32], [2080 * factor, 0.012, 0.16]]);
    addThump(samples, sampleRate, 0, { f: 170, f2: 64, glide: 0.016, decay: 0.05, gain: 0.95, drive: 1.5 });
    press(samples, 1.6);
  }),
  // the rails filling up: a hum climbing to a point
  pierceCharge: mono(0.75, 2, (samples, sampleRate, random) => {
    const air = new Biquad(sampleRate), top = random.range(1180, 1240), long = 0.62;
    let phase = 0;
    for (let stepIndex = 0; stepIndex < samples.length; stepIndex++) {
      const time = stepIndex / sampleRate, fraction = Math.min(1, time / long), frequency = 260 * (top / 260) ** fraction;
      if ((stepIndex & 31) === 0) air.set('bp', frequency * 3, 5);
      phase += TAU * frequency / sampleRate;
      const swell = fraction < 1 ? fraction * fraction : Math.exp(-(time - long) * 60);
      samples[stepIndex] = (Math.sin(phase) * 0.35 + Math.sin(phase * 1.503) * 0.2 + air.run(random()) * 0.7) * swell;
    }
  }),
};

type MainGun = { cut: number; er: number; wet: number; score: Score; spark: number; reload?: Score };
export function createMainGuns({ E: engine, S: sound }: SoundContext) {
  const weapons = sound.weapons, { hot: HOT, rest, fade } = weapons.cannon;
  let row: MainGun | null = null, gun: Stream | null = null, lastAt = -10, hot = false; // row: of the gun in hand; gun: its voice
  let loading: number | null = null, heard: number | null = null; // seconds its reload takes, share of the current one that has sounded (null: none)

  const cutoff = () => (hot ? HOT.cut : row!.cut);

  /** The gun's voice, opened when it starts to fire; null when the pool is full. */
  function ready(next: MainGun) {
    if (next !== row) clear();
    row = next;
    if (engine.alive(gun)) return gun;
    gun = engine.stream({ prio: weapons.prio, bus: 'cannon', er: row.er, wet: row.wet });
    if (gun) gun.v.lp.frequency.value = cutoff();
    return gun;
  }

  function clear() {
    engine.stopLoop(gun, fade);
    gun = null;
  }

  /** The reload sounds as it goes on, so that it stops with the mech and waits while the game is held. */
  function load(player: Player) {
    const on = player.reload > 0;
    if (player.mode !== 'mech' || !row?.reload || !engine.alive(gun)) heard = null;
    else if (on || heard !== null) {
      const share = on ? 1 - player.reload / loading! : 1, from = heard ?? -1, time = engine.ac.currentTime + sound.voices.leadIn;
      for (const [name, at, gain, rate] of row.reload) if (at > from && at <= share) engine.sample(gun.v, name, time, { gain, rate });
      heard = on ? share : null;
      lastAt = engine.ac.currentTime; // a held game doesn't close the voice
    }
  }

  return {
    /** One shot of gun `id` (a key of SOUND.weapons.guns) from the right (side 1) or left (-1) barrel. */
    shot(id: keyof typeof weapons.guns, side = 1) {
      lastAt = engine.ac.currentTime;
      loading = WEAPONS[id].reload;
      const weapon = weapons.guns[id], active = ready(weapon);
      if (!active) return;
      const time = lastAt + sound.voices.leadIn, pan = side * weapons.cannon.pan;
      for (const [name, after, gain, rate] of weapon.score) engine.sample(active.v, name, time + after, { gain, rate, pan });
      if (hot) engine.sample(active.v, 'cannonHot', time, { gain: weapon.spark, rate: HOT.rate, pan });
    },
    /** Every frame; p: the player. */
    update(player: Player) {
      const charged = player.overcharge > 0;
      if (charged !== hot) {
        hot = charged;
        if (engine.alive(gun)) gun.v.lp.frequency.setTargetAtTime(cutoff(), engine.ac.currentTime, 0.05);
      }
      load(player);
      if (gun && engine.ac.currentTime - lastAt > rest) clear();
    },
    clear,
  };
}
