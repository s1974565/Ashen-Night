import type { Pair, Enemy, Resident, Residents, Inside, World } from './types.ts';
// People who wait to get away (world.residents, RESIDENTS): they go where whoever put them there sends them, wait, run from the swarm and from a strike that is about to come down, and die of a single
// hit. Whoever dies lies where they fell. It knows nothing of the place: that is director/exodus.ts. The crews who work on a site are people.ts.
//
// world.residents: null | {list [resident, ...], dead, alarms [{x, y, r, until}], bags, prams, next (id)}; a resident: {x, y, aim, v (u/s it moves at now), pace, path [[x, y], ...] still to go, there (it has arrived),
//   run (s for which it still runs), rx, ry (which way), down (s since it fell, or -1), dead, child, tall, coat (0..1), bag, sits, id, tag (whoever placed it may note something here),
//   kin (of a child: the grown-up it belongs to), how ('hand' | 'arms' | 'up': on the shoulders), lift (how high it is carried), pram (it pushes one)}. A child goes where its grown-up goes, falls with them when it is
//   carried, and is taken along by the next one near when it is not. No machine goes after one. Whoever runs takes a child up, and leaves the pram where it stands (prams: [[x, y, aim], ...]).
// bags: [[x, y], ...] what they dropped as they ran. world.stats: peopleLost, peopleStruck (of them by a strike of the player's).
// Events: residentsHit {x, y, n, by: 'strike' | 'swarm' | 'blast'}.
import { RESIDENTS as R } from '../config/index.ts';
import { dist2 } from '../core/math.ts';
import { countLost } from './people.ts';
import { resolveObstacles } from './terrain.ts';

export const openResidents = (world: World): Residents => (world.residents ??= { list: [], dead: 0, alarms: [], bags: [], prams: [], next: 1 });

/** Put one down at (x, y); `path`: the places it goes to, one after another. */
export function addResident(world: World, worldX: number, worldY: number, path: Pair[] = [], options: Partial<Resident> = {}) {
  const { rng } = world, all = openResidents(world);
  if (all.list.length >= R.most) return null;
  const child = !!options.child, resident = { x: worldX, y: worldY, aim: rng.range(-Math.PI, Math.PI), v: 0, pace: rng.range(...R.walk), path, there: !path.length, run: 0, rx: 0, ry: 0, down: -1, dead: false, hp: 1, radius: R.radius, child,
    tall: rng.range(...R.tall) * (child ? R.child.tall : 1), coat: rng.next(), bag: !child && rng.chance(R.bag), id: all.next++, tag: null, ...options };
  all.list.push(resident);
  return resident;
}

/** A child that belongs to `kin`, at their side or carried. */
export function addChild(world: World, kin: Resident | null, how = 'hand', options: Partial<Resident> = {}) {
  const resident = kin && addResident(world, kin.x, kin.y, [], { child: true, ...options });
  if (resident) Object.assign(resident, { kin, how, tag: 'kin', side: world.rng.chance(0.5) ? 1 : -1 });
  return resident;
}

export function send(resident: Resident, path: Pair[], pace = resident.pace) {
  resident.path = path;
  resident.there = !path.length;
  resident.pace = pace;
}

/** Everybody still alive within r of (x, y): how many; `fn` for each. */
export function residentsIn(world: World, worldX: number, worldY: number, radius: number, fn: ((person: Resident) => void) | null = null) {
  let count = 0;
  for (const resident of world.residents?.list ?? []) {
    if (resident.dead || dist2(resident.x, resident.y, worldX, worldY) > (radius + resident.radius) ** 2) continue;
    count++;
    fn?.(resident);
  }
  return count;
}

/** How many stand where test(x, y) is true. */
export const residentsWhere = (world: World, test: Inside) => world.residents?.list.reduce((count, resident) => count + (!resident.dead && test(resident.x, resident.y) ? 1 : 0), 0) ?? 0;

function die(world: World, resident: Resident, by: string) {
  resident.dead = true;
  resident.hp = 0;
  resident.down = 0;
  resident.v = 0;
  if (resident.lift) { resident.x += 7; resident.lift = 0; }
  world.residents!.dead++;
  countLost(world, by === 'strike');
}

/** With them falls whom they carry. */
function dieWith(world: World, resident: Resident, by: string) {
  die(world, resident, by);
  if (resident.carries && !resident.carries.dead && resident.carries.kin === resident && resident.carries.lift) die(world, resident.carries, by);
}

/** One of them is hit by a machine of the swarm. */
export function killResident(world: World, resident: Resident) {
  if (resident.dead || resident.child) return;
  dieWith(world, resident, 'swarm');
  world.events.emit('residentsHit', { x: resident.x, y: resident.y, n: 1, by: 'swarm' });
}

/** Whatever goes off at (x, y) kills everybody within r of it but those for whom safe(p); returns how many. */
export function hitResidents(world: World, worldX: number, worldY: number, radius: number, by: string, safe: (person: Resident) => unknown = () => false) {
  if (!world.residents) return 0;
  let count = 0;
  residentsIn(world, worldX, worldY, radius, (resident) => { if (!resident.dead && !safe(resident)) { dieWith(world, resident, by); count++; } });
  if (count) world.events.emit('residentsHit', { x: worldX, y: worldY, n: count, by });
  return count;
}

/** The nearest one to (x, y) within `reach`, or null. */
export function nearestResident(world: World, worldX: number, worldY: number, reach: number) {
  let best = null, bd = reach * reach;
  for (const resident of world.residents?.list ?? []) {
    const distanceSquared = resident.dead || resident.child ? Infinity : dist2(resident.x, resident.y, worldX, worldY);
    if (distanceSquared < bd) { bd = distanceSquared; best = resident; }
  }
  return best;
}

/** A strike or chain explosion is imminent. Wake people within earshot immediately. */
export function warnResidents(world: World, worldX: number, worldY: number, radius: number, until: number) {
  if (!world.residents) return;
  world.residents.alarms.push({ x: worldX, y: worldY, r: radius, until });
  const reach = (radius + R.fear.strike) ** 2;
  for (const resident of world.residents.list) {
    if (!resident.kin && !resident.dead && dist2(resident.x, resident.y, worldX, worldY) <= reach) resident.look = 0;
  }
}

/** Those within r of (x, y) go a few steps away from it, for so many s; they drop nothing and nobody else is frightened. */
export function stepBack(world: World, worldX: number, worldY: number, radius: number, time: number) {
  for (const resident of world.residents?.list ?? []) {
    const dx = resident.x - worldX, dy = resident.y - worldY, distance = Math.hypot(dx, dy) || 1;
    if (!resident.dead && resident.run <= 0 && distance < radius) Object.assign(resident, { run: time, rx: dx / distance, ry: dy / distance });
  }
}

/** What somebody is afraid of: a machine outside the line that holds only when it is close. */
const feared = ({ ward }: World, enemy: Enemy, distanceSquared: number) => distanceSquared < R.fear.beyond ** 2 || !ward || ward.broken || ward.inside(enemy.x, enemy.y);

/** Which way one runs, if it sees a reason to: out of a strike, and never toward the nearest machine. */
function lookAround(world: World, resident: Resident) {
  const reach = resident.path.length && resident.pace > R.hurry ? R.fear.enRoute : R.fear.enemy;
  let ax = 0, ay = 0, near: Enemy | null = null, nd = reach ** 2;
  world.forEnemiesNear(resident.x, resident.y, reach, (enemy) => {
    const distanceSquared = enemy.dead ? Infinity : dist2(enemy.x, enemy.y, resident.x, resident.y);
    if (distanceSquared < nd) { nd = distanceSquared; near = enemy; }
  });
  for (const alarm of world.residents!.alarms) {
    const dx = resident.x - alarm.x, dy = resident.y - alarm.y, distance = Math.hypot(dx, dy);
    if (world.time > alarm.until || distance > alarm.r + R.fear.strike) continue;
    if (!distance) { ax += Math.cos(resident.aim); ay += Math.sin(resident.aim); continue; }
    ax += dx / distance;
    ay += dy / distance;
  }
  const closest = near as Enemy | null;
  if (closest && feared(world, closest, nd)) {
    const dx = resident.x - closest.x, dy = resident.y - closest.y, distance = Math.hypot(dx, dy) || 1, kin = ax || ay ? 0.9 : 1;
    ax += (dx / distance) * kin;
    ay += (dy / distance) * kin;
  }
  const long = Math.hypot(ax, ay), all = world.residents!;
  if (!long) return;
  if (resident.run <= 0) {
    leavePram(world, resident);
    if (resident.bag) {
      resident.bag = false;
      if (all.bags.length < R.bags) all.bags.push([resident.x, resident.y]);
    }
  }
  resident.run = R.fear.calm;
  resident.rx = ax / long;
  resident.ry = ay / long;
}

/** The pram stays, whoever lay in it is taken up. */
export function leavePram(world: World, resident: Resident) {
  if (!resident.pram) return;
  resident.pram = false;
  world.residents!.prams.push([resident.x + Math.cos(resident.aim) * R.kin.pram, resident.y + Math.sin(resident.aim) * R.kin.pram, resident.aim + world.rng.range(-0.8, 0.8)]);
}

/** The next grown-up near a child whose own has fallen. */
function adopt(world: World, child: Resident) {
  let best = null, bd = R.kin.reach ** 2;
  for (const resident of world.residents!.list) {
    const distanceSquared = resident.dead || resident.child ? Infinity : dist2(resident.x, resident.y, child.x, child.y);
    if (distanceSquared < bd) { bd = distanceSquared; best = resident; }
  }
  if (best) Object.assign(child, { kin: best, how: 'arms' });
  return best;
}

/** A child goes where its grown-up goes. */
function follow(world: World, child: Resident, dt: number) {
  if (child.kin!.dead && !adopt(world, child)) { child.kin = null; return; }
  const { kin, side } = child as Resident & { kin: Resident; side: number }, KIN = R.kin, fast = kin.v > R.hurry;
  if (fast && child.how === 'up') child.how = 'arms';
  const small = child.tall < KIN.small, how = fast && small ? 'arms' : child.how, ca = Math.cos(kin.aim), sa = Math.sin(kin.aim), [on, off, lift] = KIN[how as 'arms' | 'up' | 'hand'];
  const worldX = kin.x + ca * on - sa * off * side, worldY = kin.y + sa * on + ca * off * side, dx = worldX - child.x, dy = worldY - child.y, distance = Math.hypot(dx, dy), step = (kin.v + 60) * dt;
  child.held = how;
  if (lift) kin.carries = child;
  child.lift = lift * kin.tall;
  child.v = lift ? 0 : distance > 1.5 ? Math.max(kin.v, 20) : kin.v;
  child.x = lift || distance < step ? worldX : child.x + (dx / distance) * step;
  child.y = lift || distance < step ? worldY : child.y + (dy / distance) * step;
  child.aim = lift || kin.v ? kin.aim : kin.aim + 0.5 * side;
  child.sits = !lift && !!kin.sits && !kin.v;
}

/** Out of the way of the player's machine. */
function giveWay({ player }: World, resident: Resident) {
  const dx = resident.x - player.x, dy = resident.y - player.y, distance = Math.hypot(dx, dy) || 1, by = player.radius + R.shy - distance;
  if (by <= 0 || player.mode === 'dropping') return;
  resident.x += (dx / distance) * by;
  resident.y += (dy / distance) * by;
}

function move(world: World, resident: Resident, dt: number) {
  const [tx, ty] = resident.path[0], dx = tx - resident.x, dy = ty - resident.y, distance = Math.hypot(dx, dy), step = resident.pace * dt;
  resident.aim = Math.atan2(dy, dx);
  resident.v = resident.pace;
  if (distance > step) {
    resident.x += (dx / distance) * step;
    resident.y += (dy / distance) * step;
    return;
  }
  resident.x = tx;
  resident.y = ty;
  resident.path.shift();
  resident.there = !resident.path.length;
}

export function updateResidents(world: World, dt: number) {
  const all = world.residents!;
  if (!all) return;
  const { w: width, h: height } = world.arena;
  if (all.alarms.length) all.alarms = all.alarms.filter((alarm) => alarm.until > world.time);
  for (const resident of all.list) {
    if (resident.dead) { resident.down += dt; continue; }
    if (resident.kin) { follow(world, resident, dt); if (resident.kin) continue; }
    resident.look = (resident.look ?? (resident.id % 16) / 16 * R.look) - dt;
    if (resident.look <= 0) { resident.look = R.look; lookAround(world, resident); }
    if (resident.run > 0) {
      resident.run -= dt;
      resident.v = R.run * (resident.child ? 0.8 : 1);
      resident.aim = Math.atan2(resident.ry, resident.rx);
      resident.x = Math.min(width - 30, Math.max(30, resident.x + resident.rx * resident.v * dt));
      resident.y = Math.min(height + 200, Math.max(30, resident.y + resident.ry * resident.v * dt));
      resolveObstacles(world.map, resident, resident.radius);
    } else if (resident.path.length) move(world, resident, dt);
    else resident.v = 0;
    giveWay(world, resident);
  }
}

/** Take out those who are gone for good (into a train, a house): pred(resident). */
export function removeResidents(world: World, pred: (person: Resident) => boolean) {
  const all = world.residents!;
  all.list = all.list.filter((resident) => !pred(resident));
}
