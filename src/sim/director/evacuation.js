// The buses in which the people of Reedwater leave on the first night (EVACUATION, map.anchors.evacuation): each stands at its stop, sets off at its time and drives out by the south road,
// the last of them soon after the wall has broken. They are part of the place: nothing hunts them and nothing hits them, and nobody gets through one (sim/vehicles.js).
// world.evacuation: {buses [{x, y, aim, s (along the way), speed, leaves (at which time), state: stand | drive | gone}], doors}. Events: busLeaves {x, y, n}, lastBus {x, y} (nobody waits any more, and the wall is broken).
import { EVACUATION as E } from '../../config/index.js';
import { alongPoly, polyLength } from '../../core/geom.js';
import { clamp } from '../../core/math.js';

/** The place `beside` (to the right) the way at s along it, and which way it goes there. */
function along({ way, cum }, s, beside) {
  const { x, y, tx, ty } = alongPoly(way, cum, s);
  return { x: x - ty * beside, y: y + tx * beside, aim: Math.atan2(ty, tx) };
}

export function setupEvacuation(world) {
  const at = world.map.anchors.evacuation;
  if (!at) return;
  const road = { way: at.way, cum: polyLength(at.way) };
  world.evacuation = { ...at, ...road, long: road.cum.at(-1), buses: at.stops.map((s, i) => ({ ...along(road, s, E.curb), stop: s, s, speed: 0, leaves: E.stops[i][1], state: 'stand' })) };
}

/** How far a bus has come u s after it set off, and how fast it is. */
function drive(u) {
  const t = Math.min(u, E.speed / E.gain);
  return { far: (E.gain * t * t) / 2 + E.speed * Math.max(0, u - t), speed: E.gain * t };
}

function setOff(world, bus, n) {
  const { x, y } = bus;
  world.events.emit('busLeaves', { x, y, n });
  if (world.rampart?.broken && world.evacuation.buses.every((b) => b === bus || b.state !== 'stand')) world.events.emit('lastBus', { x, y });
}

export function updateEvacuation(world) {
  const e = world.evacuation;
  if (!e) return;
  for (const [n, bus] of e.buses.entries()) {
    const u = world.time - bus.leaves;
    if (bus.state === 'gone') continue;
    if (u > 0) {
      if (bus.state === 'stand') setOff(world, bus, n + 1);
      const { far, speed } = drive(u);
      Object.assign(bus, along(e, bus.stop + far, E.curb + (E.lane - E.curb) * clamp(far / E.over, 0, 1)), { s: bus.stop + far, speed, state: bus.stop + far > e.long - E.gone ? 'gone' : 'drive' });
    }
  }
}
