// Adaptive score: a dark pad and sub that never stop, then layers that the threat switches on one by one
// (ostinato, taiko, hats, fills, strings and snare, horn stabs and anvil), a boss layer, and stingers for waves,
// the colossus, victory and the pilot falling; and a quiet piece for the time after a battle. This file keeps time and intensity.
import { clamp } from '../core/math.js';
import { createBand } from './music/band.js';
import { openPad } from './music/pad.js';

export { MUSIC_SAMPLES } from './music/instruments.js';

/**
 * @param {{E: object, S: object}} ctx
 */
export function createMusic({ E, S }) {
  const M = S.music, { ac } = E;
  const band = createBand({ E, M });
  let m = null, timer = 0; // m: the score that is on
  const lastSting = { kind: null, t: -1e9 };

  /** Start the score of the 'combat', of the time 'after' it, or of the 'story' (fades in; any score already playing fades out). */
  function start(kind) {
    const quiet = kind === 'after' ? M.after : null, t = ac.currentTime;
    stop(quiet?.over);
    m = {
      kind, pad: openPad({ ac, M, out: E.buses.music, over: quiet?.over, share: quiet?.pad }), held: false,
      I: 0, target: 0, heat: 0, boss: false, step: 0, next: t + 0.25, last: t,
    };
    timer = setInterval(schedule, M.tick);
  }

  function stop(over = M.fadeOut) {
    if (!m) return;
    clearInterval(timer);
    m.pad.close(over);
    m = null;
  }

  function schedule() {
    if (!m) return;
    const t0 = ac.currentTime, dt = clamp(t0 - m.last, 0, 0.5);
    m.last = t0;
    m.heat = Math.max(0, m.heat - M.heatDecay * dt);
    const goal = m.kind === 'combat' ? clamp(m.target + m.heat, 0, 1) : 0;
    m.I += clamp(goal - m.I, -M.fall * dt, M.rise * dt);
    m.pad.follow(m.I, m.boss, t0);
    const sixteenth = m.kind === 'after' ? 15 / M.after.bpm : 60 / M.bpm / 4 * (m.kind === 'story' ? 2 : 1);
    if (m.next < t0) m.next = t0 + 0.02;
    while (m.next < t0 + M.lookahead) {
      band.beat(m, m.next, m.step++, sixteenth);
      m.next += sixteenth;
    }
  }

  /** A stinger on the score bus, right now (the same one again within SOUND.music.stingGap is dropped). */
  function sting(kind) {
    if (!m) return;
    const t = ac.currentTime + 0.02;
    if (kind === lastSting.kind && t - lastSting.t < M.stingGap) return;
    lastSting.kind = kind;
    lastSting.t = t;
    band.sting(m, kind, t);
  }

  /** Step back while the game is paused; the next score starts at its full level again. */
  function hold(on) {
    if (!m || m.held === on) return;
    m.held = on;
    m.pad.setLevel(on ? M.held : 1);
  }

  return {
    start, sting, hold,
    stop: () => stop(),
    get kind() { return m?.kind ?? null; },
    /** Score intensity (0..1) that the world calls for. */
    setThreat(v) { if (m) m.target = v; },
    setBoss(v) { if (m) m.boss = v; },
    /** Events warm the score. */
    heat(type) { const h = M.heat[type]; if (m && h) m.heat = Math.min(1, m.heat + h); },
    tick: schedule,
    get intensity() { return m ? m.I : 0; },
  };
}
