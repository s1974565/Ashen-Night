import type { Context, Setpiece, Street } from './types.ts';
// Set pieces that tell what happened without words — a crashed dropship with its gouge, an abandoned convoy, a barricaded
// street, a burned bus, a sandbag last stand, a filling station —, the landmarks of the open country (landmarks.ts) and the
// pieces of a night (recipe.special): the landing field, the walls and rings around Reedwater, the station, the power complex, the pit, the gate the convoy drives to (arrival.ts), and the walls with gates (stronghold.ts).
import { SETPIECES, ROADS, COUNTRY } from '../../config/world/worldgen.ts';
import { TAU, lerp } from '../../core/math.ts';
import { MASK, maskAt, inArena, keepClear } from './context.ts';
import { pave } from './surface.ts';
import { ANYWHERE, OFF_ROAD, commitObstacle, makeObstacle, place, addDecor, strew } from './place.ts';
import { findSpot } from './plan.ts';
import { roomAt } from './country.ts';
import { rampart } from './rampart.ts';
import { arrival } from './arrival.ts';
import { rings } from './rings.ts';
import { quarters } from './quarters.ts';
import { powerplant } from './powerplant.ts';
import { station } from './station.ts';
import { SIGNAL } from '../../config/missions/signal.ts';
import { placePillars } from './pillars.ts';
import { placePit } from './pit.ts';
import { stronghold } from './stronghold.ts';
import { chapel, mast, battery, depot, orchard, turbines, drill, wreckfield } from './landmarks.ts';
import { polyLength, alongPoly, stampShape } from './grid.ts';
import { frame, lineOf, addCar, xy } from './settlements/common.ts';
import { roadblocks } from './roadblocks.ts';

/** Keep the open side of the canyon house clear for the distress signal. */
function signalHouse(context: Context) {
  const { house: { at: [offsetX, offsetY], facing, damage, ...size }, echo, spot } = SIGNAL;
  const positionX = offsetX * context.w, positionY = offsetY * context.h, cosine = Math.cos(facing), sine = Math.sin(facing);
  const from = (out: number, side = 0) => ({ x: positionX + cosine * out - sine * side, y: positionY + sine * out + cosine * side }), before = from(spot.out);
  commitObstacle(context, Object.assign(makeObstacle(context, 'house', { x: positionX, y: positionY, rot: facing, ...size, style: 'open', vital: true }), { damage }));
  stampShape(context.grid, before.x, before.y, 0, 0, 0, spot.r + 20, 0, (index) => { context.mask[index] |= MASK.KEEP; });
  context.signal = { ...before, r: spot.r, house: { x: positionX, y: positionY }, echo: { ...from(echo.out, echo.side), up: echo.up } };
}

/** Crashed dropship: hull, torn wing and tail, a gouge ploughed behind it, spilled cargo and the crew. */
function dropship(context: Context, positionX: number, positionY: number, rot: number) {
  const rng = context.rng, DROPSHIP = SETPIECES.dropship, group = context.groupSeq++, at = frame(positionX, positionY, rot);
  const [hw, hh, ht] = DROPSHIP.hull, [ww, wh, wt] = DROPSHIP.wing, [tw, th, tt] = DROPSHIP.tail;
  for (let offsetX = 0; offsetX < DROPSHIP.trail; offsetX += 40) {
    const [gx, gy] = at(-hw - offsetX, Math.sin(offsetX / 90) * 10), width = lerp(hh * 0.9, 12, offsetX / DROPSHIP.trail);
    pave(context, gx, gy, rot, 24, width, 0, 'dirt');
    if (rng.chance(0.5)) addDecor(context, rng.pick(['debris', 'rubble', 'debris']), gx + rng.range(-30, 30), gy + rng.range(-30, 30), rng.next() * TAU);
  }
  place(context, 'wreck', { ...xy(at(0, 0)), rot, hw, hh, height: ht, group }, ANYWHERE);
  place(context, 'wreck', { ...xy(at(hw * 0.4, hh + wh + 60)), rot: rot - 0.7, hw: ww, hh: wh, height: wt, group }, ANYWHERE);
  place(context, 'wreck', { ...xy(at(-hw - tw - 150, -hh - 40)), rot: rot + 1.1, hw: tw, hh: th, height: tt, group }, ANYWHERE);
  for (let slot = 0, count = rng.int(...DROPSHIP.crates); slot < count; slot++) {
    place(context, 'crate', { ...xy(at(rng.range(hw + 80, hw + 260), rng.range(-160, 160))), rot: rng.next() * TAU }, ANYWHERE);
  }
  for (let slot = 0; slot < 4; slot++) addDecor(context, 'barrel', ...at(rng.range(-hw, hw), hh + rng.range(20, 50)), rng.next() * TAU);
  for (let slot = 0; slot < 2; slot++) addDecor(context, 'skeleton', ...at(rng.range(hw, hw + 90), rng.range(-60, 60)), rng.next() * TAU);
  addDecor(context, 'cable', ...at(hw * 0.2, -hh - 30), rot + 0.4, { len: 140, scale: 1 });
}

/** A ring of sandbags with one opening, the defenders' bones and their spent supplies, a wreck beside it. */
function lastStand(context: Context, positionX: number, positionY: number) {
  const rng = context.rng, LASTSTAND = SETPIECES.laststand, group = context.groupSeq++, open = rng.next() * TAU;
  for (let slot = 0; slot < LASTSTAND.sandbags; slot++) {
    const angle = open + LASTSTAND.gapArc / 2 + (slot + 0.5) * ((TAU - LASTSTAND.gapArc) / LASTSTAND.sandbags);
    place(context, 'sandbag', {
      x: positionX + Math.cos(angle) * LASTSTAND.radius, y: positionY + Math.sin(angle) * LASTSTAND.radius, rot: angle + Math.PI / 2,
      hw: (LASTSTAND.radius * (TAU - LASTSTAND.gapArc)) / LASTSTAND.sandbags / 2 + 2, group,
    }, ANYWHERE);
  }
  strew(context, ['skeleton'], rng.int(...LASTSTAND.skeletons), positionX, positionY, 50, 50);
  strew(context, ['barrel', 'debris', 'tire', 'rubble'], 6, positionX, positionY, 70, 70);
  place(context, 'wreck', {
    x: positionX + Math.cos(open + Math.PI) * (LASTSTAND.radius + 140), y: positionY + Math.sin(open + Math.PI) * (LASTSTAND.radius + 140), rot: rng.next() * TAU, hw: 46,
    hh: 30, height: 60,
  }, OFF_ROAD);
}

/** Pick a stretch of a road away from keep-outs; returns {x, y, tx, ty} or null. */
function roadSpot(context: Context, rd: Street, need: number) {
  const cum = polyLength(rd.pts), total = cum[cum.length - 1], rng = context.rng;
  for (let step = 0; step < 30; step++) {
    const distanceAlong = rng.range(0.1, 0.9) * total, point = alongPoly(rd.pts, cum, distanceAlong), candidate = alongPoly(rd.pts, cum, distanceAlong + need);
    if (!inArena(context, point.x, point.y, 150) || !inArena(context, candidate.x, candidate.y, 150)) continue;
    if (maskAt(context, point.x, point.y) & MASK.KEEP || maskAt(context, candidate.x, candidate.y) & MASK.KEEP) continue;
    return { s: distanceAlong, cum };
  }
  return null;
}

/** Abandoned convoy: trucks and cars stopped nose to tail in one lane, some burned out, people who never got out. */
function convoy(context: Context, rd: Street) {
  const rng = context.rng, CONVOY = SETPIECES.convoy, count = rng.int(...CONVOY.vehicles), spot = roadSpot(context, rd, count * 110);
  if (!spot) return;
  const group = context.groupSeq++, lane = rd.half * 0.45;
  let distanceAlong = spot.s;
  for (let slot = 0; slot < count; slot++) {
    const point = alongPoly(rd.pts, spot.cum, distanceAlong), rot = Math.atan2(point.ty, point.tx) + rng.range(-0.18, 0.18);
    const positionX = point.x - point.ty * lane, positionY = point.y + point.tx * lane, roll = rng.next();
    let object;
    if (rng.chance(CONVOY.burned)) object = place(context, 'wreck', { x: positionX, y: positionY, rot, hw: 38, hh: 14, height: 26, group }, ANYWHERE);
    else if (roll < 0.4) object = place(context, 'truck', { x: positionX, y: positionY, rot, style: rng.pick(['cargo', 'military', 'tanker']), group }, ANYWHERE);
    else if (roll < 0.55) object = place(context, 'bus', { x: positionX, y: positionY, rot, group }, ANYWHERE);
    else object = addCar(context, positionX, positionY, rot, { group, skeleton: CONVOY.skeletons });
    const half = object ? object.hw : 30;
    if (object && rng.chance(CONVOY.skeletons * 0.5)) addDecor(context, 'skeleton', positionX + point.ty * 40, positionY - point.tx * 40, rng.next() * TAU);
    if (rng.chance(0.6)) addDecor(context, rng.pick(['debris', 'tire', 'cone', 'barrel']), positionX - point.ty * (lane + 30), positionY + point.tx * (lane + 30), rng.next() * TAU);
    distanceAlong += half! * 2 + rng.range(...CONVOY.spacing);
  }
}

/** A street closed by cars, sandbags and barriers with one lane left open. */
function barricade(context: Context, rd: Street, sp: Setpiece) {
  const rng = context.rng, BARRICADE = SETPIECES.barricade, cum = polyLength(rd.pts), total = cum[cum.length - 1];
  const near = sp.near === 'player' && context.anchors.player;
  let best = null;
  for (let step = 0; step < 20; step++) {
    const distanceAlong = rng.range(0.15, 0.85) * total, point = alongPoly(rd.pts, cum, distanceAlong);
    if (!inArena(context, point.x, point.y, 150) || maskAt(context, point.x, point.y) & MASK.KEEP) continue;
    const distance = near ? Math.hypot(point.x - near[0], point.y - near[1]) : 0;
    if (!best || distance < best.d) best = { p: point, d: distance };
  }
  if (!best) return;
  const { p: point } = best, nx = -point.ty, ny = point.tx, reach = rd.half + (rd.sidewalk || 0), openSide = rng.chance(0.5) ? 1 : -1, group = context.groupSeq++;
  const angle = -reach + (openSide < 0 ? BARRICADE.openLane : 0), other = reach - (openSide > 0 ? BARRICADE.openLane : 0);
  lineOf(context, 'sandbag', point.x + nx * angle, point.y + ny * angle, point.x + nx * other, point.y + ny * other, { group, seg: 60, place: ANYWHERE });
  const cars = rng.int(...BARRICADE.cars);
  for (let slot = 0; slot < cars; slot++) {
    const progress = lerp(angle, other, (slot + 0.5) / cars);
    addCar(context, point.x + nx * progress + point.tx * 30, point.y + ny * progress + point.ty * 30, Math.atan2(ny, nx) + rng.range(-0.2, 0.2), { group, place: ANYWHERE });
  }
  for (let slot = 0; slot < 5; slot++) {
    addDecor(
      context, rng.pick(['cone', 'barrel', 'sign', 'debris']), point.x + nx * rng.range(-reach, reach) - point.tx * rng.range(20, 60),
      point.y + ny * rng.range(-reach, reach) - point.ty * rng.range(20, 60), rng.next() * TAU
    );
  }
}

/** A burned-out bus slewed across a street lane. */
function burnedBus(context: Context, rd: Street) {
  const rng = context.rng, spot = roadSpot(context, rd, 120);
  if (!spot) return;
  const point = alongPoly(rd.pts, spot.cum, spot.s), positionX = point.x - point.ty * rd.half * 0.3, positionY = point.y + point.tx * rd.half * 0.3;
  if (!place(context, 'bus', { x: positionX, y: positionY, rot: Math.atan2(point.ty, point.tx) + rng.range(-0.35, 0.35) }, ANYWHERE)) return;
  strew(context, ['debris', 'tire', 'rubble'], rng.int(...SETPIECES.bus.debris), positionX, positionY, 90, 60);
  addDecor(context, 'skeleton', positionX + point.tx * 70, positionY + point.ty * 70, rng.next() * TAU);
}

/** A filling station beside a country road, with its tank, the last cars at the pumps and a billboard. */
function fuelStop(context: Context, rd: Street) {
  const rng = context.rng, FUELSTOP = SETPIECES.fuelstop;
  for (let step = 0; step < FUELSTOP.tries; step++) {
    const spot = roadSpot(context, rd, 200);
    if (!spot) return;
    const point = alongPoly(rd.pts, spot.cum, spot.s), side = rng.chance(0.5) ? 1 : -1, rot = Math.atan2(point.ty, point.tx) + (side > 0 ? 0 : Math.PI);
    const at = frame(point.x, point.y, rot), off = rd.half + FUELSTOP.off;
    if (!place(context, 'gasstation', { ...xy(at(0, off)), rot, hw: 88, hh: 54 }, OFF_ROAD)) continue;
    pave(context, ...at(0, off), rot, 170, FUELSTOP.off - 4, 0, 'concrete');
    place(context, 'tank', { ...xy(at(200, off + 30)), r: 42, style: 'fuel' }, OFF_ROAD);
    place(context, 'kiosk', { ...xy(at(-190, off + 20)), rot }, OFF_ROAD);
    place(context, 'billboard', { ...xy(at(-330, off)), rot, style: 'ad' }, OFF_ROAD);
    addCar(context, ...at(30, rd.half + 30), rot, { place: OFF_ROAD });
    addDecor(context, 'sign', ...at(130, rd.half + 20), rot);
    for (const offsetX of [-120, 120]) addDecor(context, 'lamp', ...at(offsetX, rd.half + 14), rot);
    strew(context, ['barrel', 'trash', 'tire'], 5, ...at(0, off + 40), 170, 60);
    return;
  }
}

/** Road choice for a recipe set piece: `on` index into the recipe-made roads, else a street (in a settlement if wanted). */
function pickRoad(context: Context, sp: Setpiece, street: boolean) {
  const legs = context.roads.filter((street) => street.leg && !street.convoy);
  if (sp.on !== undefined) {
    const leg = context.legs[sp.on], rd = context.roads.find((street) => street.leg === leg && !street.convoy);
    if (rd) return rd;
  }
  const pool = street ? context.roads.filter((street) => street.site && street.kind === 'street') : legs;
  return pool.length ? context.rng.pick(pool) : legs.length ? context.rng.pick(legs) : null;
}

/** Set pieces that stand in the open: build(ctx, x, y, rot) and the radius they need. */
const OPEN = {
  dropship: { build: dropship, r: 300 }, laststand: { build: lastStand, r: 200 }, chapel: { build: chapel, r: 230 }, mast: { build: mast, r: 230 },
  battery: { build: battery, r: 270 }, depot: { build: depot, r: 300 }, orchard: { build: orchard, r: 420 }, turbines: { build: turbines, r: 460 },
  drill: { build: drill, r: 250 }, wreckfield: { build: wreckfield, r: 380 },
};
/** Set pieces on a road: build(ctx, road, sp); `street` ones look for a street of a settlement first. */
const ROADSIDE = {
  convoy: { build: convoy },
  barricade: { build: barricade, street: true },
  bus: { build: burnedBus, street: true },
  fuelstop: { build: fuelStop },
};

/** An open spot of radius r, as far as possible from everything else there is to see (`seen`, [x, y] each). */
function openSpot(context: Context, radius: number, seen: number[][]) {
  const cap = COUNTRY.room, bad = MASK.KEEP | MASK.WATER | MASK.ROAD | MASK.SITE | MASK.FIELD | MASK.PAVED;
  const free = (positionX: number, positionY: number) => !(maskAt(context, positionX, positionY) & bad) && roomAt(context, positionX, positionY) > radius && seen.every(([sx, sy]) => Math.hypot(sx - positionX, sy - positionY) > radius * 2);
  return findSpot(context, radius + 100, free, {
    score: (positionX: number, positionY: number) => Math.min(
      cap, roomAt(context, positionX, positionY),
      ...seen.map(([sx, sy]) => Math.hypot(sx - positionX, sy - positionY))
    ) + context.rng.next() * COUNTRY.chance,
  });
}

/** Landmarks for the open country, one per COUNTRY.landmark of arena, no kind twice before all have been used. */
function pickLandmarks(context: Context): Setpiece[] {
  const kinds = (context.recipe.country !== false && COUNTRY.landmarks[context.biomeId as keyof typeof COUNTRY.landmarks]) || [], out = [];
  for (let count = kinds.length && Math.round((context.w * context.h) / COUNTRY.landmark), pool: string[] = []; out.length < count;) {
    if (!pool.length) pool = kinds.slice();
    out.push({ kind: pool.splice(context.rng.int(0, pool.length - 1), 1)[0] });
  }
  return out;
}

/** Place the recipe's set pieces and the landmarks of the country around them. */
export function* placeSetpieces(context: Context) {
  const seen: number[][] = [];
  for (const sp of [...(context.recipe.setpieces || []), ...pickLandmarks(context)]) {
    yield;
    const open = OPEN[sp.kind as keyof typeof OPEN], side = ROADSIDE[sp.kind as keyof typeof ROADSIDE];
    if (open) {
      const at: number[] | null = sp.at ? [sp.at[0] * context.w, sp.at[1] * context.h] : openSpot(context, open.r, seen);
      if (!at) continue;
      seen.push(at);
      open.build(context, ...at as [number, number], sp.rot ?? context.rng.next() * TAU);
    } else {
      const rd = pickRoad(context, sp, "street" in side && side.street);
      if (rd) side.build(context, rd, sp);
    }
  }
}

// ---------- night specials ----------

/** A round field of concrete with lamps around it. */
function pad(context: Context, positionX: number, positionY: number, radius: number) {
  pave(context, positionX, positionY, 0, 0, 0, radius, 'concrete', MASK.PAVED);
  for (let slot = 0; slot < 8; slot++) {
    const angle = (slot / 8) * TAU;
    addDecor(context, 'lamp', positionX + Math.cos(angle) * (radius - 12), positionY + Math.sin(angle) * (radius - 12), angle);
    addDecor(context, 'cone', positionX + Math.cos(angle + 0.3) * (radius + 10), positionY + Math.sin(angle + 0.3) * (radius + 10), angle);
  }
}

/** The last night: open ground beside the village for the ships that take everybody away. */
function landingField(context: Context, { at: [offsetX, offsetY], r: radius }: { at: readonly number[], r: number }) {
  pad(context, offsetX * context.w, offsetY * context.h, radius);
  keepClear(context, offsetX * context.w, offsetY * context.h, radius + 40);
}

/** Mesas standing in a badlands arena. */
function mesas(context: Context, count: number) {
  for (let slot = 0, step = 0; slot < count && step < count * 12; step++) {
    const positionX = context.rng.range(200, context.w - 200), positionY = context.rng.range(200, context.h - 200);
    if (place(
      context, 'mesa', { x: positionX, y: positionY, style: context.biome.nature.rock },
      { forbid: MASK.WATER | MASK.ROAD | MASK.KEEP | MASK.SITE, gap: ROADS.half.street * 3 }
    )) slot++;
  }
}

/** Place the recipe's special pieces (before settlements fill in). */
export function placeSpecials(context: Context) {
  const sp = context.recipe.special || {};
  if (sp.landingField) landingField(context, sp.landingField);
  if (sp.rampart) rampart(context, sp.rampart);
  if (sp.arrival) arrival(context);
  if (sp.rings) rings(context);
  if (sp.quarters) quarters(context, sp.rampart!.damage);
  if (sp.mesas) mesas(context, sp.mesas);
  if (sp.stronghold) stronghold(context);
  if (sp.pit) { placePillars(context); placePit(context, sp.pit); }
  if (sp.roadblocks) roadblocks(context);
  if (sp.station) station(context);
  if (sp.powerplant) powerplant(context);
  if (sp.signal) signalHouse(context);
}
