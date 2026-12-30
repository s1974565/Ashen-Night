// The recipes of the fleet of the last night: horns, engines, guns and the air that a rail gun tears open. Nothing in here rings or crackles: what is
// to be felt as big lies between 60 and 600 Hz, low enough to weigh and high enough to be heard on any speaker.
import type { Recipes } from '../synth.ts';
import { addBurst, addThump, pinkGen, brownGen, onePole, Biquad, wander, ad, press, sat } from '../dsp.ts';
import { TAU, smoothstep } from '../../core/math.ts';
import { LOW, mono } from '../synth.ts';

/** Reeds of a horn: [× its pitch, level]. */
const REEDS = [[0.5, 0.22], [1, 1], [1.0037, 0.85], [0.9968, 0.85], [2.003, 0.55], [2.997, 0.25]];
const HORN = 73.42; // Hz, the D of the score

/** Generated samples for this module. */
export const FLEET_SAMPLES: Recipes = {
  // a ship's horn: great reeds that take their time to speak, sag into their note and let go of it slowly, with the breath that drives them
  shipHorn: mono(7, 1, (samples, sampleRate, random) => {
    const lp = new Biquad(sampleRate), breath = new Biquad(sampleRate).set('bp', 330, 0.7), pink = pinkGen(random), deep = onePole(sampleRate, 95), phases = REEDS.map(() => random.next01()), sway = wander(random, sampleRate, 3);
    for (let index = 0; index < samples.length; index++) {
      const time = index / sampleRate, open = smoothstep(0, 1.1, time) * (time < 4 ? 1 : Math.exp(-(time - 4) / 0.75)), frequency = HORN * (1 - 0.045 * Math.exp(-time / 0.3) - 0.02 * smoothstep(4, 6.5, time));
      if ((index & 31) === 0) lp.set('lp', 120 + 1400 * open ** 1.4, 0.9);
      let x = 0;
      REEDS.forEach(([factor, level], stepIndex) => { phases[stepIndex] = (phases[stepIndex] + (frequency * factor) / sampleRate) % 1; x += (phases[stepIndex] * 2 - 1) * level; });
      x = lp.run(x * 0.36);
      samples[index] = sat((x - deep(x) * 0.65 + breath.run(pink()) * 0.8) * open * (0.86 + 0.28 * sway()), 1.7);
    }
  }, LOW),
  // the drive of a ship: a slow, heavy throb with the ground of its hull under it
  shipDrive: { ...LOW, seconds: 6.5, loop: 0.6, peak: 0.85, make([samples], sampleRate, random) {
    const pink = pinkGen(random), brown = brownGen(random), hull = new Biquad(sampleRate).set('bp', 190, 0.6), hum = new Biquad(sampleRate).set('lp', 420, 0.7), low = new Biquad(sampleRate).set('bp', 82, 0.9);
    const drift = wander(random, sampleRate, 1.5), phases = [0, 0.4, 0.7];
    for (let index = 0; index < samples.length; index++) {
      const time = index / sampleRate, throb = 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(TAU * 2.2 * time)) ** 1.6;
      let saw = 0;
      for (const [stepIndex, frequency] of [55, 55.4, 82.1].entries()) { phases[stepIndex] = (phases[stepIndex] + frequency / sampleRate) % 1; saw += phases[stepIndex] * 2 - 1; }
      samples[index] = sat((hull.run(pink()) * 3.4 + hum.run(saw) * 0.2 + low.run(brown()) * 1) * throb * (0.75 + 0.5 * drift()), 1.6);
    }
  } },
  // the drive of a plane of the ark: a hoarse, fluttering roar, no whistle in it
  gunshipDrive: { ...LOW, seconds: 4, loop: 0.4, peak: 0.85, make([samples], sampleRate, random) {
    const pink = pinkGen(random), chest = new Biquad(sampleRate).set('bp', 270, 0.6), jet = new Biquad(sampleRate).set('bp', 720, 0.7), buzz = new Biquad(sampleRate).set('lp', 520, 0.7), gust = wander(random, sampleRate, 5);
    let phase = 0;
    for (let index = 0; index < samples.length; index++) {
      const time = index / sampleRate, flutter = 0.66 + 0.34 * Math.sin(TAU * 23 * time), pinkSample = pink();
      phase = (phase + 69 / sampleRate) % 1;
      samples[index] = sat((chest.run(pinkSample) * 2.6 + jet.run(pinkSample) * 1.1 * (0.6 + 0.7 * gust()) + buzz.run(phase * 2 - 1) * 0.35) * flutter, 1.5);
    }
  } },
  // the guns of a ship, turret after turret, from far away: blows without an edge that run into one another and roll off
  shipGuns: mono(3, 3, (samples, sampleRate, random) => {
    let time = 0;
    for (let index = 0; index < 6; index++) {
      const gain = random.range(0.65, 1) * (index ? 0.8 : 1), low = random.range(56, 66);
      addThump(samples, sampleRate, time, { f: low * 3.4, f2: low, glide: 0.04, attack: 0.006, decay: 0.15, gain: 1.1 * gain, drive: 2.2 });
      addBurst(samples, sampleRate, time, { type: 'bp', f: random.range(230, 330), f2: 130, q: 0.5, attack: 0.007, decay: 0.12, gain: 4.5 * gain, gen: pinkGen(random), drive: 2 });
      time += random.range(0.07, 0.19);
    }
    const brown = brownGen(random), roll = new Biquad(sampleRate).set('bp', 150, 0.5), swell = wander(random, sampleRate, 5), dark = new Biquad(sampleRate).set('lp', 900, 0.6);
    for (let index = 0; index < samples.length; index++) samples[index] = dark.run(samples[index]) + roll.run(brown()) * 3 * ad(index / sampleRate, 0.25, 0.7) * (0.4 + swell());
    press(samples, 1.8);
  }, LOW),
  // a rail gun: one hard blow of the air, then the wound in the sky closing behind the shot, wide and sinking
  skyRent: mono(2.8, 2, (samples, sampleRate, random) => {
    const pink = pinkGen(random), brown = brownGen(random), air = new Biquad(sampleRate), low = new Biquad(sampleRate).set('bp', 130, 0.6), rough = wander(random, sampleRate, 26), slow = onePole(sampleRate, 40);
    addBurst(samples, sampleRate, 0, { type: 'bp', f: 820, f2: 300, q: 0.5, attack: 0.0008, decay: 0.04, gain: 3.2, gen: random, drive: 2.6 });
    addThump(samples, sampleRate, 0, { f: 260, f2: 62, glide: 0.035, attack: 0.002, decay: 0.2, gain: 1.5, drive: 2.6 });
    for (let index = 0; index < samples.length; index++) {
      const time = index / sampleRate;
      if ((index & 31) === 0) air.set('bp', 170 + 900 * Math.exp(-time / 0.42), 0.75);
      samples[index] += air.run(pink()) * 5 * ad(time, 0.05, 0.6) * (0.45 + 0.9 * slow(rough())) + low.run(brown()) * 2.4 * ad(time, 0.12, 0.75);
    }
    press(samples, 2);
  }, LOW),
  // one round of the ark, far and vast: no crack, a front that opens within some hundredths of a second. Loud is what is dense, not what has a high peak: the blow is driven into
  // saturation, which also gives its depths the overtones that small speakers can play, and only then shaped: a wall that stands for a good second, then falls away slowly;
  // the hills send it back, darker each time, from either side
  arkBlast: { ...LOW, seconds: 9.5, channels: 2, variants: 2, peak: 0.95, make(channels, sampleRate, random) {
    const count = channels[0].length, core = new Float32Array(count), wall = 1.1, long = 2.3;
    const pink = pinkGen(random), low = new Biquad(sampleRate).set('bp', 78, 0.7), mid = new Biquad(sampleRate).set('bp', 215, 0.6), high = new Biquad(sampleRate), rough = wander(random, sampleRate, 11);
    let phase = 0;
    for (let index = 0; index < count; index++) {
      const time = index / sampleRate, pinkSample = pink();
      if ((index & 31) === 0) high.set('bp', 300 + 350 * Math.exp(-time / 0.2), 0.5);
      phase += (TAU * (44 + 70 * Math.exp(-time / 0.09) + 24 * Math.exp(-time / 0.6))) / sampleRate;
      const x = Math.sin(phase) * 1.6 * Math.exp(-time / 1.6) + low.run(pinkSample) * 7 + mid.run(pinkSample) * 5.5 * (0.6 + 0.8 * rough()) + high.run(pinkSample) * 1.6 * Math.exp(-time / 0.5);
      core[index] = Math.tanh(x * 1.7) * smoothstep(0, 0.035, time) * (time < wall ? 1 : 0.42 * Math.exp(-(time - wall) / long) + 0.58 * Math.exp(-(time - wall) / 0.55));
    }
    channels.forEach((samples, side) => {
      const own = pinkGen(random), tail = new Biquad(sampleRate).set('bp', 120, 0.5), floor = new Biquad(sampleRate).set('hp', 34, 0.7), swell = wander(random, sampleRate, 2.5);
      const back = [[1.5, 0.5, 700], [2.45, 0.34, 480], [3.7, 0.24, 340], [5.2, 0.14, 260]].map(([after, level, cut], index) => ({
        at: Math.floor((after + 0.09 * side) * sampleRate), level: level * (index % 2 === side ? 1 : 0.45),
        dark: new Biquad(sampleRate).set('lp', cut, 0.6)
      }));
      for (let index = 0; index < count; index++) {
        const time = index / sampleRate;
        let y = core[index];
        for (const reflection of back) if (index >= reflection.at) y += reflection.dark.run(core[index - reflection.at]) * reflection.level;
        samples[index] = floor.run(y + tail.run(own()) * 2 * ad(time, 0.8, 2.6) * (0.3 + swell()));
      }
      for (let index = 0; index < count; index++) samples[index] = sat(samples[index], 1.4) * Math.min(1, (count - index) / sampleRate);
    });
  } },
  // the roll of the ground under a great bombardment
  groundRoll: { ...LOW, seconds: 6.5, channels: 2, loop: 0.6, peak: 0.85, make(channels, sampleRate, random) {
    for (const samples of channels) {
      const pink = pinkGen(random), brown = brownGen(random), low = new Biquad(sampleRate).set('bp', 85, 0.7), mid = new Biquad(sampleRate).set('bp', 230, 0.6), swell = wander(random, sampleRate, 3), beat = wander(random, sampleRate, 9);
      for (let index = 0; index < samples.length; index++) samples[index] = sat((low.run(brown()) * 1.8 + mid.run(pink()) * 4) * (0.3 + 0.7 * swell()) * (0.4 + 0.9 * beat()), 1.8);
    }
  } },
};
