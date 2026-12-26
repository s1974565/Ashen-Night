// What the swarm throws at you: each attack has a tell that is heard before it lands.
import { ENEMIES } from '../../config/index.js';
import { lerp } from '../../core/math.js';
import { THORN_CHARGE } from './samples.js';

/**
 * @param {{E: object, S: object, at: Function, giants: object}} ctx engine, SOUND, the voices of the creatures, the giants
 */
export function createAttacks({ E, S, at, giants }) {
  const C = S.creatures;

  /** Incoming falling whistle with a doppler-like fall, ending as the shell lands at (x, y) after `t` s. */
  function incoming(x, y, t, { f0 = 1900, f1 = 520, gain = C.whistle, color = 'sine' } = {}) {
    const len = Math.min(t, S.strikes.whistle);
    const v = E.voice({ x, y, range: S.ranges.large, prio: 4, len: t + 0.2, at: E.ac.currentTime + t - len, er: 0.2, occlusion: false });
    if (!v) return;
    const end = v.t + len;
    const o = E.tone(v, v.t, 0.05, { freq: f0, type: color, peak: gain, attack: len });
    o.osc.frequency.cancelScheduledValues(v.t);
    o.osc.frequency.setValueAtTime(f0 * (0.97 + Math.random() * 0.06), v.t);
    o.osc.frequency.exponentialRampToValueAtTime(f1, end);
    E.noise(v, v.t, 0.06, { color: 'pink', freq: 500, peak: gain * 1.6, attack: len, sweep: 6 }); // air rush
  }

  /** A mine's fuse: pairs of clacks, faster and higher until it blows. */
  function mineFuse(ev) {
    const { gain, pairs, rate } = C.mineFuse, v = at(ev.x, ev.y, 'medium', 4, ev.t + 0.1);
    if (!v) return;
    for (let i = 0; i < pairs; i++) {
      const u = i / pairs;
      E.sample(v, 'mineTick', v.t + ev.t * (1 - (1 - u) ** 1.6), { gain, rate: lerp(rate[0], rate[1], u), vary: 0 });
    }
  }

  /** A bomber about to burst: thin ticks that hurry under a rising whine. */
  function bomberFuse(ev) {
    const T = ev.t || 1, v = at(ev.x, ev.y, 'medium', 4, T + 0.2);
    if (!v) return;
    for (let i = 0; i < C.fuseTicks; i++) E.sample(v, 'fuseTick', v.t + T * (1 - (1 - i / C.fuseTicks) ** 1.8), { gain: C.fuse });
    E.tone(v, v.t, 0.05, { freq: 700, type: 'sawtooth', peak: C.fuse * 0.15, attack: T, slide: 3.4 });
    E.noise(v, v.t, 0.05, { freq: 4000, type: 'highpass', peak: C.fuse * 0.3, attack: T });
  }

  return {
    incoming,
    on: {
      leap(ev) {
        const v = at(ev.x, ev.y, 'medium', 3, 0.8);
        if (v) E.sample(v, 'leaperShriek', v.t, { gain: C.leap });
      },
      enemyShot(ev) {
        if (ev.enemy === 'spitter') {
          const v = at(ev.x, ev.y, 'medium', 2, 0.8);
          if (v) E.sample(v, 'spitLaunch', v.t, { gain: C.spit });
        } else if (ev.enemy === 'mortar' || (ev.lob && C.giants[ev.enemy])) {
          const v = at(ev.x, ev.y, 'large', 3, 1.2, { er: 0.9 });
          if (v) E.sample(v, 'mortarThoomp', v.t, { gain: C.mortar, rate: C.giants[ev.enemy]?.lobRate ?? 1 });
        } else if (ev.enemy === 'thorn') {
          const v = at(ev.x, ev.y, 'medium', 2.5, 0.3, { er: 0.5 });
          if (v) E.sample(v, 'thornShot', v.t, { gain: C.thorn.shot });
        } else {
          const v = at(ev.x, ev.y, 'medium', 2.5, 0.6, { er: 0.5 });
          if (v) E.sample(v, 'reaverBolt', v.t, { gain: C.bolt });
        }
      },
      fuse: (ev) => (ev.enemy === 'mine' ? mineFuse : bomberFuse)(ev),
      charge(ev) {
        if (ev.phase === 'windup') {
          const v = at(ev.x, ev.y, 'large', 4, 1.6);
          if (v) E.sample(v, 'chargerBellow', v.t, { gain: C.bellow });
        } else if (ev.enemy === 'thorn') {
          const v = at(ev.x, ev.y, 'large', 4, 1);
          if (v) E.sample(v, 'thornCharge', v.t, { gain: C.thorn.charge, rate: THORN_CHARGE / ENEMIES.thorn.aim, vary: 0 });
        } else if (ev.phase === 'dash') {
          const v = E.voice({ x: ev.x, y: ev.y, range: S.ranges.large, prio: 4, len: 1, er: 0.6, track: true });
          if (!v) return;
          E.sample(v, 'stampede', v.t, { gain: C.stampede, loop: true, dur: ENEMIES.charger.dashTime, fadeOut: 0.15 });
          E.sample(v, 'subThump', v.t, { gain: C.stampede * 0.6, rate: 0.7 });
        } else {
          const v = at(ev.x, ev.y, 'small', 1, 0.3);
          if (v) E.sample(v, 'beetleClick', v.t, { gain: 0.3, rate: 0.7, dur: 0.2 });
        }
      },
      telegraph(ev) {
        const t = ev.t || 1;
        switch (ev.source) {
          case 'shell': return incoming(ev.x, ev.y, t);
          case 'barrage': return incoming(ev.x, ev.y, t, { f0: 900, f1: 260, color: 'triangle', gain: C.whistle * 1.2 });
          case 'spit': return incoming(ev.x, ev.y, t, { f0: 700, f1: 380, color: 'triangle', gain: C.whistle * 0.7 });
          case 'slam': return giants.slam(ev, t);
          case 'beam': return giants.beam(ev, t);
          default:
        }
      },
    },
  };
}
