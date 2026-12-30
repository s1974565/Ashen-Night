// What of the land stands in the way of what the ship sends: the slopes of a valley, a dam (SHIP.reach.land). Shells and beams end there (sim/reach.js); what is set down comes in steeper, or higher, and over it.
import { SHIP } from '../config/index.js';
import { alongGate, behindGate } from '../core/gate.js';
import { lerp } from '../core/math.js';
import { onWay } from '../core/ship.js';
import { heightAt } from './terrain.js';

const { walls: WALLS, deep: DEEP, step: STEP, steep: STEEP, bends: BENDS, rises: RISES, near: NEAR } = SHIP.reach.land, LOOK = 0.03; // s between two looks at the way of a craft

const known = new WeakMap(); // by map: {top: the highest there is, walls [{x, y, rot, hw, hh, top}]}
function standing(map) {
  let s = known.get(map);
  if (s) return s;
  const walls = map.obstacles.filter((o) => WALLS.includes(o.kind)).map(({ x, y, rot, hw, hh, height }) => ({ x, y, rot, hw, hh, top: heightAt(map, x, y) + height }));
  s = { walls, top: Math.max(...walls.map((o) => o.top), map.height.data.reduce((most, h) => Math.max(most, h), -Infinity)) };
  known.set(map, s);
  return s;
}

const AT = { over: 0, free: 0 }; // scratch
/** How far over what is solid a point {x, y (up), z} is (`over`, < 0: inside it), and how far one can go on from there, over the ground, without meeting any (`free`): no slope is steeper than `steep`. */
function clearance(map, walls, { x, y, z }) {
  AT.over = y - heightAt(map, x, z);
  AT.free = AT.over / STEEP;
  for (const o of walls) if (o.top > y) {
    const d = Math.max(Math.abs(alongGate(o, x, z)) - o.hw, Math.abs(behindGate(o, x, z)) - o.hh);
    if (d < 0) AT.over = Math.min(AT.over, y - o.top);
    AT.free = Math.min(AT.free, d);
  }
  return AT;
}

/** The share of a way that ends at the height `y` at which it goes into the land, or null: farther than `deep` under it, for less is the ground of the place itself. at(u) gives its point {x, y (up), z}, `long`: how far it goes over the ground. */
export function intoLand(map, y, long, at) {
  const { top, walls } = standing(map);
  if (top - y <= DEEP) return null;
  let before = 0, high = 1;
  for (let k = 0; k < 7; k++) { const mid = (before + high) / 2; if (at(mid).y > top) before = mid; else high = mid; } // up there is nothing
  for (let u = before; u < 1; u = Math.min(1, u + Math.max(STEP, AT.free) / long)) {
    if (clearance(map, walls, at(u)).over < -DEEP) {
      let lo = before, hi = u;
      for (let k = 0; k < 5; k++) { const mid = (lo + hi) / 2; if (clearance(map, walls, at(mid)).over < -DEEP) hi = mid; else lo = mid; }
      return hi;
    }
    before = u;
  }
  return null;
}

const P = {}, bent = new WeakMap(); // scratch; by map: what was found for a way before
/** How much the way of a pod or a canister from `from` to (x, y) bends (SHIP.falls): as always, or as much more as brings it down over what stands before that place. */
export function bendOver(map, kind, from, x, y) {
  const usual = SHIP.falls[kind].bend, ground = heightAt(map, x, y), long = Math.hypot(from.x - x, from.z - y);
  if (standing(map).top - ground <= DEEP) return usual;
  let found = bent.get(map);
  if (!found) bent.set(map, (found = new Map()));
  const key = [kind, x.toFixed(), y.toFixed(), (from.x / 100).toFixed(), (from.z / 100).toFixed()].join();
  if (!found.has(key)) found.set(key, [usual, ...BENDS].find((bend) => intoLand(map, ground, long, (u) => onWay(kind, from, x, ground, y, u, P, bend)) === null) ?? BENDS.at(-1));
  return found.get(key);
}

/** How much higher (`rise`, core/ship.js) a craft has to fly than by itself on its way to or from the place {x, y}, to pass over the land around it with `room` under it. at(rise, t): where it is t s after it began, {x, y (up), z}; time: how long that takes. */
export function riseOver(map, { x, y }, room, time, at) {
  const { top, walls } = standing(map);
  if (top - heightAt(map, x, y) <= DEEP) return 0;
  const clear = (rise) => {
    for (let t = 0; t < time; t += LOOK) {
      const p = at(rise, t);
      if (Math.hypot(p.x - x, p.z - y) > NEAR && clearance(map, walls, p).over < room) return false;
    }
    return true;
  };
  return RISES.find(clear) ?? RISES.at(-1);
}
