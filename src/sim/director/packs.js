// The steady stream of the swarm: saved up and let loose as packs that march in together from world.front. Only a few machines
// still turn up alone (PACKS.stray).
import { PACKS } from '../../config/index.js';
import { crowding, muster, spawnCrowd } from '../crowd.js';
import { crowdSpot, headFor, roomToward, spawnPoint } from '../spawn.js';
import { turnFront } from './assault.js';

/**
 * world.packs: {pool: bodies saved up, strays, next: size the next pack leaves at (0: not drawn yet), left: packs before the side
 * changes, turn: how many have left world.heads}.
 */
export const newPacks = () => ({ pool: -1, strays: 0, next: 0, left: 0, turn: 0 });

/** A crowd of n around (x, y) that climbs out and marches at the player in step. */
export function sendPack(world, n, mix, x, y) {
  const r = PACKS.spacing * Math.sqrt(n);
  muster(world, { n, over: PACKS.over, mix, place: () => crowdSpot(world, x, y, r), opts: { emerge: PACKS.emerge, march: true } });
}

function setOff(world, n, mix, x, y) {
  const p = world.player;
  sendPack(world, n, mix, x, y);
  world.events.emit('pack', { a: Math.atan2(y - p.y, x - p.x), x, y, n });
}

/** Whom a pack is after: any of a convoy's carriers, so that it is pressed along all of its length, else the player. */
function quarry({ rng, trucks, player }) {
  const left = trucks.filter((t) => t.state === 'driving');
  return left.length ? rng.pick(left) : player;
}

/** The next pack sets off: from world.heads (headFor, the rest in turn), or a few in a row from world.front. */
function release(world, s, n, mix) {
  const { rng, heads } = world;
  if (heads) return setOff(world, n, mix, ...headFor(world, () => heads[s.turn++ % heads.length]));
  if (s.left-- <= 0) {
    turnFront(world);
    s.left = rng.int(...PACKS.perSide) - 1;
  }
  const p = quarry(world), a = world.front + rng.range(-PACKS.jitter, PACKS.jitter), d = Math.min(rng.range(...PACKS.dist), roomToward(world, a, p));
  setOff(world, n, mix, p.x + Math.cos(a) * d, p.y + Math.sin(a) * d);
}

/** Save up `rate` machines a second from `mix`; every `size` ([least, most], before difficulty) of them set off as a pack. */
export function updatePacks(world, { rate, mix, size }, dt) {
  const s = world.packs, many = crowding(world, mix), flow = rate * many * dt;
  s.next ||= Math.round(world.rng.range(...size) * many);
  if (s.pool < 0) s.pool = s.next * PACKS.head;
  s.pool += flow * (1 - PACKS.stray);
  s.strays += flow * PACKS.stray;
  if (s.strays >= 1) {
    s.strays--;
    spawnCrowd(world, 1, mix, () => spawnPoint(world, 'view'));
  }
  if (s.pool < s.next) return;
  s.pool -= s.next;
  release(world, s, s.next, mix);
  s.next = 0;
}
