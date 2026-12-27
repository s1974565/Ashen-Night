// The carriers (sim/carriers.js): their engines from afar to the ground and away again, and the thud as they set their load down.
import { carrierAt } from '../core/carrier.js';
import { shipOver } from '../core/ship.js';
import { clamp } from '../core/math.js';

const at = {};

/** @param {{E: object, S: object}} ctx engine and SOUND */
export function createCarriers({ E, S }) {
  const C = S.carrier, loops = new Map(); // carrier -> {h (loop), d (how far it was)}

  function follow(c, ship, dt) {
    carrierAt(c, ship, at);
    let l = loops.get(c);
    if (!E.alive(l?.h)) {
      const h = E.loop('dropshipEngine', { x: at.x, y: at.z, h: at.y, range: S.ranges.huge, prio: 5, level: C.engine, occlusion: false, er: 0.3 }, { fadeIn: C.fade });
      if (!h) return;
      loops.set(c, (l = { h, d: null }));
    }
    const { v, src } = l.h, d = Math.hypot(at.x - E.L.x, at.z - E.L.y, at.y), speed = S.space.speed;
    const away = l.d === null || dt <= 0 ? 0 : (d - l.d) / dt;
    l.d = d;
    v.x = at.x; v.y = at.z; v.h = at.y;
    v.level = C.engine * at.push;
    src.playbackRate.setTargetAtTime(C.rate * clamp(speed / (speed + away), ...C.doppler), E.ac.currentTime, 0.12);
  }

  return {
    on: {
      carrierDown(ev) {
        const v = E.voice({ x: ev.x, y: ev.y, range: S.ranges.large, prio: 5, len: 4, er: 1 });
        if (!v) return;
        for (const [name, gain, rate, after] of C.down) E.sample(v, name, v.t + after, { gain, rate });
      },
    },
    update(world, dt) {
      for (const c of world.carriers) follow(c, shipOver(world.arena), dt);
      for (const [c, { h }] of loops) if (!world.carriers.includes(c)) { E.stopLoop(h, C.fade); loops.delete(c); }
    },
    clear() { for (const { h } of loops.values()) E.stopLoop(h, C.fade); loops.clear(); },
  };
}
