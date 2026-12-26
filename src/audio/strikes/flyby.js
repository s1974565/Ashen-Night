// A plane's pass, from the ship over the battlefield and away: its engines, and its gun run or its bombs.
import { clamp, lerp } from '../../core/math.js';

/**
 * @param {{E: object, S: object, at: Function, incoming: Function, defOf: Function}} ctx engine, SOUND, the voices of the strikes,
 *   the whistle of a shell, a strike's definition by its id
 */
export function createFlyby({ E, S, at, incoming, defOf }) {
  const K = S.strikes;

  /** What the plane sounds like where the listener stands, step by step along its path: [[time, gain, pan, cut, rate], ...]. */
  function heard(ev, dur, vx, vy, from, pitch) {
    const N = K.flybySteps, c = S.space.speed, pts = [];
    for (let k = 0; k <= N; k++) {
      const u = k / N, px = lerp(ev.x0, ev.x1, u), py = lerp(ev.y0, ev.y1, u);
      const s = E.locate(px, py, S.ranges.sky, false, K.jetHeight);
      const dx = px - E.L.x, dy = py - E.L.y, d = Math.hypot(dx, dy, K.jetHeight);
      const toward = -(vx * dx + vy * dy) / d; // closing speed
      pts.push([from + u * dur + d / c, s.gain, s.pan, s.cut, pitch * clamp(1 / (1 - toward / c), K.dopplerMin, K.dopplerMax)]);
    }
    return pts;
  }

  /** The gun run or the bombs, from where the plane is when they fire; `start`: when the pass begins. */
  function fire(ev, def, vx, vy, start) {
    const speed = Math.hypot(vx, vy), { lead } = def.jet, t0 = lead / speed;
    const gx = ev.x0 + (vx / speed) * lead, gy = ev.y0 + (vy / speed) * lead;
    if (def.kind === 'airstrike') { // each bomb whistles down onto the point where it bursts
      for (let i = 0; i < def.count; i++) {
        incoming(gx + vx * i * def.interval, gy + vy * i * def.interval, t0 + i * def.interval, { f0: 1300, f1: 450 });
      }
      return;
    }
    const v = at(gx, gy, 'sky', 5, 3, { at: start + t0, lag: true, lagMax: 3, er: 1, wet: 1.3 });
    if (v) E.sample(v, 'gatling', v.t, { gain: K.gatling });
  }

  /** A plane crossing (x0,y0)→(x1,y1) over dur s: doppler, propagation delay, pan and air absorption along the path. */
  return function flyby(ev) {
    const def = defOf(ev.id), plane = K.planes[ev.id] ?? K.planes.strafe, dur = ev.dur || 2;
    const v = E.voice({ prio: 6, len: dur + 4, er: 0.6, wet: 1.2 });
    if (!v) return;
    const h = E.sample(v, 'jetRoar', v.t, { loop: true, gain: K.jet * plane.gain, rate: plane.rate, dur: dur + 3 });
    const vx = (ev.x1 - ev.x0) / dur, vy = (ev.y1 - ev.y0) / dur;
    const g = v.spat.gain, p = v.pan.pan, f = v.lp.frequency, r = h.src.playbackRate;
    let last = 0;
    g.setValueAtTime(0, v.t);
    for (const [ta, gain, pan, cut, rate] of heard(ev, dur, vx, vy, v.t, plane.rate)) {
      g.linearRampToValueAtTime(gain, ta);
      p.linearRampToValueAtTime(pan, ta);
      f.linearRampToValueAtTime(cut, ta);
      r.linearRampToValueAtTime(rate, ta);
      last = Math.max(last, ta);
    }
    g.linearRampToValueAtTime(0, last + 0.4);
    if (def?.kind === 'strafe' || def?.kind === 'airstrike') fire(ev, def, vx, vy, v.t);
  };
}
