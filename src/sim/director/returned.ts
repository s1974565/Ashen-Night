import type { World } from '../types.ts';
// The machines that lived through the breakthrough fight again on the last night (FINALE.returned). They come down in the village as it begins with what the ship adds to them (core/campaign/reserve.ts): squads in pods, the big ones first, and the tanks by carrier,
// and go to their places from there (stands.ts). It is all there is: nobody comes for one that falls.
// world.returning {crew: [type] still in the ship, those that come in pods, tanks: how many wait there for their carriers, at: s of the night at which the next drop goes, n: drops so far, told: what allyReturn says} | null.
// Events: allyReturn {x, y, n: how many came back, reserve: how many the ship adds, short: fewer came back than two squads} as the first go.
import { FINALE } from '../../config/index.ts';
import { NORTH } from '../../core/math.ts';
import { scaledForce } from '../../core/battle/heads.ts';
import { isShort, reserveFor } from '../../core/campaign/reserve.ts';
import { launchStrike } from '../calls.ts';
import { sendCarrier } from '../carriers.ts';
import { strengthOf } from '../squad/room.ts';

const RETURNED = FINALE.returned;

/** How many of each kind live, on the field or fetched from it by now (ferry.ts): {type: n}. */
export function standing(world: World) {
  const nearest = Object.fromEntries(RETURNED.order.map((type) => [type, world.fetched[type] ?? 0]));
  for (const ally of world.allies) if (!ally.dead && ally.type in nearest) nearest[ally.type]++;
  return nearest;
}

/** Those that live, as so many as they would be at the usual number of machines: so the story keeps them, and the last night makes of them what the player has set by then. */
export const survivors = (world: World) => Object.fromEntries(Object.entries(standing(world)).map(([type, count]) => [type, Math.round((count / world.swarm) * 100) / 100]));

/** Those that `came` back {type: n} (survivors) wait in the ship, and its reserve with them. */
export function setupReturn(world: World, came = {}) {
  const [back, reserve] = [came, reserveFor(came)].map((force) => scaledForce(force, world.swarm));
  const of = (type: string) => (back[type] ?? 0) + (reserve[type] ?? 0);
  world.returning = {
    crew: RETURNED.order.filter((type) => type !== RETURNED.carried).flatMap((type) => Array(of(type)).fill(type)), tanks: of(RETURNED.carried), at: RETURNED.first, n: 0,
    told: { n: strengthOf(back), reserve: strengthOf(reserve), short: isShort(came) },
  };
}

/** The village's square, where nobody of the swarm gets to. */
const squareOf = ({ arena: { w: width, h: height } }: World) => ({ x: RETURNED.square[0] * width, y: RETURNED.square[1] * height });

function sendTanks(world: World, count: number) {
  const { x: positionX, y: positionY } = squareOf(world);
  for (let index = 0; index < count; index++) {
    const [east, north] = RETURNED.tanks.at[index % RETURNED.tanks.at.length];
    sendCarrier(world, RETURNED.carried, positionX + east, positionY - north, NORTH, 'stand', true);
  }
}

function sendPods(world: World, region: NonNullable<World['returning']>) {
  const { x: positionX, y: positionY } = squareOf(world);
  if (!region.n) world.events.emit('allyReturn', { x: positionX, y: positionY, ...region.told });
  const [east, north] = RETURNED.at[region.n++ % RETURNED.at.length], force: Record<string, number> = {};
  for (const type of region.crew.splice(0, RETURNED.each)) force[type] = (force[type] ?? 0) + 1;
  if (strengthOf(force)) launchStrike(world, 'squad', positionX + east, positionY - north, 0, -1, { force, pods: Math.min(RETURNED.pods, strengthOf(force)), mode: 'stand', returned: true });
  region.at += RETURNED.every;
}

export function updateReturn(world: World) {
  const returning = world.returning;
  if (!returning) return;
  if (world.time >= returning.at && (returning.crew.length || !returning.n)) sendPods(world, returning);
  if (returning.tanks && world.time >= RETURNED.tanks.first) {
    sendTanks(world, returning.tanks);
    returning.tanks = 0;
  }
  if (returning.n && !returning.crew.length && !returning.tanks) world.returning = null;
}
