import * as swatch from '../../theme/materials.ts';
import type { Builder } from './builder.ts';
import type { ObstacleShape } from './place.ts';
// City blocks: apartments (panel, brick, balcony), highrises (glass, concrete, tiered), buildings (office, block,
// hall, clinic) and ruins. Facades use the shader's window patterns, so tall buildings stay a handful of boxes.
import { stationWing } from './newfield.ts';
import { quartersBuilding } from './quarters.ts';
import { commandTower } from './rampart.ts';
import { guardhouse, motorpool } from './positions.ts';
import { PROPS } from '../../config/index.ts';
import { clamp } from '../../core/math.ts';
import { HALF_PI, walls, pick, range, chance, flatRoof, antenna, door, gableRoof, neonBoard, ladder } from './parts.ts';

const FLOOR = 28;

/** Entrance canopy with a lamp on a wall facing (nx, nz). */
function entrance(builder: Builder, posX: number, posZ: number, nx: number, nz: number) {
  const ax = Math.abs(nz), az = Math.abs(nx);
  builder.add('shopfront', builder.U.plane, posX + nx * 0.7, 11, posZ + nz * 0.7, 14, 20, 1, { ry: Math.atan2(nx, nz), cast: false });
  builder.box('concreteDark', posX + nx * 6, 21, posZ + nz * 6, ax * 22 + az * 12, 2.2, az * 22 + ax * 12);
  builder.lamp(posX + nx * 9, 19.5, posZ + nz * 9, 2.4, { intensity: 0.7, distance: 0.8 });
  builder.box('concrete', posX + nx * 5, 0, posZ + nz * 5, ax * 18 + az * 10, 1.5, az * 18 + ax * 10, { cast: false });
}

const APT: Record<string, [string, number[]]> = { panel: ['panelWin', [swatch.white, swatch.stone894, swatch.gray843, swatch.stone848]], brick: ['brickWin', [swatch.white, swatch.umber724, swatch.umber620]],
  balcony: ['panelWin', [swatch.stone943, swatch.gray890, swatch.sand889]] };

/** Apartment block: windowed facade, entrances on the long sides, balconies or a fire escape, roof clutter. */
export function apartment(builder: Builder, shape: ObstacleShape) {
  const [surf, tints] = APT[shape.style!] ?? APT.panel;
  const halfWidth = shape.W - 3, halfDepth = shape.D - 3, Hb = Math.max(FLOOR * 2, shape.H - 6), tint = pick(builder, tints);
  builder.box('concreteDark', 0, -6, 0, halfWidth * 2 + 2, 10, halfDepth * 2 + 2);
  builder.box(surf, 0, 2, 0, halfWidth * 2, Hb - 2, halfDepth * 2, { tint });
  if (shape.style === 'brick') for (let posY = FLOOR + 2; posY < Hb - 10; posY += FLOOR * 2) builder.box('stone', 0, posY - 1, 0, halfWidth * 2 + 1.2, 2, halfDepth * 2 + 1.2, { cast: false });
  const long = halfWidth >= halfDepth, length = long ? halfWidth : halfDepth;
  for (const side of [-1, 1]) {
    const count = Math.max(1, Math.round(length / 60));
    for (let index = 0; index < count; index++) {
      const along = ((index + 0.5) / count * 2 - 1) * length * 0.8;
      entrance(builder, long ? along : side * (halfWidth + 0.1), long ? side * (halfDepth + 0.1) : along, long ? 0 : side, long ? side : 0);
    }
  }
  if (shape.style === 'balcony') {
    const cols = Math.max(2, Math.floor((length * 2 - 20) / 26)), floors = Math.floor((Hb - 10) / FLOOR);
    const rail = pick(builder, [swatch.flame588, swatch.mist605, swatch.amber777, swatch.sage661]);
    for (const side of [-1, 1]) for (let floor = 1; floor < floors; floor++) for (let column = 0; column < cols; column++) {
      if ((column + floor) % 3 === 2) continue;
      const along = ((column + 0.5) / cols * 2 - 1) * (length - 12), posY = 2 + floor * FLOOR;
      const posX = long ? along : side * (halfWidth + 4), posZ = long ? side * (halfDepth + 4) : along;
      builder.box('concrete', posX, posY, posZ, long ? 18 : 8, 1.6, long ? 8 : 18, { tint: swatch.stone771, cast: false });
      builder.box('paint', posX + (long ? 0 : side * 3.8), posY + 1.6, posZ + (long ? side * 3.8 : 0), long ? 18 : 0.8, 7, long ? 0.8 : 18,
        { tint: chance(builder, 0.7) ? rail : swatch.gray882, cast: false });
    }
  } else if (shape.style === 'brick') {
    // fire escape on the short end
    const ex = long ? halfWidth + 3 : 0, ez = long ? 0 : halfDepth + 3, along = long ? [0, 1] : [1, 0];
    for (let posY = FLOOR + 2; posY < Hb - 8; posY += FLOOR) {
      builder.box('metalDark', ex, posY, ez, long ? 6 : 26, 1, long ? 26 : 6, { cast: false });
      builder.beam('metalDark', ex - along[0] * 11, posY + 1, ez - along[1] * 11, ex + along[0] * 11, posY + FLOOR, ez + along[1] * 11, 1.2);
    }
    ladder(builder, ex + (long ? 2 : 0), ez, 0, FLOOR, { w: 4 });
  }
  flatRoof(builder, halfWidth, halfDepth, Hb, { tint, tank: shape.style === 'brick', antenna: chance(builder, 0.5) ? range(builder, 20, 40) : 0, units: 4 });
  builder.box('concrete', -halfWidth * 0.4, Hb, halfDepth * 0.1, 24, 14, 20, { tint });
  if (shape.H >= PROPS.roofBeaconAbove) builder.blink(halfWidth * 0.8, Hb + 5, halfDepth * 0.8, 2.4);
  if (chance(builder, PROPS.neon.chance * 0.6)) neonBoard(builder, halfWidth + 1.2, Hb - 36, halfDepth * 0.5, 14, 30, pick(builder, PROPS.neon.colors));
}

/** Tower: glass curtain wall, concrete with fins, or a tiered stone tower with a spire. */
export function highrise(builder: Builder, shape: ObstacleShape) {
  const halfWidth = shape.W - 2, halfDepth = shape.D - 2, height = shape.H;
  builder.box('stone', 0, -6, 0, halfWidth * 2 + 8, 26, halfDepth * 2 + 8, { tint: swatch.stone674 });
  for (const [cx, cz, half, ry, nx, nz] of walls(halfWidth + 4, halfDepth + 4)) {
    builder.add('shopfront', builder.U.plane, cx + nx * 0.4, 11, cz + nz * 0.4, half * 1.6, 18, 1, { ry, cast: false });
  }
  let top = height;
  if (shape.style === 'tiered') {
    const tiers = [[1, 0.5], [0.78, 0.3], [0.55, 0.2]];
    let posY = 20;
    for (const [factor, localHeight] of tiers) {
      const tw = halfWidth * factor, td = halfDepth * factor, th = (height - 40) * localHeight;
      builder.box('stoneWin', 0, posY, 0, tw * 2, th, td * 2, { tint: swatch.stone858 });
      builder.box('stone', 0, posY + th, 0, tw * 2 + 3, 3, td * 2 + 3, { tint: swatch.stone808 });
      posY += th + 3;
    }
    builder.add('roofMetal', builder.U.pyramid, 0, posY + 15, 0, halfWidth * 0.9, 30, halfDepth * 0.9, { tint: swatch.jade604 });
    top = posY + 30;
    builder.beam('metalDark', 0, top, 0, 0, top + 40, 0, 1.6);
    builder.blink(0, top + 41, 0, 3);
  } else {
    const glass = shape.style !== 'concrete';
    builder.box(glass ? 'curtain' : 'officeWin', 0, 20, 0, halfWidth * 2, height - 26, halfDepth * 2,
      { tint: glass ? pick(builder, [swatch.denim771, swatch.jade768, swatch.slate826, swatch.sand789]) : pick(builder, [swatch.white, swatch.stone871]) });
    if (!glass) for (const [cx, cz, half, , nx, nz] of walls(halfWidth, halfDepth)) {
      for (let along = -half + 7; along <= half - 6; along += PROPS.pattern.windows.winOffice[0] * 2) {
        builder.box('concrete', cx + Math.abs(nz) * along + nx * 1.5, 20, cz + Math.abs(nx) * along + nz * 1.5, Math.abs(nz) * 2.5 + Math.abs(nx) * 3, height - 26,
          Math.abs(nx) * 2.5 + Math.abs(nz) * 3, { cast: false, tint: swatch.stone822 });
      }
    } else for (const sx of [-1, 1]) for (const sz of [-1, 1]) builder.box('metal', sx * halfWidth, 20, sz * halfDepth, 3, height - 26, 3, { cast: false });
    const crownY = height - 6;
    builder.box(glass ? 'metal' : 'concrete', 0, crownY, 0, halfWidth * 2 + 1, 6, halfDepth * 2 + 1, { tint: swatch.gray793 });
    builder.box('corrugated', -halfWidth * 0.2, crownY + 6, 0, halfWidth * 0.9, 22, halfDepth * 0.8, { tint: swatch.slate651 });
    flatRoof(builder, halfWidth, halfDepth, crownY + 6, { parapet: 0, units: 4 });
    if (chance(builder, 0.5)) {
      builder.cyl('concrete', halfWidth * 0.45, crownY + 6, halfDepth * 0.4, 14, 0.8, { tint: swatch.gray468, cast: false });
      builder.box('paint', halfWidth * 0.45, crownY + 6.9, halfDepth * 0.4, 14, 0.2, 2, { tint: swatch.sand905, cast: false });
    }
    antenna(builder, -halfWidth * 0.5, crownY + 28, -halfDepth * 0.4, range(builder, 40, 90));
    top = crownY + 28;
  }
  for (const side of [-1, 1]) builder.blink(side * halfWidth * 0.92, top - 1, side * halfDepth * 0.92, 2.2);
  if (shape.style === 'glass') builder.light(0, top + 10, 0, swatch.denim912, 0.4, 0.7);
}

const BLDG_TINTS = [swatch.white, swatch.stone910, swatch.slate895, swatch.stone816, swatch.slate793];

/** Mid-rise building: office, plain block, town hall with a portico, clinic with a teal cross. */
export function building(builder: Builder, shape: ObstacleShape) {
  const halfWidth = shape.W - 2, halfDepth = shape.D - 2, height = shape.H;
  if (shape.style === 'hall') return hall(builder, shape);
  if (shape.style === 'wing') return stationWing(builder, shape);
  if (shape.style === 'guardhouse') return guardhouse(builder, shape);
  if (shape.style === 'motorpool') return motorpool(builder, shape);
  const quarters = quartersBuilding(shape.style);
  if (quarters) return quarters(builder, shape);
  const surf = shape.style === 'office' ? 'officeWin' : 'plasterWin';
  if (shape.style === 'command') return commandTower(builder, shape);
  const tint = shape.style === 'clinic' ? swatch.stone953 : pick(builder, BLDG_TINTS);
  builder.box('concreteDark', 0, -8, 0, halfWidth * 2 + 2, 12, halfDepth * 2 + 2);
  builder.box(surf, 0, 4, 0, halfWidth * 2, height - 4, halfDepth * 2, { tint });
  flatRoof(builder, halfWidth, halfDepth, height, { tint, units: 3, tank: shape.style === 'block' && chance(builder, 0.5), antenna: chance(builder, 0.4) ? 30 : 0 });
  entrance(builder, halfWidth + 0.1, 0, 1, 0);
  if (shape.style === 'clinic') {
    for (const side of [-1, 1]) builder.box('medical', 0, height - 6, side * (halfDepth + 0.5), halfWidth * 2, 1.6, 0.8, { cast: false });
    builder.box('metalDark', halfWidth - 4, height + 3, 0, 3, 26, 26);
    builder.box('medical', halfWidth - 2.2, height + 5, 0, 1.5, 22, 7, { cast: false });
    builder.box('medical', halfWidth - 2.2, height + 12.5, 0, 1.5, 7, 22, { cast: false });
    builder.halo(halfWidth + 6, height + 16, 0, 56, PROPS.clinicSign);
    builder.light(halfWidth + 8, height + 14, 0, PROPS.clinicSign, 0.8, 1);
    builder.box('paint', halfWidth + 18, 24, halfDepth * 0.55, 30, 2.4, 24, { tint: swatch.gray941 });
    for (const side of [-1, 1]) builder.cyl('metalLight', halfWidth + 30, 0, halfDepth * 0.55 + side * 10, 0.9, 24);
  } else if (shape.style === 'office') {
    builder.box('coolGlow', halfWidth + 1, height - 14, 0, 1.2, 7, halfDepth * 1.2, { tint: pick(builder, [swatch.mist854, swatch.white, swatch.amber887]), glow: 1.4, cast: false });
    builder.halo(halfWidth + 6, height - 10, 0, halfDepth * 1.4, swatch.denim912, 0.35);
  } else if (chance(builder, PROPS.neon.chance)) neonBoard(builder, halfWidth + 1.2, Math.min(height - 30, 40), halfDepth * 0.55, 12, 26, pick(builder, PROPS.neon.colors));
  if (height >= PROPS.roofBeaconAbove) builder.blink(halfWidth * 0.8, height + 4, halfDepth * 0.8, 2.6);
}

/** Civic hall: stone body, colonnade and pediment at the front, steps, flag pole. */
function hall(builder: Builder, shape: ObstacleShape) {
  const halfWidth = shape.W - 2, halfDepth = shape.D - 2, height = shape.H, wallH = height * 0.62;
  builder.box('stone', 0, -6, 0, halfWidth * 2 + 4, 10, halfDepth * 2 + 4, { tint: swatch.stone810 });
  builder.box('stoneWin', -6, 4, 0, halfWidth * 2 - 12, wallH - 4, halfDepth * 2, { tint: swatch.stone884 });
  gableRoof(builder, 'tile', halfWidth - 6, halfDepth, wallH, height - wallH, { tint: swatch.moss632, overhang: 5, fasciaTint: swatch.stone860 });
  const cols = Math.max(4, Math.round(halfDepth / 12));
  for (let index = 0; index < cols; index++) {
    const posZ = ((index + 0.5) / cols * 2 - 1) * (halfDepth - 4);
    builder.cyl('ceramic', halfWidth - 4, 4, posZ, 3.2, wallH - 8, { tint: swatch.stone860 });
    builder.box('stone', halfWidth - 4, wallH - 4, posZ, 8, 4, 8, { tint: swatch.stone860, cast: false });
  }
  builder.box('stone', halfWidth - 4, wallH, 0, 12, 5, halfDepth * 2 + 2, { tint: swatch.stone860 });
  for (let index = 0; index < 3; index++) builder.box('stone', halfWidth + 2 + index * 3, -4 + 0, 0, 4, 8 - index * 3, halfDepth * 1.4 - index * 4, { tint: swatch.stone766, cast: false });
  door(builder, halfWidth - 12, 0, HALF_PI, 1, 0, { w: 16, h: 30, y: 4, tint: swatch.umber336, lamp: false });
  for (const side of [-1, 1]) builder.lamp(halfWidth + 1, 28, side * (halfDepth - 10), 2.6, { intensity: 0.8 });
  builder.cyl('metalLight', halfWidth + 12, 0, halfDepth * 0.8, 0.8, height * 0.9);
  builder.box('canvas', halfWidth + 12, height * 0.9 - 14, halfDepth * 0.8 + 9, 0.5, 12, 18, { tint: swatch.denim568, sway: 3, cast: false });
}

const RUIN: Record<string, [string, number]> = { brick: ['brickWin', swatch.white], concrete: ['panelWin', swatch.stone871], stone: ['stoneWin', swatch.stone860] };

/** Burnt-out shell: broken walls at uneven heights (with empty windows), a fallen floor slab, rebar and rubble. */
export function ruin(builder: Builder, shape: ObstacleShape) {
  const [surf, tint] = RUIN[shape.style!] ?? RUIN.brick;
  const { W: halfWidth, D: halfDepth, H: height } = shape, along = 5;
  shape.damage = 0.62;
  for (const [cx, cz, half, , nx] of walls(halfWidth - 2, halfDepth - 2)) {
    const alongZ = nx !== 0, segs = Math.max(2, Math.round(half / 18));
    for (let index = 0; index < segs; index++) {
      if (chance(builder, 0.22)) continue;
      const len = (half * 2) / segs, off = -half + len * (index + 0.5), localHeight = clamp(height * range(builder, 0.35, 1.1), 14, height * 1.1);
      builder.box(surf, alongZ ? cx : cx + off, -4, alongZ ? cz + off : cz, alongZ ? along : len + 0.4, localHeight + 4, alongZ ? len + 0.4 : along, { tint });
      if (chance(builder, 0.45)) {
        builder.beam('rust', alongZ ? cx : cx + off, localHeight, alongZ ? cz + off : cz, (alongZ ? cx : cx + off) + range(builder, -6, 6), localHeight + range(builder, 6, 14),
          (alongZ ? cz + off : cz) + range(builder, -6, 6), 0.8, { cast: false });
      }
    }
  }
  builder.box('concreteDark', 0, height * 0.32, halfDepth * 0.25, halfWidth * 1.2, 3, halfDepth * 0.9, { rx: 0.28, rz: 0.12 });
  for (let index = 0; index < Math.round(halfWidth * halfDepth / 500) + 3; index++) {
    const size = range(builder, 8, 22);
    builder.add('rubble', pick(builder, builder.chips), range(builder, -0.8, 0.8) * halfWidth, size * 0.2, range(builder, -0.8, 0.8) * halfDepth, size * 1.6, size * 0.8,
      size * 1.4, { ry: range(builder, 0, 6.3), tint: swatch.stone590 });
  }
  if (chance(builder, 0.35)) builder.smoke(range(builder, -0.4, 0.4) * halfWidth, 10, range(builder, -0.4, 0.4) * halfDepth, 14, 0.35);
}

/** All city kinds by obstacle kind. */
export const CITY = { apartment, highrise, building, ruin };
