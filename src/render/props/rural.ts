import * as swatch from '../../theme/materials.ts';
import type { Builder } from './builder.ts';
import type { ObstacleShape, DecorShape, Placement } from './place.ts';
// Farm kinds: barns (red with a gambrel roof, metal with a curved roof), grain and cement silos, lit greenhouses,
// haystacks; decor crops (wheat, corn, cabbage, dead), hay bales. Repeated small kinds are instanced templates.
import { HALF_PI, pick, range, chance, door, ladder, lattice } from './parts.ts';

/** Barn: plank or corrugated walls, gambrel or curved roof, big braced doors, hay loft, cupola. */
export function barn(builder: Builder, shape: ObstacleShape) {
  const halfWidth = shape.W - 2, halfDepth = shape.D - 2, red = shape.style !== 'metal', wallH = shape.H * 0.42, rise = shape.H - wallH;
  builder.box('concrete', 0, -6, 0, halfWidth * 2 + 2, 8, halfDepth * 2 + 2, { tint: swatch.stone674 });
  builder.box(red ? 'plank' : 'corrugated', 0, 2, 0, halfWidth * 2, wallH - 2, halfDepth * 2, { tint: red ? pick(builder, [swatch.flame540, swatch.flame481, swatch.flame486]) : swatch.gray766 });
  if (red) {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) builder.box('paint', sx * (halfWidth + 0.3), 2, sz * (halfDepth + 0.3), 2.2, wallH - 2, 2.2, { tint: swatch.stone944, cast: false });
    const roof = pick(builder, [swatch.gray470, swatch.flame429, swatch.slate422]), knee = halfDepth * 0.55, r1 = rise * 0.5, r2 = rise * 0.5;
    for (const side of [-1, 1]) {
      builder.add('roofMetal', builder.U.wedge, 0, wallH + r1 / 2, side * (knee + halfDepth) / 2, halfWidth * 2 + 6, r1, halfDepth - knee + 3, { ry: side > 0 ? 0 : Math.PI, tint: roof });
    }
    builder.add('roofMetal', builder.U.gable, 0, wallH + r1 + r2 / 2, 0, halfWidth * 2 + 6, r2, knee * 2 + 1, { tint: roof });
    for (const side of [-1, 1]) {
      builder.add('plank', builder.U.gable, side * (halfWidth + 0.2), wallH + r1 + r2 / 2 - 0.5, 0, 0.6, r2, knee * 2, { tint: swatch.flame505 });
      builder.box('plank', side * (halfWidth + 0.2), wallH - 0.5, 0, 0.6, r1, (knee + halfDepth) * 1.6, { tint: swatch.flame505, cast: false });
    }
    // braced double doors and the hay loft
    const dh = wallH * 0.85, dw = Math.min(halfDepth * 0.7, 34);
    builder.add('plank', builder.U.plane, halfWidth + 0.7, 2 + dh / 2, 0, dw, dh, 1, { ry: HALF_PI, tint: swatch.flame481, cast: false });
    for (const side of [-1, 1]) {
      builder.beam('paint', halfWidth + 1.2, 3, side * dw / 2, halfWidth + 1.2, 2 + dh, 0, 1.6, { tint: swatch.stone944, cast: false });
      builder.beam('paint', halfWidth + 1.2, 3, 0, halfWidth + 1.2, 2 + dh, side * dw / 2, 1.6, { tint: swatch.stone944, cast: false });
    }
    builder.box('paint', halfWidth + 1, 2 + dh, 0, 1.4, 2, dw + 2, { tint: swatch.stone944, cast: false });
    builder.add('glass', builder.U.plane, halfWidth + 0.7, wallH + r1 * 0.8, 0, 12, 12, 1, { ry: HALF_PI });
    builder.beam('timber', halfWidth, wallH + r1 + r2 * 0.6, 0, halfWidth + 10, wallH + r1 + r2 * 0.6, 0, 2);
    // cupola
    builder.box('plank', 0, wallH + rise - 3, 0, 10, 10, 10, { tint: swatch.stone944 });
    builder.add('roofMetal', builder.U.pyramid, 0, wallH + rise + 10, 0, 13, 6, 13, { tint: roof });
    builder.beam('metalDark', 0, wallH + rise + 13, 0, 0, wallH + rise + 20, 0, 0.6);
    builder.beam('metalDark', -4, wallH + rise + 18, 0, 4, wallH + rise + 18, 0, 0.5);
    // lean-to shed
    builder.box('plank', -halfWidth * 0.3, 0, -halfDepth - 9, halfWidth * 0.9, wallH * 0.55, 16, { tint: swatch.flame486 });
    builder.add('roofMetal', builder.U.wedge, -halfWidth * 0.3, wallH * 0.55 + 2, -halfDepth - 9, halfWidth * 0.9 + 3, 4, 18, { ry: Math.PI, tint: roof });
  } else {
    builder.add('roofMetal', builder.U.cyl, 0, wallH, 0, rise * 2, halfWidth * 2 + 4, halfDepth * 2 + 2, { rz: HALF_PI, tint: swatch.steel702 });
    builder.add('corrugated', builder.U.plane, halfWidth + 0.7, 2 + wallH * 0.45, 0, halfDepth * 1.1, wallH * 0.9, 1, { ry: HALF_PI, tint: swatch.pine549, cast: false });
    builder.box('paint', halfWidth + 0.5, wallH * 0.9 + 2, 0, 1.2, 2, halfDepth * 1.1, { tint: swatch.amber741, cast: false });
  }
  builder.lamp(halfWidth + 4, wallH * 0.9 + 4, red ? -18 : halfDepth * 0.6, 2.6, { intensity: 0.8 });
}

/** Grain silo (corrugated, domed, ladder cage, elevator leg) or a cluster of cement silos with a top gantry. */
export function silo(builder: Builder, shape: ObstacleShape) {
  const radius = shape.W, height = shape.H;
  if (shape.style === 'cement') {
    const localRadius = radius * 0.48;
    for (const [posX, posZ] of [[-localRadius, -localRadius * 0.9], [localRadius, -localRadius * 0.9], [0, localRadius * 0.9]]) {
      builder.cyl('concrete', posX, 0, posZ, localRadius, height * 0.85, { tint: swatch.stone822 });
      builder.add('concrete', builder.U.cone, posX, height * 0.85 + 4, posZ, localRadius * 2, 8, localRadius * 2, { tint: swatch.stone771 });
    }
    builder.box('corrugated', 0, height * 0.85 + 4, 0, radius * 1.2, 14, radius * 1.1, { tint: swatch.slate651 });
    builder.beam('metalDark', radius * 0.6, height * 0.9, 0, radius * 1.8, 12, 0, 6);
    lattice(builder, 'metalDark', 5, 5, 0, 12, 1, 1);
    builder.blink(0, height * 0.85 + 19, 0, 2.2);
    return;
  }
  const localRadius = radius * 0.82;
  builder.box('concrete', 0, -4, 0, localRadius * 2.3, 6, localRadius * 2.3, { tint: swatch.stone674 });
  builder.cyl('corrugated', 0, 0, 0, localRadius, height * 0.82, { tint: pick(builder, [swatch.gray890, swatch.pine827, swatch.stone759]) });
  for (let posY = 20; posY < height * 0.8; posY += 26) builder.cyl('metalLight', 0, posY, 0, localRadius + 0.6, 1.2, { cast: false });
  builder.add('metalLight', builder.U.dome, 0, height * 0.82, 0, localRadius * 2, height * 0.18, localRadius * 2);
  builder.cyl('metalLight', 0, height, 0, 3, 4);
  ladder(builder, localRadius + 2, 0, 6, height * 0.84, { w: 5 });
  for (let posY = 20; posY < height * 0.82; posY += 10) builder.beam('metalDark', localRadius + 5, posY, -3, localRadius + 5, posY, 3, 0.6, { cast: false });
  // elevator leg and spout
  builder.box('metal', -localRadius - 6, 0, 0, 7, height * 1.02, 7, { tint: swatch.slate651 });
  builder.beam('metalDark', -localRadius - 6, height * 0.96, 0, 0, height * 0.94, 0, 2.2);
  builder.box('metal', -localRadius - 10, 0, localRadius * 0.6, 14, 10, 12, { tint: swatch.steel602 });
}

/** Glass house on a low wall: frames, panes glowing magenta from grow lights, vents. */
export function greenhouse(builder: Builder, shape: ObstacleShape) {
  const halfWidth = shape.W - 1, halfDepth = shape.D - 1, wall = 8, rise = shape.H - wall;
  builder.box('concrete', 0, -3, 0, halfWidth * 2, wall + 3, halfDepth * 2, { tint: swatch.stone720 });
  const glow = { tint: pick(builder, [swatch.purple730, swatch.purple750, swatch.pink768]), glow: 0.22, cast: false };
  builder.add('coolGlow', builder.U.gable, 0, wall + rise * 0.55, 0, halfWidth * 2, rise * 0.9, halfDepth * 2, glow);
  for (const side of [-1, 1]) builder.add('coolGlow', builder.U.plane, 0, wall + rise * 0.05, side * halfDepth, halfWidth * 2, rise * 0.1, 1, { ...glow, ry: side > 0 ? 0 : Math.PI });
  for (let posX = -halfWidth; posX <= halfWidth + 0.1; posX += 12) {
    for (const side of [-1, 1]) builder.beam('metalLight', posX, wall, side * halfDepth, posX, wall + rise * 0.1, side * halfDepth, 0.9, { cast: false });
    for (const side of [-1, 1]) builder.beam('metalLight', posX, wall + rise * 0.1, side * halfDepth, posX, wall + rise, 0, 0.9, { cast: false });
  }
  builder.beam('metalLight', -halfWidth, wall + rise, 0, halfWidth, wall + rise, 0, 1.2, { cast: false });
  for (const side of [-1, 1]) builder.beam('metalLight', -halfWidth, wall + rise * 0.1, side * halfDepth, halfWidth, wall + rise * 0.1, side * halfDepth, 0.9, { cast: false });
  builder.light(0, wall + 6, 0, glow.tint, 0.35, 0.6);
  door(builder, halfWidth, 0, HALF_PI, 1, 0, { surf: 'glass', w: 8, h: 18, lamp: false });
}

// ---------- instanced ----------

const HAY_REF = { W: 20, D: 20, H: 22 };

/** Haystack: a raked mound, or round bales stacked two high. */
export const haystack = {
  name: 'haystack', lod: 'bush', ref: () => HAY_REF,
  variant: (placement: Placement) => (placement.rnd.next() < 0.5 ? 'mound' : 'bales'),
  model(builder: Builder, variant: string) {
    if (variant === 'mound') {
      builder.add('hay', builder.U.blobs[0], 0, 9, 0, 40, 26, 38, { sway: 0 });
      builder.add('hay', builder.U.dome, 0, 14, 0, 30, 14, 30);
      builder.beam('timber', 0, 0, 0, 2, 30, 1, 1.2, { cast: false });
      return;
    }
    for (const [posX, posZ] of [[-10, -9], [10, -9], [-10, 9], [10, 9]]) builder.add('hay', builder.U.cyl, posX, 8, posZ, 16, 18, 16, { rx: HALF_PI });
    builder.add('hay', builder.U.cyl, 0, 22, -4, 16, 18, 16, { rx: HALF_PI, ry: 0.3 });
  },
};

const CROP: Record<string, string> = { wheat: 'crop', corn: 'crop', cabbage: 'foliage', dead: 'dry' };
const CROP_TINT: Record<string, number> = { wheat: swatch.sand754, corn: swatch.lime669, cabbage: swatch.sage656, dead: swatch.sand621 };

/** Crop patch (decor): rows of wheat, corn stalks, cabbage heads or dead stalks; sways in the wind. */
export const crop = {
  name: 'crop', lod: 'crop', cast: false, spin: true,
  variant: (decor: DecorShape) => `${decor.style ?? 'wheat'}${Math.floor(decor.rnd.next() * 2)}`,
  model(builder: Builder, variant: string) {
    const style = variant.replace(/\d$/, ''), surf = CROP[style] ?? 'crop', tint = CROP_TINT[style];
    for (let row = -2; row <= 2; row++) for (let index = -3; index <= 3; index++) {
      const posX = index * 7 + range(builder, -2, 2), posZ = row * 9 + range(builder, -2, 2);
      if (style === 'cabbage') {
        builder.add(surf, pick(builder, builder.U.blobs), posX, 2.5, posZ, 6, 4.5, 6, { tint, sway: 0 });
      } else if (style === 'corn') {
        if ((index + row) % 2) continue;
        const height = range(builder, 22, 30);
        builder.add('crop', builder.U.blade, posX, height / 2, posZ, 1.6, height, 1.6, { tint, sway: 4 });
        for (let length = 0; length < 3; length++) {
          const angle = range(builder, 0, 6.3), posY = height * (0.3 + length * 0.2);
          builder.beam('crop', posX, posY, posZ, posX + Math.cos(angle) * 8, posY + 3, posZ + Math.sin(angle) * 8, 1.2, { tint, sway: 4, depth: 0.3 });
        }
        builder.add('hay', builder.U.cyl8, posX + 1, height * 0.6, posZ, 1.8, 6, 1.8, { tint: swatch.gold858, sway: 4 });
      } else {
        const height = style === 'dead' ? range(builder, 5, 9) : range(builder, 11, 16);
        for (let localRow = 0; localRow < 3; localRow++) builder.add(surf, builder.U.blade, posX + range(builder, -2, 2), height / 2, posZ + range(builder, -2, 2), 1.5, height, 1.5,
          { tint, sway: style === 'dead' ? 1 : 3, rx: range(builder, -0.25, 0.25) + (style === 'dead' ? 0.6 : 0), rz: range(builder, -0.25, 0.25) });
      }
    }
    if (style !== 'cabbage') builder.box('soil', 0, -0.5, 0, 52, 0.8, 46, { cast: false, tint: swatch.umber534 });
  },
  low(builder: Builder, variant: string) {
    const style = variant.replace(/\d$/, ''), height = style === 'corn' ? 22 : style === 'cabbage' ? 4 : style === 'dead' ? 6 : 12;
    for (let row = -2; row <= 2; row++) builder.add(CROP[style] ?? 'crop', builder.U.gable, 0, height / 2, row * 9, 50, height, 6, { tint: CROP_TINT[style], sway: 2, cast: false });
  },
};

/** Round hay bale lying on its side (some wrapped in white film). */
export const haybale = {
  name: 'haybale', lod: 'small', spin: true,
  variant: (decor: DecorShape) => (decor.rnd.next() < 0.3 ? 'wrapped' : 'hay'),
  model(builder: Builder, variant: string) {
    const wrap = variant === 'wrapped' ? { tint: pick(builder, [swatch.moss881, swatch.sage388, swatch.gray257]), rough: 0.45 } : {};
    builder.add(variant === 'wrapped' ? 'rubber' : 'hay', builder.U.cyl, 0, 7.5, 0, 15, 16, 15, { rz: HALF_PI, ...wrap });
    if (chance(builder, 0.5)) builder.add('hay', builder.U.blobs[1], 9, 1, 3, 8, 2, 6, { cast: false });
  },
};

/** Farm obstacle kinds and decor. */
export const RURAL = { barn, silo, greenhouse, haystack };
export const RURAL_DECOR = { crop, haybale };
