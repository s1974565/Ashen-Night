import type { World } from '../types.ts';
// The valleys through which the giants of the swarm walk in from beyond the border (map.passes), where there is no tide.
import { GIANT } from '../../config/index.ts';
import { dist, dist2 } from '../../core/math.ts';
import { spawnEnemy } from '../enemies.ts';
import { borderPoint } from '../spawn.ts';

/** The valleys, the nearest to (x, y) first. */
const waysNear = (world: World, positionX: number, positionY: number) => [...world.map.passes ?? []].sort((pass, otherPass) => dist2(pass.x, pass.y, positionX, positionY) - dist2(otherPass.x, otherPass.y, positionX, positionY));

/** The mouths of the `count` valleys nearest to where the swarm comes from, each once, for as many giants that come from different sides; fewer where there are not so many. */
export function pickWays(world: World, count: number) {
  const first = pickWay(world);
  return [first, ...waysNear(world, first.x, first.y).filter((way) => way.x !== first.x || way.y !== first.y)].slice(0, count);
}

/** The mouth of its valley {x, y, dx, dy (outward)}: where the swarm comes from if that is set, elsewhere any that is far enough off. */
export function pickWay(world: World) {
  const player = world.player, { w: width, h: height } = world.arena, passes = world.map.passes ?? [];
  if (passes.length && world.heads) {
    const mid = (axis: number) => world.heads!.reduce((sum, head) => sum + head[axis], 0) / world.heads!.length;
    return waysNear(world, mid(0), mid(1))[0];
  }
  const far = passes.filter((pass) => dist(pass.x, pass.y, player.x, player.y) > GIANT.way.minDist);
  if (far.length) return world.rng.pick(far);
  let spot = borderPoint(world);
  for (let index = 0; index < 20 && dist(...spot, player.x, player.y) < GIANT.way.minDist; index++) spot = borderPoint(world);
  const [positionX, positionY] = spot, sides = [[positionX, -1, 0], [width - positionX, 1, 0], [positionY, 0, -1], [height - positionY, 0, 1]];
  const [, dx, dy] = sides.reduce((values, otherValues) => (otherValues[0] < values[0] ? otherValues : values));
  return { x: positionX, y: positionY, dx, dy };
}

/** Who walks in together (e.party): {here (one of them is on the field, or is to be spoken of wherever they are), told (it has been said), far (what to say when they are seen on the horizon, or null)}. */
export const partyOf = (far: {enemy:string, n:number, as:string} | null = null, here: boolean = false) => ({ here, told: false, far });

/** `count` of them through that valley, a party: side by side, none in step with the next, or at `places` [[how far beyond the border, how far to the right of the middle of the valley as one looks out of it]]. They are returned. */
export function strideIn(
  world: World, type: string, count: number,
  { places = null, party = partyOf() }: {places?: readonly (readonly number[])[] | null, party?: ReturnType<typeof partyOf>} = {}
) {
  const { x: positionX, y: positionY, dx, dy } = pickWay(world), { out: [least], apart, behind } = GIANT.way, facing = Math.atan2(-dy, -dx), { rng } = world;
  const placeOf = (slot: number) => (places?.[slot] ?? [least + rng.next() * behind * (count - 1), (slot - (count - 1) / 2) * apart + rng.range(-0.2, 0.2) * apart]);
  return Array.from({ length: count }, (_, index) => {
    const [out, beside] = placeOf(index);
    return Object.assign(spawnEnemy(world, type, positionX + dx * out - dy * beside, positionY + dy * out + dx * beside, { abroad: true }), { facing, party });
  });
}
