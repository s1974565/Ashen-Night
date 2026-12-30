// The station after the night (AFTERMATH): what lies there stays, the last trains stand at their platforms, and once no machine is left near it people come out of the hall. Some sit down on what
// luggage there is, some go from one of those on the ground to the next and look for somebody, some kneel beside one; where the line has held they go to the barricades and wave.
// world.exodus.after: {out (how many have come), next (s to the next), quiet (s without a machine near)}. A resident's `after`: {does 'sit' | 'search' | 'kneel' | 'wave', rest}.
import { AFTERMATH as A } from '../../config/index.js';
import { addChild, addResident, send } from '../residents.js';
import { updateTrains } from './train.js';

/** A place beside one of those on the ground, or null. */
function beside(world) {
  const fallen = world.residents.list.filter((p) => p.dead);
  if (!fallen.length) return null;
  const { x, y } = world.rng.pick(fallen), a = world.rng.range(-Math.PI, Math.PI);
  return [x + Math.cos(a) * 12, y + Math.sin(a) * 12, a + Math.PI];
}

/** Behind the barricades, looking out. */
function atLine(world) {
  const { line, station: [hx, hy] } = world.map.anchors, k = world.rng.int(0, 3), [[ax, ay], [bx, by]] = [line[(k + line.length - 1) % line.length], line[k]], f = world.rng.range(0.1, 0.9);
  const x = ax + (bx - ax) * f, y = ay + (by - ay) * f, d = Math.hypot(x - hx, y - hy);
  return [x + ((hx - x) / d) * 60, y + ((hy - y) / d) * 60, Math.atan2(y - hy, x - hx)];
}

function goalOf(world, does) {
  const { rng } = world, [hx, hy] = world.map.anchors.station;
  if (does === 'wave') return atLine(world);
  const near = does === 'sit' ? null : beside(world);
  if (near) return near;
  const [fx, fy] = rng.pick(world.map.anchors.camps ?? [[hx, hy - 200]]), a = rng.range(-Math.PI, Math.PI), d = rng.range(24, 90);
  return [fx + Math.cos(a) * d, fy + Math.sin(a) * d * 0.8, a + Math.PI];
}

function comeOut(world) {
  const { rng, ward, exodus: e } = world, [hx, hy] = world.map.anchors.station, held = !ward?.broken, door = rng.chance(0.6) ? rng.range(-40, 40) : rng.pick([-1, 1]) * rng.range(150, 400), roll = rng.next();
  const does = held ? (roll < 0.5 ? 'wave' : roll < 0.8 ? 'sit' : 'search') : roll < 0.35 ? 'sit' : roll < 0.75 ? 'search' : 'kneel', p = addResident(world, hx + door, hy - 62, [], { bag: false });
  if (!p) return;
  const [x, y, aim] = goalOf(world, does);
  p.tag = 'after';
  p.after = { does, rest: 0, aim };
  send(p, [[hx + door, hy - 100], [x, y]], held ? 34 : rng.range(17, 26));
  if (rng.chance(A.child)) addChild(world, p, 'hand');
  e.hall--;
}

/** What each does once it is there. */
function act(world, p, dt) {
  const { after: a } = p;
  if (!p.there || p.run > 0) return;
  p.aim = a.aim;
  p.sits = a.does === 'sit' || a.does === 'kneel';
  p.waves = a.does === 'wave' && p.id % 2 === 0;
  if (a.does !== 'search' || (a.rest += dt) < A.look * (0.6 + (p.id % 5) * 0.2)) return;
  const [x, y, aim] = goalOf(world, 'search');
  Object.assign(a, { rest: 0, aim });
  send(p, [[x, y]]);
}

export function updateAftermath(world, dt) {
  const e = world.exodus;
  if (!world.dawn || !e) return;
  updateTrains(world, dt, false);
  const a = e.after ??= { out: 0, next: 0, quiet: 0 }, [hx, hy] = world.map.anchors.station;
  let near = 0;
  world.forEnemiesNear(hx, hy - 200, A.near, (m) => { if (!m.dead) near++; });
  a.quiet = near ? 0 : a.quiet + dt;
  for (const p of world.residents.list) if (p.after && !p.dead) act(world, p, dt);
  if (a.quiet < A.wait || a.out >= A.most || e.hall <= 0 || (a.next -= dt) > 0) return;
  a.next = A.every;
  for (let k = 0; k < A.each; k++, a.out++) comeOut(world);
}
