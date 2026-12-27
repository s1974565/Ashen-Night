// The planes of a pass, heard all along their way (core/flight.js): in from the ship, over the battlefield and off again, with their gun run or bombs.
import { planFlight } from '../../core/flight.js';
import { clamp, lerp } from '../../core/math.js';
import { jetRun } from '../../sim/salvo.js';

const here = {}; // scratch point on a way

/**
 * @param {{E: object, S: object, at: Function, ship: object, incoming: Function, defOf: Function}} ctx engine, SOUND, the voices of the strikes,
 *   the ship's sounds, the whistle of a shell, a strike's definition by its id
 */
export function createFlyby({ E, S, at, ship, incoming, defOf }) {
  const K = S.strikes, F = K.flyby;

  /**
   * What a plane sounds like where the listener stands, step by step from time `from` of its run to `to`: [[time, gain, pan, cut, rate], ...].
   * Where it comes in faster than its own sound, that part is not heard: what it makes later is there first.
   */
  function heard(way, from, to, start, pitch) {
    const c = S.space.speed, n = Math.ceil((to - from) / F.step);
    let next = Infinity;
    return Array.from({ length: n + 1 }, (_, k) => {
      const t = lerp(from, to, k / n), { x, y: h, z: y, dx, dy, dz } = way(t, 0, here);
      const s = E.locate(x, y, S.ranges.sky, false, h);
      const rx = x - E.L.x, ry = y - E.L.y, d = Math.hypot(rx, ry, h) || 1, toward = -(dx * rx + dz * ry + dy * h) / d; // closing speed
      return [start + t - from + d / c, s.gain, s.pan, s.cut, pitch * clamp(1 / (1 - toward / c), K.dopplerMin, K.dopplerMax)];
    }).reverse().filter(([time]) => time < next && (next = time)).reverse();
  }

  /** The engines of a pass over `run`, whose planes left the ship `out` s before it, from time `from` of it to `to`: doppler, propagation delay, pan and air absorption along the way. */
  function engines(id, run, out, from, to) {
    const plane = K.planes[id] ?? K.planes.strafe, v = E.voice({ prio: 6, bus: 'strikes', len: to - from + 2, er: 0.6, wet: 1.2 });
    if (!v) return;
    const { src } = E.sample(v, 'jetRoar', v.t, { loop: true, gain: K.jet * plane.gain, rate: plane.rate, dur: to - from + 2 });
    const g = v.spat.gain, p = v.pan.pan, f = v.lp.frequency, r = src.playbackRate;
    let last = 0;
    const steps = heard(planFlight(run, ship.place(), F.height, out), from, to, v.t, plane.rate);
    g.setValueAtTime(0, v.t);
    g.setValueAtTime(0, Math.max(v.t, steps[0][0] - F.fade));
    for (const [time, gain, pan, cut, rate] of steps) {
      g.linearRampToValueAtTime(gain, time);
      p.linearRampToValueAtTime(pan, time);
      f.linearRampToValueAtTime(cut, time);
      r.linearRampToValueAtTime(rate, time);
      last = Math.max(last, time);
    }
    g.linearRampToValueAtTime(0, last + F.fade);
  }

  /** The gun run or the bombs, from where the plane is when they fire. */
  function fire(ev, def) {
    const vx = (ev.x1 - ev.x0) / ev.dur, vy = (ev.y1 - ev.y0) / ev.dur, { lead } = ev, gx = ev.x0 + vx * lead, gy = ev.y0 + vy * lead;
    if (def.kind === 'airstrike') { // each bomb whistles down onto the point where it bursts
      for (let i = 0; i < def.count; i++) {
        incoming(gx + vx * i * def.interval, gy + vy * i * def.interval, lead + i * def.interval, { f0: 1300, f1: 450, bus: 'strikes' });
      }
      return;
    }
    const v = at(gx, gy, 'sky', 5, 3, { at: E.ac.currentTime + lead, lag: true, lagMax: 3, er: 1, wet: 1.3 });
    if (v) E.sample(v, 'gatling', v.t, { gain: K.gatling });
  }

  return {
    /** A pass of the strike at beacon `ev` begins in `wait` s: its planes come in. */
    comeIn: (ev, def, wait) => engines(ev.id, jetRun(ev, def), ev.flight + def.delay, -wait, 0),
    /** A pass has begun. */
    cross(ev) {
      const def = defOf(ev.id);
      if (!def) return;
      engines(ev.id, ev, def.delay, 0, ev.dur + F.after);
      fire(ev, def);
    },
  };
}
