// The walls of Reedwater (RAMPART): sloping armour in large plates from the ground up to a brow that stands out over the field, the embrasures in the shadow under it, a rib where two pieces
// meet; the housings of the large guns in them; the gatehouse that is shut, the towers of a gate that stands open, the command tower, and what is left of a wall after the first
// night, and the bed of a gun that has lost its own. `damage` 0..1: plates torn off, lamps dead.
// Local frame of a wall: X along it, +Z the town, -Z the land outside; y 0 is the ground outside.
import { RAMPART } from '../../config/index.js';
import { HALF_PI, chance, lattice, pick, range } from './parts.js';
import { ACCENT, BACK, CAST, COLD, DEEP, PLATE, WORN, bars, outline, run } from './wallprofile.js';
import { clad, cladGate } from './wallscars.js';

const SIDES = [-1, 1], TAU = Math.PI * 2;

/** A prism of `n` sides standing on y0, r0 wide at its foot and r1 at its top. */
function drum(b, surf, y0, r0, r1, h, n, o) {
  b.add(surf, b.template(`drum${n}:${(r1 / r0).toFixed(2)}`, (THREE) => new THREE.CylinderGeometry(r1 / r0, 1, 1, n, 1).rotateY(Math.PI / n).toNonIndexed(), 'planar'), 0, y0 + h / 2, 0, r0, h, r0, o);
}

/** Does a lamp still burn on something so battered? */
const lit = (b, damage) => !damage || chance(b, 0.35);

/** A run of wall from x0 to x1 in stretches about 88 long, each with one plate of armour, one of the brow and an embrasure. One walks on top of it, so however battered it is, it stands. */
function stretches(b, x0, x1, T, H, foot, damage) {
  const n = Math.max(1, Math.round((x1 - x0) / 88)), w = (x1 - x0) / n, { body, brow, glacis, sill } = outline(T, H, foot);
  for (let i = 0; i < n; i++) {
    const x = x0 + (i + 0.5) * w;
    run(b, 'metalDark', body, x, w + 0.5, { tint: DEEP });
    const hang = chance(b, damage * 0.4) ? range(b, -0.06, 0.06) : 0;
    if (!chance(b, damage * 0.5)) run(b, damage ? 'metalLight' : 'armour', glacis, x, w - 4, { rz: hang, tint: pick(b, damage ? WORN : PLATE) });
    else {
      bars(b, x, H * 0.5, w, 4);
      b.box('metal', x + range(b, -20, 20), -6, -T - foot - 20, w * 0.8, 74, 7, { rx: 1.05, rz: range(b, -0.3, 0.3), tint: WORN[2] }); // it lies at the foot
    }
    if (!chance(b, damage * 0.5)) run(b, damage ? 'metalLight' : 'armour', brow, x, w - 2, { rz: hang * 0.5, tint: pick(b, damage ? WORN : PLATE) });
    if (lit(b, damage)) {
      b.box('coolGlow', x, sill + 4, -T - 10, w - 10, 1.8, 3, { glow: 1.2, cast: false });
      b.box('warmGlow', x, sill - 3, -T - 9.4, w * 0.34, 4.5, 2, { glow: 1.4, cast: false });
    }
    if (damage && chance(b, 0.5)) b.box('charred', x + range(b, -14, 14), range(b, 14, 60), -T - foot * 0.72, range(b, 26, 50), range(b, 26, 50), 4, { rx: 0.3, rz: range(b, -0.4, 0.4), cast: false });
  }
}

/**
 * The rib over a joint at x, w wide: it reaches out past the plates and over the brow, a line of light down its middle and a bank of floodlights under its head. third: what it belongs to on a wall
 * that shows its wounds (wallscars.js).
 */
function rib(b, x, w, T, H, foot, damage, up = 7, third = null) {
  const { body, brow, glacis, sill } = outline(T, H, foot, 15, up);
  const lamps = () => ribLamps(b, x, w, T, H, foot, up, sill);
  if (third) return clad(b, third, x, w, T, H, foot, { grow: 15, up, tint: CAST, lamps });
  run(b, 'metalDark', body, x, w - 3, { tint: DEEP });
  run(b, damage ? 'panel' : 'armour', glacis, x, w, { tint: CAST });
  run(b, damage ? 'metalLight' : 'armour', brow, x, w + 4, { tint: damage ? WORN[0] : PLATE[1] });
  return lit(b, damage) ? lamps() : b.box('paint', x, H + up - 11.6, -T - 20, w * 0.5, 1.4, 34, { rx: 0.22, tint: ACCENT, cast: false });
}

function ribLamps(b, x, w, T, H, foot, up, sill) {
  b.box('paint', x, H + up - 11.6, -T - 20, w * 0.5, 1.4, 34, { rx: 0.22, tint: ACCENT, cast: false });
  b.beam('allyGlow', x, 30, -T - foot * 0.84 - 16, x, sill - 8, -T - 30, 3, { cast: false });
  for (const s of [-1, 0, 1]) b.lamp(x + s * w * 0.3, sill + 3, -T - 25, 6, { color: COLD, intensity: 1.7, distance: 2.2, haloScale: 6, light: s === 0 });
  b.coneTo(x, sill, -T - 26, x + range(b, -90, 90), -90, -T - 430, 120);
  b.blink(x, H + up + 2, -T - 8, 4);
}

/** What a small gun stands on, at u along a wall whose crest is H high: a round floor out over the slope with a rim of light under it, on a bracket that goes down into the face of the wall. */
function bastion(b, u, H, damage) {
  const { ahead, bastion: { r, over, thick, deep, half } } = RAMPART.turrets, under = H + over - thick, out = ahead + r * 0.72;
  run(b, 'metalDark', [[-10, under + 2], [-out, under + 2], [-out, under - 9], [-34, under - deep], [-10, under - deep]], u, half * 2, { tint: DEEP });
  for (const s of SIDES) run(b, damage ? 'metalLight' : 'armour', [[-20, under + 1], [-out - 3, under + 1], [-out - 3, under - 12], [-40, under - deep * 0.9], [-20, under - deep * 0.9]], u + s * half, 6, { tint: damage ? WORN[1] : CAST });
  b.sub(u, 0, -ahead, 0, () => {
    drum(b, damage ? 'panel' : 'armour', under - 8, r * 0.7, r * 0.98, 8, 12, { tint: damage ? WORN[2] : CAST });
    drum(b, damage ? 'metalLight' : 'armour', under, r, r, thick, 12, { tint: damage ? WORN[0] : PLATE[0] });
    if (lit(b, damage)) for (const a of [-0.9, 0, 0.9]) b.box('coolGlow', Math.sin(a) * (r + 0.4), under + thick * 0.4, -Math.cos(a) * (r + 0.4), 15, 1.8, 1.4, { ry: -a, glow: 1.2, cast: false });
  });
}

/** A piece of the outer wall, L half its length. thirds: its slots, if it shows its wounds (wallscars.js); posts: where its bastions are. */
export function rampartPiece(b, L, H, damage = 0, thirds = null, posts = []) {
  const { thick: T, foot } = RAMPART.outer;
  for (const u of posts) bastion(b, u, H, damage);
  if (thirds) {
    thirds.forEach((third, i) => clad(b, third, ((i * 2 + 1) / thirds.length - 1) * L, (2 * L) / thirds.length, T, H, foot));
    return rib(b, L, 40, T, H, foot, 0, 7, thirds.at(-1));
  }
  stretches(b, -L, L, T, H, foot, damage);
  rib(b, L, 40, T, H, foot, damage);
  if (!damage) b.add('paint', b.U.plane, -L * 0.34, H * 0.5, -T - foot * 0.55 - 9, 58, 17, 1, { ry: Math.PI, rx: 0.31, tint: 0x8d989e, cast: false });
}

/** A piece of the inner wall. */
export function bulwark(b, L, H, damage = 0, thirds = null, posts = []) {
  const { thick: T, foot } = RAMPART.inner;
  for (const u of posts) bastion(b, u, H, damage);
  stretches(b, -L, L, T, H, foot, damage * 0.7);
  rib(b, L, 34, T, H, foot, damage * 0.7);
}

/** The housing of a large gun: a drum of armour from the ground before the wall up to its platform, H over the terrace behind (y 0). */
export function barbette(b, R, H, damage = 0) {
  const { drop } = RAMPART.barbette, tint = damage ? WORN[1] : PLATE[0];
  drum(b, damage ? 'panel' : 'armour', -drop, R * 1.42, R * 1.06, drop + H - 26, 10, { tint: damage ? WORN[2] : CAST });
  drum(b, 'metalDark', H - 28, R * 0.98, R * 0.98, 12, 10, { tint: DEEP });
  drum(b, damage ? 'metalLight' : 'armour', H - 18, R * 1.12, R * 1.18, 12, 10, { tint });
  drum(b, damage ? 'metalLight' : 'armour', H - 6, R * 1.18, R * 1.06, 6, 10, { tint });
  for (let i = 0; i < 10; i++) {
    const a = ((i + 0.5) / 10) * TAU, c = Math.cos(a), s = Math.sin(a);
    if (lit(b, damage)) b.box('coolGlow', c * R * 0.95, H - 23, s * R * 0.95, 3, 2, R * 0.5, { ry: -a, glow: 1.2, cast: false });
  }
  for (const s of SIDES) b.box('hazard', s * R * 0.7, H + 0.2, R * 0.62, R * 0.4, 0.8, 5, { cast: false });
}

/** What a large gun stands on whose wall is gone: girders laid crosswise on slabs of it, chained down, sandbags about its foot. */
export function cradle(b, L, T, H) {
  for (const [x, z] of [[-0.6, -0.55], [0.55, -0.6], [-0.55, 0.6], [0.62, 0.5]]) b.box('panel', x * L, -8, z * T, L * range(b, 0.62, 0.8), H * 0.5 + 8, T * range(b, 0.6, 0.78), { ry: range(b, -0.2, 0.2), rz: range(b, -0.05, 0.05), tint: pick(b, WORN) });
  for (let i = 0; i < 4; i++) {
    const u = (i / 3 - 0.5) * 1.7;
    b.box(i % 2 ? 'rust' : 'metalDark', 0, H * 0.48, u * T, 2.2 * L, H * 0.26, 13, { ry: range(b, -0.05, 0.05) });
    b.box(i % 2 ? 'metalDark' : 'rust', u * L, H * 0.74, 0, 13, H * 0.26, 2.2 * T, { ry: range(b, -0.05, 0.05) });
  }
  b.box('metalLight', -6, H - 1.5, 4, 1.5 * L, 3, 1.55 * T, { ry: 0.08, tint: WORN[1] });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU + range(b, -0.08, 0.08), r = 1.08;
    if (Math.sin(a) > 0.8) continue; // the way up from behind
    for (let k = 0; k < 2; k++) b.box('sandbag', Math.cos(a) * L * r, -2 + k * 8, Math.sin(a) * T * r, 34, 9, 15, { ry: -a + HALF_PI + range(b, -0.15, 0.15) });
  }
  for (const s of SIDES) {
    b.beam('rust', s * L * 1.25, 0, -T * 0.9, s * L * 0.5, H, -T * 0.3, 3, { cast: false });
    b.beam('rust', s * L * 1.25, 0, T * 0.9, s * L * 0.5, H, T * 0.3, 3, { cast: false });
    b.box('hazard', s * L * 0.98, H * 0.52, 0, 2, H * 0.2, T * 1.2, { cast: false });
  }
  b.lamp(L * 1.1, 58, T * 1.05, 8, { color: 0xffc98a, intensity: 1.8, distance: 2.6, haloScale: 6 });
  b.beam('metalDark', L * 1.1, 0, T * 1.05, L * 1.1, 58, T * 1.05, 2.4);
}

/** The north gate: between two great ribs a double door of steel as high as the wall. */
export function gatehouse(b, L, H, damage = 0, thirds = null) {
  const { thick: T, foot } = RAMPART.outer, gate = 66, tower = 34;
  if (thirds) {
    cladGate(b, thirds[1], gate, T, H, foot);
    return SIDES.forEach((s, i) => rib(b, s * (gate + tower), 2 * tower, T, H, foot, 0, 46, thirds[i * 2]));
  }
  for (const s of SIDES) {
    const x = s * (gate + tower), wing = [s * (gate + 2 * tower), s * L].sort((p, q) => p - q);
    stretches(b, ...wing, T, H, foot, damage);
    rib(b, x, 2 * tower, T, H, foot, damage, 46);
    const door = (s * gate) / 2;
    b.box('metal', door, -12, -14, gate - 1.5, H - 10, 30, { tint: PLATE[2] });
    for (const y of [0.12, 0.36, 0.6]) b.box('metalDark', door, H * y, -31, gate - 8, 14, 6, { tint: DEEP, cast: false });
    for (const u of [-0.3, 0.3]) b.box('metalDark', door + u * gate, 0, -32, 7, H - 34, 5, { tint: DEEP, cast: false });
    b.box('allyGlow', s * 5, 26, -35, 2, H * 0.5, 1, { cast: false });
  }
  run(b, 'metal', outline(T, H, foot, 2).brow, 0, 2 * gate + 4, { tint: PLATE[0] });
  b.box('hazard', 0, H - 34, -T - 27, 2 * gate, 7, 2, { cast: false });
  b.box('coolGlow', 0, H - 40, -T - 18, 2 * gate - 12, 2, 2, { glow: 1.1, cast: false });
  if (damage) b.box('charred', 0, 10, -31, gate, H * 0.4, 1, { cast: false });
}

/** One tower of a gate that stands open, the gate toward +X, the edge of its door in it, slid aside. */
export function gateTower(b, W, D, H, damage = 0) {
  const h = H - 34;
  b.box('panel', 0, -16, 0, 2 * W, h + 14, 2 * D, { tint: 0x9a9b96 });
  b.box('panel', W - 30, -16, 0, 60, H + 16, 2 * D + 26, { tint: CAST });
  b.box('metalDark', W - 30, H, 0, 72, 6, 2 * D + 36, { tint: DEEP });
  for (const s of SIDES) {
    if (!lit(b, damage)) continue;
    b.box('allyGlow', W - 30, 24, s * (D + 14), 3, H - 50, 1.4, { cast: false });
    b.lamp(W - 30, H + 10, s * (D + 14), 7, { color: COLD, intensity: 1.5, distance: 1.8, haloScale: 6 });
  }
  b.box('metal', W + 6, -8, 0, 14, h, 20, { tint: PLATE[0] });
  b.box('hazard', W + 13.4, 4, 0, 1, h - 20, 16, { cast: false });
  b.blink(W - 30, H + 12, 0, 4);
}

/** The command tower: a shaft with ribs, a wide deck of glass high up, masts and dishes, lamps all the way down. */
export function commandTower(b, { W, H, damage = 0 }) {
  const deck = H * 0.74, r = W * 0.56;
  b.box('panel', 0, -10, 0, 2 * W, 58, 2 * W, { tint: 0x8d9496 });
  b.box('metalDark', 0, 48, 0, 2 * W + 8, 5, 2 * W + 8, { tint: DEEP });
  b.box('panel', 0, 40, 0, 2 * r, deck - 30, 2 * r, { tint: CAST });
  for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) b.box('metal', x * r, 0, z * r, 16, deck + 20, 16, { tint: PLATE[0] });
  for (const [y, s, h] of [[deck, 1.12, 16], [deck + 16, 1.42, 30], [deck + 46, 1.3, 12]]) b.box('panel', 0, y, 0, 2 * W * s * 0.8, h, 2 * W * s * 0.8, { tint: y === deck + 16 ? DEEP : CAST });
  if (damage < 0.5) b.box('coolGlow', 0, deck + 24, 0, 2 * W * 1.145, 13, 2 * W * 1.145, { glow: 1.5, cast: false });
  for (let i = -3; i <= 3; i++) for (const s of SIDES) {
    b.box('metalDark', (i / 3) * W * 1.1, deck + 20, s * W * 1.15, 4, 22, 3, { tint: DEEP, cast: false });
    b.box('metalDark', s * W * 1.15, deck + 20, (i / 3) * W * 1.1, 3, 22, 4, { tint: DEEP, cast: false });
  }
  for (let y = 80; y < deck - 20; y += 52) for (const s of SIDES) b.box(lit(b, damage) ? 'warmGlow' : 'rubber', 0, y, s * (r + 0.8), r, 5, 1, { glow: 1.3, cast: false });
  if (damage < 0.5) for (const s of SIDES) b.box('allyGlow', s * (r + 1), 50, 0, 1.4, deck - 60, 5, { cast: false });
  lattice(b, 'metalLight', 12, 3, deck + 58, H + 40, 5, 1.6);
  b.blink(0, H + 44, 0, 7);
  for (const s of SIDES) b.add('paint', b.U.dome, s * W * 0.62, deck + 74, s * W * 0.3, 46, 16, 46, { rz: s * HALF_PI * 0.7, tint: 0xd8dcdc });
  for (const [x, z] of [[1, 1], [-1, -1]]) {
    b.lamp(x * W * 1.1, deck + 12, z * W * 1.1, 9, { color: COLD, intensity: 1.8, distance: 2.4, haloScale: 6 });
    b.coneTo(x * W * 1.1, deck + 12, z * W * 1.1, x * W * 5, 0, z * W * 5, 150);
  }
}

/** Something that still burns the night after. */
export function blaze(b, { s }) {
  for (let i = 0; i < 7; i++) b.add('charred', pick(b, b.rocks), range(b, -26, 26) * s, 3, range(b, -26, 26) * s, 30 * s, 16 * s, 24 * s, { ry: range(b, 0, 6) });
  for (let i = 0; i < 4; i++) b.beam('charred', range(b, -20, 20) * s, 0, range(b, -20, 20) * s, range(b, -30, 30) * s, range(b, 14, 34) * s, range(b, -30, 30) * s, 4);
  b.smoke(0, 14, 0, 26 * s, 0.6, 1);
  b.light(0, 34, 0, 0xff8a3a, 1.9, 2, true);
  b.halo(0, 18, 0, 130 * s, 0xff7a30, 0.4);
}
