// Adaptive score: a dark pad and sub that never stop, then layers that the threat switches on one by one
// (ostinato, taiko, hats, fills, strings and snare, horn stabs and anvil), a boss layer, and stingers for waves,
// the colossus, victory and the pilot falling; and a quiet piece for the time after a battle. This file keeps time and intensity.
import type { SoundContext } from './types.ts';
import { clamp } from '../core/math.ts';
import { createBand } from './music/band.ts';
import { openPad } from './music/pad.ts';

export { MUSIC_SAMPLES } from './music/instruments.ts';

export type MusicKind = 'combat' | 'story' | 'after';
export type Sting = 'wave' | 'horde' | 'surge' | 'boss' | 'won' | 'down';
export interface MusicState {
  kind: MusicKind; pad: ReturnType<typeof openPad>; held: boolean; I: number; target: number;
  heat: number; boss: boolean; step: number; next: number; last: number;
}

export function createMusic({ E: engine, S: sound }: SoundContext) {
  const musicSettings = sound.music, { ac: audioContext } = engine;
  const band = createBand({ E: engine, M: musicSettings });
  let musicState: MusicState | null = null, timer = 0; // m: the score that is on
  const lastSting = { kind: null as Sting | null, t: -1e9 };

  /** Start the score of the 'combat', of the time 'after' it, or of the 'story' (fades in; any score already playing fades out). */
  function start(kind: MusicKind) {
    const quiet = kind === 'after' ? musicSettings.after : null, time = audioContext.currentTime;
    stop(quiet?.over);
    musicState = {
      kind, pad: openPad({ ac: audioContext, M: musicSettings, out: engine.buses.music, over: quiet?.over, share: quiet?.pad }), held: false,
      I: 0, target: 0, heat: 0, boss: false, step: 0, next: time + 0.25, last: time,
    };
    timer = setInterval(schedule, musicSettings.tick);
  }

  function stop(over: number = musicSettings.fadeOut) {
    if (!musicState) return;
    clearInterval(timer);
    musicState.pad.close(over);
    musicState = null;
  }

  function schedule() {
    if (!musicState) return;
    const t0 = audioContext.currentTime, delta = clamp(t0 - musicState.last, 0, 0.5);
    musicState.last = t0;
    musicState.heat = Math.max(0, musicState.heat - musicSettings.heatDecay * delta);
    const goal = musicState.kind === 'combat' ? clamp(musicState.target + musicState.heat, 0, 1) : 0;
    musicState.I += clamp(goal - musicState.I, -musicSettings.fall * delta, musicSettings.rise * delta);
    musicState.pad.follow(musicState.I, musicState.boss, t0);
    const sixteenth = musicState.kind === 'after' ? 15 / musicSettings.after.bpm : 60 / musicSettings.bpm / 4 * (musicState.kind === 'story' ? 2 : 1);
    if (musicState.next < t0) musicState.next = t0 + 0.02;
    while (musicState.next < t0 + musicSettings.lookahead) {
      band.beat(musicState, musicState.next, musicState.step++, sixteenth);
      musicState.next += sixteenth;
    }
  }

  /** A stinger on the score bus, right now (the same one again within SOUND.music.stingGap is dropped). */
  function sting(kind: Sting) {
    if (!musicState) return;
    const time = audioContext.currentTime + 0.02;
    if (kind === lastSting.kind && time - lastSting.t < musicSettings.stingGap) return;
    lastSting.kind = kind;
    lastSting.t = time;
    band.sting(musicState, kind, time);
  }

  /** Step back while the game is paused; the next score starts at its full level again. */
  function hold(on: boolean) {
    if (!musicState || musicState.held === on) return;
    musicState.held = on;
    musicState.pad.setLevel(on ? musicSettings.held : 1);
  }

  return {
    start, sting, hold,
    stop: () => stop(),
    get kind() { return musicState?.kind ?? null; },
    /** Score intensity (0..1) that the world calls for. */
    setThreat(value: number) { if (musicState) musicState.target = value; },
    setBoss(value: boolean) { if (musicState) musicState.boss = value; },
    /** Events warm the score. */
    heat(type: string) { const heat: Record<string, number> = musicSettings.heat, heatStep = heat[type]; if (musicState && heatStep) musicState.heat = Math.min(1, musicState.heat + heatStep); },
    tick: schedule,
    get intensity() { return musicState ? musicState.I : 0; },
  };
}
