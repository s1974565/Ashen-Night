// The first night in the settlement (sim/director/evacuation.js): the buses idle at their stops, let go their brakes and pull away.
import { lerp } from '../core/math.js';

/** @param {{E: object, S: object}} ctx engine and SOUND */
export function createEvacuation({ E, S }) {
  const V = S.evacuation, engines = new Map();
  const far = ({ x, y }) => Math.hypot(x - E.L.x, y - E.L.y);
  const once = (at, name, gain, rate, range) => {
    const v = E.voice({ x: at.x, y: at.y, range: S.ranges[range], prio: 4, len: 5, er: 0.9, wet: 1.2 });
    if (v) E.sample(v, name, v.t, { gain, rate });
  };

  function idle(buses) {
    const near = buses.filter((b) => b.state !== 'gone').sort((a, b) => far(a) - far(b)).slice(0, V.most);
    for (const b of near) {
      let h = engines.get(b);
      if (!E.alive(h)) {
        h = E.loop('truckEngine', { x: b.x, y: b.y, range: S.ranges.medium, prio: 2, level: V.engine, er: 0.6 });
        if (!h) continue;
        engines.set(b, h);
      }
      h.v.x = b.x; h.v.y = b.y;
      h.src.playbackRate.setTargetAtTime(lerp(...V.revs, Math.min(1, b.speed / V.full)), E.ac.currentTime, 0.4);
    }
    for (const [b, h] of engines) if (!near.includes(b)) { E.stopLoop(h, 0.8); engines.delete(b); }
  }

  return {
    on: { busLeaves: (ev) => once(ev, 'hydraulic', V.brakes, 0.8, 'medium') },
    update(w) {
      if (w.evacuation) idle(w.evacuation.buses);
    },
    clear() {
      for (const h of engines.values()) E.stopLoop(h, 0.3);
      engines.clear();
    },
  };
}
