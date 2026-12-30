// The end of the breakthrough (sim/director/breach.ts): the roof over the pit coming down, section by section, and what is heard once the large
// base has fallen. Something far below cries out, long and low like a whale under ice, and after a silence others answer from beyond the
// horizon, hardly there at all. Nothing in it starts suddenly and nothing is shrill: it is grief, not a jump.
import type { Modes, RandomSource } from './dsp.ts';
import type { EventPayloads } from '../sim/types.ts';
import type { SoundContext } from './types.ts';
import type { Recipes } from './synth.ts';
import { addBurst, addGrains, addModes, Biquad, brownGen, onePole, sat, wander } from './dsp.ts';
import { TAU, clamp, lerp, smoothstep } from '../core/math.ts';
import { placedVoices, playScore } from './playback.ts';
import { LOW, mono } from './synth.ts';

/** Value of a line of points [[t, v], ...] at t, eased between them. */
function lineAt(line: Modes, time: number) {
  if (time <= line[0][0]) return line[0][1];
  for (let index = 1; index < line.length; index++) {
    const [t0, startValue] = line[index - 1], [t1, endValue] = line[index];
    if (time < t1) return lerp(startValue, endValue, ((time - t0) / (t1 - t0) + smoothstep(t0, t1, time)) / 2);
  }
  return line.at(-1)![1];
}

/**
 * A voice that sings `d`: pitch and level are lines over time; throat: formants [Hz, width, gain], which open with `open`; harmonics: how many; rough: how
 * much of a slow growl an octave below; breath: air in it; sway: share the pitch wanders by.
 */
function sing(
  samples: Float32Array, sampleRate: number, random: RandomSource,
  { pitch, level, open, throat, harmonics, rough, breath, sway, gain = 1 }: { pitch: Modes; level: Modes; open: Modes; throat: Modes; harmonics: number; rough: number; breath: number; sway: number; gain?: number }
) {
  const drift = wander(random, sampleRate, 1.1), flutter = wander(random, sampleRate, 5.5), growl = wander(random, sampleRate, 3), rasp = wander(random, sampleRate, 34), air = new Biquad(sampleRate).set('bp', 420, 0.8), soft = onePole(sampleRate, 900);
  const amplitude = new Float32Array(harmonics + 1);
  let phase = random.next01();
  for (let index = 0; index < samples.length; index++) {
    const time = index / sampleRate;
    if ((index & 63) === 0) {
      const frequency = lineAt(pitch, time), openness = lineAt(open, time);
      for (let harmonic = 1; harmonic <= harmonics; harmonic++) {
        let strength = 0.35 / harmonic;
        for (const [at, wide, levelGain] of throat) strength += levelGain * Math.exp(-(((frequency * harmonic) / (at * (0.75 + 0.5 * openness)) - 1) ** 2) * wide) / Math.sqrt(harmonic);
        amplitude[harmonic] = strength;
      }
    }
    const wobble = 1 + sway * ((drift() - 0.5) * 2 + (flutter() - 0.5) * 0.35), frequency = lineAt(pitch, time) * wobble, lvl = lineAt(level, time);
    phase += frequency / sampleRate;
    let sum = 0;
    for (let harmonic = 1; harmonic <= harmonics; harmonic++) sum += Math.sin(TAU * phase * harmonic + harmonic * 0.7) * amplitude[harmonic];
    const levelGain = growl();
    sum += Math.sin(TAU * phase * 0.5) * rough * levelGain * 1.4;
    sum *= (1 - rough * 0.45 * levelGain * (0.5 + 0.5 * Math.sin(TAU * phase * 0.25))) * (1 - rough * 0.9 * (rasp() - 0.35)); // a throat that is not smooth
    samples[index] += (sum + soft(air.run(random())) * breath * (0.5 + flutter())) * lvl * gain;
  }
}

/** Ice and rock that give under the strain: slow creaks, deep and dull. */
function strain(samples: Float32Array, sampleRate: number, random: RandomSource, index: number, t0: number, t1: number, gain: number) {
  for (let stepIndex = 0; stepIndex < index; stepIndex++) {
    const time = lerp(t0, t1, (stepIndex + random.next01()) / index), frequency = random.range(70, 190);
    let at = time, gap = random.range(0.05, 0.09);
    for (let stepIndex = 0; stepIndex < 9; stepIndex++, at += gap, gap *= 0.86) addModes(
      samples, sampleRate, at,
      [[frequency * (1 + stepIndex * 0.03), 0.09, gain * 0.5], [frequency * 2.76, 0.04, gain * 0.2]],
      0.4 + 0.6 * Math.sin((stepIndex / 9) * Math.PI)
    );
  }
}

/** Generated samples for this module. */
export const SCREAM_SAMPLES: Recipes = {
  // from deep below: it swells out of nothing, climbs, breaks into a second voice beside the first, and sinks away
  deepCry: { ...LOW, seconds: 11, channels: 2, peak: 0.85, fadeIn: 0.05, fadeOut: 1.2, make(channels, sampleRate, random) {
    channels.forEach((samples, side) => {
      const off = side ? 1.004 : 0.997, line = (pts: Modes) => pts.map(([time, frequency]) => [time, frequency * off]);
      sing(samples, sampleRate, random, { pitch: line([[0, 41], [1.6, 47], [3.6, 88], [5, 104], [6.4, 92], [8.4, 55], [11, 36]]), level: [[0, 0], [2.1, 0.55], [4.2, 1], [6.2, 0.8], [8.6, 0.35], [10.8, 0]],
        open: [[0, 0.1], [4.4, 1], [7, 0.6], [10, 0]], throat: [[170, 9, 1.5], [330, 12, 1], [560, 16, 0.45]], harmonics: 11, rough: 0.7, breath: 1.3, sway: 0.03 });
      // the second one, a little above and never quite in tune with it: this is what raises the hair
      sing(samples, sampleRate, random, { pitch: line([[0, 120], [2.8, 126], [4.5, 233], [5.6, 262], [6.6, 240], [8.8, 148], [11, 110]]), level: [[2.6, 0], [4.7, 0.34], [5.7, 0.4], [7, 0.24], [9.4, 0]],
        open: [[2, 0.2], [5.4, 0.9], [9, 0.1]], throat: [[300, 14, 1.2], [620, 18, 0.5]], harmonics: 5, rough: 0.35, breath: 0.9, sway: 0.045 });
      strain(samples, sampleRate, random, 6, 0.8 + side * 0.3, 8.4, 0.5);
      for (let index = 0; index < samples.length; index++) samples[index] = sat(samples[index] * 0.5, 1.2);
    });
  } },
  // the ground under it: a swell too low to be a note
  deepSwell: { ...LOW, seconds: 10, peak: 0.85, fadeIn: 0.05, fadeOut: 1, make([samples], sampleRate, random) {
    const brown = brownGen(random), low = new Biquad(sampleRate).set('lp', 62, 0.9), move = wander(random, sampleRate, 2.4);
    let phase = 0;
    for (let index = 0; index < samples.length; index++) {
      const time = index / sampleRate, lvl = smoothstep(0, 3.6, time) * (1 - smoothstep(5, 10, time));
      phase += (31 + 7 * smoothstep(0, 4.5, time) - 6 * smoothstep(6, 10, time)) / sampleRate;
      samples[index] = (low.run(brown()) * 2.4 * (0.5 + move()) + Math.sin(TAU * phase) * 0.5) * lvl;
    }
  } },
  // another of its kind, so far away that only the plainest of its voice arrives
  farAnswer: mono(6.5, 4, (samples, sampleRate, random, index) => {
    const frequency = [98, 131, 87, 117][index], up = [1.5, 1.33, 1.68, 1.4][index];
    sing(samples, sampleRate, random, { pitch: [
      [0, frequency], [1.8, frequency * 1.06], [3.2, frequency * up], [4.4, frequency * up * 0.94],
      [6.4, frequency * 0.8]
    ], level: [[0, 0], [2, 0.6], [3.4, 1], [4.8, 0.5], [6.3, 0]],
      open: [[0, 0], [3.4, 0.7], [6, 0]], throat: [[240, 10, 1.2]], harmonics: 4, rough: 0.3, breath: 0.4, sway: 0.035 });
  }, { ...LOW, fadeIn: 0.05, fadeOut: 0.5 }),
  // a rib as thick as a house gives way: fibres go, then the length of it
  ribSnap: mono(2.2, 3, (samples, sampleRate, random) => {
    const crack = random.range(0.32, 0.5);
    addGrains(
      samples, sampleRate, random, 34, 0, crack, 0.6,
      (fraction) => ({ type: 'bp', f: random.range(260, 1100), q: 2.2, attack: 0.0006, decay: random.range(0.006, 0.02), gain: 0.15 + 0.6 * fraction })
    );
    addBurst(samples, sampleRate, crack, { type: 'lp', f: 1500, f2: 180, attack: 0.001, decay: 0.12, gain: 1.6, gen: random, drive: 1.6 });
    addModes(samples, sampleRate, crack, [[random.range(82, 104), 0.32, 0.9], [random.range(190, 240), 0.14, 0.5], [random.range(420, 520), 0.06, 0.25]]);
    addGrains(
      samples, sampleRate, random, 26, crack, 2, 2,
      (fraction) => ({ type: 'bp', f: random.range(300, 1500), q: 1.6, attack: 0.0006, decay: random.range(0.01, 0.03), gain: 0.4 * (1 - fraction) })
    );
  }),
};

export function createScream({ E: engine, S: sound }: SoundContext) {
  const scream = sound.scream, at = placedVoices(engine, sound, { er: 1, wet: 1.5, occlusion: false });
  return {
    on: {
      /** It cracks, before it does: near where it will break, and over the player's head. */
      roofCrack: (event: EventPayloads['roofCrack']) => playScore(engine, at(event.x, event.y, scream.crack.range, 9, 5), scream.crack.score, { vary: 0.08 }),
      /** It goes on cracking, louder and louder. */
      roofGroan: (event: EventPayloads['roofGroan']) => playScore(
        engine, at(event.x, event.y, scream.groan.range, 9, 4), scream.groan.score,
        { gain: lerp(...scream.groan.gain, event.n / (event.of - 1)), vary: 0.12 }
      ),
      /** It comes down from the open gate on, over the whole width of the pit: what breaks first is heard there, the weight of it farther in. */
      roofFall(event: EventPayloads['roofFall']) {
        for (const { dx, dy, score, range } of scream.roof) playScore(engine, at(event.x + dx, event.y + dy, range, 8, 9), score, { vary: 0.08 });
      },
      /** A strike on its back: the blow itself is a blast like others (SOUND.explosions.kinds.roof), this comes down after it. */
      roofHit: (event: EventPayloads['roofHit']) => playScore(engine, at(event.x, event.y, scream.hit.range, 3, 4), scream.hit.score, { vary: 0.12 }),
      scream(event: EventPayloads['scream']) {
        const { score, body, duck, hold, release } = scream.cry;
        playScore(engine, at(event.x, event.y, 'sky', 10, 14, { wet: 2 }), score, { vary: 0 });
        playScore(engine, engine.voice({ prio: 10, len: 14, er: 0.4, wet: 1.6 }), body, { vary: 0 }); // it comes through the ground, from everywhere
        engine.duck(duck, hold, release);
      },
      /** From several sides, one after another, the farthest last. */
      screamAnswer(event: EventPayloads['screamAnswer']) {
        const { first, gap, from, gain, lp, duck, hold } = scream.answer;
        from.forEach((angle, index) => {
          const voice = engine.voice({ prio: 10, len: 9, wet: 2.4, er: 0, pan: clamp(engine.side(event.x + Math.cos(angle) * 4000, event.y + Math.sin(angle) * 4000), -0.85, 0.85) });
          if (voice) engine.sample(voice, 'farAnswer', voice.t + first + index * gap, { gain: gain[index], rate: 1 - index * 0.04, vary: 0.02, gainVary: 0, lp });
        });
        engine.duck(duck, hold, 2);
      },
    },
  };
}
