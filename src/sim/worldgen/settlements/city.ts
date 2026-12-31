import type { Rng } from '../../../core/rng.ts';
import type { CityBlock, Context, Settlement, Street } from '../types.ts';
// City: a street grid with avenues, blocks split into lots (shared walls or walkable alleys), a highrise core, apartment
// and office rings, low-rise edges, plazas, parks, parking lots, bus stops, billboards and traffic lights. A metro city runs
// past the arena edge into the flat band outside so the skyline continues (those blocks are scenery only).
import { CITY, ROADS, OBSTACLE_SIZE, RELIEF } from '../../../config/world/worldgen.ts';
import { borderCrossings } from '../water.ts';
import { MASK, inArena } from '../context.ts';
import { addStreet } from '../roads.ts';
import { pave } from '../surface.ts';
import { ANYWHERE, OFF_ROAD, makeObstacle, canPlace, commitObstacle, place, addDecor } from '../place.ts';
import { polyDist } from '../grid.ts';
import { frame, addCar, xy } from './common.ts';

const SW = ROADS.sidewalk;

/** Grid line offsets from -ext to ext with block widths from CITY.block plus the street gap at each line. */
function lines(rng: Rng, ext: number, gap: number) {
  const out = [];
  let offsetX = -rng.range(...CITY.block) / 2 - gap / 2;
  while (offsetX > -ext) offsetX -= rng.range(...CITY.block) + gap;
  for (; offsetX < ext; offsetX += rng.range(...CITY.block) + gap) out.push(offsetX);
  return out;
}

function outsideDistrict({ inner }: Settlement, x: number, y: number, margin: number) {
  return !inner || Math.hypot(x - inner.x, y - inner.y) > inner.r + margin;
}

function inBounds(site: Settlement<CityBlock>, context: Context, positionX: number, positionY: number, margin: number) {
  if (!outsideDistrict(site, positionX, positionY, margin)) return false;
  if (site.metro) return positionX > -site.band && positionY > -site.band && positionX < context.w + site.band && positionY < context.h + site.band;
  return Math.hypot(positionX - site.x, positionY - site.y) < site.r;
}

/** Keep each continuous stretch, including both sides of an embedded settlement. */
function clipLine(site: Settlement<CityBlock>, context: Context, values: readonly number[], otherValues: readonly number[], avenue: boolean) {
  const count = Math.ceil(Math.hypot(otherValues[0] - values[0], otherValues[1] - values[1]) / 40), runs = [];
  let run: [number,number][] = [];
  for (let slot = 0; slot <= count; slot++) {
    const positionX = values[0] + ((otherValues[0] - values[0]) * slot) / count, positionY = values[1] + ((otherValues[1] - values[1]) * slot) / count;
    const ok = inBounds(site, context, positionX, positionY, (avenue ? CITY.avenueHalf : CITY.streetHalf) + SW)
      && (avenue || !context.rivers.some((rv) => polyDist(rv.pts, positionX, positionY) < rv.half + 70));
    if (ok) run.push([positionX, positionY]);
    else if (run.length) { runs.push(run); run = []; }
  }
  if (run.length) runs.push(run);
  return runs.filter((region) => region.length > 2);
}

/** Plan streets, avenues and blocks. */
export function* plan(site: Settlement<CityBlock>, context: Context) {
  const rng = context.rng;
  site.metro = context.biomeId === 'metro' && !!site.main;
  if (site.def.surrounds !== undefined) site.inner = context.sites[site.def.surrounds];
  site.band = CITY.outsideBand;
  const base = site.metro ? Math.round(site.axis! / (Math.PI / 2)) * (Math.PI / 2) : site.axis!;
  const rot = base + rng.range(...CITY.rot), at = frame(site.x, site.y, rot), ext = site.metro ? Math.hypot(context.w, context.h) / 2 + CITY.outsideBand : site.r;
  const sGap = 2 * (CITY.streetHalf + SW), us = lines(rng, ext, sGap), vs = lines(rng, ext, sGap);
  const mid = (arr: number[]) => arr.reduce((middle, offsetY, index) => (Math.abs(offsetY) < Math.abs(arr[middle]) ? index : middle), 0);
  const avenue = (arr: number[], index: number) => (index - mid(arr)) % CITY.avenueEvery === 0;
  Object.assign(site, { at, frameRot: rot, blocks: [], us, vs });
  for (const [list, alongU] of [[us, false], [vs, true]] as const) {
    for (const [index, column] of list.entries()) {
      yield;
      const av = avenue(list, index), half = av ? CITY.avenueHalf : CITY.streetHalf;
      const coordinates = alongU ? at(-ext, column) : at(column, -ext), otherCoordinates = alongU ? at(ext, column) : at(column, ext);
      for (const run of clipLine(site, context, coordinates, otherCoordinates, av)) {
        const rd = addStreet(context, 'street', run, { half, sidewalk: SW, site });
        rd.avenue = av;
        if (av) site.ports.push(run[0], run[run.length - 1]);
        if (av && index === mid(list) && alongU) site.chord = [run[0], run[run.length - 1]];
        if (site.metro && av && Math.abs(index - mid(list)) <= 1) exitAvenue(context, rd);
      }
    }
  }
  for (let index = 1; index < us.length; index++) {
    yield;
    for (let offset = 1; offset < vs.length; offset++) {
      const hu = (us[index] - us[index - 1]) / 2, hv = (vs[offset] - vs[offset - 1]) / 2;
      const gu = (avenue(us, index - 1) ? CITY.avenueHalf : CITY.streetHalf) + SW, gu2 = (avenue(us, index) ? CITY.avenueHalf : CITY.streetHalf) + SW;
      const gv = (avenue(vs, offset - 1) ? CITY.avenueHalf : CITY.streetHalf) + SW, gv2 = (avenue(vs, offset) ? CITY.avenueHalf : CITY.streetHalf) + SW;
      const u0 = us[index - 1] + gu, u1 = us[index] - gu2, v0 = vs[offset - 1] + gv, v1 = vs[offset] - gv2;
      const cu = (u0 + u1) / 2, cv = (v0 + v1) / 2, [positionX, positionY] = at(cu, cv);
      if (u1 - u0 < 120 || v1 - v0 < 120 || !inBounds(site, context, positionX, positionY, Math.hypot(hu, hv))) continue;
      const wet = context.rivers.some((rv) => polyDist(rv.pts, positionX, positionY) < rv.half + Math.min(hu, hv));
      site.blocks.push({ cu, cv, bw: u1 - u0, bh: v1 - v0, x: positionX, y: positionY, riverside: wet });
    }
  }
  site.pads.push({ x: site.x, y: site.y, r: site.metro ? ext : site.r, blend: 1 });
}

/** A metro avenue that crosses the arena border keeps going out through a mountain pass. */
function exitAvenue(context: Context, rd: Street) {
  for (const point of borderCrossings(context, rd.pts)) {
    context.passes.push({ ...point, half: RELIEF.passWidth });
    const atStart = Math.hypot(rd.pts[0][0] - point.x, rd.pts[0][1] - point.y) < Math.hypot(rd.pts[rd.pts.length - 1][0] - point.x, rd.pts[rd.pts.length - 1][1] - point.y);
    const end = atStart ? rd.pts[0] : rd.pts[rd.pts.length - 1], tail: [number,number][] = [];
    for (let step = 100; step <= ROADS.exitOut + (point.dy > 0.7 ? context.onward : 0); step += 100) tail.push([end[0] + point.dx * step, end[1] + point.dy * step]);
    rd.pts = atStart ? [...tail.reverse(), ...rd.pts] : [...rd.pts, ...tail];
  }
}

/** A starting settlement displaces the city core to the first blocks around its perimeter. */
function district(site: Settlement<CityBlock>, context: Context, cityBlock: CityBlock) {
  const radius = site.metro ? Math.min(context.w, context.h) / 2 : site.r;
  const centre = site.inner ?? site;
  const innerRadius = site.inner ? site.inner.r + Math.hypot(cityBlock.bw, cityBlock.bh) / 2 : 0;
  const distance = (Math.hypot(cityBlock.x - centre.x, cityBlock.y - centre.y) - innerRadius) / (radius - innerRadius);
  return distance < CITY.core ? 0 : distance < CITY.mid ? 1 : 2;
}

/** Build every block by its use. */
export function* build(site: Settlement<CityBlock>, context: Context) {
  const rng = context.rng, anchors = context.anchors;
  const special = [anchors.player, ...Object.values(anchors.structures || {})];
  for (const cityBlock of site.blocks) {
    const scenery = !inArena(context, cityBlock.x, cityBlock.y, -40);
    const hit = special.some((coordinates) => Math.abs(rel(site, coordinates)[0] - cityBlock.cu) < cityBlock.bw / 2 + 60 && Math.abs(rel(site, coordinates)[1] - cityBlock.cv) < cityBlock.bh / 2 + 60);
    const dist = district(site, context, cityBlock), roll = rng.next();
    if (hit) plaza(site, context, cityBlock, true);
    else if (cityBlock.riverside) park(site, context, cityBlock);
    else if (scenery) lots(site, context, cityBlock, dist, true);
    else if (dist > 0 && roll < CITY.park) park(site, context, cityBlock);
    else if (roll < CITY.park + CITY.plaza) plaza(site, context, cityBlock, false);
    else if (dist > 0 && roll < CITY.park + CITY.plaza + CITY.parking) parking(site, context, cityBlock);
    else lots(site, context, cityBlock, dist, false);
    yield;
  }
  yield* furniture(site, context);
}

/** World point -> city frame (u, v). */
function rel(site: Settlement<CityBlock>, [positionX, positionY]: readonly number[]) {
  const cosine = Math.cos(site.frameRot), sine = Math.sin(site.frameRot), dx = positionX - site.x, dy = positionY - site.y;
  return [dx * cosine + dy * sine, -dx * sine + dy * cosine];
}

/** Recursive lot split of a block rectangle [u0, v0, u1, v1]; leaves get a building each. */
function split(rng: Rng, range: number[], depth: number, out: number[][]) {
  const width = range[2] - range[0], height = range[3] - range[1];
  if (depth <= 0 || (width < CITY.minLot && height < CITY.minLot)) { out.push(range); return; }
  const alley = rng.chance(0.35) ? CITY.alley : 0, alongU = width > height;
  const length = alongU ? width : height, progress = rng.range(0.38, 0.62) * length;
  if (length - alley < 160) { out.push(range); return; }
  const values = alongU ? [range[0], range[1], range[0] + progress - alley / 2, range[3]] : [range[0], range[1], range[2], range[1] + progress - alley / 2];
  const otherValues = alongU ? [range[0] + progress + alley / 2, range[1], range[2], range[3]] : [range[0], range[1] + progress + alley / 2, range[2], range[3]];
  split(rng, values, depth - 1, out);
  split(rng, otherValues, depth - 1, out);
}

const KIND_BY_DISTRICT = [['highrise', 'highrise', 'building'], ['apartment', 'building', 'apartment', 'shop'], ['house', 'apartment', 'shop', 'building']];

/** Buildings on split lots; edge lots step back from the street by a setback, inner edges share walls. */
function lots(site: Settlement<CityBlock>, context: Context, cityBlock: CityBlock, dist: number, scenery: boolean) {
  const rng = context.rng, rot = site.frameRot, group = context.groupSeq++, setback = dist === 0 ? CITY.coreSetback : rng.range(...CITY.setback);
  const rect = [
    cityBlock.cu - cityBlock.bw / 2 + setback, cityBlock.cv - cityBlock.bh / 2 + setback,
    cityBlock.cu + cityBlock.bw / 2 - setback, cityBlock.cv + cityBlock.bh / 2 - setback
  ], out: number[][] = [];
  split(rng, rect, rng.int(...CITY.splitDepth) + (dist === 2 ? 1 : 0), out);
  const kinds = dist === 1 && rng.chance(CITY.midHighrise) ? KIND_BY_DISTRICT[0] : KIND_BY_DISTRICT[dist];
  for (const range of out) {
    let kind = rng.pick(kinds);
    const hw = (range[2] - range[0]) / 2, hh = (range[3] - range[1]) / 2;
    if (kind === 'house' && (hw > 80 || hh > 70)) kind = 'building';
    if (kind === 'shop' && (hw > 70 || hh > 55)) kind = 'apartment';
    const size = OBSTACLE_SIZE[kind];
    const height = kind === 'highrise' ? rng.range(...size.h) * (dist === 0 ? 1 : 0.6) : rng.range(...size.h);
    const style = kind === 'highrise' ? rng.pick(CITY.highriseStyles) : kind === 'apartment' ? rng.pick(CITY.apartmentStyles)
      : kind === 'building' ? rng.pick(CITY.buildingStyles) : undefined;
    const [positionX, positionY] = site.at((range[0] + range[2]) / 2, (range[1] + range[3]) / 2);
    const scenery = makeObstacle(context, kind, { x: positionX, y: positionY, rot, hw, hh, height, style, group });
    if (canPlace(context, scenery, { outside: true })) commitObstacle(context, scenery);
  }
  if (!scenery && rng.chance(CITY.billboard) && dist > 0) {
    const [positionX, positionY] = site.at(cityBlock.cu, cityBlock.cv - cityBlock.bh / 2 - 4);
    place(context, 'billboard', { x: positionX, y: positionY, rot, style: rng.pick(['ad', 'ad', 'colony']) }, ANYWHERE);
  }
}

/** Concrete plaza with trees, benches, lamps, a kiosk and a billboard (or an open square around an anchor). */
function plaza(site: Settlement<CityBlock>, context: Context, cityBlock: CityBlock, open: boolean) {
  const rng = context.rng, rot = site.frameRot;
  pave(context, cityBlock.x, cityBlock.y, rot, cityBlock.bw / 2 + SW, cityBlock.bh / 2 + SW, 0, 'concrete', MASK.PAVED);
  const pt = (fu: number, fv: number) => site.at(cityBlock.cu + fu * cityBlock.bw / 2, cityBlock.cv + fv * cityBlock.bh / 2);
  for (const [fu, fv] of [[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]]) {
    place(context, 'tree', { ...xy(pt(fu, fv)), style: 'broad' });
    addDecor(context, 'bench', ...pt(fu * 0.55, fv * 0.8), rot);
    addDecor(context, 'lamp', ...pt(fu * 0.5, fv * 0.5), rot);
    addDecor(context, 'flowers', ...pt(fu * 0.7, fv * 0.65), rng.next() * 6);
  }
  if (open) return;
  place(context, 'kiosk', { ...xy(pt(0.3, 0)), rot });
  addDecor(context, 'trash', ...pt(0.42, 0.1), 0);
  if (rng.chance(0.6)) place(context, 'billboard', { ...xy(pt(-0.2, 0.9)), rot, style: 'colony' });
}

/** Park: grass with scattered trees and bushes, crossing paths, benches and lamps. */
function park(site: Settlement<CityBlock>, context: Context, cityBlock: CityBlock) {
  const rng = context.rng, rot = site.frameRot;
  pave(context, cityBlock.x, cityBlock.y, rot, cityBlock.bw / 2, cityBlock.bh / 2, 0, 'grass', MASK.PAVED);
  pave(context, cityBlock.x, cityBlock.y, rot, cityBlock.bw / 2, 12, 0, 'gravel');
  pave(context, cityBlock.x, cityBlock.y, rot, 12, cityBlock.bh / 2, 0, 'gravel');
  for (let slot = 0; slot < 14; slot++) {
    const offsetX = cityBlock.cu + rng.range(-0.45, 0.45) * cityBlock.bw, offsetY = cityBlock.cv + rng.range(-0.45, 0.45) * cityBlock.bh;
    if (Math.abs(offsetX - cityBlock.cu) < 60 || Math.abs(offsetY - cityBlock.cv) < 60) continue;
    place(context, rng.chance(0.7) ? 'tree' : 'bush', {
      ...xy(site.at(offsetX, offsetY)), style: rng.chance(0.7) ? rng.pick(['broad', 'birch']) : 'green',
    }, OFF_ROAD);
  }
  for (const side of [-1, 1]) {
    addDecor(context, 'bench', ...site.at(cityBlock.cu + side * 40, cityBlock.cv + 24), rot);
    addDecor(context, 'lamp', ...site.at(cityBlock.cu + side * 30, cityBlock.cv - 20), rot);
    addDecor(context, 'flowers', ...site.at(cityBlock.cu + side * 80, cityBlock.cv - 30), 0);
  }
}

/** Parking lot: rows of cars nose to nose with drive aisles, lamps and cones. */
function parking(site: Settlement<CityBlock>, context: Context, cityBlock: CityBlock) {
  const rng = context.rng, rot = site.frameRot;
  pave(context, cityBlock.x, cityBlock.y, rot, cityBlock.bw / 2, cityBlock.bh / 2, 0, 'asphalt', MASK.PAVED);
  for (let offsetY = cityBlock.cv - cityBlock.bh / 2 + 34; offsetY < cityBlock.cv + cityBlock.bh / 2 - 30; offsetY += 112 + 44) {
    const group = context.groupSeq++;
    for (let offsetX = cityBlock.cu - cityBlock.bw / 2 + 24; offsetX < cityBlock.cu + cityBlock.bw / 2 - 20; offsetX += 25) {
      if (rng.chance(0.4)) continue;
      addCar(context, ...site.at(offsetX, offsetY), rot + Math.PI / 2 + rng.range(-0.04, 0.04), { group });
    }
    addDecor(context, 'lamp', ...site.at(cityBlock.cu, offsetY + 60), rot);
  }
  for (let slot = 0; slot < 3; slot++) addDecor(
    context, 'cone',
    ...site.at(cityBlock.cu + rng.range(-0.4, 0.4) * cityBlock.bw, cityBlock.cv + rng.range(-0.4, 0.4) * cityBlock.bh),
    rng.next() * 6
  );
}

/** Traffic lights, hydrants, trash, bus stops and parked cars along the city streets. */
function* furniture(site: Settlement<CityBlock>, context: Context) {
  const rng = context.rng, rot = site.frameRot;
  for (const offsetX of site.us) {
    yield;
    for (const offsetY of site.vs) {
      const [positionX, positionY] = site.at(offsetX, offsetY);
      if (!inArena(context, positionX, positionY, 40) || !outsideDistrict(site, positionX, positionY, CITY.avenueHalf + SW + 60)) continue;
      const off = CITY.streetHalf + SW * 0.5;
      addDecor(context, 'trafficlight', ...site.at(offsetX + off, offsetY + off), rot);
      addDecor(context, 'trafficlight', ...site.at(offsetX - off, offsetY - off), rot + Math.PI);
      if (rng.chance(0.5)) addDecor(context, 'hydrant', ...site.at(offsetX + off + 30, offsetY - off), rot);
      if (rng.chance(0.4)) addDecor(context, 'trash', ...site.at(offsetX - off - 40, offsetY + off), rot);
    }
  }
  for (const rd of context.roads) {
    if (rd.site !== site) continue;
    yield;
    const parkOff = rd.half - 13;
    for (let index = 1; index < rd.pts.length; index += 2) {
      const [ax, ay] = rd.pts[index - 1], [bx, by] = rd.pts[index], angle = Math.atan2(by - ay, bx - ax);
      if (!inArena(context, ax, ay, 60)) continue;
      const side = rng.chance(0.5) ? 1 : -1, nx = -Math.sin(angle) * side, ny = Math.cos(angle) * side;
      if (rng.chance(CITY.parkedCar)) addCar(context, ax + nx * parkOff, ay + ny * parkOff, angle + rng.range(-0.04, 0.04));
      else if (rd.avenue && rng.chance(CITY.busStop * 0.3)) {
        const off = rd.half + SW * 0.5;
        addDecor(context, 'sign', ax + nx * off, ay + ny * off, angle);
        addDecor(context, 'bench', ax + nx * (off + 6) + Math.cos(angle) * 20, ay + ny * (off + 6) + Math.sin(angle) * 20, angle);
      }
    }
  }
}
