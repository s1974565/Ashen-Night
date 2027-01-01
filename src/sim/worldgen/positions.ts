import type { CANYON } from '../../config/missions/canyon.ts';
import type { Point } from '../../core/math.ts';
import type { Gun, Position } from '../terrain.ts';
import type { Context, Scenery } from './types.ts';
// Old positions in the canyon and along the convoy road (POSITIONS): guns on stands around each, looking out, machines parked in rows, the box with the switch, and what is left of the barricades across
// the ways in. They come last and draw from their own random numbers, so everything else on a map stays where its seed put it.
import { STAND } from '../../config/missions/emplacements.ts';
import { POSITIONS } from '../../config/missions/positions.ts';
import { STRIKE_RULES } from '../../config/combat/strikes.ts';
import { dist2, lerp, NORTH, TAU } from '../../core/math.ts';
import { createRng } from '../../core/rng.ts';
import { ANCHOR_CLEAR, baseGround, keepClear, MASK } from './context.ts';
import { gunStand } from './gunstand.ts';
import { pileUp, screenGun } from './hasty.ts';
import { hAt, setBase } from './heightfield.ts';
import { occInsert, occNear } from './occupancy.ts';
import { canPlace, commitObstacle, makeObstacle, shapeGap } from './place.ts';
import { onRock } from './valley.ts';

const SALT = 0x51c3;
type PostPlan = (typeof POSITIONS.places)[keyof typeof POSITIONS.places];

const forbidden = (context: Context) => context.anchors.road ? MASK.WATER | MASK.ROAD | MASK.KEEP : MASK.WATER;

const free = (context: Context, x: number, y: number, r: number, gap: number, forbid = MASK.ROAD) =>
  !onRock(context, x, y) && canPlace(context, { shape: 'circle', kind: 'crate', x, y, r, group: 0 }, { forbid: forbid | forbidden(context), gap });

/** The free place nearest to where gun k of n belongs: as far out as it gets, then a little aside. */
function gunPlace(context: Context, post: PostPlan, slot: number) {
  const { at: [cx, cy], ring: [far, near], r: extent, guns } = post;
  const sector = TAU / guns.length;
  const mid = 'overlook' in post
    ? Math.atan2(post.overlook[1] - cy, post.overlook[0] - cx) + slot * sector
    : NORTH + ((slot + 0.5) / guns.length) * TAU;
  for (let aside = 0; aside < 1; aside += 0.06) for (let radius = far; radius >= near; radius -= 12) for (const side of [-1, 1]) {
    const aim = mid + side * aside * sector, positionX = cx + Math.cos(aim) * radius, positionY = cy + Math.sin(aim) * radius;
    if (free(context, positionX, positionY, STAND.half * 1.3, 8)) return { x: positionX, y: positionY, aim };
  }
  // A switch apron or a settlement can occupy a whole sector. Try the other shoulders.
  for (const [x, y] of around(cx, cy, STAND.half, near, extent)) {
    if (free(context, x, y, STAND.half * Math.SQRT2, 8)) return { x, y, aim: Math.atan2(y - cy, x - cx) };
  }
  return null;
}

/** The places of a square grid around (x, y), the nearest first. */
function* around(positionX: number, positionY: number, step: number, from: number, most: number) {
  const count = Math.ceil(most / step), list = [];
  for (let index = -count; index <= count; index++) for (let offset = -count; offset <= count; offset++) list.push([index * step, offset * step, Math.hypot(index, offset) * step]);
  for (const [offsetX, offsetY, distance] of list.sort((values, otherValues) => values[2] - otherValues[2])) if (distance >= from && distance <= most) yield [positionX + offsetX, positionY + offsetY];
}

/** Placement-only clearance. Never added to the map or to its collision index. */
function reserve(context: Context, x: number, y: number, r: number) {
  occInsert(context.occ, { x, y, r, shape: 'circle', kind: 'clear', group: 0, id: -1, rot: 0, height: 0, base: 0, blocksShots: false });
}

/** The highway is sampled every 40 units. Face the yard entrance towards the nearest sample. */
function roadAccess(context: Context, x: number, y: number) {
  return context.anchors.road!.pts.reduce((best, p) =>
    dist2(x, y, p[0], p[1]) < dist2(x, y, best[0], best[1]) ? p : best);
}

/** The garage opens into the yard. Leave a walker-wide exit clear all the way to the switch apron. */
function motorPool(context: Context, cx: number, cy: number, roadAngle: number, radius: number) {
  const { building, apron, half, door } = POSITIONS.motorpool;
  const { lane } = POSITIONS.screen;
  const step = POSITIONS.parked.step;
  for (let distance = building.hw + apron + lane; distance < radius - building.hw; distance += step) {
    const slots = Math.ceil(TAU * distance / step);
    for (let i = 0; i < slots; i++) {
      const rot = roadAngle + TAU * i / slots, dx = Math.cos(rot), dy = Math.sin(rot);
      if (Math.abs(Math.sin(rot - roadAngle)) * (distance - building.hw) < building.hh + lane) continue;
      const x = cx - distance * dx, y = cy - distance * dy;
      const pad = { x, y, rot, shape: 'box' as const, kind: 'building', ...building };
      if (!canPlace(context, pad, { gap: 10 }) || !levelPad(context, pad)) continue;
      const hw = (distance - building.hw - lane) / 2;
      const exit = {
        x: x + dx * (building.hw + hw), y: y + dy * (building.hw + hw),
        rot, hw, hh: half, shape: 'box' as const, kind: 'clear',
      };
      if (!canPlace(context, exit, { gap: 1 }) || !levelPad(context, exit)) continue;
      return { pad, exit, door: { x: x + dx * (building.hw + door), y: y + dy * (building.hw + door), face: rot } };
    }
  }
}

/** Prefer a full ring on dry open ground, with the entrance just outside the escort files. */
function roadYard(context: Context, { at: [cx, cy], r, ring: [far], guns }: PostPlan) {
  let best, lowest = Infinity;
  const step = POSITIONS.parked.apart;
  const bases = baseGround(context.anchors);
  const battery = far + POSITIONS.screen.at;
  for (const [x, y] of around(cx, cy, step / 2, 0, r + step * 4)) {
    if (!free(context, x, y, POSITIONS.parked.room, POSITIONS.box.clear[1])) continue;
    if (bases.some(base => dist2(x, y, base.x, base.y) < (battery + base.r + POSITIONS.road.nest) ** 2)) continue;
    const [rx, ry] = roadAccess(context, x, y);
    const distance = Math.hypot(rx - x, ry - y);
    if (distance < r + POSITIONS.screen.lane || distance > POSITIONS.guns.gun.range) continue;
    let score = Math.hypot(x - cx, y - cy) + 3 * Math.abs(distance - r - POSITIONS.road.lane);
    if (score >= lowest) continue;
    // A blocked switch apron costs more than a few displaced stands.
    if (!free(context, x, y, POSITIONS.box.clear[0], 0)) score += 8 * step;
    for (let i = 0; i < guns.length && score < lowest; i++) {
      const angle = NORTH + (i + 0.5) * TAU / guns.length;
      for (const offset of [far / 2, far]) {
        const px = x + offset * Math.cos(angle), py = y + offset * Math.sin(angle);
        if (!free(context, px, py, POSITIONS.parked.room, 0)) score += 4 * step;
        else if (!free(context, px, py, step, 8)) score += step;
      }
    }
    if (score >= lowest) continue;
    // Dense orchards and fenced fields can isolate a clear centre once the stands go up.
    occNear(context.occ, { shape: 'circle', x, y, r }, 0, obstacle => {
      if (dist2(x, y, obstacle.x, obstacle.y) < r * r) score += obstacle.kind === 'tree' ? 2 * step : step;
      return score >= lowest;
    });
    if (score >= lowest) continue;
    const garage = motorPool(context, x, y, Math.atan2(ry - y, rx - x), r);
    if (!garage) continue;
    lowest = score;
    best = { at: [x, y], garage, access: [rx, ry] };
  }
  if (!best) throw new Error(`No motor pool near ${cx}, ${cy}`);
  return best;
}

function boxPlace(context: Context, plan: PostPlan) {
  const { at: [cx, cy], r: radius } = plan, switchAt = 'switchAt' in plan ? plan.switchAt : undefined;
  const { hw, hh, clear } = POSITIONS.box;
  const footprint = Math.hypot(hw, hh);
  const [bx, by] = switchAt ?? [cx, cy];
  // On a crowded rear wall, follow the lane back towards the post, never towards the drop beyond it.
  const choices = 'road' in plan ? [plan.at] : [...around(bx, by, 16, 0, radius - footprint)];
  const lane = switchAt ? choices.filter(([x, y]) => Math.abs(x - cx) <= POSITIONS.screen.lane && y >= cy && y <= by) : choices;
  for (const gap of [...clear, 0]) for (const [x, y] of gap ? lane : choices) {
    if (!free(context, x, y, footprint, gap, gap ? MASK.ROAD : 0)) continue;
    const box = makeObstacle(context, 'wall', { x, y, ...POSITIONS.box, rot: 0, style: 'powerbox', shots: false, vital: true, group: context.groupSeq++ });
    context.fixed.add(commitObstacle(context, box));
    setBase(context, box);
    reserve(context, x, y, footprint + gap);
    return { x, y };
  }
  throw new Error(`No switch site at ${cx}, ${cy}`);
}

/** Fill the shoulders of the road first, keeping the switch and its approaches clear. */
function parkingPlaces(context: Context, centre: Point, capacity: number, face: number, reserved: Point[], most: number) {
  const { room, shoulder, apart, step, from } = POSITIONS.parked;
  const out: (Point & { face: number })[] = [];
  const spaces = [...around(centre.x, centre.y, step, from, most)];
  for (const againstCover of [true, false]) for (const [x, y] of spaces) {
    if (out.length === capacity) return out;
    if (Math.abs((x - centre.x) * Math.sin(face) - (y - centre.y) * Math.cos(face)) < POSITIONS.screen.lane) continue;
    if (reserved.some(point => Math.hypot(point.x - x, point.y - y) < apart)) continue;
    if (!free(context, x, y, room, 0)) continue;
    if (againstCover && free(context, x, y, room, shoulder)) continue;
    out.push({ x, y, face });
    reserved.push({ x, y });
  }
  return out;
}

/** First bend of each approach to the room. */
const waysTo = ({ ways }: typeof CANYON, at: readonly number[]) => ways.flatMap((way) => [[way[0], way[1]], [way.at(-1)!, way.at(-2)!]]).filter(([end]) => Math.hypot(end[0] - at[0], end[1] - at[1]) < 1)
  .map(([, next]) => next);

/** These buildings come after terrain grading. Check the entire pad, including the skirts of the raised posts. */
function levelPad(context: Context, { x, y, rot, hw, hh }: Point & { rot: number; hw: number; hh: number }) {
  const cosine = Math.cos(rot), sine = Math.sin(rot);
  const columns = Math.ceil(hw / context.grid.cell) * 2, rows = Math.ceil(hh / context.grid.cell) * 2;
  let low = Infinity, high = -Infinity;
  for (let column = 0; column <= columns; column++) for (let row = 0; row <= rows; row++) {
    const along = lerp(-hw, hw, column / columns), across = lerp(-hh, hh, row / rows);
    const sampleX = x + along * cosine - across * sine, sampleY = y + along * sine + across * cosine;
    if (onRock(context, sampleX, sampleY)) return false;
    const height = hAt(context, sampleX, sampleY);
    low = Math.min(low, height);
    high = Math.max(high, height);
    if (high - low > POSITIONS.buildings.uneven) return false;
  }
  return true;
}

function postBuilding(context: Context, pad: Point & PostPlan['lots'][number] & { rot: number }) {
  const building = makeObstacle(context, 'building', { ...pad, group: context.groupSeq++ });
  building.damage = pad.damage;
  setBase(context, building);
  context.fixed.add(commitObstacle(context, building));
}

/** Put the doors on the yard side, clear of the roads, approaches and the guns' outward lines of fire. */
function buildings(context: Context, post: Position, ways: number[], lots: PostPlan['lots']) {
  const { clear, from } = POSITIONS.buildings;
  const { x: cx, y: cy, r } = post;
  const lane = (x: number, y: number, rot: number, hh: number) => ({
    x: x + Math.cos(rot) * r / 2, y: y + Math.sin(rot) * r / 2, shape: 'box' as const, rot, hw: r / 2, hh,
  });
  const lanes = ways.map(angle => lane(cx, cy, angle, POSITIONS.screen.lane));
  for (const gun of post.guns) lanes.push(lane(gun.x, gun.y, gun.aim, STAND.half));
  const step = POSITIONS.parked.step;
  const sites = [...around(cx, cy, step, from, r)];
  function place(size: PostPlan['lots'][number], candidates: number[][]) {
    for (const gap of clear) for (const [x, y] of candidates) {
      const pad = { x, y, rot: Math.atan2(cy - y, cx - x), shape: 'box' as const, kind: 'building', ...size };
      if (!canPlace(context, pad, { forbid: MASK.ROAD | forbidden(context), gap })) continue;
      if (lanes.some(strip => shapeGap(pad, strip) <= 0) || !levelPad(context, pad)) continue;
      postBuilding(context, pad);
      return true;
    }
    return false;
  }
  for (const size of lots) {
    // A narrow shoulder between two approaches can fit the guardhouse between grid points.
    if (!place(size, sites) && size.style === 'guardhouse') place(size, [...around(cx, cy, step / 3, from, r)]);
  }
}

const LEANS = new Set(['rock', 'boulder', 'cliff', 'crag', 'eggs']); // a row may end against these
const SMALL = new Set(['crate', 'watchtower', 'tree', 'rig']);

/** Things end to end from `from` to `to` along the line across angle a, `off` from the middle; none of it on the rock. */
function row(context: Context, [cx, cy]: readonly number[], angle: number, off: number, [from, to]: readonly number[], leans: Set<Scenery>) {
  const { rng } = context, { damage, gone, pieces } = POSITIONS.barricade, before = context.obstacles.length;
  pileUp(
    context, to - from,
    (distanceAlong) => { const offsetX = from + distanceAlong; return { x: cx + Math.cos(angle) * off - Math.sin(angle) * offsetX, y: cy + Math.sin(angle) * off + Math.cos(angle) * offsetX, a: angle }; },
    context.groupSeq++, { forbid: forbidden(context), gap: 8, ignore: leans }, pieces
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
  // Keep a sliver clear so rounding the map coordinates cannot push a screen into a building.
  for (const spot of stands) screenGun(context, spot, POSITIONS.screen, { forbid: forbidden(context), gap: 1, ignore });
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

/** Keep the deck at the gun's feet even when the downhill legs are longer. */
function standAt(context: Context, place: Gun, up: number) {
  const stand = gunStand(context, place, up);
  const frame = context.obstacles.at(-1)!;
  setBase(context, frame);
  frame.height = hAt(context, place.x, place.y) + up - frame.base;
  return stand;
}

/** Look down the first leg of a way, within barrel depression and clear of intervening rock. */
function overlooks(context: Context, x: number, y: number, top: number, [tx, ty]: number[]) {
  const distance = Math.hypot(tx - x, ty - y), end = hAt(context, tx, ty);
  if (distance > POSITIONS.guns.gun.range || top - end > distance * Math.tan(-STRIKE_RULES.sentry.tilt[0])) return false;
  const steps = Math.ceil(distance / context.grid.cell);
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    if (hAt(context, lerp(x, tx, t), lerp(y, ty, t)) > lerp(top, end, t)) return false;
  }
  return true;
}

/** Check a strip along the shot before accepting a perch. The finished map's shot index doesn't exist yet. */
function openShot(context: Context, { x, y, aim, target: [tx, ty] }: Gun & { target: number[] }) {
  const { sentry } = STRIKE_RULES;
  const start = hAt(context, x, y) + POSITIONS.ridge.up + sentry.gun.height, end = hAt(context, tx, ty);
  const length = Math.hypot(tx - x, ty - y);
  const strip = { x: (x + tx) / 2, y: (y + ty) / 2, rot: aim, shape: 'box' as const, hw: length / 2, hh: sentry.gun.radius };
  return !occNear(context.occ, strip, 0, obstacle => {
    if (!obstacle.blocksShots && obstacle.kind !== 'wall') return false;
    if (shapeGap(strip, obstacle) > 0) return false;
    const far = Math.hypot(obstacle.x - x, obstacle.y - y) + (obstacle.shape === 'circle' ? obstacle.r : Math.hypot(obstacle.hw, obstacle.hh));
    return obstacle.base + obstacle.height >= lerp(start, end, far / length);
  });
}

/** Pick separate shoulders overlooking the lanes. Prefer shallow, reachable shelves at the foot of the cliff. */
function ridgeGuns(context: Context, post: Position, approaches: number[][], posts: Position[], crags: Set<Scenery>) {
  const { guns, up, minRise, maxRise, reach } = POSITIONS.ridge;
  const floor = hAt(context, post.x, post.y), half = STAND.half;
  const { step } = POSITIONS.parked, extent = Math.floor(reach / step) * step;
  const sites = [];
  for (let i = -extent; i <= extent; i += step) for (let j = -extent; j <= extent; j += step) {
    const distance2 = i * i + j * j;
    if (distance2 < post.r ** 2 || distance2 > reach ** 2) continue;
    const x = post.x + i, y = post.y + j;
    const ground = hAt(context, x, y), rise = ground - floor;
    if (rise < minRise || rise > maxRise) continue;
    if (posts.some(p => (x - p.x) ** 2 + (y - p.y) ** 2 < (p.r + half) ** 2)) continue;
    const footprint = { shape: 'circle' as const, kind: 'wall', x, y, r: half * Math.SQRT2 };
    if (!canPlace(context, footprint, { gap: 0, ignore: crags })) continue;
    const accessible = canPlace(context, footprint, { gap: 0 });
    const top = ground + up;
    for (const target of approaches) {
      if (!overlooks(context, x, y, top, target)) continue;
      const aim = Math.atan2(target[1] - y, target[0] - x), dx = Math.cos(aim), dy = Math.sin(aim);
      const face = { x: x + dx * half * 2, y: y + dy * half * 2, rot: aim + TAU / 4, hw: half, hh: POSITIONS.box.hh };
      if (!canPlace(context, { ...face, shape: 'box', kind: 'wall' }, { gap: 0, ignore: crags })) continue;
      let uneven = 0;
      for (const a of [-half, half]) for (const b of [-half, half]) {
        const z = hAt(context, x + a * dx - b * dy, y + a * dy + b * dx);
        uneven = Math.max(uneven, z - ground, (ground - z) / 2);
      }
      if (uneven >= up) continue;
      const score = (accessible ? 0 : maxRise) + uneven + Math.abs(rise + up - STRIKE_RULES.sentry.climb / 1.25);
      sites.push({ x, y, aim, face, target, score });
    }
  }
  sites.sort((a, b) => a.score - b.score);
  const first = sites.find(site => openShot(context, site)) ?? sites[0];
  if (!first) return;
  const apart = (site: Point) => Math.hypot(site.x - first.x, site.y - first.y) >= post.r;
  const second = sites.find(site => site.target !== first.target && apart(site) && openShot(context, site))
    ?? sites.find(site => apart(site) && openShot(context, site)) ?? sites.find(apart);
  for (const [index, site] of [first, second].entries()) {
    if (!site) continue;
    const { x, y, aim, face } = site;
    post.guns.push({ ...standAt(context, { x, y, aim }, up), kind: guns[index] });
    const wall = makeObstacle(context, 'wall', { ...face, height: up / 2, style: 'barricade', group: context.groupSeq++ });
    wall.piled = true;
    wall.damage = context.rng.range(...POSITIONS.barricade.damage);
    setBase(context, wall);
    commitObstacle(context, wall);
  }
}

/** Keep both escort files, heap approaches, base defences and civilian supplies outside the fortifications. */
function roadClearance(context: Context) {
  const { pts } = context.anchors.road!;
  const { lane, nest, cache } = POSITIONS.road;
  context.mask = context.mask.slice();
  context.keepouts = [];
  for (let i = 1; i < pts.length; i++) keepClear(context, pts[i - 1][0], pts[i - 1][1], lane, pts[i][0], pts[i][1]);
  for (const { x, y, r } of baseGround(context.anchors)) keepClear(context, x, y, r + nest);
  for (const { x, y } of context.caches) keepClear(context, x, y, cache);
}

export function placePositions(shared: Context) {
  const { positions, canyon } = shared.recipe.special ?? {};
  const road = shared.anchors.road;
  if (!positions && !road) return;
  const context = { ...shared, rng: createRng(shared.seed ^ SALT) };
  if (road) roadClearance(context);
  const sites = [];
  for (const [kind, plan] of Object.entries(POSITIONS.places)) {
    if (('road' in plan) !== !!road) continue;
    const yard = road && roadYard(context, plan);
    const def = yard ? { ...plan, at: yard.at } : plan;
    const box = boxPlace(context, def);
    if (yard) {
      postBuilding(context, yard.garage.pad);
      occInsert(context.occ, { ...yard.garage.exit, group: 0, id: -1, height: 0, base: 0, blocksShots: false });
    }
    const { at } = def;
    const approaches = yard ? [yard.access] : waysTo(canyon!, at);
    const ways = approaches.map(([x, y]) => Math.atan2(y - at[1], x - at[0]));
    if (road) ways.push(ways[0] + Math.PI);
    sites.push({ kind, def, box, approaches, ways, door: yard?.garage.door });
  }
  // Keep the drop and the walk back to the rear switch clear of stands, cover and parked machines.
  const [px, py] = context.anchors.player;
  reserve(context, px, py, ANCHOR_CLEAR.player);
  for (const { def, box } of sites) {
    if (!('switchAt' in def)) continue;
    const dx = box.x - px, dy = box.y - py;
    occInsert(context.occ, {
      x: px + dx / 2, y: py + dy / 2, rot: Math.atan2(dy, dx), hw: Math.hypot(dx, dy) / 2, hh: POSITIONS.screen.lane,
      shape: 'box', kind: 'clear', group: 0, id: -1, height: 0, base: 0, blocksShots: false,
    });
  }
  const posts: Position[] = sites.map(({ kind, def, box, ways, door }) => {
    const { at, r: radius, guns, up, lots } = def;
    const stands = guns.flatMap((gun, index) => {
      const place = gunPlace(context, def, index);
      if (!place) return [];
      return [{ ...standAt(context, place, up), kind: gun }];
    });
    const post: Position = { kind, x: at[0], y: at[1], r: radius, box, guns: stands, parking: [] };
    if (door) post.door = door;
    buildings(context, post, ways, lots);
    screens(context, at, stands, ways);
    barricades(context, at, radius, ways);
    return post;
  });
  const crags = new Set(context.obstacles.filter(o => o.kind === 'crag'));
  sites.forEach(({ def, approaches }, index) => {
    if (def.ridge) ridgeGuns(context, posts[index], approaches, posts, crags);
  });
  const reserved: Point[] = [];
  sites.forEach(({ def, box, ways }, index) => {
    const capacity = Object.values(def.crew).reduce((total, count) => total + count, 0);
    const centre = 'switchAt' in def ? posts[index] : box;
    const extent = road ? def.r - POSITIONS.screen.lane : POSITIONS.parked.most;
    posts[index].parking = parkingPlaces(context, centre, capacity * 3, ways[0] ?? NORTH, reserved, extent);
  });
  shared.anchors.positions = posts;
}
