import type { Ally, World } from '../types.ts';
import type { Ferry, Load } from './types.ts';
// The machines of the player's side that are left once a night is won: carriers fetch them and leave with them, before the player or after, neither waits for the other. No more than FERRY.most are on
// the field at once; as one has lifted off the next comes down, until nobody is left. The light ones and the walkers go into a hold: they walk to its ramp and up, in two lanes (ferryhold.ts). A tank is
// taken by the grip that brings them, and so is whoever has not made it to the ramp in time, where it stands. Turrets stay, and so do the machines nobody has woken.
//
// world.ferry {queue [load], out [load] (on their way or on the ground), next (s until the next may set out), lifts (s until the next may lift off), look (s until it looks for more), sought ({load, seeks, crowded (another one with a hold was out as the search began)} | null: whose place is looked for), called}
// load {job 'hold' | 'grip', crew [ally] (still on the field), waited (s, for the swarm to go), carrier | null, and for a hold: state, t, way, lanes}
// ally.ai.booked: it has a place in one of the loads, and goes on with what it does until its carrier sets out; boards: it is on its way to a carrier, by ai.way as soon as that is known, and nothing else counts (sim/squad/brain.ts); nears: it is so near that it needs no way any more; lane: which one it goes up; stray: it has not made it, and is fetched where it stands.
// Events: ferryCall {n} (machines that are fetched, once, as the first carrier sets out).
import { ALLIES, CARRIER, ENEMIES, FERRY } from '../../config/index.ts';
import { dist2 } from '../../core/math.ts';
import { leaveField, sendHome } from '../allies.ts';
import { clearToLand, launch } from '../carriers.ts';
import { gripPlace, seekPlace } from './carrierplaces.ts';
import { createHold, fitsIn, updateHold } from './ferryhold.ts';

const isTank = (ally: Ally) => !!ALLIES[ally.type].heavyweight;
const newLoad = (job: string, crew: Ally[]) => ({ job, crew, waited: 0, carrier: null });

/** Share out those that nobody comes for yet: from the outside in, each load is whoever stands at the edge of them all and those nearest to it. */
function shareOut(world: World) {
  const free = world.allies.filter((ally) => !ally.dead && !ally.ai.booked), loads = [];
  for (const ally of free) ally.ai.booked = true;
  for (const ally of free) if (isTank(ally) || ally.ai.stray) loads.push(newLoad('grip', [ally]));
  let rest = free.filter((ally) => !isTank(ally) && !ally.ai.stray);
  while (rest.length) {
    const mx = rest.reduce((sum, ally) => sum + ally.x, 0) / rest.length, my = rest.reduce((sum, ally) => sum + ally.y, 0) / rest.length;
    const first = rest.reduce((far, ally) => (dist2(ally.x, ally.y, mx, my) > dist2(far.x, far.y, mx, my) ? ally : far)), room = fitsIn();
    const crew = rest.sort((ally, otherAlly) => dist2(ally.x, ally.y, first.x, first.y) - dist2(otherAlly.x, otherAlly.y, first.x, first.y)).filter((ally) => dist2(ally.x, ally.y, first.x, first.y) < FERRY.hold.reach ** 2 && room(ally));
    loads.push(newLoad('hold', crew));
    rest = rest.filter((ally) => !crew.includes(ally));
  }
  const { player: player } = world, off = ({ crew: [ally] }: Load) => dist2(ally.x, ally.y, player.x, player.y);
  return loads.sort((first, second) => off(first) - off(second)); // the player sees something of it
}

/** Is a machine of the swarm still about any of them? */
const isBeset = ({ enemies }: World, { crew, waited }: Load) => waited < FERRY.beset.time && enemies.some((enemy) => !enemy.dead && !ENEMIES[enemy.type].static && crew.some((ally) => dist2(enemy.x, enemy.y, ally.x, ally.y) < FERRY.beset.reach ** 2));

/** One with a grip sets out for the only machine of its load; a tank drives to where there is room to come down. */
function sendGrip(world: World, load: Load) {
  const { crew } = load, [ally] = crew, [positionX, positionY] = isTank(ally) ? gripPlace(world, ally) : [ally.x, ally.y];
  if (!clearToLand(world, positionX, positionY)) return;
  sendHome(world, crew, { x: positionX, y: positionY });
  load.carrier = launch(world, { job: 'grip', x: positionX, y: positionY, face: ally.facing, holds: true, hovered: 0, from: null });
}

/** One that has come with a grip takes its machine as soon as that stands under it. */
function updateGrip(world: World, load: Load, deltaTime: number) {
  const { carrier: carrier, crew: [ally] } = load;
  if (!ally || carrier!.t < CARRIER.arrive) return;
  load.waited += deltaTime;
  if (dist2(ally.x, ally.y, carrier!.x, carrier!.y) > FERRY.grip.near ** 2 && load.waited < FERRY.grip.time) return;
  leaveField(world, ally);
  Object.assign(carrier!, { type: ally.type, from: { x: ally.x, y: ally.y, z: carrier!.z, face: ally.facing, aim: ally.aim } });
  load.crew.length = 0;
}

const isOff = ({ carrier: carrier }: Load) => !carrier!.holds && carrier!.t > CARRIER.arrive + CARRIER.wait;

export function updateFerry(world: World, deltaTime: number) {
  const ferrys = (world.ferry ??= { queue: shareOut(world), out: [], next: 0, lifts: 0, look: FERRY.look, sought: null, called: false });
  ferrys.next -= deltaTime;
  ferrys.lifts -= deltaTime;
  if ((ferrys.look -= deltaTime) <= 0) {
    ferrys.look = FERRY.look;
    ferrys.queue.push(...shareOut(world));
  }
  for (const load of [...ferrys.queue, ...ferrys.out]) load.crew = load.crew.filter((ally) => !ally.dead);
  ferrys.queue = ferrys.queue.filter((load) => load.crew.length);
  if (ferrys.sought) ferrys.sought.load.crew = ferrys.sought.load.crew.filter((ally) => !ally.dead);
  ferrys.out = ferrys.out.filter((load) => !isOff(load));
  if ((ferrys.sought || (ferrys.queue.length && ferrys.next <= 0)) && ferrys.out.length < FERRY.most) sendNext(world, ferrys);
  for (const load of ferrys.out) {
    (load.job === 'grip' ? updateGrip : updateHold)(world, load, deltaTime);
    if (load.crew.length || !load.carrier!.holds || !isReady(load) || ferrys.lifts > 0) continue;
    load.carrier!.holds = false;
    ferrys.lifts = FERRY.apart;
  }
}

/** May it lift off: everybody aboard, and its ramp shut? */
const isReady = ({ job, state }: Load) => job === 'grip' || state === 'shut';

const hasHold = (ferry: Ferry) => ferry.out.some((load) => load.job === 'hold');

/** The next load in turn whose place is quiet gets its carrier, as soon as there is a place for that: until one is found, a few steps, it is `sought`. */
function sendNext(world: World, ferry: Ferry) {
  if (!ferry.sought) {
    const slot = ferry.queue.findIndex((load) => !isBeset(world, load));
    for (const load of ferry.queue) load.waited += FERRY.apart;
    ferry.next = FERRY.apart;
    if (slot < 0) return;
    const [load] = ferry.queue.splice(slot, 1);
    ferry.sought = { load, seeks: load.job === 'hold' ? seekPlace(world, load.crew) : null, crowded: hasHold(ferry) };
  }
  const { load, seeks, crowded } = ferry.sought;
  const { done, value: at } = seeks?.next() ?? { done: true };
  if (!done) return;
  ferry.sought = null;
  if (!load.crew.length) return;
  load.waited = 0;
  if (load.job === 'grip') sendGrip(world, load);
  else if (at) createHold(world, load, at);
  else return void ferry.queue.push(...(crowded || hasHold(ferry) ? [load] : load.crew.map((ally) => newLoad('grip', [ally])))); // where another stands now there will be room; without that they are fetched one by one
  if (!load.carrier) {
    ferry.queue.push(load);
    return;
  }
  ferry.out.push(load);
  ferry.next = FERRY.apart;
  if (ferry.called) return;
  ferry.called = true;
  world.events.emit('ferryCall', { n: world.allies.filter((ally) => !ally.dead).length });
}
