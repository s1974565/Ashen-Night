// The valleys through which the giants of the swarm walk in from beyond the border (map.passes), where there is no tide.
import { GIANT } from '../../config/index.js';
import { dist, dist2 } from '../../core/math.js';
import { spawnEnemy } from '../enemies.js';
import { borderPoint } from '../spawn.js';

/** The valleys, the nearest to (x, y) first. */
const waysNear = (world, x, y) => [...world.map.passes ?? []].sort((a, b) => dist2(a.x, a.y, x, y) - dist2(b.x, b.y, x, y));

/** The mouths of the `count` valleys nearest to where the swarm comes from, each once, for as many giants that come from different sides; fewer where there are not so many. */
export function pickWays(world, count) {
  const first = pickWay(world);
  return [first, ...waysNear(world, first.x, first.y).filter((way) => way.x !== first.x || way.y !== first.y)].slice(0, count);
}

/** The mouth of its valley {x, y, dx, dy (outward)}: where the swarm comes from if that is set, elsewhere any that is far enough off. */
export function pickWay(world) {
  const p = world.player, { w, h } = world.arena, passes = world.map.passes ?? [];
  if (passes.length && world.heads) {
    const mid = (axis) => world.heads.reduce((sum, head) => sum + head[axis], 0) / world.heads.length;
    return waysNear(world, mid(0), mid(1))[0];
  }
  const far = passes.filter((q) => dist(q.x, q.y, p.x, p.y) > GIANT.way.minDist);
  if (far.length) return world.rng.pick(far);
  let spot = borderPoint(world);
  for (let i = 0; i < 20 && dist(...spot, p.x, p.y) < GIANT.way.minDist; i++) spot = borderPoint(world);
  const [x, y] = spot, sides = [[x, -1, 0], [w - x, 1, 0], [y, 0, -1], [h - y, 0, 1]];
  const [, dx, dy] = sides.reduce((a, b) => (b[0] < a[0] ? b : a));
  return { x, y, dx, dy };
}

/** Who walks in together (e.party): {here (one of them is on the field, or is to be spoken of wherever they are), told (it has been said), far (what to say when they are seen on the horizon, or null)}. */
export const partyOf = (far = null, here = false) => ({ here, told: false, far });

/** `count` of them through that valley, a party: side by side, none in step with the next, or at `places` [[how far beyond the border, how far to the right of the middle of the valley as one looks out of it]]. They are returned. */
export function strideIn(world, type, count, { places = null, party = partyOf() } = {}) {
  const { x, y, dx, dy } = pickWay(world), { out: [least], apart, behind } = GIANT.way, facing = Math.atan2(-dy, -dx), { rng } = world;
  const placeOf = (k) => (places?.[k] ?? [least + rng.next() * behind * (count - 1), (k - (count - 1) / 2) * apart + rng.range(-0.2, 0.2) * apart]);
  return Array.from({ length: count }, (_, k) => {
    const [out, beside] = placeOf(k);
    return Object.assign(spawnEnemy(world, type, x + dx * out - dy * beside, y + dy * out + dx * beside, { abroad: true }), { facing, party });
  });
}
