// The carriers (sim/carriers.js): their engines from afar to the ground and away again, the thud as they set their load down or themselves, and the ramps of those with a hold.
import { carrierAt } from '../core/carrier.js';
import { clamp } from '../core/math.js';

const at = {};

/** @param {{E: object, S: object}} ctx engine and SOUND */
export function createCarriers({ E, S }) {
  const C = S.carrier, { rumble: R } = C, loops = new Map(); // carrier -> {h (loop), deep (the thunder under it), d (how far it was)}

  function hush({ h, deep }) {
    E.stopLoop(h, C.fade);
    E.stopLoop(deep, C.fade);
  }

  function follow(c, ship, dt) {
    carrierAt(c, ship, at);
    let l = loops.get(c);
    if (!E.alive(l?.h)) {
      const h = E.loop('dropshipEngine', { x: at.x, y: at.z, h: at.y, range: S.ranges.huge, prio: 5, level: C.engine, occlusion: false, er: 0.3 }, { fadeIn: C.fade });
      if (!h) return;
      const deep = E.loop(R.sample, { x: at.x, y: at.z, h: at.y, range: S.ranges.huge, prio: 4, level: 0, occlusion: false }, { fadeIn: C.fade, lp: R.cut });
      deep?.src.playbackRate.setValueAtTime(R.rate, E.ac.currentTime);
      loops.set(c, (l = { h, deep, d: null }));
    }
    const { v, src } = l.h, d = Math.hypot(at.x - E.L.x, at.z - E.L.y, at.y), speed = S.space.speed;
    const away = l.d === null || dt <= 0 ? 0 : (d - l.d) / dt;
    l.d = d;
    const share = at.push * (c.job === 'home' ? (c.hang > 0 && !c.ride ? C.waits : 1) : c.job === 'bring' ? 1 : C.fetches);
    v.x = at.x; v.y = at.z; v.h = at.y;
    v.level = C.engine * share;
    if (E.alive(l.deep)) Object.assign(l.deep.v, { x: at.x, y: at.z, h: at.y, level: R.level * share });
    src.playbackRate.setTargetAtTime(C.rate * clamp(speed / (speed + away), ...C.doppler), E.ac.currentTime, 0.12);
  }

  function play({ x, y }, samples, level) {
    const v = E.voice({ x, y, range: S.ranges.large, prio: 5, len: 4, er: 1 });
    if (!v) return;
    for (const [name, gain, rate, after] of samples) E.sample(v, name, v.t + after, { gain: gain * level, rate });
  }

  return {
    on: {
      carrierDown: (ev) => play(ev, C.down, ev.job === 'bring' ? 1 : C.fetches),
      rampMoves: (ev) => play(ev, C.ramp, 1),
    },
    update(world, dt) {
      for (const c of world.carriers) follow(c, world.ship, dt);
      for (const [c, l] of loops) if (!world.carriers.includes(c)) { hush(l); loops.delete(c); }
    },
    clear() { for (const l of loops.values()) hush(l); loops.clear(); },
  };
}
