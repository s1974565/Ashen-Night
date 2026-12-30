import type { CANYON } from '../../config/missions/canyon.ts';
import type { Point } from '../../core/math.ts';
import type { Gun } from '../terrain.ts';
import type { Context, Scenery } from './types.ts';
// The old positions of a canyon (POSITIONS, recipe.special.positions): guns on stands around each, looking out, machines parked in rows, the box with the switch, and what is left of the barricades across
// the ways in. They come last and draw from their own random numbers, so everything else on a map stays where its seed put it.
// Leaves map.anchors.positions: [{kind, x, y, r, box {x, y}, guns [{x, y, aim, up, stand, kind}], crew [{type, x, y, face}]}].
import { STAND } from '../../config/missions/emplacements.ts';
import { POSITIONS } from '../../config/missions/positions.ts';
import { NORTH, TAU } from '../../core/math.ts';
import { createRng } from '../../core/rng.ts';
import { MASK } from './context.ts';
import { gunStand } from './gunstand.ts';
import { pileUp, screenGun } from './hasty.ts';
import { setBase } from './heightfield.ts';
import { canPlace, commitObstacle, makeObstacle } from './place.ts';
import { onRock } from './valley.ts';

const SALT = 0x51c3;

const free = (
  context: Context, positionX: number, positionY: number, radius: number, gap: number,
  forbid = MASK.WATER | MASK.ROAD
) => !onRock(context, positionX, positionY) && canPlace(context, { shape: 'circle', kind: 'crate', x: positionX, y: positionY, r: radius, group: 0 }, { forbid, gap });

/** The free place nearest to where gun k of n belongs: as far out as it gets, then a little aside. */
function gunPlace(context: Context, [cx, cy]: readonly number[], [far, near]: readonly number[], slot: number, count: number) {
  const mid = NORTH + ((slot + 0.5) / count) * TAU, sector = TAU / count;
  for (let aside = 0; aside < 0.5; aside += 0.06) for (let radius = far; radius >= near; radius -= 12) for (const side of [-1, 1]) {
    const aim = mid + side * aside * sector, positionX = cx + Math.cos(aim) * radius, positionY = cy + Math.sin(aim) * radius;
    if (free(context, positionX, positionY, STAND.half * 1.3, 8)) return { x: positionX, y: positionY, aim };
  }
  return null;
}

/** The places of a square grid around (x, y), the nearest first. */
function* around(positionX: number, positionY: number, step: number, from: number, most: number) {
  const count = Math.ceil(most / step), list = [];
  for (let index = -count; index <= count; index++) for (let offset = -count; offset <= count; offset++) list.push([index * step, offset * step, Math.hypot(index, offset) * step]);
  for (const [offsetX, offsetY, distance] of list.sort((values, otherValues) => values[2] - otherValues[2])) if (distance >= from && distance <= most) yield [positionX + offsetX, positionY + offsetY];
}

function boxPlace(context: Context, [cx, cy]: readonly number[]) {
  for (const clear of POSITIONS.box.clear) for (const [positionX, positionY] of around(cx, cy, 16, 0, 200)) if (free(context, positionX, positionY, POSITIONS.box.hw, clear)) return { x: positionX, y: positionY };
  return { x: cx, y: cy };
}

/** Where the machines were left: with room to walk around each, and where that is scarce close against something. */
function park(context: Context, box: Point, crew: readonly string[], face: number) {
  const { room, clear, close, apart, step, from, most } = POSITIONS.parked, out: (Point & { type: string, face: number })[] = [];
  const roomy = (positionX: number, positionY: number) => free(context, positionX, positionY, room, clear, MASK.WATER), beside = (positionX: number, positionY: number) => free(context, positionX, positionY, room, close[0], MASK.WATER) && !free(context, positionX, positionY, room, close[1], MASK.WATER);
  for (const fits of [roomy, beside]) for (const [positionX, positionY] of around(box.x, box.y, step, from, most)) {
    if (out.length === crew.length) return out;
    if (out.every((point) => Math.hypot(point.x - positionX, point.y - positionY) >= apart) && fits(positionX, positionY)) out.push({ type: crew[out.length], x: positionX, y: positionY, face });
  }
  return out;
}

/** The ways that lead to the room around `at`, as angles from its middle. */
const waysTo = ({ ways }: typeof CANYON, at: readonly number[]) => ways.flatMap((way) => [[way[0], way[1]], [way.at(-1)!, way.at(-2)!]]).filter(([end]) => Math.hypot(end[0] - at[0], end[1] - at[1]) < 1)
  .map(([end, next]) => Math.atan2(next[1] - end[1], next[0] - end[0]));

const LEANS = new Set(['rock', 'boulder', 'cliff', 'crag', 'eggs']); // a row may end against these
const SMALL = new Set(['crate', 'watchtower', 'tree', 'rig']);

/** Things end to end from `from` to `to` along the line across angle a, `off` from the middle; none of it on the rock. */
function row(context: Context, [cx, cy]: readonly number[], angle: number, off: number, [from, to]: readonly number[], leans: Set<Scenery>) {
  const { rng } = context, { damage, gone, pieces } = POSITIONS.barricade, before = context.obstacles.length;
  pileUp(
    context, to - from,
    (distanceAlong) => { const offsetX = from + distanceAlong; return { x: cx + Math.cos(angle) * off - Math.sin(angle) * offsetX, y: cy + Math.sin(angle) * off + Math.cos(angle) * offsetX, a: angle }; },
    context.groupSeq++, { forbid: MASK.WATER, gap: 8, ignore: leans }, pieces
  );
  for (const scenery of context.obstacles.splice(before)) {
    if (rng.chance(gone) || onRock(context, scenery.x, scenery.y)) continue;
    scenery.damage = rng.range(...damage);
    setBase(context, scenery);
    context.obstacles.push(scenery);
  }
}

/** Something piled up before every gun; it may lean on what stands there, but not on the ways in. */
function screens(context: Context, [cx, cy]: readonly number[], stands: Gun[], ways: number[]) {
  const from = context.obstacles.length, ignore = new Set(context.obstacles.filter((scenery) => LEANS.has(scenery.kind) || SMALL.has(scenery.kind))), { lane } = POSITIONS.screen;
  for (const spot of stands) screenGun(context, spot, POSITIONS.screen, { forbid: MASK.WATER, gap: 0, ignore });
  const inTheWay = ({ x: positionX, y: positionY, hw }: Scenery) => ways.some((angle) => { const cosine = Math.cos(angle), sine = Math.sin(angle); return (positionX - cx) * cosine + (positionY - cy) * sine > 0 && Math.abs((positionY - cy) * cosine - (positionX - cx) * sine) < lane + hw!; });
  for (const scenery of context.obstacles.splice(from)) {
    if (inTheWay(scenery)) continue;
    scenery.damage = context.rng.range(...POSITIONS.barricade.damage);
    setBase(context, scenery);
    context.obstacles.push(scenery);
  }
}

/** What is left of the barricades: one across each way in, with an opening somewhere, shorter rows behind it, and where the ground left little room for those a few more around. */
function barricades(context: Context, at: readonly number[], radius: number, ways: number[]) {
  const { off, gap, half, shift, inner, least, any } = POSITIONS.barricade, { rng } = context, before = context.obstacles.length, leans = new Set(context.obstacles.filter((scenery) => LEANS.has(scenery.kind)));
  for (const angle of ways) {
    const mid = rng.range(-shift, shift);
    row(context, at, angle, radius - off, [-half, mid - gap / 2], leans);
    row(context, at, angle, radius - off, [mid + gap / 2, half], leans);
    const offsetX = -Math.sign(mid) * rng.range(...inner.aside);
    row(context, at, angle, radius * inner.at, [offsetX - inner.half, offsetX + inner.half], leans);
  }
  for (let tries = 40; context.obstacles.length - before < least && tries; tries--) row(context, at, rng.next() * TAU, radius * rng.range(...any), [-inner.half / 2, inner.half / 2], leans);
}

export function placePositions(shared: Context) {
  const { positions, canyon } = shared.recipe.special ?? {};
  if (!positions) return;
  const context = { ...shared, rng: createRng(shared.seed ^ SALT) };
  shared.anchors.positions = Object.entries(POSITIONS.places).map(([kind, { at, r: radius, guns, ring, up, crew }]) => {
    const ways = waysTo(canyon!, at), box = boxPlace(context, at), scenery = makeObstacle(
      context, 'wall',
      { ...box, ...POSITIONS.box, rot: 0, style: 'powerbox', shots: false, vital: true, group: context.groupSeq++ }
    );
    context.fixed.add(commitObstacle(context, scenery));
    setBase(context, scenery);
    const stands = guns.flatMap((gun, index) => {
      const place = gunPlace(context, at, ring, index, guns.length);
      if (!place) return [];
      const stand = gunStand(context, place, up);
      setBase(context, context.obstacles.at(-1)!);
      return [{ ...stand, kind: gun }];
    });
    screens(context, at, stands, ways);
    const parked = park(context, box, crew, ways[0] ?? NORTH);
    barricades(context, at, radius, ways);
    return { kind, x: at[0], y: at[1], r: radius, box, guns: stands, crew: parked };
  });
}
