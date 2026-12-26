// Town: a straight main street (the through road when one passes) lined with shopfronts and neon, cross and back streets,
// a plaza with kiosk and benches, apartments and houses on the back rows, a gas station at the edge, parked cars,
// traffic lights and hydrants. Anchor structures (clinic, generator) get plaza blocks of their own.
import { TOWN, ROADS } from '../../../config/worldgen.js';
import { MAP_RULES } from '../../../config/maps.js';
import { M } from '../context.js';
import { addStreet } from '../roads.js';
import { pave } from '../surface.js';
import { OFF_ROAD, place, compound, commitCompound, addDecor } from '../place.js';
import { frame, addCar, perimeterLots, courtyard, xy } from './common.js';

const SW = ROADS.sidewalk;

/** Plan the grid: main street, cross and back streets, blocks; ports at street ends. */
export function plan(site, ctx) {
  const rng = ctx.rng, T = TOWN, rot = site.axis + (site.through ? 0 : rng.range(...T.rot)), at = frame(site.x, site.y, rot);
  const cols = rng.int(...T.cols), rowsSide = rng.int(...(site.def.rich ? T.richRows : T.rows)), bw = rng.range(...T.block[0]), bh = rng.range(...T.block[1]);
  const gapU = 2 * (T.streetHalf + SW), mainOff = T.mainHalf + SW, U = site.r;
  const total = cols * bw + (cols - 1) * gapU, u0 = -total / 2;
  const vStart = (j) => mainOff + j * (bh + gapU), vMax = vStart(rowsSide - 1) + bh + SW + T.streetHalf;
  Object.assign(site, { at, frameRot: rot, blocks: [], grid: { cols, rowsSide, bw, bh, total, vMax, u0, gapU } });
  const kind = site.through || 'street';
  site.main = addStreet(ctx, kind, [at(-U, 0), at(U, 0)], { half: T.mainHalf, sidewalk: SW, site, lamps: true });
  site.chord = [at(-U, 0), at(U, 0)];
  site.ports.push(site.chord[0], site.chord[1]);
  for (let i = 0; i <= cols; i++) {
    const u = u0 + i * (bw + gapU) - gapU / 2;
    addStreet(ctx, 'street', [at(u, -vMax), at(u, vMax)], { half: T.streetHalf, sidewalk: SW, site });
    site.ports.push(at(u, -vMax), at(u, vMax));
  }
  for (const sv of [-1, 1]) {
    for (let j = 0; j < rowsSide; j++) {
      const v = sv * (vStart(j) + bh + SW + T.streetHalf);
      addStreet(ctx, 'street', [at(u0 - gapU / 2, v), at(-u0 + gapU / 2, v)], { half: T.streetHalf, sidewalk: SW, site });
    }
  }
  for (let i = 0; i < cols; i++) {
    for (const side of [-1, 1]) {
      for (let j = 0; j < rowsSide; j++) {
        const cu = u0 + i * (bw + gapU) + bw / 2, cv = side * (vStart(j) + bh / 2);
        site.blocks.push({ i, j, side, cu, cv, bw, bh });
      }
    }
  }
  site.pads.push({ x: site.x, y: site.y, r: Math.max(total / 2, vMax) + 80, blend: 0.95 });
}

/** Which anchor (if any) sits in a block. */
function blockAnchor(site, ctx, b) {
  const [x, y] = site.at(b.cu, b.cv), r = Math.hypot(b.bw, b.bh) / 2 + 40;
  const a = ctx.anchors, pts = [['player', a.player], ...Object.entries(a.structures || {})];
  return pts.find(([, p]) => Math.hypot(p[0] - x, p[1] - y) < r)?.[0] ?? null;
}

/** Build every block, the gas station, street furniture and parked cars. */
export function* build(site, ctx) {
  const rng = ctx.rng;
  const plazaIdx = site.blocks.reduce((m, b, k) => (Math.hypot(b.cu, b.cv) < Math.hypot(site.blocks[m].cu, site.blocks[m].cv) ? k : m), 0);
  for (const [k, b] of site.blocks.entries()) {
    yield;
    const [x, y] = site.at(b.cu, b.cv);
    if (Math.hypot(x - site.x, y - site.y) > site.r + 60) continue;
    const anchor = blockAnchor(site, ctx, b);
    if (anchor || k === plazaIdx) plaza(site, ctx, b, anchor);
    else if (b.j === 0) shopBlock(site, ctx, b);
    else backBlock(site, ctx, b);
  }
  gasStation(site, ctx);
  parkedCars(site, ctx);
  streetFurniture(site, ctx);
  if (site.def.rich && rng.chance(0.9)) {
    place(ctx, 'watertower', {
      x: site.at(site.grid.total / 2 + 160, site.grid.vMax * 0.6)[0], y: site.at(site.grid.total / 2 + 160, site.grid.vMax * 0.6)[1],
    });
  }
}

/** Concrete plaza: kiosk, benches, lamps, flowers, trees in the corners. */
function plaza(site, ctx, b, anchor) {
  const rng = ctx.rng, rot = site.frameRot, [x, y] = site.at(b.cu, b.cv);
  pave(ctx, x, y, rot, b.bw / 2 + SW, b.bh / 2 + SW, 0, 'concrete', M.PAVED);
  const corner = (su, sv, inset) => site.at(b.cu + su * (b.bw / 2 - inset), b.cv + sv * (b.bh / 2 - inset));
  for (const [su, sv] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const [tx, ty] = corner(su, sv, 30);
    place(ctx, 'tree', { x: tx, y: ty, style: 'broad' });
    const [bx, by] = corner(su, sv, 70);
    addDecor(ctx, 'bench', bx, by, rot + (su > 0 ? Math.PI / 2 : -Math.PI / 2));
    addDecor(ctx, 'lamp', ...corner(su, sv, 90), rot);
    addDecor(ctx, 'flowers', ...corner(su, sv, 50), rng.next() * 6);
  }
  if (!anchor) {
    place(ctx, 'kiosk', { x, y, rot });
    addDecor(ctx, 'trash', ...site.at(b.cu + 40, b.cv + 30), 0);
    if (rng.chance(0.5)) {
      place(ctx, 'billboard', { x: site.at(b.cu, b.cv + b.bh / 2 - 20)[0], y: site.at(b.cu, b.cv + b.bh / 2 - 20)[1], rot, style: 'colony' });
    }
  } else if (anchor === 'generator') {
    const [gx, gy] = anchorPt(ctx, anchor), R = MAP_RULES.structureClear + 26;
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2 + 0.3;
      if (k % 2) addDecor(ctx, 'barrel', gx + Math.cos(a) * 205, gy + Math.sin(a) * 205, a);
      else addDecor(ctx, 'cable', gx + Math.cos(a) * 140, gy + Math.sin(a) * 140, a, { len: 160, scale: 1 });
      if (k % 4 === 0) {
        place(ctx, 'sandbag', {
          x: gx + Math.cos(a) * (R + 10), y: gy + Math.sin(a) * (R + 10), rot: a + Math.PI / 2,
        }, OFF_ROAD);
      }
    }
  } else if (anchor === 'clinic') {
    const [gx, gy] = anchorPt(ctx, anchor);
    for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; addDecor(ctx, k % 2 ? 'cone' : 'bench', gx + Math.cos(a) * 205, gy + Math.sin(a) * 205, a); }
    addDecor(ctx, 'sign', gx, gy - 215, 0);
  }
}

const anchorPt = (ctx, name) => ctx.anchors.structures?.[name] || ctx.anchors.player;

/** Lot specs for town buildings. */
const LOTS = {
  shop: (rng) => ({ kind: 'shop', style: rng.pick(TOWN.shopStyles), width: [72, 112], depth: [70, 86], setback: TOWN.shopSetback, neon: TOWN.neon }),
  house: (rng) => ({ kind: 'house', style: rng.pick(TOWN.houseStyles), width: [80, 120], depth: [66, 92], setback: 28 }),
  apartment: (rng) => ({ kind: 'apartment', style: rng.pick(['panel', 'brick', 'balcony']), width: [150, 240], depth: [88, 120], setback: 28 }),
};

/** Shopfronts on the main-street edge (with neon and a wide pavement), houses and apartments on the other edges. */
function shopBlock(site, ctx, b) {
  const rng = ctx.rng, rich = site.def.rich ? 0.25 : 0, side = b.side;
  const order = [[0, -side], [0, side], [-1, 0], [1, 0]];
  perimeterLots(ctx, site.at, site.frameRot, b, (k) => {
    if (k === 0) return LOTS.shop(rng);
    if (k === 1) return rng.chance(TOWN.apartmentChance + rich) ? LOTS.apartment(rng) : LOTS.house(rng);
    return rng.chance(0.25) ? LOTS.shop(rng) : LOTS.house(rng);
  }, { order, touch: 0.75 });
  courtyard(ctx, site.at, site.frameRot, b);
  for (let k = 0; k < 4; k++) {
    addDecor(
      ctx, rng.pick(['trash', 'bench', 'hydrant', 'flowers']), ...site.at(b.cu + rng.range(-0.45, 0.45) * b.bw, b.cv - side * (b.bh / 2 + 6)),
      site.frameRot
    );
  }
}

/** Outer rows: houses with a few apartments around the edges, sometimes a church in the middle (rich towns). */
function backBlock(site, ctx, b) {
  const rng = ctx.rng, rot = site.frameRot, rich = site.def.rich ? 0.25 : 0;
  if (site.def.rich && !site.church && rng.chance(0.3)) {
    site.church = place(ctx, 'church', { ...xy(site.at(b.cu, b.cv)), rot: rot + Math.PI / 2, style: 'stone' });
    if (site.church) return;
  }
  perimeterLots(ctx, site.at, rot, b, () => (rng.chance(0.18 + rich) ? LOTS.apartment(rng) : LOTS.house(rng)), { touch: 0.35 });
  courtyard(ctx, site.at, rot, b);
}

/** Gas station by the main road just outside the grid, with its canopy, a fuel tank and a car at the pumps. */
function gasStation(site, ctx) {
  const rng = ctx.rng;
  if (!rng.chance(TOWN.gasStation)) return;
  const g = site.grid, rot = site.frameRot;
  for (const su of rng.chance(0.5) ? [1, -1] : [-1, 1]) {
    const sv = rng.chance(0.5) ? 1 : -1, u = su * (g.total / 2 + g.gapU + 140), v = sv * (TOWN.mainHalf + SW + 90);
    const [x, y] = site.at(u, v);
    pave(ctx, x, y, rot, 150, 110, 0, 'concrete', M.PAVED);
    const c = compound(ctx);
    c.add('gasstation', { x, y, rot, hw: 90, hh: 56 });
    if (!commitCompound(ctx, c)) continue;
    const [tx, ty] = site.at(u + su * 150, v + sv * 60);
    place(ctx, 'tank', { x: tx, y: ty, r: 46, style: 'fuel' });
    addCar(ctx, ...site.at(u - su * 20, v - sv * 96), rot + 0.1);
    addDecor(ctx, 'sign', ...site.at(u - su * 120, v - sv * 70), rot);
    return;
  }
}

/** Cars parked along the main street curbs (the gap rule skips the ones that would pinch the sidewalk). */
function parkedCars(site, ctx) {
  const rng = ctx.rng, rd = site.main, rot = site.frameRot;
  for (const sv of [-1, 1]) {
    for (let u = -site.r; u < site.r; u += rng.range(60, 130)) {
      if (!rng.chance(TOWN.parkedCar)) continue;
      const [x, y] = site.at(u, sv * (rd.half - 14));
      addCar(ctx, x, y, rot + rng.range(-0.05, 0.05));
    }
  }
}

/** Traffic lights at main-street crossings, hydrants and trash along sidewalks. */
function streetFurniture(site, ctx) {
  const g = site.grid, rot = site.frameRot, rng = ctx.rng, off = TOWN.mainHalf + SW * 0.6;
  for (let i = 0; i <= g.cols; i++) {
    const u = g.u0 + i * (g.bw + g.gapU) - g.gapU / 2, du = TOWN.streetHalf + SW * 0.6;
    for (const [su, sv] of [[-1, -1], [1, 1]]) addDecor(ctx, 'trafficlight', ...site.at(u + su * du, sv * off), rot + (sv > 0 ? Math.PI : 0));
    addDecor(ctx, 'hydrant', ...site.at(u + du + 20, -off), rot);
    if (rng.chance(0.5)) addDecor(ctx, 'trash', ...site.at(u - du - 24, off), rot);
  }
}
