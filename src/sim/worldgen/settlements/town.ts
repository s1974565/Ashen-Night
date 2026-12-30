import type { Rng } from '../../../core/rng.ts';
import type { Context, Settlement, Street, TownBlock } from '../types.ts';
// Town: a straight main street (the through road when one passes) lined with shopfronts and neon, cross and back streets,
// a plaza with kiosk and benches, apartments and houses on the back rows, a gas station at the edge, parked cars,
// traffic lights and hydrants. Anchor structures (clinic, generator) get plaza blocks of their own.
import { TOWN, ROADS } from '../../../config/world/worldgen.ts';
import { MAP_RULES } from '../../../config/world/maps.ts';
import { MASK } from '../context.ts';
import { addStreet } from '../roads.ts';
import { pave } from '../surface.ts';
import { OFF_ROAD, place, compound, commitCompound, addDecor } from '../place.ts';
import { frame, addCar, perimeterLots, courtyard, xy } from './common.ts';

const SW = ROADS.sidewalk;

/** Plan the grid: main street, cross and back streets, blocks; ports at street ends. */
export function plan(site: Settlement<TownBlock>, context: Context) {
  const rng = context.rng, rot = site.axis! + (site.through ? 0 : rng.range(...TOWN.rot)), at = frame(site.x, site.y, rot);
  const cols = rng.int(...TOWN.cols), rowsSide = rng.int(...(site.def.rich ? TOWN.richRows : TOWN.rows)), bw = rng.range(...TOWN.block[0]), bh = rng.range(...TOWN.block[1]);
  const gapU = 2 * (TOWN.streetHalf + SW), mainOff = TOWN.mainHalf + SW, extent = site.r;
  const total = cols * bw + (cols - 1) * gapU, u0 = -total / 2;
  const vStart = (offset: number) => mainOff + offset * (bh + gapU), vMax = vStart(rowsSide - 1) + bh + SW + TOWN.streetHalf;
  Object.assign(site, { at, frameRot: rot, blocks: [], grid: { cols, rowsSide, bw, bh, total, vMax, u0, gapU } });
  const kind = site.through || 'street';
  site.main = addStreet(context, kind, [at(-extent, 0), at(extent, 0)], { half: TOWN.mainHalf, sidewalk: SW, site, lamps: true });
  site.chord = [at(-extent, 0), at(extent, 0)];
  site.ports.push(site.chord[0], site.chord[1]);
  for (let index = 0; index <= cols; index++) {
    const offsetX = u0 + index * (bw + gapU) - gapU / 2;
    addStreet(context, 'street', [at(offsetX, -vMax), at(offsetX, vMax)], { half: TOWN.streetHalf, sidewalk: SW, site });
    site.ports.push(at(offsetX, -vMax), at(offsetX, vMax));
  }
  for (const sv of [-1, 1]) {
    for (let offset = 0; offset < rowsSide; offset++) {
      const offsetY = sv * (vStart(offset) + bh + SW + TOWN.streetHalf);
      addStreet(context, 'street', [at(u0 - gapU / 2, offsetY), at(-u0 + gapU / 2, offsetY)], { half: TOWN.streetHalf, sidewalk: SW, site });
    }
  }
  for (let index = 0; index < cols; index++) {
    for (const side of [-1, 1]) {
      for (let offset = 0; offset < rowsSide; offset++) {
        const cu = u0 + index * (bw + gapU) + bw / 2, cv = side * (vStart(offset) + bh / 2);
        site.blocks.push({ i: index, j: offset, side, cu, cv, bw, bh });
      }
    }
  }
  site.pads.push({ x: site.x, y: site.y, r: Math.max(total / 2, vMax) + 80, blend: 0.95 });
}

/** Which anchor (if any) sits in a block. */
function blockAnchor(site: Settlement<TownBlock>, context: Context, townBlock: TownBlock) {
  const [positionX, positionY] = site.at(townBlock.cu, townBlock.cv), distance = Math.hypot(townBlock.bw, townBlock.bh) / 2 + 40;
  const anchors = context.anchors, pts: [string, [number, number]][] = [['player', anchors.player], ...Object.entries(anchors.structures || {})];
  return pts.find(([, point]) => Math.hypot(point[0] - positionX, point[1] - positionY) < distance)?.[0] ?? null;
}

/** Build every block, the gas station, street furniture and parked cars. */
export function* build(site: Settlement<TownBlock>, context: Context) {
  const rng = context.rng;
  const plazaIdx = site.blocks.reduce((middle, townBlock, slot) => (Math.hypot(townBlock.cu, townBlock.cv) < Math.hypot(site.blocks[middle].cu, site.blocks[middle].cv) ? slot : middle), 0);
  for (const [slot, townBlock] of site.blocks.entries()) {
    yield;
    const [positionX, positionY] = site.at(townBlock.cu, townBlock.cv);
    if (Math.hypot(positionX - site.x, positionY - site.y) > site.r + 60) continue;
    const anchor = blockAnchor(site, context, townBlock);
    if (anchor || slot === plazaIdx) plaza(site, context, townBlock, anchor);
    else if (townBlock.j === 0) shopBlock(site, context, townBlock);
    else backBlock(site, context, townBlock);
  }
  gasStation(site, context);
  parkedCars(site, context);
  streetFurniture(site, context);
  if (site.def.rich && rng.chance(0.9)) {
    place(context, 'watertower', {
      x: site.at(site.grid.total / 2 + 160, site.grid.vMax * 0.6)[0], y: site.at(site.grid.total / 2 + 160, site.grid.vMax * 0.6)[1],
    });
  }
}

/** Concrete plaza: kiosk, benches, lamps, flowers, trees in the corners. */
function plaza(site: Settlement<TownBlock>, context: Context, townBlock: TownBlock, anchor: string | null) {
  const rng = context.rng, rot = site.frameRot, [positionX, positionY] = site.at(townBlock.cu, townBlock.cv);
  pave(context, positionX, positionY, rot, townBlock.bw / 2 + SW, townBlock.bh / 2 + SW, 0, 'concrete', MASK.PAVED);
  const corner = (su: number, sv: number, inset: number) => site.at(townBlock.cu + su * (townBlock.bw / 2 - inset), townBlock.cv + sv * (townBlock.bh / 2 - inset));
  for (const [su, sv] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const [tx, ty] = corner(su, sv, 30);
    place(context, 'tree', { x: tx, y: ty, style: 'broad' });
    const [bx, by] = corner(su, sv, 70);
    addDecor(context, 'bench', bx, by, rot + (su > 0 ? Math.PI / 2 : -Math.PI / 2));
    addDecor(context, 'lamp', ...corner(su, sv, 90), rot);
    addDecor(context, 'flowers', ...corner(su, sv, 50), rng.next() * 6);
  }
  if (!anchor) {
    place(context, 'kiosk', { x: positionX, y: positionY, rot });
    addDecor(context, 'trash', ...site.at(townBlock.cu + 40, townBlock.cv + 30), 0);
    if (rng.chance(0.5)) {
      place(
        context, 'billboard',
        { x: site.at(townBlock.cu, townBlock.cv + townBlock.bh / 2 - 20)[0], y: site.at(townBlock.cu, townBlock.cv + townBlock.bh / 2 - 20)[1], rot, style: 'colony' }
      );
    }
  } else if (anchor === 'generator') {
    const [gx, gy] = anchorPt(context, anchor), radius = MAP_RULES.structureClear + 26;
    for (let slot = 0; slot < 8; slot++) {
      const angle = (slot / 8) * Math.PI * 2 + 0.3;
      if (slot % 2) addDecor(context, 'barrel', gx + Math.cos(angle) * 205, gy + Math.sin(angle) * 205, angle);
      else addDecor(context, 'cable', gx + Math.cos(angle) * 140, gy + Math.sin(angle) * 140, angle, { len: 160, scale: 1 });
      if (slot % 4 === 0) {
        place(context, 'sandbag', {
          x: gx + Math.cos(angle) * (radius + 10), y: gy + Math.sin(angle) * (radius + 10), rot: angle + Math.PI / 2,
        }, OFF_ROAD);
      }
    }
  } else if (anchor === 'clinic') {
    const [gx, gy] = anchorPt(context, anchor);
    for (let slot = 0; slot < 6; slot++) { const angle = (slot / 6) * Math.PI * 2; addDecor(context, slot % 2 ? 'cone' : 'bench', gx + Math.cos(angle) * 205, gy + Math.sin(angle) * 205, angle); }
    addDecor(context, 'sign', gx, gy - 215, 0);
  }
}

const anchorPt = (context: Context, name: string) => context.anchors.structures?.[name] || context.anchors.player;

/** Lot specs for town buildings. */
const LOTS = {
  shop: (rng: Rng) => ({ kind: 'shop', style: rng.pick(TOWN.shopStyles), width: [72, 112], depth: [70, 86], setback: TOWN.shopSetback, neon: TOWN.neon }),
  house: (rng: Rng) => ({ kind: 'house', style: rng.pick(TOWN.houseStyles), width: [80, 120], depth: [66, 92], setback: 28 }),
  apartment: (rng: Rng) => ({ kind: 'apartment', style: rng.pick(['panel', 'brick', 'balcony']), width: [150, 240], depth: [88, 120], setback: 28 }),
};

/** Shopfronts on the main-street edge (with neon and a wide pavement), houses and apartments on the other edges. */
function shopBlock(site: Settlement<TownBlock>, context: Context, townBlock: TownBlock) {
  const rng = context.rng, rich = site.def.rich ? 0.25 : 0, side = townBlock.side;
  const order = [[0, -side], [0, side], [-1, 0], [1, 0]];
  perimeterLots(context, site.at, site.frameRot, townBlock, (slot) => {
    if (slot === 0) return LOTS.shop(rng);
    if (slot === 1) return rng.chance(TOWN.apartmentChance + rich) ? LOTS.apartment(rng) : LOTS.house(rng);
    return rng.chance(0.25) ? LOTS.shop(rng) : LOTS.house(rng);
  }, { order, touch: 0.75 });
  courtyard(context, site.at, site.frameRot, townBlock);
  for (let slot = 0; slot < 4; slot++) {
    addDecor(
      context, rng.pick(['trash', 'bench', 'hydrant', 'flowers']), ...site.at(townBlock.cu + rng.range(-0.45, 0.45) * townBlock.bw, townBlock.cv - side * (townBlock.bh / 2 + 6)),
      site.frameRot
    );
  }
}

/** Outer rows: houses with a few apartments around the edges, sometimes a church in the middle (rich towns). */
function backBlock(site: Settlement<TownBlock>, context: Context, townBlock: TownBlock) {
  const rng = context.rng, rot = site.frameRot, rich = site.def.rich ? 0.25 : 0;
  if (site.def.rich && !site.church && rng.chance(0.3)) {
    site.church = place(context, 'church', { ...xy(site.at(townBlock.cu, townBlock.cv)), rot: rot + Math.PI / 2, style: 'stone' });
    if (site.church) return;
  }
  perimeterLots(context, site.at, rot, townBlock, () => (rng.chance(0.18 + rich) ? LOTS.apartment(rng) : LOTS.house(rng)), { touch: 0.35 });
  courtyard(context, site.at, rot, townBlock);
}

/** Gas station by the main road just outside the grid, with its canopy, a fuel tank and a car at the pumps. */
function gasStation(site: Settlement<TownBlock>, context: Context) {
  const rng = context.rng;
  if (!rng.chance(TOWN.gasStation)) return;
  const grid = site.grid, rot = site.frameRot;
  for (const su of rng.chance(0.5) ? [1, -1] : [-1, 1]) {
    const sv = rng.chance(0.5) ? 1 : -1, offsetX = su * (grid.total / 2 + grid.gapU + 140), offsetY = sv * (TOWN.mainHalf + SW + 90);
    const [positionX, positionY] = site.at(offsetX, offsetY);
    pave(context, positionX, positionY, rot, 150, 110, 0, 'concrete', MASK.PAVED);
    const otherCompound = compound(context);
    otherCompound.add('gasstation', { x: positionX, y: positionY, rot, hw: 90, hh: 56 });
    if (!commitCompound(context, otherCompound)) continue;
    const [tx, ty] = site.at(offsetX + su * 150, offsetY + sv * 60);
    place(context, 'tank', { x: tx, y: ty, r: 46, style: 'fuel' });
    addCar(context, ...site.at(offsetX - su * 20, offsetY - sv * 96), rot + 0.1);
    addDecor(context, 'sign', ...site.at(offsetX - su * 120, offsetY - sv * 70), rot);
    return;
  }
}

/** Cars parked along the main street curbs (the gap rule skips the ones that would pinch the sidewalk). */
function parkedCars(site: Settlement<TownBlock>, context: Context) {
  const rng = context.rng, rd = site.main as Street, rot = site.frameRot;
  for (const sv of [-1, 1]) {
    for (let offsetX = -site.r; offsetX < site.r; offsetX += rng.range(60, 130)) {
      if (!rng.chance(TOWN.parkedCar)) continue;
      const [positionX, positionY] = site.at(offsetX, sv * (rd.half - 14));
      addCar(context, positionX, positionY, rot + rng.range(-0.05, 0.05));
    }
  }
}

/** Traffic lights at main-street crossings, hydrants and trash along sidewalks. */
function streetFurniture(site: Settlement<TownBlock>, context: Context) {
  const grid = site.grid, rot = site.frameRot, rng = context.rng, off = TOWN.mainHalf + SW * 0.6;
  for (let index = 0; index <= grid.cols; index++) {
    const offsetX = grid.u0 + index * (grid.bw + grid.gapU) - grid.gapU / 2, du = TOWN.streetHalf + SW * 0.6;
    for (const [su, sv] of [[-1, -1], [1, 1]]) addDecor(context, 'trafficlight', ...site.at(offsetX + su * du, sv * off), rot + (sv > 0 ? Math.PI : 0));
    addDecor(context, 'hydrant', ...site.at(offsetX + du + 20, -off), rot);
    if (rng.chance(0.5)) addDecor(context, 'trash', ...site.at(offsetX - du - 24, off), rot);
  }
}
