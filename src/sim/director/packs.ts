import type { Mix, World } from '../types.ts';
// The steady stream of the swarm: saved up and let loose as packs that march in together from world.front. Only a few machines
// still turn up alone (PACKS.stray).
import { PACKS } from '../../config/index.ts';
import { crowding, muster, spawnCrowd } from '../crowd.ts';
import { crowdSpot, headFor, roomToward, spawnPoint } from '../spawn.ts';
import { turnFront } from './assault.ts';

/**
 * world.packs: {pool: bodies saved up, strays, next: size the next pack leaves at (0: not drawn yet), left: packs before the side
 * changes, turn: how many have left world.heads}.
 */
export const newPacks = () => ({ pool: -1, strays: 0, next: 0, left: 0, turn: 0 });

/** A crowd of n around (x, y) that climbs out and marches at the player in step. */
export function sendPack(world: World, count: number, mix: Mix, positionX: number, positionY: number) {
  const radius = PACKS.spacing * Math.sqrt(count);
  muster(world, { n: count, over: PACKS.over, mix, place: () => crowdSpot(world, positionX, positionY, radius), opts: { emerge: PACKS.emerge, march: true } });
}

function setOff(world: World, count: number, mix: Mix, positionX: number, positionY: number) {
  const player = world.player;
  sendPack(world, count, mix, positionX, positionY);
  world.events.emit('pack', { a: Math.atan2(positionY - player.y, positionX - player.x), x: positionX, y: positionY, n: count });
}

/** Whom a pack is after: any of a convoy's carriers, so that it is pressed along all of its length, else the player. */
function quarry({ rng, trucks, player }: World) {
  const left = trucks.filter((truck) => truck.state === 'driving');
  return left.length ? rng.pick(left) : player;
}

/** The next pack sets off: from world.heads (headFor, the rest in turn), or a few in a row from world.front. */
function release(world: World, site: NonNullable<World['packs']>, count: number, mix: Mix) {
  const { rng, heads } = world;
  if (heads) return setOff(world, count, mix, ...headFor(world, () => heads[site.turn++ % heads.length]));
  if (site.left-- <= 0) {
    turnFront(world);
    site.left = rng.int(...PACKS.perSide) - 1;
  }
  const player = quarry(world), angle = world.front! + rng.range(-PACKS.jitter, PACKS.jitter), distance = Math.min(rng.range(...PACKS.dist), roomToward(world, angle, player));
  setOff(world, count, mix, player.x + Math.cos(angle) * distance, player.y + Math.sin(angle) * distance);
}

/** Save up `rate` machines a second from `mix`; every `size` ([least, most], before difficulty) of them set off as a pack. */
export function updatePacks(world: World, { rate, mix, size }: {rate: number, mix: Mix, size: readonly number[]}, deltaTime: number) {
  const packs = world.packs!, many = crowding(world, mix), flow = rate * many * deltaTime;
  packs.next ||= Math.round(world.rng.range(size[0], size[1]) * many);
  if (packs.pool < 0) packs.pool = packs.next * PACKS.head;
  packs.pool += flow * (1 - PACKS.stray);
  packs.strays += flow * PACKS.stray;
  if (packs.strays >= 1) {
    packs.strays--;
    spawnCrowd(world, 1, mix, () => spawnPoint(world, 'view'));
  }
  if (packs.pool < packs.next) return;
  packs.pool -= packs.next;
  release(world, packs, packs.next, mix);
  packs.next = 0;
}
