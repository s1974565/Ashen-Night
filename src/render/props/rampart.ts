import * as swatch from '../../theme/materials.ts';
import type { Builder, PieceOptions } from './builder.ts';
import type { ObstacleShape, DecorShape } from './place.ts';
import type { Third } from './wallscars.ts';
// The walls of Reedwater (RAMPART): sloping armour in large plates from the ground up to a brow that stands out over the field, the embrasures in the shadow under it, a rib where two pieces
// meet; the housings of the large guns in them; the gatehouse that is shut, the towers of a gate that stands open, the command tower, and what is left of a wall after the first
// night, and the bed of a gun that has lost its own. `damage` 0..1: plates torn off, lamps dead.
// Local frame of a wall: X along it, +Z the town, -Z the land outside; y 0 is the ground outside.
import { RAMPART } from '../../config/index.ts';
import { HALF_PI, chance, lattice, pick, range } from './parts.ts';
import { ACCENT, CAST, COLD, DEEP, PLATE, WORN, bars, outline, run } from './wallprofile.ts';
import { clad, cladGate } from './wallscars.ts';

const SIDES = [-1, 1], TAU = Math.PI * 2;

/** A prism of `n` sides standing on y0, r0 wide at its foot and r1 at its top. */
function drum(builder: Builder, surf: string, y0: number, r0: number, r1: number, height: number, count: number, options?: PieceOptions) {
  builder.add(
    surf,
    builder.template(`drum${count}:${(r1 / r0).toFixed(2)}`, (THREE) => new THREE.CylinderGeometry(r1 / r0, 1, 1, count, 1).rotateY(Math.PI / count).toNonIndexed(), 'planar'),
    0, y0 + height / 2, 0, r0, height, r0, options
  );
}

/** Does a lamp still burn on something so battered? */
const lit = (builder: Builder, damage: number) => !damage || chance(builder, 0.35);

/** A run of wall from x0 to x1 in stretches about 88 long, each with one plate of armour, one of the brow and an embrasure. One walks on top of it, so however battered it is, it stands. */
function stretches(builder: Builder, x0: number, x1: number, thickness: number, height: number, foot: number, damage: number) {
  const count = Math.max(1, Math.round((x1 - x0) / 88)), width = (x1 - x0) / count, { body, brow, glacis, sill } = outline(thickness, height, foot);
  for (let index = 0; index < count; index++) {
    const posX = x0 + (index + 0.5) * width;
    run(builder, 'metalDark', body, posX, width + 0.5, { tint: DEEP });
    const hang = chance(builder, damage * 0.4) ? range(builder, -0.06, 0.06) : 0;
    if (!chance(builder, damage * 0.5)) run(builder, damage ? 'metalLight' : 'armour', glacis, posX, width - 4, { rz: hang, tint: pick(builder, damage ? WORN : PLATE) });
    else {
      bars(builder, posX, height * 0.5, width, 4);
      builder.box('metal', posX + range(builder, -20, 20), -6, -thickness - foot - 20, width * 0.8, 74, 7, { rx: 1.05, rz: range(builder, -0.3, 0.3), tint: WORN[2] }); // it lies at the foot
    }
    if (!chance(builder, damage * 0.5)) run(builder, damage ? 'metalLight' : 'armour', brow, posX, width - 2, { rz: hang * 0.5, tint: pick(builder, damage ? WORN : PLATE) });
    if (lit(builder, damage)) {
      builder.box('coolGlow', posX, sill + 4, -thickness - 10, width - 10, 1.8, 3, { glow: 1.2, cast: false });
      builder.box('warmGlow', posX, sill - 3, -thickness - 9.4, width * 0.34, 4.5, 2, { glow: 1.4, cast: false });
    }
    if (damage && chance(builder, 0.5)) builder.box(
      'charred', posX + range(builder, -14, 14), range(builder, 14, 60), -thickness - foot * 0.72,
      range(builder, 26, 50), range(builder, 26, 50), 4, { rx: 0.3, rz: range(builder, -0.4, 0.4), cast: false }
    );
  }
}

/**
 * The rib over a joint at x, w wide: it reaches out past the plates and over the brow, a line of light down its middle and a bank of floodlights under its head. third: what it belongs to on a wall
 * that shows its wounds (wallscars.ts).
 */
function rib(builder: Builder, posX: number, width: number, thickness: number, height: number, foot: number, damage: number, up = 7, third: Third | null = null) {
  const { body, brow, glacis, sill } = outline(thickness, height, foot, 15, up);
  const lamps = () => ribLamps(builder, posX, width, thickness, height, foot, up, sill);
  if (third) return clad(builder, third, posX, width, thickness, height, foot, { grow: 15, up, tint: CAST, lamps });
  run(builder, 'metalDark', body, posX, width - 3, { tint: DEEP });
  run(builder, damage ? 'panel' : 'armour', glacis, posX, width, { tint: CAST });
  run(builder, damage ? 'metalLight' : 'armour', brow, posX, width + 4, { tint: damage ? WORN[0] : PLATE[1] });
  return lit(builder, damage) ? lamps() : builder.box('paint', posX, height + up - 11.6, -thickness - 20, width * 0.5, 1.4, 34, { rx: 0.22, tint: ACCENT, cast: false });
}

function ribLamps(builder: Builder, posX: number, width: number, thickness: number, height: number, foot: number, up: number, sill: number) {
  builder.box('paint', posX, height + up - 11.6, -thickness - 20, width * 0.5, 1.4, 34, { rx: 0.22, tint: ACCENT, cast: false });
  builder.beam('allyGlow', posX, 30, -thickness - foot * 0.84 - 16, posX, sill - 8, -thickness - 30, 3, { cast: false });
  for (const side of [-1, 0, 1]) builder.lamp(posX + side * width * 0.3, sill + 3, -thickness - 25, 6, { color: COLD, intensity: 1.7, distance: 2.2, haloScale: 6, light: side === 0 });
  builder.coneTo(posX, sill, -thickness - 26, posX + range(builder, -90, 90), -90, -thickness - 430, 120);
  builder.blink(posX, height + up + 2, -thickness - 8, 4);
}

/** What a small gun stands on, at u along a wall whose crest is H high: a round floor out over the slope with a rim of light under it, on a bracket that goes down into the face of the wall. */
function bastion(builder: Builder, along: number, height: number, damage: number) {
  const { ahead, bastion: { r: radius, over, thick, deep, half } } = RAMPART.turrets, under = height + over - thick, out = ahead + radius * 0.72;
  run(builder, 'metalDark', [[-10, under + 2], [-out, under + 2], [-out, under - 9], [-34, under - deep], [-10, under - deep]], along, half * 2, { tint: DEEP });
  for (const side of SIDES) run(
    builder, damage ? 'metalLight' : 'armour',
    [[-20, under + 1], [-out - 3, under + 1], [-out - 3, under - 12], [-40, under - deep * 0.9], [-20, under - deep * 0.9]],
    along + side * half, 6, { tint: damage ? WORN[1] : CAST }
  );
  builder.sub(along, 0, -ahead, 0, () => {
    drum(builder, damage ? 'panel' : 'armour', under - 8, radius * 0.7, radius * 0.98, 8, 12, { tint: damage ? WORN[2] : CAST });
    drum(builder, damage ? 'metalLight' : 'armour', under, radius, radius, thick, 12, { tint: damage ? WORN[0] : PLATE[0] });
    if (lit(builder, damage)) for (const angle of [-0.9, 0, 0.9]) builder.box(
      'coolGlow', Math.sin(angle) * (radius + 0.4), under + thick * 0.4, -Math.cos(angle) * (radius + 0.4), 15,
      1.8, 1.4, { ry: -angle, glow: 1.2, cast: false }
    );
  });
}

/** A piece of the outer wall, L half its length. thirds: its slots, if it shows its wounds (wallscars.ts); posts: where its bastions are. */
export function rampartPiece(builder: Builder, length: number, height: number, damage = 0, thirds: Third[] | null = null, posts: readonly number[] = []) {
  const { thick, foot } = RAMPART.outer;
  for (const along of posts) bastion(builder, along, height, damage);
  if (thirds) {
    thirds.forEach((third, index) => clad(builder, third, ((index * 2 + 1) / thirds.length - 1) * length, (2 * length) / thirds.length, thick, height, foot));
    return rib(builder, length, 40, thick, height, foot, 0, 7, thirds.at(-1));
  }
  stretches(builder, -length, length, thick, height, foot, damage);
  rib(builder, length, 40, thick, height, foot, damage);
  if (!damage) builder.add('paint', builder.U.plane, -length * 0.34, height * 0.5, -thick - foot * 0.55 - 9, 58, 17, 1, { ry: Math.PI, rx: 0.31, tint: swatch.steel673, cast: false });
}

/** A piece of the inner wall. */
export function bulwark(builder: Builder, length: number, height: number, damage = 0, thirds: Third[] | null = null, posts: readonly number[] = []) {
  const { thick, foot } = RAMPART.inner;
  for (const along of posts) bastion(builder, along, height, damage);
  stretches(builder, -length, length, thick, height, foot, damage * 0.7);
  rib(builder, length, 34, thick, height, foot, damage * 0.7);
}

/** The housing of a large gun: a drum of armour from the ground before the wall up to its platform, H over the terrace behind (y 0). */
export function barbette(builder: Builder, radius: number, height: number, damage = 0) {
  const { drop } = RAMPART.barbette, tint = damage ? WORN[1] : PLATE[0];
  drum(builder, damage ? 'panel' : 'armour', -drop, radius * 1.42, radius * 1.06, drop + height - 26, 10, { tint: damage ? WORN[2] : CAST });
  drum(builder, 'metalDark', height - 28, radius * 0.98, radius * 0.98, 12, 10, { tint: DEEP });
  drum(builder, damage ? 'metalLight' : 'armour', height - 18, radius * 1.12, radius * 1.18, 12, 10, { tint });
  drum(builder, damage ? 'metalLight' : 'armour', height - 6, radius * 1.18, radius * 1.06, 6, 10, { tint });
  for (let index = 0; index < 10; index++) {
    const angle = ((index + 0.5) / 10) * TAU, cosine = Math.cos(angle), sine = Math.sin(angle);
    if (lit(builder, damage)) builder.box('coolGlow', cosine * radius * 0.95, height - 23, sine * radius * 0.95, 3, 2, radius * 0.5, { ry: -angle, glow: 1.2, cast: false });
  }
  for (const side of SIDES) builder.box('hazard', side * radius * 0.7, height + 0.2, radius * 0.62, radius * 0.4, 0.8, 5, { cast: false });
}

/** What a large gun stands on whose wall is gone: girders laid crosswise on slabs of it, chained down, sandbags about its foot. */
export function cradle(builder: Builder, length: number, thickness: number, height: number) {
  for (const [posX, posZ] of [[-0.6, -0.55], [0.55, -0.6], [-0.55, 0.6], [0.62, 0.5]]) builder.box(
    'panel', posX * length, -8, posZ * thickness, length * range(builder, 0.62, 0.8), height * 0.5 + 8,
    thickness * range(builder, 0.6, 0.78),
    { ry: range(builder, -0.2, 0.2), rz: range(builder, -0.05, 0.05), tint: pick(builder, WORN) }
  );
  for (let index = 0; index < 4; index++) {
    const along = (index / 3 - 0.5) * 1.7;
    builder.box(index % 2 ? 'rust' : 'metalDark', 0, height * 0.48, along * thickness, 2.2 * length, height * 0.26, 13, { ry: range(builder, -0.05, 0.05) });
    builder.box(index % 2 ? 'metalDark' : 'rust', along * length, height * 0.74, 0, 13, height * 0.26, 2.2 * thickness, { ry: range(builder, -0.05, 0.05) });
  }
  builder.box('metalLight', -6, height - 1.5, 4, 1.5 * length, 3, 1.55 * thickness, { ry: 0.08, tint: WORN[1] });
  for (let index = 0; index < 12; index++) {
    const angle = (index / 12) * TAU + range(builder, -0.08, 0.08), radius = 1.08;
    if (Math.sin(angle) > 0.8) continue; // the way up from behind
    for (let column = 0; column < 2; column++) builder.box(
      'sandbag', Math.cos(angle) * length * radius, -2 + column * 8, Math.sin(angle) * thickness * radius, 34, 9,
      15, { ry: -angle + HALF_PI + range(builder, -0.15, 0.15) }
    );
  }
  for (const side of SIDES) {
    builder.beam('rust', side * length * 1.25, 0, -thickness * 0.9, side * length * 0.5, height, -thickness * 0.3, 3, { cast: false });
    builder.beam('rust', side * length * 1.25, 0, thickness * 0.9, side * length * 0.5, height, thickness * 0.3, 3, { cast: false });
    builder.box('hazard', side * length * 0.98, height * 0.52, 0, 2, height * 0.2, thickness * 1.2, { cast: false });
  }
  builder.lamp(length * 1.1, 58, thickness * 1.05, 8, { color: swatch.amber870, intensity: 1.8, distance: 2.6, haloScale: 6 });
  builder.beam('metalDark', length * 1.1, 0, thickness * 1.05, length * 1.1, 58, thickness * 1.05, 2.4);
}

/** The north gate: between two great ribs a double door of steel as high as the wall. */
export function gatehouse(builder: Builder, length: number, height: number, damage = 0, thirds: Third[] | null = null) {
  const { thick, foot } = RAMPART.outer, gate = 66, tower = 34;
  if (thirds) {
    cladGate(builder, thirds[1], gate, thick, height, foot);
    return SIDES.forEach((side, index) => rib(builder, side * (gate + tower), 2 * tower, thick, height, foot, 0, 46, thirds[index * 2]));
  }
  for (const side of SIDES) {
    const posX = side * (gate + tower), wing = [side * (gate + 2 * tower), side * length].sort((point, nextPoint) => point - nextPoint);
    stretches(builder, wing[0], wing[1], thick, height, foot, damage);
    rib(builder, posX, 2 * tower, thick, height, foot, damage, 46);
    const door = (side * gate) / 2;
    builder.box('metal', door, -12, -14, gate - 1.5, height - 10, 30, { tint: PLATE[2] });
    for (const posY of [0.12, 0.36, 0.6]) builder.box('metalDark', door, height * posY, -31, gate - 8, 14, 6, { tint: DEEP, cast: false });
    for (const along of [-0.3, 0.3]) builder.box('metalDark', door + along * gate, 0, -32, 7, height - 34, 5, { tint: DEEP, cast: false });
    builder.box('allyGlow', side * 5, 26, -35, 2, height * 0.5, 1, { cast: false });
  }
  run(builder, 'metal', outline(thick, height, foot, 2).brow, 0, 2 * gate + 4, { tint: PLATE[0] });
  builder.box('hazard', 0, height - 34, -thick - 27, 2 * gate, 7, 2, { cast: false });
  builder.box('coolGlow', 0, height - 40, -thick - 18, 2 * gate - 12, 2, 2, { glow: 1.1, cast: false });
  if (damage) builder.box('charred', 0, 10, -31, gate, height * 0.4, 1, { cast: false });
}

/** One tower of a gate that stands open, the gate toward +X, the edge of its door in it, slid aside. */
export function gateTower(builder: Builder, halfWidth: number, halfDepth: number, height: number, damage = 0) {
  const localHeight = height - 34;
  builder.box('panel', 0, -16, 0, 2 * halfWidth, localHeight + 14, 2 * halfDepth, { tint: swatch.gray688 });
  builder.box('panel', halfWidth - 30, -16, 0, 60, height + 16, 2 * halfDepth + 26, { tint: CAST });
  builder.box('metalDark', halfWidth - 30, height, 0, 72, 6, 2 * halfDepth + 36, { tint: DEEP });
  for (const side of SIDES) {
    if (!lit(builder, damage)) continue;
    builder.box('allyGlow', halfWidth - 30, 24, side * (halfDepth + 14), 3, height - 50, 1.4, { cast: false });
    builder.lamp(halfWidth - 30, height + 10, side * (halfDepth + 14), 7, { color: COLD, intensity: 1.5, distance: 1.8, haloScale: 6 });
  }
  builder.box('metal', halfWidth + 6, -8, 0, 14, localHeight, 20, { tint: PLATE[0] });
  builder.box('hazard', halfWidth + 13.4, 4, 0, 1, localHeight - 20, 16, { cast: false });
  builder.blink(halfWidth - 30, height + 12, 0, 4);
}

/** The command tower: a shaft with ribs, a wide deck of glass high up, masts and dishes, lamps all the way down. */
export function commandTower(builder: Builder, { W: halfWidth, H: height, damage = 0 }: ObstacleShape) {
  const deck = height * 0.74, radius = halfWidth * 0.56;
  builder.box('panel', 0, -10, 0, 2 * halfWidth, 58, 2 * halfWidth, { tint: swatch.steel661 });
  builder.box('metalDark', 0, 48, 0, 2 * halfWidth + 8, 5, 2 * halfWidth + 8, { tint: DEEP });
  builder.box('panel', 0, 40, 0, 2 * radius, deck - 30, 2 * radius, { tint: CAST });
  for (const [posX, posZ] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) builder.box('metal', posX * radius, 0, posZ * radius, 16, deck + 20, 16, { tint: PLATE[0] });
  for (const [posY, side, localHeight] of [[deck, 1.12, 16], [deck + 16, 1.42, 30], [deck + 46, 1.3, 12]]) builder.box(
    'panel', 0, posY, 0, 2 * halfWidth * side * 0.8, localHeight, 2 * halfWidth * side * 0.8,
    { tint: posY === deck + 16 ? DEEP : CAST }
  );
  if (damage < 0.5) builder.box('coolGlow', 0, deck + 24, 0, 2 * halfWidth * 1.145, 13, 2 * halfWidth * 1.145, { glow: 1.5, cast: false });
  for (let index = -3; index <= 3; index++) for (const side of SIDES) {
    builder.box('metalDark', (index / 3) * halfWidth * 1.1, deck + 20, side * halfWidth * 1.15, 4, 22, 3, { tint: DEEP, cast: false });
    builder.box('metalDark', side * halfWidth * 1.15, deck + 20, (index / 3) * halfWidth * 1.1, 3, 22, 4, { tint: DEEP, cast: false });
  }
  for (let posY = 80; posY < deck - 20; posY += 52) for (const side of SIDES) builder.box(
    lit(builder, damage) ? 'warmGlow' : 'rubber', 0, posY, side * (radius + 0.8), radius, 5, 1,
    { glow: 1.3, cast: false }
  );
  if (damage < 0.5) for (const side of SIDES) builder.box('allyGlow', side * (radius + 1), 50, 0, 1.4, deck - 60, 5, { cast: false });
  lattice(builder, 'metalLight', 12, 3, deck + 58, height + 40, 5, 1.6);
  builder.blink(0, height + 44, 0, 7);
  for (const side of SIDES) builder.add('paint', builder.U.dome, side * halfWidth * 0.62, deck + 74, side * halfWidth * 0.3, 46, 16, 46, { rz: side * HALF_PI * 0.7, tint: swatch.gray891 });
  for (const [posX, posZ] of [[1, 1], [-1, -1]]) {
    builder.lamp(posX * halfWidth * 1.1, deck + 12, posZ * halfWidth * 1.1, 9, { color: COLD, intensity: 1.8, distance: 2.4, haloScale: 6 });
    builder.coneTo(posX * halfWidth * 1.1, deck + 12, posZ * halfWidth * 1.1, posX * halfWidth * 5, 0, posZ * halfWidth * 5, 150);
  }
}

/** Something that still burns the night after. */
export function blaze(builder: Builder, { s: scale }: DecorShape) {
  for (let index = 0; index < 7; index++) builder.add(
    'charred', pick(builder, builder.rocks), range(builder, -26, 26) * scale, 3, range(builder, -26, 26) * scale,
    30 * scale, 16 * scale, 24 * scale, { ry: range(builder, 0, 6) }
  );
  for (let index = 0; index < 4; index++) builder.beam(
    'charred', range(builder, -20, 20) * scale, 0, range(builder, -20, 20) * scale,
    range(builder, -30, 30) * scale, range(builder, 14, 34) * scale, range(builder, -30, 30) * scale, 4
  );
  builder.smoke(0, 14, 0, 26 * scale, 0.6, 1);
  builder.light(0, 34, 0, swatch.orange752, 1.9, 2, true);
  builder.halo(0, 18, 0, 130 * scale, swatch.flame725, 0.4);
}
