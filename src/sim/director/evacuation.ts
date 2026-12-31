import type { World } from '../types.ts';
import type { Bus, Evacuation } from './types.ts';
// Reedwater's first night. The passengers and the timetable share a clock. Driving uses real simulation seconds.
import { EVACUATION } from '../../config/index.ts';
import { alongPoly, polyLength } from '../../core/geom.ts';
import { clamp } from '../../core/math.ts';

/** The place `beside` (to the right) the way at s along it, and which way it goes there. */
function along({ way, cum }: Pick<Evacuation, "way" | "cum">, distanceAlong: number, beside: number) {
  const { x: positionX, y: positionY, tx, ty } = alongPoly(way, cum, distanceAlong);
  return { x: positionX - ty * beside, y: positionY + tx * beside, aim: Math.atan2(ty, tx) };
}

export function setupEvacuation(world: World) {
  const at = world.map.anchors.evacuation;
  if (!at) return;
  const road = { way: at.way, cum: polyLength(at.way) };
  world.evacuation = {
    ...at, ...road, long: road.cum.at(-1)!, alarmAt: null, boardingTime: 0,
    buses: at.stops.map((distanceAlong, index) => ({ ...along(road, distanceAlong, EVACUATION.curb), stop: distanceAlong, s: distanceAlong, speed: 0, leaves: EVACUATION.stops[index][1], state: 'stand' }))
  };
}

function drive(seconds: number, { speed, gain }: { speed: number; gain: number }) {
  const accelerating = Math.min(seconds, speed / gain);
  return { far: (gain * accelerating * accelerating) / 2 + speed * (seconds - accelerating), speed: gain * accelerating };
}

function setOff(world: World, bus: Bus, count: number) {
  const { x: positionX, y: positionY } = bus;
  world.events.emit('busLeaves', { x: positionX, y: positionY, n: count });
  if (world.rampart?.broken && world.evacuation!.buses.every((otherBus) => otherBus === bus || otherBus.state !== 'stand')) world.events.emit('lastBus', { x: positionX, y: positionY });
}

export function updateEvacuation(world: World) {
  const evacuation = world.evacuation;
  if (!evacuation) return;
  if (evacuation.alarmAt === null && world.rampart?.said.has('surge')) evacuation.alarmAt = world.time;
  const { alarmAt } = evacuation, { rush } = EVACUATION;
  evacuation.boardingTime = alarmAt === null ? world.time : alarmAt + (world.time - alarmAt) * rush.pace;
  for (const [count, bus] of evacuation.buses.entries()) {
    if (bus.state === 'gone') continue;
    // A bus already on the road keeps its original departure time and acceleration.
    const urgent = alarmAt !== null && bus.leaves >= alarmAt;
    const seconds = urgent ? (evacuation.boardingTime - bus.leaves) / rush.pace : world.time - bus.leaves;
    if (seconds > 0) {
      if (bus.state === 'stand') setOff(world, bus, count + 1);
      const { far, speed } = drive(seconds, urgent ? rush : EVACUATION);
      Object.assign(
        bus,
        along(evacuation, bus.stop + far, EVACUATION.curb + (EVACUATION.lane - EVACUATION.curb) * clamp(far / EVACUATION.over, 0, 1)),
        { s: bus.stop + far, speed, state: bus.stop + far > evacuation.long - EVACUATION.gone ? 'gone' : 'drive' }
      );
    }
  }
}
