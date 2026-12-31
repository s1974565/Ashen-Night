import type { Mix, World } from '../types.ts';
import { PACKS, type Formation } from '../../config/index.ts';
import { muster } from '../crowd.ts';
import { planWave } from '../kinds.ts';
import { roomLeft } from '../enemies.ts';
import { crowdSpot, headFor, roomToward, spawnPoint } from '../spawn.ts';
import { turnFront } from './assault.ts';

/**
 * world.packs: {pool: points saved up, next: size the next pack leaves at (0: not drawn yet), left: packs before the side
 * changes, turn: how many have left world.heads}.
 */
export const newPacks = () => ({ pool: -1, next: 0, left: 0, turn: 0 });

function setOff(world: World, count: number, mix: Mix, positionX: number, positionY: number) {
  const radius = PACKS.spacing * Math.sqrt(count);
  const place = (index: number) => Math.floor((index + 1) * PACKS.stray) > Math.floor(index * PACKS.stray)
    ? spawnPoint(world, 'view') : crowdSpot(world, positionX, positionY, radius);
  muster(world, { n: count, over: PACKS.over, mix, place, opts: { emerge: PACKS.emerge, march: true } });
  const { player } = world;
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

/** Pack cadence is in points. Scale and draw only once, when a pack is ready. */
export function updatePacks(world: World, { rate, formation, size }: { rate: number; formation: Formation; size: readonly number[] }, deltaTime: number) {
  // The background stream yields to scheduled waves instead of accruing debt on a full field.
  if (world.queue.n || !roomLeft(world)) return;
  const packs = world.packs!;
  packs.next ||= Math.round(world.rng.range(size[0], size[1]));
  if (packs.pool < 0) packs.pool = packs.next * PACKS.head;
  packs.pool += rate * deltaTime;
  if (packs.pool < packs.next) return;
  packs.pool -= packs.next;
  const wave = planWave(world, packs.next, formation);
  release(world, packs, wave.n, wave.mix);
  packs.next = 0;
}
