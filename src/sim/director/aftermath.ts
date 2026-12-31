import type { Exodus } from './types.ts';
import type { Pair, Resident, World } from '../types.ts';
// The station after the night (AFTERMATH): what lies there stays, the last trains stand at their platforms, and once no machine is left near it people come out of the hall. Some sit down on what
// luggage there is, some go from one of those on the ground to the next and look for somebody, some kneel beside one; where the line has held they go to the barricades and wave.
// world.exodus.after: {out (how many have come), next (s to the next), quiet (s without a machine near)}. A resident's `after`: {does 'sit' | 'search' | 'kneel' | 'wave', rest}.
import { AFTERMATH } from '../../config/index.ts';
import { addChild, addResident, send } from '../residents.ts';
import { updateTrains } from './train.ts';

/** A place beside one of those on the ground, or null. */
function beside(world: World) {
  const { residents } = world;
  if (!residents) return null;
  const fallen = residents.list.filter((resident) => resident.dead);
  if (!fallen.length) return null;
  const { x: positionX, y: positionY } = world.rng.pick(fallen), angle = world.rng.range(-Math.PI, Math.PI);
  return [positionX + Math.cos(angle) * 12, positionY + Math.sin(angle) * 12, angle + Math.PI];
}

/** Behind the barricades, looking out. */
function atLine(world: World, [hx, hy]: Pair) {
  const { line } = world.map.anchors;
  if (!line) throw new Error('Missing station perimeter');
  const slot = world.rng.int(0, 3);
  const [ax, ay] = line[(slot + line.length - 1) % line.length];
  const [bx, by] = line[slot];
  const factor = world.rng.range(0.1, 0.9);
  const positionX = ax + (bx - ax) * factor, positionY = ay + (by - ay) * factor, distance = Math.hypot(positionX - hx, positionY - hy);
  return [positionX + ((hx - positionX) / distance) * 60, positionY + ((hy - positionY) / distance) * 60, Math.atan2(positionY - hy, positionX - hx)];
}

function goalOf(world: World, station: Pair, does: string) {
  const { rng } = world, [hx, hy] = station;
  if (does === 'wave') return atLine(world, station);
  const near = does === 'sit' ? null : beside(world);
  if (near) return near;
  const [fx, fy] = rng.pick(world.map.anchors.camps ?? [[hx, hy - 200]]), angle = rng.range(-Math.PI, Math.PI), distance = rng.range(24, 90);
  return [fx + Math.cos(angle) * distance, fy + Math.sin(angle) * distance * 0.8, angle + Math.PI];
}

function comeOut(world: World, exodus: Exodus, station: Pair) {
  const { rng, ward } = world;
  const [hx, hy] = station;
  const held = !ward?.broken;
  const door = rng.chance(0.6) ? rng.range(-40, 40) : rng.pick([-1, 1]) * rng.range(150, 400);
  const roll = rng.next();
  const does = held ? (roll < 0.5 ? 'wave' : roll < 0.8 ? 'sit' : 'search') : roll < 0.35 ? 'sit' : roll < 0.75 ? 'search' : 'kneel';
  const point = addResident(world, hx + door, hy - 62, [], { bag: false });
  if (!point) return;
  const [positionX, positionY, aim] = goalOf(world, station, does);
  point.tag = 'after';
  point.after = { does, rest: 0, aim };
  send(point, [[hx + door, hy - 100], [positionX, positionY]], held ? 34 : rng.range(17, 26));
  exodus.hall--;
  if (exodus.hall && rng.chance(AFTERMATH.child) && addChild(world, point, 'hand')) exodus.hall--;
}

/** What each does once it is there. */
function act(world: World, station: Pair, resident: Resident, deltaTime: number) {
  const { after } = resident;
  if (!after || !resident.there || resident.run > 0) return;
  resident.aim = after.aim;
  resident.sits = after.does === 'sit' || after.does === 'kneel';
  resident.waves = after.does === 'wave' && resident.id % 2 === 0;
  if (after.does !== 'search' || (after.rest += deltaTime) < AFTERMATH.look * (0.6 + (resident.id % 5) * 0.2)) return;
  const [positionX, positionY, aim] = goalOf(world, station, 'search');
  Object.assign(after, { rest: 0, aim });
  send(resident, [[positionX, positionY]]);
}

export function updateAftermath(world: World, deltaTime: number) {
  const { exodus, residents } = world;
  const { station } = world.map.anchors;
  if (!world.dawn || !exodus || !residents || !station) return;
  updateTrains(world, deltaTime, false);
  const first = exodus.after ??= { out: 0, next: 0, quiet: 0 }, [hx, hy] = station;
  let near = 0;
  world.forEnemiesNear(hx, hy - 200, AFTERMATH.near, (enemy) => { if (!enemy.dead) near++; });
  first.quiet = near ? 0 : first.quiet + deltaTime;
  for (const resident of residents.list) if (!resident.dead) act(world, station, resident, deltaTime);
  if (first.quiet < AFTERMATH.wait || first.out >= AFTERMATH.most || exodus.hall <= 0 || (first.next -= deltaTime) > 0) return;
  first.next = AFTERMATH.every;
  for (let slot = 0; slot < AFTERMATH.each && exodus.hall > 0; slot++, first.out++) comeOut(world, exodus, station);
}
