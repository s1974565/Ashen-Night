import type { Point } from '../../core/math.ts';
import type { Anchors } from '../terrain.ts';
import type { Context, Ring } from './types.ts';
// The fortress of Reedwater (RAMPART): two walls from cliff to cliff, a terrace behind each, large guns on platforms along them, hangars and barracks between them, the town behind the
// second, and before the first the slope with what is left of the hamlets that were here before there were walls. `damage` 0: as it was built; 1: as the first night left it.
// Leaves map.anchors.rampart: [{k, x, y, aim (outward)}, ...], map.anchors.guns, the large guns, and map.anchors.turrets, the small ones: [{x, y, aim, up (over the ground; of the small ones level: the height itself), k, ring (0 outer wall, 1 inner), post (its name on both nights), wrecked (of a small one: the wall under it is gone)}, ...], map.anchors.refit: is it the last night, on which stands again what the first one broke?, map.anchors.bulwark, the places behind the inner wall, and
// map.anchors.afield, places beyond it all.
import { RAMPART } from '../../config/missions/rampart.ts';
import { SURFACE_ID } from '../../config/world/catalog.ts';
import { NORTH, angleDiff, dist, lerp, smoothstep, TAU } from '../../core/math.ts';
import { carveBreach, laySlabs } from '../terrain.ts';
import { cliffRow } from './cliffs.ts';
import { MASK, WATER_CLASS, inArena } from './context.ts';
import { everyCell, stampShape } from './grid.ts';
import { pileUp } from './hasty.ts';
import { OFF_ROAD, addDecor, commitObstacle, makeObstacle, place } from './place.ts';
import { pave } from './surface.ts';

const FREE = { forbid: MASK.KEEP, gap: 0 }, { outer: OUTER, inner: INNER } = RAMPART;
const middleOf = ({ w: width, h: height }: Context): [number,number] => [RAMPART.middle[0] * width, RAMPART.middle[1] * height];
const angleOf = (wall: Ring, slot: number) => NORTH + slot * wall.each;
const isHole = (slot: number) => Math.abs(slot) <= RAMPART.hole;
/** Half as long as a piece of this wall. */
export const halfOf = (wall: Ring) => Math.tan(wall.each / 2) * (wall.r + wall.hh);

/** The place `beside` the middle of a ring's stretch at angle a, and `back` behind it. */
export const behind = ([mx, my]: readonly number[], radius: number, angle: number, beside: number, back: number) => ({
  x: mx + Math.cos(angle) * (radius - back) - Math.sin(angle) * beside,
  y: my + Math.sin(angle) * (radius - back) + Math.cos(angle) * beside
});

/** Where the roads cross the outer wall: the pieces that have to be gates. */
function gatesOf(context: Context, [mx, my]: readonly number[]) {
  const far = (point: number[]) => Math.hypot(point[0] - mx, point[1] - my) > OUTER.r, gates = new Set<number>();
  for (const { pts } of context.roads) {
    for (let index = 1; index < pts.length; index++) {
      const [positionX, positionY] = pts[index], slot = Math.round(angleDiff(NORTH, Math.atan2(positionY - my, positionX - mx)) / OUTER.each);
      if (Math.abs(slot) <= OUTER.reach && far(pts[index]) !== far(pts[index - 1])) gates.add(slot);
    }
  }
  return [...gates];
}

/** The level ground of the town, and the hamlets in ruins, before the sites are planned. */
export function planRampart(context: Context) {
  const def = context.recipe.special?.rampart;
  if (!def) return;
  const [mx, my] = middleOf(context);
  context.recipe = {
    ...context.recipe,
    sites: [...context.recipe.sites, ...RAMPART.ruins.map(([time, otherRadius, radius]) => ({ type: 'ruins', at: [(mx + Math.sin(time) * otherRadius) / context.w, (my - Math.cos(time) * otherRadius) / context.h], r: radius, small: true }))]
  };
}

/** How high a ramp up to a gate at `a` stands over the lower ground `out` before a wall, `off` beside the road; `step`: to the upper one. */
function rampAt(out: number, off: number, step: number) {
  const { slope, road, bank } = RAMPART.ramp;
  return Math.max(0, step - out * slope - Math.max(0, off - road) * bank);
}

/** Raise the terraces behind the walls, and the ramps up to the gates of the inner one, once no slope is evened out any more. */
export function* raiseTerraces(context: Context) {
  const def = context.recipe.special?.rampart;
  if (!def) return;
  const [mx, my] = middleOf(context), heights = context.height, { outer, inner, half, fade } = RAMPART.terrace;
  const offs = (angle: number, radius: number) => Math.min(...INNER.gates.map((slot) => { const time = angle - angleOf(INNER, slot); return Math.cos(time) > 0 ? Math.abs(Math.sin(time)) * radius : Infinity; }));
  yield* everyCell(context.grid, (index, positionX, positionY) => {
    const dx = positionX - mx, dy = positionY - my, distance = Math.hypot(dx, Math.min(0, dy)), angle = Math.atan2(dy, dx), south = 1 - smoothstep(...fade, dy), beside = Math.abs(dx) < half;
    if (south <= 0) return;
    if (beside && distance < INNER.r) heights[index] = lerp(heights[index], inner, south);
    else if (beside && distance < OUTER.r) heights[index] = outer + rampAt(distance - INNER.r, offs(angle, distance), inner - outer);
  });
  if (!def.damage) return;
  carveBreach(context.hgrid, mx, my, -RAMPART.hole, RAMPART.hole);
  context.breaches = [];
  for (let slot = -RAMPART.hole; slot <= RAMPART.hole; slot++) { // earth and dust over what was paved
    const at = behind([mx, my], OUTER.r, angleOf(OUTER, slot), 0, -20);
    pave(context, at.x, at.y, angleOf(OUTER, slot) + TAU / 4, halfOf(OUTER) + 20, 170, 0, slot % 2 ? 'dirt' : 'ash');
    context.breaches.push(laySlabs(context.hgrid, mx, my, slot, context.gates!.includes(slot)));
  }
}

/** Keep the bands the walls stand in, the yard's ways and the field of fire free of everything that comes later; the terraces are paved behind the walls. */
function clearBands(context: Context, mx: number, my: number) {
  stampShape(context.grid, mx, my, 0, 0, 0, OUTER.r + RAMPART.open, 0, (index, within) => {
    const distance = OUTER.r + RAMPART.open + within, out = distance - OUTER.r, dry = context.wclass[index] < WATER_CLASS.SHALLOW && !(context.mask[index] & MASK.ROAD);
    if (distance < INNER.r - 170) return;
    context.mask[index] |= MASK.KEEP | MASK.PAVED;
    if (!dry) return;
    if (distance > INNER.r && out < 10) context.surface[index] = SURFACE_ID[Math.abs(distance - (INNER.r + OUTER.r) / 2) < 190 ? 'gravel' : 'concrete'];
    else if (distance > INNER.r - 170 && distance <= INNER.r) context.surface[index] = SURFACE_ID.concrete;
    else if (out >= 10 && out < 150) context.surface[index] = SURFACE_ID.gravel;
    else if (out < RAMPART.open * 0.8 && context.rng.chance(0.55)) context.surface[index] = SURFACE_ID.dirt;
  });
}

/** A piece of a wall. battered: 0..1. */
function piece(context: Context, middle: readonly number[], wall: Ring, slot: number, group: number, gate: boolean, battered: number = 0) {
  const angle = angleOf(wall, slot), at = behind(middle, wall.r, angle, 0, 0), ring = wall === OUTER ? 'outer' : 'inner';
  const scenery = makeObstacle(
    context, 'wall',
    { ...behind(middle, wall.r, angle, 0, -RAMPART.crown.rail), rot: angle + TAU / 4, hw: halfOf(wall), hh: wall.hh, height: wall.height, style: gate ? 'gatehouse' : wall.style, shots: false, group }
  );
  scenery.level = RAMPART.terrace[ring] + RAMPART.parapet - wall.height;
  scenery.brim = RAMPART.crown.brim;
  if (battered) scenery.damage = battered;
  context.fixed.add(commitObstacle(context, scenery));
  context.crown![ring][slot + wall.reach] = true;
  context.pieces!.get(wall)!.set(slot, scenery);
  return { k: slot, ...at, aim: angle };
}

/** The open gate of the inner wall: a tower to each side, as wide open as a road needs. */
function openGate(context: Context, middle: readonly number[], slot: number, group: number, battered: number) {
  const angle = angleOf(INNER, slot), half = halfOf(INNER), way = RAMPART.way, hw = (half - way) / 2;
  for (const side of [-1, 1]) {
    const scenery = makeObstacle(
      context, 'wall',
      { ...behind(middle, INNER.r, angle, side * (way + hw), 0), rot: angle + TAU / 4 + (side > 0 ? TAU / 2 : 0), hw, hh: 30, height: INNER.height + 24, style: 'gatetower', shots: false, group }
    );
    if (battered) scenery.damage = battered;
    context.fixed.add(commitObstacle(context, scenery));
  }
}

function outerWall(context: Context, middle: readonly number[], damage: number) {
  const { rng } = context, group = context.groupSeq++, half = halfOf(OUTER);
  for (let slot = -OUTER.reach; slot <= OUTER.reach; slot++) {
    if (damage && isHole(slot)) {
      const angle = angleOf(OUTER, slot);
      context.rubble.push({ kind: 'wall', style: 'rampart', ...behind(middle, OUTER.r, angle, 0, 0), rot: angle + TAU / 4, height: OUTER.height / 2, hw: half, hh: 120 });
      continue;
    }
    const point = piece(context, middle, OUTER, slot, group, context.gates!.includes(slot), damage && rng.range(...RAMPART.wrecked.hull));
    context.anchors.rampart!.push(point);
    const end = behind(middle, OUTER.r, point.aim, half - 12, RAMPART.lamp);
    if (!damage || rng.chance(0.4)) addDecor(context, 'lamp', end.x, end.y, point.aim + TAU / 2);
  }
}

function innerWall(context: Context, middle: readonly number[], damage: number) {
  const { rng } = context, group = context.groupSeq++;
  for (let slot = -INNER.reach; slot <= INNER.reach; slot++) {
    const battered = damage && rng.range(...RAMPART.wrecked.hull) * 0.7, angle = angleOf(INNER, slot), at = behind(middle, INNER.r, angle, 0, 0);
    if (INNER.gates.includes(slot)) openGate(context, middle, slot, group, battered);
    else piece(context, middle, INNER, slot, group, false, battered);
    context.anchors.bulwark!.push({ k: slot, ...at, aim: angle, gate: INNER.gates.includes(slot) });
  }
}

/** Where a large gun stands again whose wall is gone: on a bed of girders in the yard, {x, y, aim, up}. */
function cradle(context: Context, middle: readonly number[], slot: number) {
  const { at, r: radius, hw, hh, height } = RAMPART.patched.cradle, angle = NORTH + Math.sign(slot) * at, spot = behind(middle, radius, angle, 0, 0);
  context.fixed.add(commitObstacle(context, makeObstacle(context, 'wall', { ...spot, rot: angle + TAU / 4, hw, hh, height, style: 'cradle', shots: false, group: context.groupSeq++ })));
  return { ...spot, aim: angle, up: height };
}

/** Where along a piece the bastion of a small gun stands out, the nearest to `beside` that is clear of the housings and of those that have theirs: {u, x, y}, or null. */
function bastionAt({ guns: great, turrets }: Anchors, middle: readonly number[], wall: Ring, angle: number, beside: number) {
  const TURRETS = RAMPART.turrets, clear = (point: Point) => great!.every((mount) => dist(mount.x, mount.y, point.x, point.y) > TURRETS.housing) && turrets!.every((mount) => dist(mount.x, mount.y, point.x, point.y) > TURRETS.apart);
  for (let direction = 0; direction < 2 * halfOf(wall); direction += 4) {
    for (const offsetX of [beside + direction, beside - direction]) {
      const point = behind(middle, wall.r, angle, offsetX, -TURRETS.ahead);
      if (Math.abs(offsetX) < halfOf(wall) && clear(point)) return { u: offsetX, ...point };
    }
  }
  return null;
}

/** The places of the guns, large and small, on both walls; the large ones with their housing. */
function guns(context: Context, middle: readonly number[], damage: number) {
  const { rng, anchors } = context, { cannons: CANNONS, barbette: { hw, hh }, turrets: TURRETS, wrecked: { turrets } } = RAMPART;
  const places = Array.from(
    { length: 2 * OUTER.reach + 1 }, (_, index) => index - OUTER.reach
  ).filter((slot) => !isHole(slot)).flatMap((slot) => TURRETS.beside.map((_, index) => `${slot}:${index}`)), stand = new Set();
  while (damage && stand.size < turrets) stand.add(rng.pick(places)); // so many of those on the outer wall are left by the last night
  ([['outer', OUTER], ['inner', INNER]] as const).forEach(([row, wall], ring) => {
    const gone = (slot: number) => damage && ring === 0 && isHole(slot);
    for (const slot of CANNONS[row]) {
      const post = `great:${ring}:${slot}`;
      if (gone(slot)) {
        anchors.guns!.push({ ...cradle(context, middle, slot), k: slot, ring, post });
        continue;
      }
      const angle = angleOf(wall, slot), at = behind(middle, wall.r, angle, 0, CANNONS.back);
      const scenery = makeObstacle(context, 'wall', { ...at, rot: angle + TAU / 4, hw, hh, height: CANNONS.up, style: 'barbette', shots: false, group: context.groupSeq++ });
      scenery.level = RAMPART.terrace[row];
      if (damage) scenery.damage = 0.4;
      context.fixed.add(commitObstacle(context, scenery));
      context.fixed.add(commitObstacle(
        context,
        makeObstacle(context, 'wall', { ...behind(middle, wall.r, angle, 0, CANNONS.back + hh + CANNONS.step.hh), rot: angle + TAU / 4, ...CANNONS.step, style: 'concrete', shots: false, group: context.groupSeq++ })
      )); // a mech gets up there in two jumps
      anchors.guns!.push({ ...at, aim: angle, up: CANNONS.up - RAMPART.crown.over, k: slot, ring, post });
    }
    for (let slot = -wall.reach; slot <= wall.reach; slot++) {
      if (gone(slot) || (wall as Ring).gates?.includes(slot)) continue;
      const angle = angleOf(wall, slot), holds = TURRETS.beside.map((_, index) => !damage || ring === 1 || stand.has(`${slot}:${index}`)); // one on the first night, toward the middle, on a few pieces
      const scenery = context.pieces!.get(wall)!.get(slot);
      scenery!.posts = []; // so far beside its middle one stands
      TURRETS.beside.forEach((beside, index) => {
        if (!damage && (index !== +(slot < 0) || !TURRETS.ready[row].includes(slot))) return;
        const at = bastionAt(anchors, middle, wall, angle, beside);
        if (!at) return;
        if (holds[index]) scenery!.posts!.push(Math.round(at.u));
        anchors.turrets!.push({
          x: at.x, y: at.y, aim: angle, level: RAMPART.terrace[row] + RAMPART.parapet + TURRETS.bastion.over,
          k: slot, ring, post: `small:${ring}:${slot}:${index}`, wrecked: !holds[index]
        });
      });
    }
  });
}

function yard(context: Context, middle: readonly number[], damage: number) {
  const { rng } = context, hurt = () => damage && rng.range(0.2, 0.85);
  for (const [kind, style, time, radius, hw, hh, height] of RAMPART.yard) {
    const angle = NORTH + time, at = behind(middle, radius, angle, 0, 0), gone = damage && (rng.chance(RAMPART.wrecked.houses) || kind === 'tank'); // what held fuel went up on the first night
    pave(context, at.x, at.y, angle + TAU / 4, hw + 50, (hh || hw) + 50, 0, 'concrete');
    const scenery = place(
      context, gone ? 'ruin' : kind,
      kind === 'tank' && !gone ? { ...at, r: hw, height, style } : { ...at, rot: angle - TAU / 4, hw, hh: hh || hw, height: gone ? height * 0.6 : height, style: gone ? 'concrete' : style },
      FREE
    );
    if (scenery && !gone && damage) scenery.damage = hurt();
  }
  const { t: time, r: otherRadius, radius, height } = RAMPART.command, angle = NORTH + time, at = behind(middle, otherRadius, angle, 0, 0), tower = place(
    context, 'building', { ...at, rot: angle, hw: radius, hh: radius, height, style: 'command' }, FREE
  );
  if (tower && damage) tower.damage = 0.55;
  for (const t0 of RAMPART.depots.t) {
    const group = context.groupSeq++;
    for (let index = 0; index < RAMPART.depots.trucks; index++) {
      const point = behind(middle, RAMPART.depots.r, NORTH + t0, (index - 1) * 62, 0), wrecked = damage && rng.chance(0.6);
      place(
        context, wrecked ? 'wreck' : 'truck',
        { ...point, rot: NORTH + t0 + rng.range(-0.06, 0.06) * (damage ? 6 : 1), style: 'military', group, ...(wrecked && { hw: 40, hh: 14, height: 30 }) },
        FREE
      );
    }
    for (let index = 0; index < 4; index++) place(
      context, 'crate',
      { ...behind(middle, RAMPART.depots.r, NORTH + t0, Math.sign(t0) * (150 + (index % 2) * 36), (index >> 1) * 36), rot: NORTH + t0, hw: 16, hh: 16, group },
      FREE
    );
  }
}

/** Reeds all over the wet land down there. */
function reeds(context: Context, [mx, my]: readonly number[]) {
  const { n: count, from, to, arc } = RAMPART.reeds, { rng } = context;
  for (let slot = 0; slot < count; slot++) {
    const angle = NORTH + rng.range(-arc, arc), distance = OUTER.r + rng.range(from, to);
    addDecor(context, 'reeds', mx + Math.cos(angle) * distance, my + Math.sin(angle) * distance, rng.next() * TAU);
  }
}

/** Cliffs from the ends of the outer wall to the southern border: nothing comes up there. */
function cliffs(context: Context, middle: readonly number[]) {
  const { r: coordinates, out, least } = RAMPART.cliffs, [mx, my] = middle, end = (OUTER.reach + 0.62) * OUTER.each;
  for (const side of [-1, 1]) {
    const from = behind(middle, OUTER.r, NORTH + side * end, 0, 0), positionX = mx + side * (RAMPART.terrace.half + out);
    cliffRow(
      context, [[from.x, from.y], [positionX, lerp(from.y, my, 0.35)], [positionX, context.h + 200]],
      coordinates, { fixed: true, jitter: 0.2, least }
    ); // seen from the terrace too, which lies halfway up
    const nook = Object.values(behind(middle, INNER.r + 70, NORTH + side * INNER.reach * 0.96 * INNER.each, 0, 0));
    cliffRow(context, [nook, [positionX, nook[1] - 20]], coordinates, { fixed: true, jitter: 0, least }); // no nook where the inner wall meets them
    cliffRow(context, [[from.x + side * 40, from.y - 90], [from.x + side * 420, from.y - 330], [side < 0 ? 60 : context.w - 60, from.y - 420]], [80, 130], { gaps: [[0.62, 0.8]] });
  }
}

/** The last night: what still burns, and craters, burnt patches and wrecks in the yard and before the walls. */
function scars(context: Context, middle: readonly number[]) {
  const { rng } = context, { craters, wrecks, burnt, fires } = RAMPART.wrecked, spot = (r0: number, r1: number, arc: number) => behind(middle, rng.range(r0, r1), NORTH + rng.range(-arc, arc), 0, 0);
  for (let index = 0; index < craters; index++) { const point = spot(1750, 3100, 0.55); pave(context, point.x, point.y, 0, 0, 0, rng.range(26, 80), rng.pick(['ash', 'dirt'])); }
  for (let index = 0; index < burnt; index++) { const point = spot(700, 2350, 0.7); pave(context, point.x, point.y, 0, 0, 0, rng.range(40, 110), 'ash'); addDecor(
    context, rng.pick(['rubble', 'debris', 'rubble']), point.x, point.y, rng.next() * TAU
  ); }
  for (let index = 0; index < fires; index++) { const point = spot(...(index % 2 ? [2545, 2640] : [1750, 2280]) as [number,number], 0.62); addDecor(context, 'blaze', point.x, point.y, rng.next() * TAU); }
  for (let index = 0; index < wrecks; index++) { const point = spot(1720, 2900, 0.55); place(
    context, 'wreck',
    { ...point, rot: rng.next() * TAU, hw: rng.range(26, 60), hh: rng.range(14, 24), height: rng.range(16, 40) },
    OFF_ROAD
  ); }
}

export function rampart(context: Context, { damage }: { damage: number }) {
  const middle = middleOf(context);
  Object.assign(context.anchors, { rampart: [], bulwark: [], guns: [], turrets: [], refit: !!damage });
  context.gates = gatesOf(context, middle);
  context.crown = { x: middle[0], y: middle[1], outer: Array(2 * OUTER.reach + 1).fill(false), inner: Array(2 * INNER.reach + 1).fill(false), free: { outer: !!damage, inner: true } };
  context.pieces = new Map([[OUTER, new Map()], [INNER, new Map()]]); // the pieces of both walls by k
  cliffs(context, middle);
  outerWall(context, middle, damage);
  innerWall(context, middle, damage);
  guns(context, middle, damage);
  yard(context, middle, damage);
  if (damage) scars(context, middle);
  clearBands(context, ...middle);
  reeds(context, middle);
  context.anchors.afield = RAMPART.heads.at.map((time) => Object.values(behind(middle, RAMPART.heads.r, NORTH + time, 0, 0)) as [number, number]);
}

/** The last night: barricades on the slope of rubble in the hole of the outer wall, row behind row; the road stays open. */
function barricade(context: Context, middle: readonly number[]) {
  const { rows, long, gap, pieces } = RAMPART.wrecked.barricades, OPEN = { forbid: MASK.WATER | MASK.ROAD, gap: 0 };
  for (const [radius, over, shift] of rows) {
    for (let step = -over * radius + shift; step + long <= over * radius; step += long + gap) {
      pileUp(context, long, (time) => { const angle = NORTH + (step + time) / radius; return { ...behind(middle, radius, angle, 0, 0), a: angle }; }, context.groupSeq++, OPEN, pieces, true);
    }
  }
}

/** The last night: what the town's buildings look like after the first (once everything stands), and what bars the hole in the wall. */
export function batter(context: Context) {
  const def = context.recipe.special?.rampart;
  if (!def?.damage) return;
  const { rng } = context, HOMES = new Set(['house', 'shop', 'apartment', 'church', 'barn', 'greenhouse', 'building', 'warehouse', 'kiosk']);
  for (const scenery of context.obstacles) {
    if (!HOMES.has(scenery.kind) || scenery.damage !== undefined || !inArena(context, scenery.x, scenery.y)) continue;
    if (scenery.style !== 'command' && rng.chance(RAMPART.wrecked.houses) && scenery.hw! <= 130) Object.assign(
      scenery, { kind: 'ruin', style: 'brick', height: Math.min(scenery.height * 0.6, 90), floors: undefined }
    );
    else scenery.damage = rng.range(0.25, 0.8);
  }
  barricade(context, middleOf(context));
}
