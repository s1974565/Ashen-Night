import * as swatch from '../../theme/materials.ts';
import type { Builder } from './builder.ts';
import type { ObstacleShape } from './place.ts';
// Homes and shops: houses (five styles), church, shops (five styles), kiosk, gas station.
// Model functions take (b, k): builder in the object's local frame, k {W, D, H, style, floors, biome}. +X is the front.
import { PROPS } from '../../config/index.ts';
import { clamp } from '../../core/math.ts';
import { ashHeap, ashOnSlope } from './drifts.ts';
import { tornHouse } from './newfield.ts';
import { fireSign } from './fuel.ts';
import { openHouse } from './signalhouse.ts';
import { HALF_PI, walls, pick, chance, paneRows, door, gableRoof, chimneyStack, flatRoof, awning, neonBoard } from './parts.ts';

const FLOOR = 28;
interface HouseStyle {
  wall: string; tints: number[]; roof: string; roofTints: number[]; trim: number; shutters: string | null; chimney: string | null;
  logs?: boolean; hip?: boolean; flatPitch?: boolean; wrap?: boolean;
}
const HOUSE: Record<string, HouseStyle> = {
  cottage: { wall: 'plaster', tints: [swatch.sand897, swatch.moss896, swatch.clay870, swatch.slate860, swatch.stone933], roof: 'shingle', roofTints: [swatch.brick517, swatch.slate499, swatch.moss520],
    trim: swatch.stone943, shutters: 'plank', chimney: 'brick' },
  timber: { wall: 'timber', tints: [swatch.umber640, swatch.umber581, swatch.umber536], roof: 'shingle', roofTints: [swatch.clay391, swatch.moss363], trim: swatch.umber396,
    shutters: null, chimney: 'stone', logs: true },
  brick: { wall: 'brick', tints: [swatch.white, swatch.umber806, swatch.brick687], roof: 'tile', roofTints: [swatch.white, swatch.brick695, swatch.gray633], trim: swatch.stone923,
    shutters: null, chimney: 'brick', hip: true },
  prefab: { wall: 'siding', tints: [swatch.steel902, swatch.moss856, swatch.stone895, swatch.slate826], roof: 'roofMetal', roofTints: [swatch.slate728, swatch.brick517, swatch.mist533],
    trim: swatch.gray931, shutters: null, chimney: null, flatPitch: true },
  farmhouse: { wall: 'siding', tints: [swatch.stone952, swatch.stone908, swatch.moss880], roof: 'shingle', roofTints: [swatch.gray352, swatch.clay425], trim: swatch.white,
    shutters: 'plank', chimney: 'brick', wrap: true },
};

/** Two-storey-ish home with a pitched roof, chimney, porch, lit windows. */
export function house(builder: Builder, shape: ObstacleShape) {
  if (shape.style === 'torn') return tornHouse(builder, shape);
  if (shape.style === 'open') return openHouse(builder, shape);
  const style = HOUSE[shape.style!] ?? HOUSE.cottage;
  const rise = Math.max(16, shape.H * (style.flatPitch ? 0.2 : 0.36)), floors = clamp(Math.floor((shape.H - rise - 4) / (FLOOR - 4)), 1, 3);
  const wallH = Math.min(floors * FLOOR + 4, shape.H - rise);
  const porch = 9, halfWidth = shape.W - porch / 2 - 2, halfDepth = shape.D - 3, cx = -porch / 2;
  const tint = pick(builder, style.tints);
  builder.box('concrete', cx, -6, 0, halfWidth * 2 + 2, 9, halfDepth * 2 + 2, { tint: swatch.stone726 });
  builder.sub(cx, 0, 0, 0, () => {
    builder.box(style.wall, 0, 3, 0, halfWidth * 2, wallH - 3, halfDepth * 2, { tint });
    if (style.logs) {
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) for (let posY = 6; posY < wallH; posY += 7) builder.cyl('timber', sx * halfWidth, posY, sz * halfDepth, 1.8, 3, { tint: swatch.umber526, cast: false });
      }
    } else {
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) builder.box('paint', sx * (halfWidth + 0.3), 3, sz * (halfDepth + 0.3), 2, wallH - 3, 2, { tint: style.trim, cast: false });
      }
    }
    if (floors > 1 && style.wall === 'brick') builder.box('stone', 0, FLOOR + 2, 0, halfWidth * 2 + 1.5, 2.2, halfDepth * 2 + 1.5, { cast: false });
    paneRows(builder, halfWidth, halfDepth, floors, FLOOR, { y0: 3, door: true, w: 10, h: 14, sill: 8, spacing: 24, shutters: style.shutters ?? undefined,
      shutterTint: pick(builder, [swatch.jade437, swatch.brick383, swatch.denim363, swatch.stone923]), frameTint: style.trim, box: style.wall === 'plaster' && chance(builder, 0.5) });
    door(builder, halfWidth, 0, HALF_PI, 1, 0, { y: 3, tint: pick(builder, [swatch.brick405, swatch.jade381, swatch.smoke355, swatch.umber513]) });
    gableRoof(builder, style.roof, halfWidth, halfDepth, wallH, rise, { tint: pick(builder, style.roofTints), hip: style.hip, alongZ: halfWidth < halfDepth * 0.9, fasciaTint: style.trim });
    if (style.chimney) {
      const cz = halfDepth * 0.35 * (chance(builder, 0.5) ? 1 : -1);
      chimneyStack(builder, -halfWidth * 0.55, cz, wallH - 4, wallH + rise + 6, { surf: style.chimney });
      if (!style.hip) ashHeap(builder, -halfWidth * 0.55, wallH + rise * 0.72, cz * 0.6, 22, 9);
    }
    if (shape.style === 'prefab') {
      builder.box('metalLight', -halfWidth - 6, 3, halfDepth * 0.3, 7, 9, 10, { cast: false });
      builder.add('metalLight', builder.U.dome, -halfWidth * 0.3, wallH + rise * 0.6, -halfDepth * 0.5, 9, 4, 9, { rz: 0.9, cast: false });
    }
    for (const sz of [-1, 1]) builder.cyl('metal', halfWidth + 0.5, 3, sz * (halfDepth + 0.5), 0.9, wallH - 4, { cast: false });
  });
  // porch: deck, posts, roof, steps
  const pw = style.wrap ? shape.D - 1 : Math.min(halfDepth, 24), px = cx + halfWidth + porch / 2;
  builder.box('wood', px, -2, 0, porch, 5, pw * 2, { tint: swatch.umber589 });
  for (const sz of [-1, 1]) {
    builder.beam('paint', px + porch / 2 - 1.5, 3, sz * (pw - 1.5), px + porch / 2 - 1.5, 3 + FLOOR - 4, sz * (pw - 1.5), 1.8, { tint: style.trim });
  }
  builder.add(style.roof, builder.U.wedge, px + 1, 3 + FLOOR - 2, 0, pw * 2 + 2, 4, porch + 4, { ry: HALF_PI, tint: pick(builder, style.roofTints) });
  builder.sub(px + 1, 0, 0, HALF_PI, () => ashOnSlope(builder, pw * 2 + 2, [3 + FLOOR, -porch / 2 - 2], [FLOOR - 1, porch / 2 + 2]));
  builder.box('wood', px + porch / 2 + 2, -2, 0, 5, 3, 12, { tint: swatch.umber534, cast: false });
  builder.box('wood', px + porch / 2 - 1.5, 3, 0, 1.2, 8, pw * 2 - 4, { tint: style.trim, cast: false });
  if (style.wrap) {
    builder.box('wood', cx, -2, halfDepth + porch / 2, halfWidth * 2, 5, porch, { tint: swatch.umber589 });
    builder.add(style.roof, builder.U.wedge, cx, 3 + FLOOR - 2, halfDepth + porch / 2 + 1, halfWidth * 2, 4, porch + 4, { tint: pick(builder, style.roofTints) });
    for (let posX = -halfWidth + 4; posX < halfWidth; posX += 22) builder.beam(
      'paint', cx + posX, 3, halfDepth + porch - 1.5, cx + posX, 3 + FLOOR - 4, halfDepth + porch - 1.5, 1.8,
      { tint: style.trim }
    );
  }
  if (chance(builder, 0.4)) builder.light(cx, 18, 0, PROPS.window.color, 0.35, 0.6);
}

/** Stone or wooden church: nave with a steep roof, bell tower and spire at the front, stained-glass windows. */
export function church(builder: Builder, shape: ObstacleShape) {
  if (shape.D > shape.W) return builder.sub(0, 0, 0, -HALF_PI, () => church(builder, { ...shape, W: shape.D, D: shape.W })); // the nave along the longer side of its ground
  const stone = shape.style !== 'wood';
  const wall = stone ? 'stone' : 'plank', wt = stone ? pick(builder, [swatch.white, swatch.stone860, swatch.stone772]) : swatch.stone937;
  const halfWidth = shape.W - 2, halfDepth = shape.D - 4, towerRadius = Math.min(halfDepth * 0.85, 24), towerX = halfWidth - towerRadius;
  const wallH = Math.max(32, shape.H * 0.36), rise = shape.H * 0.24, nave = (halfWidth * 2 - towerRadius * 2) / 2, nx = -halfWidth + nave;
  builder.box('concreteDark', 0, -6, 0, halfWidth * 2 + 4, 8, halfDepth * 2 + 4);
  builder.sub(nx, 0, 0, 0, () => {
    builder.box(wall, 0, 0, 0, nave * 2, wallH, halfDepth * 2, { tint: wt });
    gableRoof(builder, 'shingle', nave, halfDepth, wallH, rise, { tint: stone ? swatch.slate429 : swatch.clay425, overhang: 3, fascia: false });
  });
  const glass = [swatch.orange781, swatch.blue753, swatch.gold892, swatch.purple694, swatch.green901];
  for (const side of [-1, 1]) {
    for (let posX = -halfWidth + 14; posX < towerX - 10; posX += 22) {
      builder.add('warmGlow', builder.U.plane, posX, wallH * 0.42, side * (halfDepth + 0.6), 8, wallH * 0.55, 1,
        { ry: side > 0 ? 0 : Math.PI, tint: pick(builder, glass), glow: 0.9, cast: false });
      builder.add(wall, builder.U.wedge, posX + 7, wallH * 0.18, side * (halfDepth + 3), 5, wallH * 0.36, 6, { ry: side > 0 ? 0 : Math.PI, tint: wt });
    }
  }
  builder.add('warmGlow', builder.U.cyl, -halfWidth - 0.5, wallH + rise * 0.3, 0, 14, 1, 14, { rz: HALF_PI, tint: swatch.purple766, glow: 1.1, cast: false });
  builder.halo(-halfWidth - 4, wallH + rise * 0.3, 0, 30, swatch.purple750, 0.4);
  // tower
  const th = shape.H * 0.68, spire = shape.H - th;
  builder.box(wall, towerX, 0, 0, towerRadius * 2, th, towerRadius * 2, { tint: wt });
  builder.box(stone ? 'stone' : 'paint', towerX, th, 0, towerRadius * 2 + 3, 3, towerRadius * 2 + 3, { tint: wt });
  for (const [cx, cz, , ry, fx, fz] of walls(towerRadius, towerRadius)) {
    builder.add('glass', builder.U.plane, towerX + cx + fx * 0.6, th - 14, cz + fz * 0.6, towerRadius * 0.9, 16, 1, { ry, cast: false });
    for (let posY = th - 20; posY < th - 7; posY += 3) {
      builder.box('timber', towerX + cx + fx * 1.2, posY, cz + fz * 1.2, Math.abs(fz) * towerRadius + 1.2, 1, Math.abs(fx) * towerRadius + 1.2, { cast: false });
    }
  }
  builder.add('ceramic', builder.U.cyl, towerX + towerRadius + 0.6, th - 34, 0, 13, 1, 13, { rz: HALF_PI, cast: false });
  builder.add('warmGlow', builder.U.cyl, towerX + towerRadius + 0.9, th - 34, 0, 11, 0.5, 11, { rz: HALF_PI, glow: 0.35, cast: false });
  builder.add(stone ? 'shingle' : 'roofMetal', builder.U.pyramid, towerX, th + 3 + spire * 0.45, 0, towerRadius * 2, spire * 0.9, towerRadius * 2, { tint: stone ? swatch.steel379 : swatch.pine564 });
  const top = th + 3 + spire * 0.9;
  builder.beam('metalDark', towerX, top, 0, towerX, top + 14, 0, 1.4);
  builder.beam('metalDark', towerX, top + 9, -4, towerX, top + 9, 4, 1.2);
  door(builder, halfWidth, 0, HALF_PI, 1, 0, { w: 14, h: 26, tint: swatch.brick363, lamp: false });
  for (const side of [-1, 1]) builder.lamp(halfWidth + 3, 30, side * 11, 2.4, { intensity: 0.8 });
  builder.box('concrete', halfWidth + 4, -3, 0, 8, 4, 22, { tint: swatch.stone674, cast: false });
  if (shape.H >= PROPS.roofBeaconAbove * 1.5) builder.blink(towerX, top + 16, 0, 2.4);
}

const SHOP = {
  diner: { wall: 'metal', tint: swatch.gray892, band: swatch.red591, sign: swatch.cyan854 },
  store: { wall: 'brick', tint: swatch.white, band: swatch.jade485, sign: swatch.amber879 },
  garage: { wall: 'corrugated', tint: swatch.moss790, band: swatch.amber741, sign: swatch.amber797 },
  pharmacy: { wall: 'plaster', tint: swatch.gray953, band: swatch.mint576, sign: swatch.mint872 },
  bar: { wall: 'brick', tint: swatch.clay538, band: swatch.mauve304, sign: swatch.amber797 },
};

/** One-storey shop: shopfront glass, awning, lit sign, roof clutter; garages get roll-up doors. */
export function shop(builder: Builder, shape: ObstacleShape) {
  const style = SHOP[shape.style as keyof typeof SHOP] ?? SHOP.store;
  const halfWidth = shape.W - 4, halfDepth = shape.D - 2, height = Math.max(30, shape.H - 4);
  builder.box('concreteDark', 0, -6, 0, halfWidth * 2 + 2, 7, halfDepth * 2 + 2);
  builder.box(style.wall, 0, 1, 0, halfWidth * 2, height - 1, halfDepth * 2, { tint: style.tint });
  builder.box('paint', halfWidth + 0.4, height - 12, 0, 1.2, 4, halfDepth * 2, { tint: style.band, cast: false });
  if (shape.style === 'garage') {
    for (const side of [-1, 1]) {
      builder.add('corrugated', builder.U.plane, halfWidth + 0.6, 13, side * halfDepth * 0.45, halfDepth * 0.75, 24, 1, { ry: HALF_PI, tint: swatch.slate651, cast: false });
      builder.box('hazard', halfWidth + 0.8, 0, side * halfDepth * 0.45, 1, 1.5, halfDepth * 0.75, { cast: false });
    }
    for (let index = 0; index < 3; index++) builder.cyl('rust', halfWidth + 8, 0, halfDepth * 0.9 - index * 6, 3.2, 9, { tint: pick(builder, [swatch.flame466, swatch.denim459, swatch.amber597]), cast: false });
    builder.lamp(halfWidth + 3, 28, 0, 2.6, { intensity: 0.9 });
  } else {
    builder.add('shopfront', builder.U.plane, halfWidth + 0.6, 2 + 11, 0, halfDepth * 2 - 10, 22, 1, { ry: HALF_PI, cast: false });
    builder.box('metalDark', halfWidth + 0.8, 1, 0, 1.4, 1.5, halfDepth * 2 - 8, { cast: false });
    if (shape.style !== 'bar') awning(builder, halfWidth + 1, 27, 0, halfDepth * 2 - 6, 11, 1, 0, pick(builder, [swatch.red518, swatch.jade479, swatch.blue429, swatch.amber672]));
    else builder.lamp(halfWidth + 3, 24, halfDepth * 0.6, 2.2, { color: swatch.flame696, intensity: 0.7 });
  }
  if (shape.style === 'diner') for (const [cx, cz, half, ry, nx, nz] of walls(halfWidth, halfDepth)) {
    if (nx > 0) continue;
    builder.add('shopfront', builder.U.plane, cx + nx * 0.6, 18, cz + nz * 0.6, half * 1.7, 12, 1, { ry, cast: false });
  } else paneRows(builder, halfWidth, halfDepth, 1, 30, { only: [-2, 1, -1], sill: 12, h: 12, w: 10, spacing: 28 });
  // sign
  const signY = height - 10;
  if (shape.style === 'bar' || shape.style === 'diner') neonBoard(builder, halfWidth + 1.5, signY - 2, 0, Math.min(halfDepth * 1.4, 44), 10, style.sign);
  else {
    builder.box('coolGlow', halfWidth + 1.5, signY, 0, 1.6, 8, Math.min(halfDepth * 1.5, 46), { tint: style.sign, glow: 1.3, cast: false });
    for (let index = 0; index < 4; index++) builder.box('metalDark', halfWidth + 2.5, signY + 2, -12 + index * 8, 0.4, 4, 5, { cast: false });
    builder.halo(halfWidth + 6, signY + 4, 0, 40, style.sign, 0.45);
    builder.light(halfWidth + 10, signY, 0, style.sign, 0.5, 0.8);
  }
  if (shape.style === 'pharmacy') {
    builder.beam('metalDark', halfWidth, height - 6, halfDepth - 4, halfWidth + 9, height - 6, halfDepth - 4, 1.2);
    builder.box('medical', halfWidth + 9, height - 14, halfDepth - 4, 1.6, 10, 3.3, { cast: false });
    builder.box('medical', halfWidth + 9, height - 10.6, halfDepth - 4, 1.6, 3.3, 10, { cast: false });
    builder.halo(halfWidth + 11, height - 9, halfDepth - 4, 26, PROPS.clinicSign, 0.6);
  }
  if (shape.style === 'diner') {
    for (const side of [-1, 1]) builder.beam('metalDark', 0, height, side * 10, 0, height + 18, side * 10, 1.4);
    neonBoard(builder, 0, height + 14, 0, 40, 14, style.sign, { halo: 1.5 });
  }
  flatRoof(builder, halfWidth, halfDepth, height, { surf: style.wall === 'brick' ? 'brick' : 'concreteDark', tint: style.tint, units: 2 });
  door(builder, -halfWidth, halfDepth * 0.4, -HALF_PI, -1, 0, { lamp: true, tint: swatch.smoke411 });
  builder.box('metalDark', -halfWidth - 7, 0, -halfDepth * 0.4, 9, 9, 14, { tint: pick(builder, [swatch.sage426, swatch.denim410]), cast: false });
}

/** Small booth with a lit window band and a roof sign. */
export function kiosk(builder: Builder, shape: ObstacleShape) {
  const halfWidth = shape.W - 1, halfDepth = shape.D - 1, height = Math.max(20, shape.H - 6);
  builder.box('plaster', 0, 0, 0, halfWidth * 2, height * 0.45, halfDepth * 2, { tint: pick(builder, [swatch.mist561, swatch.brick517, swatch.sage608, swatch.sand836]) });
  builder.add('shopfront', builder.U.plane, halfWidth + 0.5, height * 0.45 + height * 0.2, 0, halfDepth * 2 - 2, height * 0.4, 1, { ry: HALF_PI, cast: false });
  for (const side of [-1, 1]) builder.add(
    'shopfront', builder.U.plane, 0, height * 0.65, side * (halfDepth + 0.5), halfWidth * 2 - 2, height * 0.4, 1,
    { ry: side > 0 ? 0 : Math.PI, cast: false }
  );
  builder.box('glass', -halfWidth + 1, height * 0.45, 0, 2, height * 0.4, halfDepth * 2);
  builder.box('concreteDark', 0, height * 0.85, 0, halfWidth * 2 + 8, 3, halfDepth * 2 + 6);
  builder.box('warmGlow', 0, height * 0.85 + 3, 0, halfWidth * 1.6, 5, 2, { tint: pick(builder, PROPS.neon.colors), glow: 1.2, cast: false });
  builder.box('metalDark', halfWidth + 4, 0, halfDepth - 2, 3, 12, 6, { cast: false });
  builder.light(halfWidth + 6, height * 0.6, 0, PROPS.window.color, 0.4, 0.5);
}

/** Fuel canopy with glowing underside, pump islands, a shop at the back and a tall price sign: all in red, since it goes off like a tank. */
export function gasstation(builder: Builder, shape: ObstacleShape) {
  const halfWidth = shape.W - 2, halfDepth = shape.D - 2, canopyY = Math.max(30, shape.H * 0.62), shopW = halfWidth * 0.32;
  const brand = PROPS.fuel.red;
  // shop at the back (-X)
  const sx = -halfWidth + shopW;
  builder.box('plaster', sx, 0, 0, shopW * 2, 34, halfDepth * 1.6, { tint: swatch.stone923 });
  builder.add('shopfront', builder.U.plane, sx + shopW + 0.6, 13, 0, halfDepth * 1.3, 20, 1, { ry: HALF_PI, cast: false });
  builder.box('paint', sx + shopW + 0.5, 26, 0, 1.4, 6, halfDepth * 1.6, { tint: brand, cast: false });
  flatRoof(builder, shopW, halfDepth * 0.8, 34, { units: 1, parapet: 2 });
  // canopy
  const cx = halfWidth * 0.25, cw = halfWidth * 0.72, cd = halfDepth * 0.9;
  builder.box('paint', cx, canopyY, 0, cw * 2, 6, cd * 2, { tint: swatch.gray949 });
  builder.box('paint', cx, canopyY - 0.5, 0, cw * 2 + 0.6, 7, cd * 2 + 0.6, { tint: brand, cast: false });
  builder.box('paint', cx, canopyY - 0.6, 0, cw * 2 + 1, 1.6, cd * 2 + 1, { tint: PROPS.fuel.band, cast: false });
  for (const [posX, posZ, yaw] of [[cx + cw + 0.9, 0, HALF_PI], [cx, cd + 0.9, 0], [cx, -cd - 0.9, Math.PI]]) fireSign(builder, posX, canopyY + 3, posZ, 15, yaw);
  builder.box('hazard', cx, canopyY - 0.4, 0, cw * 2 + 0.4, 0.8, cd * 2 + 0.4, { cast: false, tint: brand, pat: 'stripes' });
  for (const lx of [-0.5, 0.5]) for (const lz of [-0.5, 0.5]) {
    builder.add('coolGlow', builder.U.plane, cx + lx * cw, canopyY - 0.2, lz * cd, cw * 0.6, cd * 0.5, 1, { rx: HALF_PI, glow: 2, cast: false });
  }
  builder.light(cx - cw * 0.4, canopyY - 6, 0, swatch.slate954, 1.3, 1.2);
  builder.light(cx + cw * 0.4, canopyY - 6, 0, swatch.slate954, 1.3, 1.2);
  for (const side of [-1, 1]) {
    builder.cyl('paint', cx, 0, side * cd * 0.55, 2.6, canopyY, { tint: brand });
    // pump island
    builder.box('concrete', cx, 0, side * cd * 0.55, cw * 1.3, 2, 8, { tint: swatch.stone746, cast: false });
    for (const point of [-1, 1]) {
      const px = cx + point * cw * 0.35, pz = side * cd * 0.55;
      builder.box('paint', px, 2, pz, 6, 14, 5, { tint: brand });
      builder.box('paint', px, 9, pz, 6.2, 3, 5.2, { tint: PROPS.fuel.band, cast: false });
      builder.box('coolGlow', px, 12, pz + 2.6, 4, 2.4, 0.4, { glow: 1, tint: swatch.green920, cast: false });
      builder.beam('rubber', px + 3, 10, pz, px + 4, 3, pz + 2, 0.8);
    }
  }
  // tall price sign
  const pz = -halfDepth + 3, ph = Math.min(90, shape.H * 1.5);
  builder.cyl('metalDark', halfWidth - 4, 0, pz, 2, ph);
  builder.box('paint', halfWidth - 4, ph - 6, pz, 3, 24, 20, { tint: brand });
  builder.box('neon', halfWidth - 2.4, ph + 2, pz, 0.6, 3, 14, { tint: swatch.gold910, cast: false });
  for (let index = 0; index < 3; index++) builder.box('neon', halfWidth - 2.4, ph - 4 + index * -5, pz, 0.6, 2, 12, { tint: swatch.green895, cast: false });
  builder.halo(halfWidth + 2, ph + 2, pz, 46, brand, 0.5);
  builder.box('rust', -halfWidth + 4, 0, halfDepth - 6, 8, 12, 8, { tint: swatch.red552, pat: 'stripes', cast: false });
}

/** All home/shop kinds by obstacle kind. */
export const HOMES = { house, church, shop, kiosk, gasstation };
