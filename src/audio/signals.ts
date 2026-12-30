// What is heard of the canyon under the ash (sim/director/signals.ts, nests.ts): the open wave that the calls for help come in on, hiss and crackle that grow toward the house they come from; and
// scutes that crack off.
import type { Score, Loop, SoundContext } from './types.ts';
import type { World, EventPayloads } from '../sim/types.ts';
import type { Recipes } from './synth.ts';
import { TAU, clamp, lerp, smoothstep } from '../core/math.ts';
import { addBurst, addGrains, addModes, Biquad, wander } from './dsp.ts';
import { placedVoices, playScore } from './playback.ts';
import { LOW, mono } from './synth.ts';

export const SIGNAL_SAMPLES: Recipes = {
  // the open wave a call comes in on: hiss that swells and sinks, crackle, a carrier that whistles a little off its pitch
  signalWave: mono(3.2, 3, (samples, sampleRate, random) => {
    const hiss = new Biquad(sampleRate).set('bp', 1900, 0.6), swell = wander(random, sampleRate, 2.2), off = wander(random, sampleRate, 0.9);
    let phase = 0;
    for (let index = 0; index < samples.length; index++) {
      const time = index / sampleRate;
      phase += (640 + 260 * off()) / sampleRate;
      samples[index] = (hiss.run(random()) * (0.35 + 0.65 * swell()) + Math.sin(TAU * phase) * 0.035 * swell()) * smoothstep(0, 0.08, time) * (1 - smoothstep(2.6, 3.15, time));
    }
    addGrains(
      samples, sampleRate, random, 60, 0, 3, 1,
      () => ({ type: 'bp', f: random.range(900, 3200), q: 1.6, attack: 0.0004, decay: random.range(0.002, 0.014), gain: random.range(0.1, 0.7) })
    );
  }, { ...LOW, fadeOut: 0.1 }),
  // and what never quite leaves the radio until who calls is found
  signalHiss: { ...LOW, seconds: 4, loop: 0.3, make([samples], sampleRate, random) {
    const hiss = new Biquad(sampleRate).set('bp', 1500, 0.5), swell = wander(random, sampleRate, 0.8);
    for (let index = 0; index < samples.length; index++) samples[index] = hiss.run(random()) * (0.4 + 0.6 * swell());
    addGrains(
      samples, sampleRate, random, 46, 0, 3.95, 1,
      () => ({ type: 'bp', f: random.range(700, 2800), q: 1.8, attack: 0.0004, decay: random.range(0.002, 0.02), gain: random.range(0.15, 0.8) })
    );
  } },
  // it is over: a crack, and then nothing
  signalCut: mono(1.4, 1, (samples, sampleRate, random) => {
    addBurst(samples, sampleRate, 0.01, { type: 'bp', f: 1900, f2: 700, attack: 0.001, decay: 0.05, gain: 1, gen: random });
    addGrains(
      samples, sampleRate, random, 40, 0, 0.7, 1.8,
      (fraction) => ({ type: 'bp', f: random.range(700, 2600), q: 2, attack: 0.0006, decay: random.range(0.004, 0.02), gain: 0.5 * (1 - fraction) })
    );
  }, LOW),
  // chitin as thick as a wall splits
  scuteCrack: mono(1.6, 3, (samples, sampleRate, random) => {
    addBurst(samples, sampleRate, 0.01, { type: 'lp', f: 2600, f2: 260, attack: 0.001, decay: 0.1, gain: 1.5, gen: random, drive: 1.5 });
    addModes(samples, sampleRate, 0.01, [[random.range(150, 190), 0.16, 0.8], [random.range(360, 440), 0.08, 0.5], [random.range(820, 980), 0.03, 0.3]]);
    addGrains(
      samples, sampleRate, random, 34, 0.04, 1.3, 1.8,
      (fraction) => ({ type: 'bp', f: random.range(500, 2400), q: 2, attack: 0.0006, decay: random.range(0.006, 0.02), gain: 0.55 * (1 - fraction) })
    );
  }, LOW),
};

/**
 * There are no voices yet: the words stand in the radio lines. Whoever records them plays them in `signal` (ev.voice: whose, ev.clear: 0 far to 1 close by) and `ashVoice`, over
 * the wave.
 */
export function createSignals({ E: engine, S: sound }: SoundContext) {
  const signals = sound.signals, at = placedVoices(engine, sound, { er: 0.6, wet: 1.6, occlusion: false });
  const radio = (score: Score, how?: Parameters<typeof playScore>[3]) => playScore(engine, engine.voice({ prio: 7, len: 4, er: 0.2 }), score, { vary: 0.03, ...how });
  let hiss: Loop | null = null;
  const hush = () => { engine.stopLoop(hiss, 0.05); hiss = null; };
  return {
    /** The hiss under everything grows toward the house. */
    update({ signal, player, opening }: World) {
      if (opening || !signal || signal.foundAt !== null) { if (hiss) hush(); return; }
      if (!engine.alive(hiss)) hiss = engine.loop('signalHiss', { prio: 5, level: 0 });
      const factor = clamp(1 - Math.hypot(player.x - signal.house.x, player.y - signal.house.y) / signals.hiss.reach, 0, 1);
      hiss?.v.spat.gain.setTargetAtTime(signals.hiss.level * factor ** signals.hiss.bend, engine.ac.currentTime, 0.3);
    },
    on: {
      signal: (event: EventPayloads['signal']) => radio([['signalWave', 0, lerp(...signals.wave, event.clear)]]),
      signalFound: () => radio([['signalCut', 0, signals.cut]]),
      ashVoice: () => radio([['signalWave', 0, signals.first]]),
      scuteOff: (event: EventPayloads['scuteOff']) => playScore(engine, at(event.x, event.y, 'large', 6, 3), signals.scute),
    },
    clear: hush,
  };
}
