import * as swatch from '../../theme/materials.ts';
import type { Builder } from './builder.ts';
import type { ObstacleShape } from './place.ts';
// Walls and cover: walls (concrete, stone, brick, jersey barriers), fences (wood, chain-link, picket, barbed wire),
// sandbag lines, bunkers, watchtowers with a searchlight, supply crates, billboards (ad, warning, colony notice).
import { RAMPART } from '../../config/index.ts';
import { locker, shelter } from './doors.ts';
import { barbette, bulwark, cradle, gateTower, gatehouse, rampartPiece } from './rampart.ts';
import { openGate } from './opengate.ts';
import { gunstand } from './gunstand.ts';
import { scrapstand } from './scrapstand.ts';
import { junk } from './newfield.ts';
import { shells } from './quarters.ts';
import { powerbox } from './positions.ts';
import { gallery } from './mine.ts';
import { WORKS_WALL } from './works.ts';
import { HALF_PI, pick, range, chance } from './parts.ts';

/** Run fn in a frame whose local X runs along the obstacle's long axis; fn(L, T) gets the half length and half thickness. */
function alongLong(builder: Builder, shape: ObstacleShape, fn: (length: number, thickness: number) => void) {
  const long = shape.W >= shape.D;
  builder.sub(0, 0, 0, long ? 0 : HALF_PI, () => fn(long ? shape.W : shape.D, long ? shape.D : shape.W));
}

function roadMarkers(builder: Builder, length: number, thickness: number, height: number) {
  for (const side of [-1, 1]) {
    const end = side * (length - 5);
    builder.box('metalDark', end, -2, 0, 5, height + 3, thickness * 2 + 1.6);
    builder.box('paint', end, height - 5, 0, 5.4, 3.6, thickness * 2 + 2, { tint: swatch.sand960, cast: false });
  }
}

function roadblock(builder: Builder, length: number, thickness: number, height: number) {
  builder.box('concreteDark', 0, -5, 0, length * 2, 11, thickness * 2);
  for (const side of [-1, 1]) {
    builder.box('concrete', side * length / 2, 6, 0, length - 0.8, height - 6, thickness * 1.6);
  }
  builder.box('hazard', 0, height - 12, 0, length * 2 - 6, 8, thickness * 1.7, { cast: false });
  roadMarkers(builder, length, thickness, height);
}

/** Thrown up in a hurry: concrete blocks set close, a course of sandbags along their top, planks and stakes leaning out. */
function barricade(builder: Builder, length: number, thickness: number, height: number) {
  const top = height * 0.66;
  for (const posX of [-length / 2, length / 2]) builder.add('concrete', builder.U.taper, posX, top / 2, 0, length - 1, top, thickness * 2, { tint: pick(builder, [swatch.stone771, swatch.stone720]) });
  for (let posX = -length + 6; posX < length; posX += 12) builder.box('sandbag', posX, top, range(builder, -1, 1), 12.5, height - top, thickness * 1.3, { ry: range(builder, -0.08, 0.08) });
  if (chance(builder, 0.5)) builder.box('hazard', pick(builder, [-length / 2, length / 2]), top * 0.45, thickness * 0.86, length * 0.7, 3, 0.6, { cast: false });
  for (const side of [-1, 1]) builder.beam('metalDark', side * length * 0.7, 1, 0, side * length * 0.7 + range(builder, -4, 4), height + 5, side * (thickness + 5), 1.3);
}

/** Where that wall broke, and what was at hand to close it: stumps of it, scaffolding, and plates and doors of all sizes tied to that. */
function patch(builder: Builder, length: number, thickness: number, height: number) {
  builder.add(
    'concrete', builder.U.taper, range(builder, -0.5, 0.5) * length, height * 0.16, 0,
    length * range(builder, 0.5, 0.9), height * 0.34, thickness * 2.6,
    { ry: range(builder, -0.3, 0.3), tint: swatch.stone680 }
  );
  for (const posX of [-length + 2, 0, length - 2]) {
    builder.beam('metalLight', posX, -2, -thickness * 0.7, posX + range(builder, -3, 3), height + range(builder, 2, 14), -thickness * 0.7, 1.4);
    builder.beam('metalDark', posX, height * 0.7, -thickness * 0.7, posX + range(builder, -4, 4), 0, -thickness * 0.7 - 24, 1.2);
  }
  builder.beam('metalLight', -length, height * 0.55, -thickness * 0.7, length, height * 0.55 + range(builder, -4, 4), -thickness * 0.7, 1.2);
  for (let posX = -length + 8; posX < length; posX += range(builder, 13, 19)) {
    if (chance(builder, 0.16)) continue; // nothing was left for this one
    const wood = chance(builder, 0.4), localHeight = height * range(builder, 0.5, 1);
    builder.box(wood ? 'wood' : 'metalLight', posX, range(builder, -1, 6), range(builder, -0.3, 0.3) * thickness, range(builder, 12, 20), localHeight, 1.6,
      { rz: range(builder, -0.12, 0.12), ry: range(builder, -0.06, 0.06), tint: pick(builder, wood ? [swatch.umber602, swatch.umber500] : [swatch.flame485, swatch.mist533, swatch.stone720, swatch.amber656]) });
  }
}

/** Wall: cast concrete with pilasters, stone with a capping, brick with piers, or a run of jersey barriers. */
export function wall(builder: Builder, shape: ObstacleShape) {
  if (shape.style === 'roadTunnel' || shape.style === 'mineTunnel') return gallery(builder, shape);
  alongLong(builder, shape, (length, thickness) => {
    const height = shape.H, st = shape.style ?? 'concrete';
    if (st === 'roadblock') return roadblock(builder, length, thickness, height);
    if (st === 'barrier') {
      for (let posX = -length + 9; posX < length; posX += 19) {
        builder.add('concrete', builder.U.taper, posX, height * 0.45, 0, 18, height * 0.9, thickness * 2.2, { ry: 0, tint: pick(builder, [swatch.stone871, swatch.stone822]), rx: 0 });
        builder.box('hazard', posX, height * 0.55, thickness + 0.6, 16, 3, 0.4, { cast: false, tint: chance(builder, 0.5) ? swatch.red592 : swatch.white });
      }
      return;
    }
    if (st === 'barricade') return barricade(builder, length, thickness, height);
    if (st === 'rampart' || st === 'gatehouse' || st === 'bulwark') { // what holds everybody back stands out before the wall (RAMPART.crown)
      return builder.sub(0, 0, RAMPART.crown.rail, 0, () => { ({ rampart: rampartPiece, gatehouse, bulwark })[st](builder, length, height, shape.damage, shape.thirds, shape.o.posts); });
    }
    if (st === 'gatetower') return gateTower(builder, length, thickness, height, shape.damage);
    if (st === 'opengate') return openGate(builder, length, thickness, height);
    if (st === 'barbette') return barbette(builder, length, height, shape.damage);
    if (st === 'cradle') return cradle(builder, length, thickness, height);
    if (st === 'patch') return patch(builder, length, thickness, height);
    if (WORKS_WALL[st as keyof typeof WORKS_WALL]) return WORKS_WALL[st as keyof typeof WORKS_WALL](builder, length, thickness, height);
    if (st === 'junk') return junk(builder, length, thickness, height);
    if (st === 'gunstand') return gunstand(builder, length, thickness, height);
    if (st === 'scrapstand') return scrapstand(builder, length, thickness, height);
    if (st === 'powerbox') return powerbox(builder, length, thickness, height);
    const surf = st === 'stone' ? 'stone' : st === 'brick' ? 'brick' : 'panel';
    builder.box(surf, 0, -6, 0, length * 2, height + 6, thickness * 2, { tint: st === 'concrete' ? swatch.stone871 : undefined });
    builder.box(st === 'brick' ? 'stone' : 'concreteDark', 0, height, 0, length * 2 + 1.5, 2.4, thickness * 2 + 2, { tint: swatch.stone771 });
    for (let posX = -length + 25; posX < length - 10; posX += 50) {
      builder.box(surf, posX, -2, 0, st === 'brick' ? 8 : 5, height + 3, thickness * 2 + 3, { tint: st === 'concrete' ? swatch.stone822 : undefined });
    }
    if (chance(builder, 0.25)) {
      builder.add('paint', builder.U.plane, range(builder, -0.5, 0.5) * length, height * 0.5, thickness + 0.6, range(builder, 14, 30), height * 0.45, 1,
        { tint: pick(builder, [swatch.flame564, swatch.mist591, swatch.stone860]), cast: false });
    }
  });
}

/** Fence: wooden rails, chain-link mesh, white pickets, or barbed wire on steel posts. */
export function fence(builder: Builder, shape: ObstacleShape) {
  alongLong(builder, shape, (length) => {
    const height = shape.H, st = shape.style ?? 'chain';
    if (st === 'chain') {
      for (let posX = -length; posX <= length + 0.1; posX += 36) builder.cyl('metalLight', posX, 0, 0, 0.9, height);
      for (const posY of [2, height - 1]) builder.beam('metalLight', -length, posY, 0, length, posY, 0, 0.9, { geo: builder.U.pole });
      builder.add('chain', builder.U.plane, 0, height / 2, 0, length * 2, height - 2, 1);
      return;
    }
    if (st === 'barbed') {
      for (let posX = -length; posX <= length + 0.1; posX += 30) {
        builder.beam('metalDark', posX, 0, 0, posX, height, 0, 1.2);
        builder.beam('metalDark', posX, height, 0, posX, height + 6, 4, 0.8);
      }
      for (const posY of [4, height * 0.4, height * 0.7, height]) builder.beam('metalDark', -length, posY, 0, length, posY, 0, 0.4, { geo: builder.U.pole, cast: false });
      for (let posX = -length; posX < length; posX += 3) builder.add('metalDark', builder.U.torus, posX, height + 4, 2, 6, 6, 2, { ry: 0.4, cast: false });
      return;
    }
    const picket = st === 'picket';
    const tint = picket ? swatch.stone944 : pick(builder, [swatch.umber549, swatch.umber452, swatch.sand640]);
    for (let posX = -length; posX <= length + 0.1; posX += picket ? 40 : 30) builder.box('wood', posX, 0, 0, 3, height + 1, 3, { tint });
    for (const posY of picket ? [height * 0.3, height * 0.75] : [height * 0.35, height * 0.7, height - 1]) builder.box('wood', 0, posY, picket ? 1.6 : 0, length * 2, 2.2, 1.2, { tint, cast: false });
    if (picket) for (let posX = -length + 2; posX < length; posX += 5) builder.add('wood', builder.U.pyramid, posX, (height - 2) / 2, 0, 3, height - 2, 1, { tint, cast: false });
    if (!picket && chance(builder, 0.3)) builder.box('wood', range(builder, -0.5, 0.5) * length, 0, 0, 14, 1.6, 2, { rz: 0.6, tint, cast: false });
  });
}

/** Sandbag line: staggered bag courses, slightly curved, with a firing step. */
export function sandbag(builder: Builder, shape: ObstacleShape) {
  alongLong(builder, shape, (length, thickness) => {
    const height = shape.H, rows = Math.max(2, Math.round(height / 6.5));
    for (let row = 0; row < rows; row++) {
      const inset = row * 0.8;
      builder.box('sandbag', 0, row * 6.5, 0, length * 2 - inset * 2, 6.6, thickness * 2 - inset, { rz: 0, tint: pick(builder, [swatch.white, swatch.stone909, swatch.sand858]) });
    }
    builder.box('canvas', -length * 0.5, height, -thickness * 0.2, 10, 1, 8, { tint: swatch.sage502, cast: false });
    if (shape.style === 'roadblock') roadMarkers(builder, length, thickness, height);
  });
}

/** Bunker: concrete pillbox with a firing slit and an earth berm, or a sandbag ring under a timber and tarp roof. */
export function bunker(builder: Builder, shape: ObstacleShape) {
  if (shape.style === 'shelter') return shelter(builder, shape);
  const halfWidth = shape.W - 2, halfDepth = shape.D - 2, height = shape.H;
  if (shape.style === 'sandbag') {
    for (let row = 0; row < 4; row++) for (const [cx, cz, half, , nx] of [
      [halfWidth, 0, halfDepth, 0, 1], [-halfWidth, 0, halfDepth, 0, -1], [0, halfDepth, halfWidth, 0, 0],
      [0, -halfDepth, halfWidth, 0, 0]
    ]) {
      const alongZ = nx !== 0;
      if (row === 2 && nx > 0) continue;
      builder.box('sandbag', cx, row * 6.5, cz, alongZ ? 10 : half * 2, 6.6, alongZ ? half * 2 : 10, { tint: pick(builder, [swatch.white, swatch.stone884]) });
    }
    for (let posX = -halfWidth; posX <= halfWidth; posX += 14) builder.box('timber', posX, height - 6, 0, 3, 3, halfDepth * 2 + 6, { cast: false });
    builder.box('canvas', 0, height - 3, 0, halfWidth * 2 + 8, 1.5, halfDepth * 2 + 8, { tint: swatch.sage445 });
    builder.add('metalDark', builder.U.cyl8, halfWidth + 2, 16, 0, 2, 22, 2, { rz: HALF_PI, cast: false });
    return;
  }
  builder.add('soil', pick(builder, builder.rocks), -halfWidth * 0.2, height * 0.2, 0, halfWidth * 2.4, height * 0.9, halfDepth * 2.4, { tint: swatch.umber478 });
  builder.box('concrete', 0, -4, 0, halfWidth * 2, height + 4, halfDepth * 2, { tint: swatch.stone674 });
  builder.box('concrete', 0, height, 0, halfWidth * 2 + 8, 5, halfDepth * 2 + 8, { tint: swatch.stone622 });
  builder.add('glass', builder.U.plane, halfWidth + 0.6, height * 0.6, 0, halfDepth * 1.2, 4, 1, { ry: HALF_PI, tint: swatch.gray85 });
  builder.box('concrete', halfWidth + 2, height * 0.6 + 2, 0, 4, 2, halfDepth * 1.3, { tint: swatch.stone622, cast: false });
  builder.add('plank', builder.U.plane, -halfWidth - 0.6, 12, 0, 10, 20, 1, { ry: -HALF_PI, tint: swatch.moss407, cast: false });
  builder.lamp(-halfWidth - 3, 24, 0, 2.2, { intensity: 0.6, color: swatch.orange820 });
  builder.add('metalDark', builder.U.cyl8, halfWidth + 4, height * 0.6, halfDepth * 0.3, 1.6, 14, 1.6, { rz: HALF_PI, cast: false });
}

/** Watchtower: four braced legs, a ladder, a sandbagged cabin with a roof and a sweeping searchlight cone. */
export function watchtower(builder: Builder, shape: ObstacleShape) {
  const halfWidth = shape.W - 1, height = shape.H, deck = height * 0.68;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) builder.beam('timber', sx * halfWidth, 0, sz * halfWidth, sx * halfWidth * 0.75, deck, sz * halfWidth * 0.75, 3);
  for (let posY = 0; posY < deck - 10; posY += deck / 3) for (const [ax, az, bx, bz] of [[-1, 1, 1, 1], [1, -1, -1, -1], [1, 1, 1, -1], [-1, -1, -1, 1]]) {
    builder.beam('timber', ax * halfWidth * 0.95, posY, az * halfWidth * 0.95, bx * halfWidth * 0.82, posY + deck / 3, bz * halfWidth * 0.82, 1.2, { cast: false });
  }
  builder.box('timber', 0, deck, 0, halfWidth * 1.9, 3, halfWidth * 1.9);
  for (const [cx, cz, half, , nx] of [
    [halfWidth * 0.9, 0, halfWidth, 0, 1], [-halfWidth * 0.9, 0, halfWidth, 0, -1],
    [0, halfWidth * 0.9, halfWidth, 0, 0], [0, -halfWidth * 0.9, halfWidth, 0, 0]
  ]) {
    const alongZ = nx !== 0;
    builder.box('sandbag', cx, deck + 3, cz, alongZ ? 4 : half * 1.9, 9, alongZ ? half * 1.9 : 4, { cast: false });
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) builder.beam(
    'timber', sx * halfWidth * 0.85, deck + 3, sz * halfWidth * 0.85, sx * halfWidth * 0.85, height - 8,
    sz * halfWidth * 0.85, 1.6
  );
  builder.add('roofMetal', builder.U.pyramid, 0, height - 4, 0, halfWidth * 2.4, 8, halfWidth * 2.4, { tint: swatch.moss481 });
  builder.beam('metalDark', 0, 0, halfWidth + 3, 0, deck, halfWidth + 3, 0.8, { cast: false });
  builder.box('metalDark', halfWidth * 0.7, deck + 12, halfWidth * 0.4, 5, 5, 5);
  builder.lamp(halfWidth * 0.7 + 3, deck + 14.5, halfWidth * 0.4, 2.6, { color: swatch.slate959, intensity: 1.4, distance: 1.4 });
  builder.coneTo(halfWidth * 0.7 + 3, deck + 14, halfWidth * 0.4, halfWidth * 0.7 + 3 + deck * 0.9, 0, halfWidth * 0.4 + deck * 0.3, deck * 0.3);
}

/** Supply crates: wooden or steel, with a smaller one on top, a tarp, stencil bands. */
export function crate(builder: Builder, shape: ObstacleShape) {
  if (shape.style === 'locker') return locker(builder, shape);
  if (shape.style === 'shells') return shells(builder, shape);
  const { W: halfWidth, D: halfDepth, H: height } = shape, steel = chance(builder, 0.35), surf = steel ? 'metal' : 'wood';
  const tint = steel ? pick(builder, [swatch.sage502, swatch.denim460]) : swatch.umber660;
  builder.box(surf, 0, 0, 0, halfWidth * 1.9, height * 0.6, halfDepth * 1.9, { tint });
  for (const posY of [0.1, 0.5]) builder.box(steel ? 'metalDark' : 'timber', 0, height * 0.6 * posY, 0, halfWidth * 1.94, 1.6, halfDepth * 1.94, { cast: false });
  builder.add('paint', builder.U.plane, halfWidth * 0.95 + 0.6, height * 0.35, 0, halfDepth * 0.9, 3, 1, { ry: HALF_PI, tint: swatch.khaki852, cast: false });
  if (chance(builder, 0.7)) builder.box(
    surf, range(builder, -0.2, 0.2) * halfWidth, height * 0.6, range(builder, -0.2, 0.2) * halfDepth,
    halfWidth * 1.1, height * 0.4, halfDepth * 1.1, { ry: range(builder, -0.4, 0.4), tint }
  );
  if (chance(builder, 0.4)) builder.box('canvas', halfWidth * 0.4, 0, halfDepth * 0.4, halfWidth * 0.9, height * 0.35, halfDepth * 0.9, { ry: range(builder, 0, 1), tint: swatch.sage445 });
}

const BOARD = { ad: 0, warning: 1, colony: 2 };

/** Billboard on two posts: lit board (ad, warning or colony notice), catwalk and small floodlights. */
export function billboard(builder: Builder, shape: ObstacleShape) {
  alongLong(builder, shape, (length, thickness) => {
    const height = shape.H, bh = height * 0.42, by = height - bh;
    for (const side of [-0.55, 0.55]) {
      builder.cyl('metalDark', side * length, 0, 0, 2.2, by + bh * 0.5);
      builder.beam('metalDark', side * length, by * 0.5, 0, side * length * 0.3, by, 0, 1);
    }
    builder.box('metalDark', 0, by - 1, 0, length * 2 + 2, bh + 2, thickness * 0.8);
    builder.add('billboard', builder.U.plane, 0, by + bh / 2, thickness * 0.4 + 0.6, length * 2 - 2, bh - 2, 1, { style: BOARD[shape.style as keyof typeof BOARD] ?? 0, cast: false });
    builder.box('metalDark', 0, by - 3, thickness + 3, length * 2, 1, 6, { cast: false });
    for (const posX of [-length * 0.6, 0, length * 0.6]) {
      builder.beam('metalDark', posX, by - 2, thickness * 0.4, posX, by - 2, thickness + 10, 0.8, { cast: false });
      builder.lamp(posX, by - 2, thickness + 10, 1.8, { color: swatch.sand959, intensity: 0.5, distance: 0.7, light: posX === 0, haloScale: 3.5, haloAlpha: 0.4 });
    }
  });
}

/** All military / cover kinds by obstacle kind. */
export const MILITARY = { wall, fence, sandbag, bunker, watchtower, crate, billboard };
