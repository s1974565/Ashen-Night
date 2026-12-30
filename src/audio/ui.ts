// Inside the helmet: menu clicks, strike-code entry (rising beeps per arrow, the motif of the strike's job, fail buzz), squad and
// convoy notifications, the boss klaxon. Routed to the UI bus: never muffled, never reverberated.
import type { SampleOptions, SoundContext } from './types.ts';
import type { EventPayloads } from '../sim/types.ts';
import type { Recipes } from './synth.ts';
import { addBurst, addModes, Biquad, ad } from './dsp.ts';
import { mono } from './synth.ts';
import { motifOf } from './motifs.ts';
import { TAU } from '../core/math.ts';

/** Generated samples for this module. */
export const UI_SAMPLES: Recipes = {
  uiClick: mono(0.06, 1, (samples, sampleRate, random) => {
    addModes(samples, sampleRate, 0, [[1900, 0.008, 0.6], [3800, 0.004, 0.25]]);
    addBurst(samples, sampleRate, 0, { type: 'hp', f: 5000, attack: 0.0002, decay: 0.0015, gain: 0.4, gen: random });
  }),
  uiHover: mono(0.03, 1, (samples, sampleRate) => addModes(samples, sampleRate, 0, [[2600, 0.004, 0.4]])),
  uiChoice: mono(0.9, 1, (samples, sampleRate) => addModes(samples, sampleRate, 0, [[392, 0.35, 0.4], [784, 0.2, 0.15], [1176, 0.1, 0.06]])),
  // the strike-code input tone (pitched per arrow by playbackRate; base 880 Hz)
  codeBeep: mono(0.1, 1, (samples, sampleRate) => {
    const bp = new Biquad(sampleRate).set('bp', 1800, 0.7);
    for (let index = 0; index < samples.length; index++) {
      const time = index / sampleRate;
      samples[index] = (bp.run(Math.sign(Math.sin(TAU * 880 * time))) * 0.6 + Math.sin(TAU * 880 * time) * 0.4) * ad(time, 0.002, 0.03);
    }
    addModes(samples, sampleRate, 0, [[4000, 0.003, 0.3]]);
  }),
  codeOk: mono(0.6, 1, (samples, sampleRate) => {
    addModes(samples, sampleRate, 0, [[988, 0.08, 0.5], [1976, 0.05, 0.15]]);
    addModes(samples, sampleRate, 0.07, [[1318, 0.22, 0.5], [2637, 0.12, 0.15]]);
  }),
  codeFail: mono(0.3, 1, (samples, sampleRate) => {
    for (let index = 0; index < samples.length; index++) {
      const time = index / sampleRate, frequency = 220 * (1 - 0.3 * time / 0.3);
      samples[index] = (((time * frequency) % 1) * 2 - 1) * ad(time, 0.004, 0.08);
    }
  }),
  notify: mono(0.5, 1, (samples, sampleRate) => {
    addModes(samples, sampleRate, 0, [[1320, 0.05, 0.4]]);
    addModes(samples, sampleRate, 0.09, [[1760, 0.08, 0.4]]);
  }),
  klaxon: mono(1.8, 1, (samples, sampleRate) => {
    const bp = new Biquad(sampleRate).set('bp', 700, 1);
    let phase = 0;
    for (let index = 0; index < samples.length; index++) {
      const time = index / sampleRate, on = (time % 0.6) < 0.45 ? 1 : 0, frequency = 330 + 110 * Math.min(1, (time % 0.6) / 0.1);
      phase = (phase + frequency / sampleRate) % 1;
      samples[index] = bp.run(phase * 2 - 1) * on * Math.min(1, time * 20);
    }
  }),
};

const DIR_STEP = { U: 0, R: -2, D: -5, L: -3 }; // semitones from the base beep

export function createUi({ E: engine, S: sound, music }: SoundContext & { music: ReturnType<typeof import('./music.ts').createMusic> }) {
  const ui = sound.ui;
  const play = (name: string, options: SampleOptions & { delay?: number } = {}, length = 0.6) => {
    const voice = engine.voice({ bus: 'ui', prio: 5, len: length });
    if (voice) engine.sample(voice, name, voice.t + (options.delay || 0), { vary: 0, ...options });
    return voice;
  };

  const won = () => {
    play('codeOk', { gain: ui.won, rate: 0.75 });
    play('uiChoice', { gain: ui.won, rate: 1.5, delay: 0.15 }, 1.2);
    music.sting('won');
  };

  return {
    on: {
      ui: () => play('uiClick', { gain: ui.click }),
      hover: () => play('uiHover', { gain: ui.hover }),
      choice: () => play('uiChoice', { gain: ui.choice }, 1),
      codeKey: (event: EventPayloads['codeKey']) => play('codeBeep', { gain: ui.code, rate: 2 ** ((DIR_STEP[event.dir as keyof typeof DIR_STEP] + (event.step || 0) * 1) / 12) }),
      codeOk: (event: EventPayloads['codeOk']) => play(motifOf(event.id), { gain: ui.code }, 1),
      codeFail: () => play('codeFail', { gain: ui.code * 0.8 }),
      strikeDenied: () => { play('codeFail', { gain: ui.code }); play('codeFail', { gain: ui.code, rate: 0.72, delay: 0.24 }); },
      strikeAsk: () => { play('notify', { gain: ui.notify, rate: 0.8 }); play('notify', { gain: ui.notify, rate: 0.8, delay: 0.3 }); },
      codeCancel: () => play('codeBeep', { gain: ui.code * 0.5, rate: 0.7 }),
      allySpawn: () => play('notify', { gain: ui.notify, rate: 1.2 }),
      truck: () => play('notify', { gain: ui.notify }),
      truckSafe: () => play('codeOk', { gain: ui.notify, rate: 0.8 }),
      truckLost: () => play('codeFail', { gain: ui.notify, rate: 0.7 }),
      reinforce: () => play('notify', { gain: ui.notify, rate: 0.9 }),
      wave: (event: EventPayloads['wave']) => { if (event.n) play('klaxon', { gain: ui.klaxon * 0.5, dur: 0.6, fadeOut: 0.1 }, 0.8); },
      surge({ n: waveNumber }: EventPayloads['surge']) { // without a number it is the mass of the first night, for which the sirens go (raid.ts)
        if (waveNumber) play('klaxon', { ...ui.surge, fadeOut: 0.12 });
        music.sting('surge');
      },
      assault(event: EventPayloads['assault']) {
        if (event.phase !== 'warn') return;
        play('klaxon', { gain: ui.klaxon }, 2);
        if (event.horde) play('klaxon', { gain: ui.klaxon, delay: 2 }, 4);
        music.sting(event.horde ? 'horde' : 'wave');
      },
      fleetArrive: () => music.sting('won'),
      bossArrive: () => { play('klaxon', { gain: ui.klaxon }, 2); music.sting('boss'); },
      nightWon: () => won(),
      missionWon: (event: EventPayloads['missionWon']) => { if (!event.lifted) won(); }, // the night was won before the way home
      pilotDown: () => music.sting('down'),
    },
  };
}
