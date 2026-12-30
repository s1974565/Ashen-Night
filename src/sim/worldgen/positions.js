// The old positions of a canyon (POSITIONS, recipe.special.positions): guns on stands around each, looking out, machines parked in rows, the box with the switch, and what is left of the barricades across
// the ways in. They come last and draw from their own random numbers, so everything else on a map stays where its seed put it.
// Leaves map.anchors.positions: [{kind, x, y, r, box {x, y}, guns [{x, y, aim, up, stand, kind}], crew [{type, x, y, face}]}].
import { STAND } from '../../config/emplacements.js';
import { POSITIONS as P } from '../../config/positions.js';
import { NORTH, TAU } from '../../core/math.js';
import { createRng } from '../../core/rng.js';
import { M } from './context.js';
import { gunStand } from './gunstand.js';
import { pileUp, screenGun } from './hasty.js';
import { setBase } from './heightfield.js';
import { canPlace, commitObstacle, makeObstacle } from './place.js';
import { onRock } from './valley.js';

const SALT = 0x51c3;

const free = (ctx, x, y, r, gap, forbid = M.WATER | M.ROAD) => !onRock(ctx, x, y) && canPlace(ctx, { shape: 'circle', kind: 'crate', x, y, r, group: 0 }, { forbid, gap });

/** The free place nearest to where gun k of n belongs: as far out as it gets, then a little aside. */
function gunPlace(ctx, [cx, cy], [far, near], k, n) {
  const mid = NORTH + ((k + 0.5) / n) * TAU, sector = TAU / n;
  for (let aside = 0; aside < 0.5; aside += 0.06) for (let r = far; r >= near; r -= 12) for (const side of [-1, 1]) {
    const aim = mid + side * aside * sector, x = cx + Math.cos(aim) * r, y = cy + Math.sin(aim) * r;
    if (free(ctx, x, y, STAND.half * 1.3, 8)) return { x, y, aim };
  }
  return null;
}

/** The places of a square grid around (x, y), the nearest first. */
function* around(x, y, step, from, most) {
  const n = Math.ceil(most / step), list = [];
  for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) list.push([i * step, j * step, Math.hypot(i, j) * step]);
  for (const [u, v, d] of list.sort((a, b) => a[2] - b[2])) if (d >= from && d <= most) yield [x + u, y + v];
}

function boxPlace(ctx, [cx, cy]) {
  for (const clear of P.box.clear) for (const [x, y] of around(cx, cy, 16, 0, 200)) if (free(ctx, x, y, P.box.hw, clear)) return { x, y };
  return { x: cx, y: cy };
}

/** Where the machines were left: with room to walk around each, and where that is scarce close against something. */
function park(ctx, box, crew, face) {
  const { room, clear, close, apart, step, from, most } = P.parked, out = [];
  const roomy = (x, y) => free(ctx, x, y, room, clear, M.WATER), beside = (x, y) => free(ctx, x, y, room, close[0], M.WATER) && !free(ctx, x, y, room, close[1], M.WATER);
  for (const fits of [roomy, beside]) for (const [x, y] of around(box.x, box.y, step, from, most)) {
    if (out.length === crew.length) return out;
    if (out.every((o) => Math.hypot(o.x - x, o.y - y) >= apart) && fits(x, y)) out.push({ type: crew[out.length], x, y, face });
  }
  return out;
}

/** The ways that lead to the room around `at`, as angles from its middle. */
const waysTo = ({ ways }, at) => ways.flatMap((way) => [[way[0], way[1]], [way.at(-1), way.at(-2)]]).filter(([end]) => Math.hypot(end[0] - at[0], end[1] - at[1]) < 1)
  .map(([end, next]) => Math.atan2(next[1] - end[1], next[0] - end[0]));

const LEANS = new Set(['rock', 'boulder', 'cliff', 'crag', 'eggs']); // a row may end against these
const SMALL = new Set(['crate', 'watchtower', 'tree', 'rig']);

/** Things end to end from `from` to `to` along the line across angle a, `off` from the middle; none of it on the rock. */
function row(ctx, [cx, cy], a, off, [from, to], leans) {
  const { rng } = ctx, { damage, gone, pieces } = P.barricade, before = ctx.obstacles.length;
  pileUp(ctx, to - from, (s) => { const u = from + s; return { x: cx + Math.cos(a) * off - Math.sin(a) * u, y: cy + Math.sin(a) * off + Math.cos(a) * u, a }; }, ctx.groupSeq++, { forbid: M.WATER, gap: 8, ignore: leans }, pieces);
  for (const o of ctx.obstacles.splice(before)) {
    if (rng.chance(gone) || onRock(ctx, o.x, o.y)) continue;
    o.damage = rng.range(...damage);
    setBase(ctx, o);
    ctx.obstacles.push(o);
  }
}

/** Something piled up before every gun; it may lean on what stands there, but not on the ways in. */
function screens(ctx, [cx, cy], stands, ways) {
  const from = ctx.obstacles.length, ignore = new Set(ctx.obstacles.filter((o) => LEANS.has(o.kind) || SMALL.has(o.kind))), { lane } = P.screen;
  for (const spot of stands) screenGun(ctx, spot, P.screen, { forbid: M.WATER, gap: 0, ignore });
  const inTheWay = ({ x, y, hw }) => ways.some((a) => { const c = Math.cos(a), s = Math.sin(a); return (x - cx) * c + (y - cy) * s > 0 && Math.abs((y - cy) * c - (x - cx) * s) < lane + hw; });
  for (const o of ctx.obstacles.splice(from)) {
    if (inTheWay(o)) continue;
    o.damage = ctx.rng.range(...P.barricade.damage);
    setBase(ctx, o);
    ctx.obstacles.push(o);
  }
}

/** What is left of the barricades: one across each way in, with an opening somewhere, shorter rows behind it, and where the ground left little room for those a few more around. */
function barricades(ctx, at, r, ways) {
  const { off, gap, half, shift, inner, least, any } = P.barricade, { rng } = ctx, before = ctx.obstacles.length, leans = new Set(ctx.obstacles.filter((o) => LEANS.has(o.kind)));
  for (const a of ways) {
    const mid = rng.range(-shift, shift);
    row(ctx, at, a, r - off, [-half, mid - gap / 2], leans);
    row(ctx, at, a, r - off, [mid + gap / 2, half], leans);
    const u = -Math.sign(mid) * rng.range(...inner.aside);
    row(ctx, at, a, r * inner.at, [u - inner.half, u + inner.half], leans);
  }
  for (let tries = 40; ctx.obstacles.length - before < least && tries; tries--) row(ctx, at, rng.next() * TAU, r * rng.range(...any), [-inner.half / 2, inner.half / 2], leans);
}

export function placePositions(shared) {
  const { positions, canyon } = shared.recipe.special ?? {};
  if (!positions) return;
  const ctx = { ...shared, rng: createRng(shared.seed ^ SALT) };
  shared.anchors.positions = Object.entries(P.places).map(([kind, { at, r, guns, ring, up, crew }]) => {
    const ways = waysTo(canyon, at), box = boxPlace(ctx, at), o = makeObstacle(ctx, 'wall', { ...box, ...P.box, rot: 0, style: 'powerbox', shots: false, vital: true, group: ctx.groupSeq++ });
    ctx.fixed.add(commitObstacle(ctx, o));
    setBase(ctx, o);
    const stands = guns.flatMap((gun, k) => {
      const place = gunPlace(ctx, at, ring, k, guns.length);
      if (!place) return [];
      const stand = gunStand(ctx, place, up);
      setBase(ctx, ctx.obstacles.at(-1));
      return [{ ...stand, kind: gun }];
    });
    screens(ctx, at, stands, ways);
    const parked = park(ctx, box, crew, ways[0] ?? NORTH);
    barricades(ctx, at, r, ways);
    return { kind, x: at[0], y: at[1], r, box, guns: stands, crew: parked };
  });
}
