// Who plays: notes and hits on the sampled instruments, the layers of every beat, and the stingers.
import type { Sound, Engine } from '../types.ts';
import type { MusicState, Sting } from '../music.ts';
import { mtof } from './instruments.ts';

const RATE = { pluck: 220, string: 220, horn: 110, bell: 880, felt: 220 }; // Hz the pitched instruments are rendered at
const ARP = [0, 1, 2, 1];

/**
 * m, the score that is on: {kind, pad, I (intensity), target, heat, boss, ...} (music.ts).
 */

export function createBand({ E: engine, M: musicSettings }: { E: Engine; M: Sound['music'] }) {
  const note = (bus: AudioNode, name: keyof typeof RATE, at: number, midi: number, gain: number, duration?: number) => {
    const value = { out: bus, srcs: [], end: 0 };
    const fadeOut = duration ? Math.min(0.2, duration * 0.4) : undefined;
    return engine.sample(value, name, at, { rate: mtof(midi) / RATE[name], gain, vary: 0.002, dur: duration, fadeOut });
  };
  const hit = (bus: AudioNode, name: string, at: number, gain: number, rate = 1) => engine.sample({ out: bus, srcs: [], end: 0 }, name, at, { gain, rate, vary: 0.01 });
  const bell = (bus: AudioNode, time: number, gain: number) => note(bus, 'bell', time, musicSettings.bells[Math.floor(Math.random() * musicSettings.bells.length)], gain);

  /** The layers of a fight that the intensity has switched on, on sixteenth `s` of `bar`; change: a new chord begins. */
  function layers(musicState: MusicState, time: number, sixteenth: number, bar: number, six: number, chord: readonly number[], change: boolean) {
    const { I: intensity, boss } = musicState, { bus } = musicState.pad, layersMix = musicSettings.layers, gains = musicSettings.gain;
    if (intensity > layersMix.pulse && (sixteenth % 2 === 0 || intensity > layersMix.hats)) {
      const arp = chord[1 + ARP[Math.floor(sixteenth / 2) % 4]] - 12;
      note(bus, 'pluck', time, arp, gains.pluck * (0.5 + 0.5 * intensity) * (sixteenth % 4 === 0 ? 1 : 0.7));
    }
    const taikoHit = sixteenth === 0 || sixteenth === 8 || (boss && (sixteenth === 4 || sixteenth === 12)) || (intensity > layersMix.drive && (sixteenth === 6 || sixteenth === 14));
    if (intensity > layersMix.taiko && taikoHit) {
      hit(bus, 'taiko', time, gains.taiko * (0.6 + 0.4 * intensity) * (sixteenth === 0 ? 1 : 0.8));
      if (sixteenth === 0) hit(bus, 'kick', time, gains.kick * intensity);
    }
    if (intensity > layersMix.hats && sixteenth % 2 === 1) hit(bus, 'hat', time + (sixteenth % 4 === 3 ? six * musicSettings.swing : 0), gains.hat * intensity * (0.6 + 0.4 * Math.random()));
    if (intensity > layersMix.fills && bar % 4 === 3 && sixteenth >= 12) hit(bus, 'taiko', time, gains.taiko * 0.7 * intensity, 1.2 + (sixteenth - 12) * 0.08);
    if (intensity > layersMix.snare && (sixteenth === 4 || sixteenth === 12)) hit(bus, 'snare', time, gains.snare * intensity);
    if (intensity > layersMix.strings && sixteenth % 2 === 0) note(bus, 'string', time, chord[0] + (sixteenth % 8 === 4 ? 7 : 0), gains.string * intensity, six * 1.8);
    if (intensity > layersMix.horns && change) note(bus, 'horn', time, chord[0] + 12, gains.horn * intensity);
    if (intensity > layersMix.horns && sixteenth === 0 && bar % 2 === 0) hit(bus, 'anvil', time, gains.anvil * intensity, boss ? 0.8 : 1);
    if (boss && change && bar % 8 === 0) hit(bus, 'gong', time, gains.gong);
  }

  /** One sixteenth of the quiet piece that follows a battle (SOUND.music.after). */
  function quiet(musicState: MusicState, time: number, step: number, six: number) {
    const { bars, gain: gains, left } = musicSettings.after, sixteenth = step % 16, bar = Math.floor(step / 16), { chord, tune } = bars[bar % bars.length], bus = musicState.pad.bus;
    const late = () => time + Math.random() * 0.018, alone = Math.floor(bar / bars.length) % 2 === 1; // nobody plays like a clock
    if (sixteenth === 0) {
      musicState.pad.setChord(chord, time);
      note(bus, 'string', time, chord[0], gains.string, six * 15);
      note(bus, 'string', time + six * 0.5, chord[2] - 12, gains.string * 0.7, six * 14);
      if (alone && bar % 2 === 1) bell(bus, time + six * 8, gains.bell);
    }
    const hand = (left as readonly number[]).indexOf(sixteenth);
    if (hand >= 0) note(bus, 'felt', late(), [chord[0], chord[0] + 7, chord[1] - 12, chord[2] - 12][hand], gains.left * (hand ? 0.75 : 1));
    if (!alone) for (const [at, midi, factor] of tune) if (at === sixteenth) note(bus, 'felt', late(), midi, gains.felt * factor);
  }

  /** One sixteenth, `six` s long: chord changes, bells in the calm, then the layers. */
  function beat(musicState: MusicState, time: number, step: number, six: number) {
    if (musicState.kind === 'after') { quiet(musicState, time, step, six); return; }
    const sixteenth = step % 16, bar = Math.floor(step / 16), bus = musicState.pad.bus;
    const prog = musicState.boss ? musicSettings.bossChords : musicSettings.chords;
    const chord = prog[Math.floor(bar / musicSettings.barsPerChord) % prog.length];
    const change = sixteenth === 0 && bar % musicSettings.barsPerChord === 0;
    if (change) musicState.pad.setChord(chord, time);
    if (musicState.I < musicSettings.calm && sixteenth === 0 && bar % 2 === 0 && Math.random() < 0.75) {
      bell(bus, time, musicSettings.gain.bell);
      if (Math.random() < 0.4) bell(bus, time + six * 6, musicSettings.gain.bell * 0.6);
    }
    if (musicState.kind !== 'story') layers(musicState, time, sixteenth, bar, six, chord, change);
    else if (change && Math.random() < 0.6) note(bus, 'string', time, chord[1] - 12, musicSettings.gain.string * 0.5, six * 16 * musicSettings.barsPerChord * 0.9);
  }

  /** n quickening, rising taiko beats within `secs`. */
  function drumRun(bus: AudioNode, time: number, index: number, secs: number) {
    for (let stepIndex = 0; stepIndex < index; stepIndex++) hit(
      bus, 'taiko', time + secs * (1 - (1 - stepIndex / index) ** 1.6),
      musicSettings.gain.taiko * (0.5 + stepIndex * 0.1), 1 + stepIndex * 0.03
    );
  }

  /** What each stinger plays into bus `b` at time `t`, and what it does to the score `m`. */
  const stings: Record<Sting, (state: MusicState, bus: AudioNode, time: number) => void> = {
    wave(musicState, bus, time) {
      drumRun(bus, time, 6, 0.5);
      hit(bus, 'braam', time + 0.45, musicSettings.gain.braam * 0.5, 1.2);
      musicState.heat = Math.min(1, musicState.heat + musicSettings.heat.wave);
    },
    horde(musicState, bus, time) {
      drumRun(bus, time, 8, 0.8);
      hit(bus, 'gong', time + 0.05, musicSettings.gain.gong);
      hit(bus, 'braam', time + 0.9, musicSettings.gain.braam);
      musicState.heat = 1;
    },
    surge(musicState, bus, time) { drumRun(bus, time, 4, 0.4); }, // like a wave, but shorter and without the horn blast
    boss(musicState, bus, time) {
      hit(bus, 'braam', time, musicSettings.gain.braam);
      hit(bus, 'gong', time + 0.05, musicSettings.gain.gong);
      musicState.boss = true;
      musicState.heat = 1;
    },
    won(musicState, bus, time) {
      musicState.target = musicState.heat = 0;
      musicState.I = Math.min(musicState.I, musicSettings.calm); // the fight is over: drop the drums, let the chord ring
      musicState.boss = false;
      [62, 66, 69, 74].forEach((noteNumber, position) => note(bus, 'bell', time + position * 0.14, noteNumber + 12, musicSettings.gain.bell * 1.4));
      [50, 57, 62, 66].forEach((index) => note(bus, 'string', time, index, musicSettings.gain.string * 0.7, 2.8));
    },
    down(musicState, bus, time) {
      hit(bus, 'fallCluster', time, musicSettings.gain.cluster);
      hit(bus, 'gong', time, musicSettings.gain.gong * 0.6, 0.7);
      musicState.heat = 0;
    },
  };

  return { beat, sting: (musicState: MusicState, kind: Sting, time: number) => stings[kind]?.(musicState, musicState.pad.bus, time) };
}
