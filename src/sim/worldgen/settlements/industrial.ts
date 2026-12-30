import type { Pair } from '../../types.ts';
import type { Context, Lot, Settlement } from '../types.ts';
// Industrial estate: fenced lots along a main street — warehouses with loading yards, a factory with chimneys and pipe
// racks, an explosive tank farm (chains!), a container yard under gantry cranes, a rail yard with trains of wagons — and a
// line of power pylons. A refinery estate swaps the plant for a refinery and doubles the tanks.
import { INDUSTRIAL, ROADS, OBSTACLE_SIZE } from '../../../config/world/worldgen.ts';
import { MASK } from '../context.ts';
import { addStreet } from '../roads.ts';
import { pave } from '../surface.ts';
import { ANYWHERE, OFF_ROAD, place, compound, commitCompound, addDecor } from '../place.ts';
import { frame, lineOf, addCar, xy } from './common.ts';

const SW = ROADS.sidewalk;
const USES = ['warehouse', 'factory', 'tanks', 'containers', 'railyard', 'warehouse'];
const STYLES_WAGON = ['box', 'tanker', 'hopper', 'flat'];

/** Plan the main street, cross streets and lots. */
export function plan(site: Settlement, context: Context) {
  const rng = context.rng, rot = site.axis!, at = frame(site.x, site.y, rot);
  const lw = rng.range(...INDUSTRIAL.lot[0]), lh = rng.range(...INDUSTRIAL.lot[1]), gap = 2 * (ROADS.half.street + SW);
  const cols = Math.max(2, Math.min(4, Math.floor((2 * site.r) / (2 * lw + gap))));
  const total = cols * 2 * lw + (cols - 1) * gap, vOff = ROADS.half.street + SW + lh;
  Object.assign(site, { at, frameRot: rot, lots: [] });
  const ext = total / 2 + 120;
  site.main = addStreet(context, site.through === 'highway' ? 'highway' : 'street', [at(-ext, 0), at(ext, 0)], { site, sidewalk: SW });
  site.chord = [at(-ext, 0), at(ext, 0)];
  site.ports.push(...site.chord);
  const uses = site.def.refinery ? ['factory', 'tanks', 'tanks', 'containers', 'railyard', 'warehouse'] : USES.slice();
  for (let index = 0; index < cols; index++) {
    const cu = -total / 2 + lw + index * (2 * lw + gap);
    if (index > 0) {
      const offsetX = cu - lw - gap / 2;
      addStreet(context, 'street', [at(offsetX, -2 * vOff), at(offsetX, 2 * vOff)], { site, sidewalk: SW });
    }
    for (const side of [-1, 1]) {
      const slot = site.lots.length;
      const [next] = uses.splice(slot === 0 && site.def.refinery ? 0 : rng.int(0, uses.length - 1), 1);
      const use = next || rng.pick(['warehouse', 'containers', 'tanks']);
      site.lots.push({ cu, cv: side * vOff, hw: lw, hh: lh, side, use });
    }
  }
  for (const lot of site.lots) {
    if (lot.use !== 'railyard') continue;
    lot.tracks = [];
    for (let slot = 0, count = rng.int(...INDUSTRIAL.tracks); slot < count; slot++) {
      const offsetY = lot.cv - lot.hh + 50 + slot * INDUSTRIAL.trackStep;
      if (offsetY > lot.cv + lot.hh - 40) break;
      lot.tracks.push(offsetY);
      addStreet(context, 'rail', [at(lot.cu - lot.hw - 60, offsetY), at(lot.cu + lot.hw + 60, offsetY)], { site, lamps: false });
    }
  }
  site.pads.push({ x: site.x, y: site.y, r: Math.max(total / 2, 2 * vOff) + 100, blend: 1 });
}

/** Build each lot by its use, then fences and pylons. */
export function* build(site: Settlement, context: Context) {
  for (const lot of site.lots) {
    const [positionX, positionY] = site.at(lot.cu, lot.cv);
    lot.x = positionX; lot.y = positionY;
    pave(context, positionX, positionY, site.frameRot, lot.hw, lot.hh, 0, lot.use === 'railyard' ? 'gravel' : 'concrete', MASK.PAVED);
    LOT[lot.use as keyof typeof LOT](site, context, lot);
    lotFence(site, context, lot);
    yield;
  }
  pylons(site, context);
}

const lp = (site: Settlement, lot: Lot, fu: number, fv: number): Pair => site.at(lot.cu + fu * lot.hw, lot.cv + fv * lot.hh);

const LOT = {
  warehouse(site: Settlement, context: Context, lot: Lot) {
    const rng = context.rng, rot = site.frameRot, WAREHOUSE = OBSTACLE_SIZE.warehouse;
    const hw = Math.min(rng.range(...WAREHOUSE.hw), lot.hw * 0.62), hh = Math.min(rng.range(...WAREHOUSE.hh), lot.hh * 0.55);
    place(context, 'warehouse', { ...xy(lp(site, lot, -0.3, lot.side * 0.3)), rot, hw, hh, style: rng.pick(['metal', 'brick', 'hangar']) }, OFF_ROAD);
    containerRow(site, context, lot, 0.62, -0.5, rng.int(2, 4));
    for (let slot = 0; slot < 2; slot++) {
      place(context, 'truck', {
        ...xy(lp(site, lot, 0.55, -lot.side * (0.1 + slot * 0.4))), rot: rot + Math.PI / 2, style: rng.pick(['cargo', 'cargo', 'tanker']),
      }, OFF_ROAD);
    }
    crates(site, context, lot, 0.2, -lot.side * 0.7);
  },
  factory(site: Settlement, context: Context, lot: Lot) {
    const rng = context.rng, rot = site.frameRot, FACTORY = OBSTACLE_SIZE.factory, refinery = site.def.refinery;
    const hw = Math.min(rng.range(...FACTORY.hw), lot.hw * 0.55), hh = Math.min(rng.range(...FACTORY.hh), lot.hh * 0.5);
    const [fx, fy] = lp(site, lot, -0.25, lot.side * 0.25), otherCompound = compound(context);
    otherCompound.add('factory', { x: fx, y: fy, rot, hw, hh, style: refinery ? 'refinery' : rng.pick(['plant', 'smelter']) });
    for (let slot = 0, count = rng.int(...INDUSTRIAL.chimneys); slot < count; slot++) {
      const radius = rng.range(...OBSTACLE_SIZE.chimney.r);
      const [cx, cy] = site.at(lot.cu - lot.hw * 0.25 - hw + radius + slot * 2.4 * radius, lot.cv + lot.side * (lot.hh * 0.25 + hh + radius));
      otherCompound.add('chimney', { x: cx, y: cy, r: radius });
    }
    const [px, py] = site.at(lot.cu - lot.hw * 0.25 + hw + 70, lot.cv + lot.side * lot.hh * 0.25);
    otherCompound.add('piperack', { x: px, y: py, rot, hw: 72, hh: 13 });
    commitCompound(context, otherCompound, OFF_ROAD);
    for (let slot = 0; slot < (refinery ? 3 : 1); slot++) {
      place(context, 'tank', { ...xy(lp(site, lot, 0.62, lot.side * (0.6 - slot * 0.55))), r: rng.range(44, 56), style: rng.pick(['fuel', 'gas']) }, OFF_ROAD);
    }
    for (let slot = 0; slot < 5; slot++) addDecor(context, 'barrel', ...lp(site, lot, rng.range(-0.8, 0.8), -lot.side * rng.range(0.5, 0.85)), rng.next() * 6);
  },
  tanks(site: Settlement, context: Context, lot: Lot) {
    const rng = context.rng, rot = site.frameRot, radius = rng.range(...INDUSTRIAL.tankR), pitch = 2 * radius + INDUSTRIAL.tankGap;
    const nu = Math.max(1, Math.floor((2 * lot.hw - 60) / pitch)), nv = Math.max(1, Math.floor((2 * lot.hh - 60) / pitch));
    for (let index = 0; index < nu; index++) {
      for (let offset = 0; offset < nv; offset++) {
        const offsetX = lot.cu - ((nu - 1) * pitch) / 2 + index * pitch, offsetY = lot.cv - ((nv - 1) * pitch) / 2 + offset * pitch;
        place(context, 'tank', { ...xy(site.at(offsetX, offsetY)), r: radius, style: rng.chance(0.25) ? 'water' : rng.pick(['fuel', 'fuel', 'gas']) }, OFF_ROAD);
      }
    }
    if (nv > 1) {
      const [px, py] = site.at(lot.cu, lot.cv);
      place(context, 'piperack', { x: px, y: py, rot, hw: Math.min(170, (nu * pitch) / 2), hh: 13 }, OFF_ROAD);
    }
    addDecor(context, 'sign', ...lp(site, lot, -0.9, -lot.side * 0.9), rot);
  },
  containers(site: Settlement, context: Context, lot: Lot) {
    const rng = context.rng, rot = site.frameRot;
    const rows = rng.int(...INDUSTRIAL.containerRows);
    for (let slot = 0; slot < rows; slot++) containerRow(site, context, lot, -0.5 + slot * (1 / Math.max(1, rows - 1)) * 0.9, -0.15, rng.int(3, 6), true);
    for (const fu of [-0.85, 0.85]) place(context, 'crane', { ...xy(lp(site, lot, fu, 0)), rot }, OFF_ROAD);
    addDecor(context, 'cable', ...lp(site, lot, 0, 0), rot, { len: Math.round(lot.hw * 1.7), scale: 1 });
  },
  railyard(site: Settlement, context: Context, lot: Lot) {
    const rng = context.rng, rot = site.frameRot;
    for (const offsetY of lot.tracks!) {
      const group = context.groupSeq++, count = rng.int(...INDUSTRIAL.wagonsPerTrack), style = rng.pick(STYLES_WAGON);
      let offsetX = lot.cu - lot.hw + 80 + rng.range(0, 80);
      for (let index = 0; index < count && offsetX < lot.cu + lot.hw - 70; index++) {
        place(context, 'wagon', {
          ...xy(site.at(offsetX, offsetY)), rot, hw: 66, hh: 15, style: rng.chance(0.7) ? style : rng.pick(STYLES_WAGON), group,
        }, ANYWHERE);
        offsetX += 134 + (rng.chance(0.2) ? 70 : 0);
      }
    }
  },
};

/** A row of containers, touching (one group), at lot fractions (fu centre of the row, fv), n long along v. */
function containerRow(site: Settlement, context: Context, lot: Lot, fu: number, fv: number, count: number, alongU?: boolean) {
  const rng = context.rng, rot = site.frameRot, group = context.groupSeq++;
  for (let slot = 0; slot < count; slot++) {
    const offsetX = alongU ? lot.cu + (slot - (count - 1) / 2) * 98 : lot.cu + fu * lot.hw, offsetY = alongU ? lot.cv + fu * lot.hh : lot.cv + (fv + slot * 0.3) * lot.hh;
    place(context, 'container', {
      ...xy(site.at(offsetX, offsetY)), rot, height: rng.chance(0.4) ? 100 : 50,
      style: rng.pick(['red', 'blue', 'green', 'rust', 'white']), group,
    }, OFF_ROAD);
  }
}

function crates(site: Settlement, context: Context, lot: Lot, fu: number, fv: number) {
  const group = context.groupSeq++;
  for (let slot = 0; slot < 3; slot++) {
    place(context, 'crate', { ...xy(site.at(lot.cu + fu * lot.hw + slot * 34, lot.cv + fv * lot.hh)), rot: site.frameRot, hw: 17, hh: 17, group }, OFF_ROAD);
  }
  addDecor(context, 'barrel', ...site.at(lot.cu + fu * lot.hw - 40, lot.cv + fv * lot.hh), 0);
}

/** Chain fence around a lot with a gate on the main-street side and one on a cross side. */
function lotFence(site: Settlement, context: Context, lot: Lot) {
  const rng = context.rng, group = context.groupSeq++, hw = lot.hw + 6, hh = lot.hh + 6;
  const edges = [[[-hw, -hh], [hw, -hh]], [[hw, -hh], [hw, hh]], [[hw, hh], [-hw, hh]], [[-hw, hh], [-hw, -hh]]];
  const front = lot.side > 0 ? 0 : 2, cross = rng.chance(0.5) ? 1 : 3;
  edges.forEach(([[a0, b0], [a1, b1]], index) => {
    const gaps = index === front ? [{ t: rng.range(0.3, 0.7), w: 160 }] : index === cross ? [{ t: 0.5, w: 130 }] : [];
    lineOf(context, 'fence', ...site.at(lot.cu + a0, lot.cv + b0), ...site.at(lot.cu + a1, lot.cv + b1), { style: 'chain', group, gaps, place: OFF_ROAD });
  });
  if (rng.chance(0.5)) addCar(context, ...site.at(lot.cu + lot.hw * 0.7, lot.cv - lot.side * (lot.hh - 40)), site.frameRot + Math.PI / 2);
}

/** Power pylons marching past the estate, with cables. */
function pylons(site: Settlement, context: Context) {
  const rot = site.frameRot, step = INDUSTRIAL.pylonStep, offsetY = (site.lots[0]?.hh ?? 200) * 2 + 160;
  let prev = null;
  for (let offsetX = -site.r - 600; offsetX <= site.r + 600; offsetX += step) {
    const [positionX, positionY] = site.at(offsetX, -offsetY), scenery = place(
      context, 'pylon', { x: positionX, y: positionY },
      { forbid: MASK.WATER | MASK.ROAD | MASK.KEEP, outside: true }
    );
    if (scenery && prev) addDecor(
      context, 'cable', (positionX + prev[0]) / 2, (positionY + prev[1]) / 2, rot,
      { len: Math.round(Math.hypot(positionX - prev[0], positionY - prev[1])), scale: 1 }
    );
    prev = scenery ? [positionX, positionY] : null;
  }
}
