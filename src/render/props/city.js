// City blocks: apartments (panel, brick, balcony), highrises (glass, concrete, tiered), buildings (office, block,
// hall, clinic) and ruins. Facades use the shader's window patterns, so tall buildings stay a handful of boxes.
import { stationWing } from './newfield.js';
import { quartersBuilding } from './quarters.js';
import { commandTower } from './rampart.js';
import { PROPS } from '../../config/index.js';
import { clamp } from '../../core/math.js';
import { HALF_PI, walls, pick, range, chance, flatRoof, antenna, door, gableRoof, neonBoard, ladder } from './parts.js';

const FLOOR = 28;

/** Entrance canopy with a lamp on a wall facing (nx, nz). */
function entrance(b, x, z, nx, nz) {
  const ax = Math.abs(nz), az = Math.abs(nx);
  b.add('shopfront', b.U.plane, x + nx * 0.7, 11, z + nz * 0.7, 14, 20, 1, { ry: Math.atan2(nx, nz), cast: false });
  b.box('concreteDark', x + nx * 6, 21, z + nz * 6, ax * 22 + az * 12, 2.2, az * 22 + ax * 12);
  b.lamp(x + nx * 9, 19.5, z + nz * 9, 2.4, { intensity: 0.7, distance: 0.8 });
  b.box('concrete', x + nx * 5, 0, z + nz * 5, ax * 18 + az * 10, 1.5, az * 18 + ax * 10, { cast: false });
}

const APT = { panel: ['panelWin', [0xffffff, 0xe0dcd0, 0xc8ccd0, 0xd8cbb8]], brick: ['brickWin', [0xffffff, 0xc89a84, 0xa87a64]],
  balcony: ['panelWin', [0xf0ece0, 0xd8dcd8, 0xe8d8c0]] };

/** Apartment block: windowed facade, entrances on the long sides, balconies or a fire escape, roof clutter. */
export function apartment(b, k) {
  const [surf, tints] = APT[k.style] ?? APT.panel;
  const W = k.W - 3, D = k.D - 3, Hb = Math.max(FLOOR * 2, k.H - 6), tint = pick(b, tints);
  b.box('concreteDark', 0, -6, 0, W * 2 + 2, 10, D * 2 + 2);
  b.box(surf, 0, 2, 0, W * 2, Hb - 2, D * 2, { tint });
  if (k.style === 'brick') for (let y = FLOOR + 2; y < Hb - 10; y += FLOOR * 2) b.box('stone', 0, y - 1, 0, W * 2 + 1.2, 2, D * 2 + 1.2, { cast: false });
  const long = W >= D, L = long ? W : D;
  for (const s of [-1, 1]) {
    const n = Math.max(1, Math.round(L / 60));
    for (let i = 0; i < n; i++) {
      const t = ((i + 0.5) / n * 2 - 1) * L * 0.8;
      entrance(b, long ? t : s * (W + 0.1), long ? s * (D + 0.1) : t, long ? 0 : s, long ? s : 0);
    }
  }
  if (k.style === 'balcony') {
    const cols = Math.max(2, Math.floor((L * 2 - 20) / 26)), floors = Math.floor((Hb - 10) / FLOOR);
    const rail = pick(b, [0xb8604a, 0x5a8a9a, 0xd8b060, 0x8a9a6a]);
    for (const s of [-1, 1]) for (let f = 1; f < floors; f++) for (let c = 0; c < cols; c++) {
      if ((c + f) % 3 === 2) continue;
      const t = ((c + 0.5) / cols * 2 - 1) * (L - 12), y = 2 + f * FLOOR;
      const x = long ? t : s * (W + 4), z = long ? s * (D + 4) : t;
      b.box('concrete', x, y, z, long ? 18 : 8, 1.6, long ? 8 : 18, { tint: 0xb8b4ac, cast: false });
      b.box('paint', x + (long ? 0 : s * 3.8), y + 1.6, z + (long ? s * 3.8 : 0), long ? 18 : 0.8, 7, long ? 0.8 : 18,
        { tint: chance(b, 0.7) ? rail : 0xd8d8d8, cast: false });
    }
  } else if (k.style === 'brick') {
    // fire escape on the short end
    const ex = long ? W + 3 : 0, ez = long ? 0 : D + 3, along = long ? [0, 1] : [1, 0];
    for (let y = FLOOR + 2; y < Hb - 8; y += FLOOR) {
      b.box('metalDark', ex, y, ez, long ? 6 : 26, 1, long ? 26 : 6, { cast: false });
      b.beam('metalDark', ex - along[0] * 11, y + 1, ez - along[1] * 11, ex + along[0] * 11, y + FLOOR, ez + along[1] * 11, 1.2);
    }
    ladder(b, ex + (long ? 2 : 0), ez, 0, FLOOR, { w: 4 });
  }
  flatRoof(b, W, D, Hb, { tint, tank: k.style === 'brick', antenna: chance(b, 0.5) ? range(b, 20, 40) : 0, units: 4 });
  b.box('concrete', -W * 0.4, Hb, D * 0.1, 24, 14, 20, { tint });
  if (k.H >= PROPS.roofBeaconAbove) b.blink(W * 0.8, Hb + 5, D * 0.8, 2.4);
  if (chance(b, PROPS.neon.chance * 0.6)) neonBoard(b, W + 1.2, Hb - 36, D * 0.5, 14, 30, pick(b, PROPS.neon.colors));
}

/** Tower: glass curtain wall, concrete with fins, or a tiered stone tower with a spire. */
export function highrise(b, k) {
  const W = k.W - 2, D = k.D - 2, H = k.H;
  b.box('stone', 0, -6, 0, W * 2 + 8, 26, D * 2 + 8, { tint: 0x9a968c });
  for (const [cx, cz, half, ry, nx, nz] of walls(W + 4, D + 4)) {
    b.add('shopfront', b.U.plane, cx + nx * 0.4, 11, cz + nz * 0.4, half * 1.6, 18, 1, { ry, cast: false });
  }
  let top = H;
  if (k.style === 'tiered') {
    const tiers = [[1, 0.5], [0.78, 0.3], [0.55, 0.2]];
    let y = 20;
    for (const [f, h] of tiers) {
      const tw = W * f, td = D * f, th = (H - 40) * h;
      b.box('stoneWin', 0, y, 0, tw * 2, th, td * 2, { tint: 0xd8cfc0 });
      b.box('stone', 0, y + th, 0, tw * 2 + 3, 3, td * 2 + 3, { tint: 0xc8bfb0 });
      y += th + 3;
    }
    b.add('roofMetal', b.U.pyramid, 0, y + 15, 0, W * 0.9, 30, D * 0.9, { tint: 0x6a8a7a });
    top = y + 30;
    b.beam('metalDark', 0, top, 0, 0, top + 40, 0, 1.6);
    b.blink(0, top + 41, 0, 3);
  } else {
    const glass = k.style !== 'concrete';
    b.box(glass ? 'curtain' : 'officeWin', 0, 20, 0, W * 2, H - 26, D * 2,
      { tint: glass ? pick(b, [0x9ab8d8, 0x8ac0b8, 0xb8c8d8, 0xc8b89a]) : pick(b, [0xffffff, 0xd8d4cc]) });
    if (!glass) for (const [cx, cz, half, , nx, nz] of walls(W, D)) {
      for (let t = -half + 7; t <= half - 6; t += PROPS.pattern.windows.winOffice[0] * 2) {
        b.box('concrete', cx + Math.abs(nz) * t + nx * 1.5, 20, cz + Math.abs(nx) * t + nz * 1.5, Math.abs(nz) * 2.5 + Math.abs(nx) * 3, H - 26,
          Math.abs(nx) * 2.5 + Math.abs(nz) * 3, { cast: false, tint: 0xc8c4bc });
      }
    } else for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box('metal', sx * W, 20, sz * D, 3, H - 26, 3, { cast: false });
    const crownY = H - 6;
    b.box(glass ? 'metal' : 'concrete', 0, crownY, 0, W * 2 + 1, 6, D * 2 + 1, { tint: 0xb8bcc0 });
    b.box('corrugated', -W * 0.2, crownY + 6, 0, W * 0.9, 22, D * 0.8, { tint: 0x8a9098 });
    flatRoof(b, W, D, crownY + 6, { parapet: 0, units: 4 });
    if (chance(b, 0.5)) {
      b.cyl('concrete', W * 0.45, crownY + 6, D * 0.4, 14, 0.8, { tint: 0x5a5a5c, cast: false });
      b.box('paint', W * 0.45, crownY + 6.9, D * 0.4, 14, 0.2, 2, { tint: 0xe8e0c0, cast: false });
    }
    antenna(b, -W * 0.5, crownY + 28, -D * 0.4, range(b, 40, 90));
    top = crownY + 28;
  }
  for (const s of [-1, 1]) b.blink(s * W * 0.92, top - 1, s * D * 0.92, 2.2);
  if (k.style === 'glass') b.light(0, top + 10, 0, 0xcfe4ff, 0.4, 0.7);
}

const BLDG_TINTS = [0xffffff, 0xe8e0d4, 0xd8dde2, 0xc9c2b6, 0xb7bcc2];

/** Mid-rise building: office, plain block, town hall with a portico, clinic with a teal cross. */
export function building(b, k) {
  const W = k.W - 2, D = k.D - 2, H = k.H;
  if (k.style === 'hall') return hall(b, k);
  if (k.style === 'wing') return stationWing(b, k);
  if (quartersBuilding(k.style)) return quartersBuilding(k.style)(b, k);
  const surf = k.style === 'office' ? 'officeWin' : 'plasterWin';
  if (k.style === 'command') return commandTower(b, k);
  const tint = k.style === 'clinic' ? 0xf2efe8 : pick(b, BLDG_TINTS);
  b.box('concreteDark', 0, -8, 0, W * 2 + 2, 12, D * 2 + 2);
  b.box(surf, 0, 4, 0, W * 2, H - 4, D * 2, { tint });
  flatRoof(b, W, D, H, { tint, units: 3, tank: k.style === 'block' && chance(b, 0.5), antenna: chance(b, 0.4) ? 30 : 0 });
  entrance(b, W + 0.1, 0, 1, 0);
  if (k.style === 'clinic') {
    for (const s of [-1, 1]) b.box('medical', 0, H - 6, s * (D + 0.5), W * 2, 1.6, 0.8, { cast: false });
    b.box('metalDark', W - 4, H + 3, 0, 3, 26, 26);
    b.box('medical', W - 2.2, H + 5, 0, 1.5, 22, 7, { cast: false });
    b.box('medical', W - 2.2, H + 12.5, 0, 1.5, 7, 22, { cast: false });
    b.halo(W + 6, H + 16, 0, 56, PROPS.clinicSign);
    b.light(W + 8, H + 14, 0, PROPS.clinicSign, 0.8, 1);
    b.box('paint', W + 18, 24, D * 0.55, 30, 2.4, 24, { tint: 0xe8ecee });
    for (const s of [-1, 1]) b.cyl('metalLight', W + 30, 0, D * 0.55 + s * 10, 0.9, 24);
  } else if (k.style === 'office') {
    b.box('coolGlow', W + 1, H - 14, 0, 1.2, 7, D * 1.2, { tint: pick(b, [0x9ad8ff, 0xffffff, 0xffd28a]), glow: 1.4, cast: false });
    b.halo(W + 6, H - 10, 0, D * 1.4, 0xcfe4ff, 0.35);
  } else if (chance(b, PROPS.neon.chance)) neonBoard(b, W + 1.2, Math.min(H - 30, 40), D * 0.55, 12, 26, pick(b, PROPS.neon.colors));
  if (H >= PROPS.roofBeaconAbove) b.blink(W * 0.8, H + 4, D * 0.8, 2.6);
}

/** Civic hall: stone body, colonnade and pediment at the front, steps, flag pole. */
function hall(b, k) {
  const W = k.W - 2, D = k.D - 2, H = k.H, wallH = H * 0.62;
  b.box('stone', 0, -6, 0, W * 2 + 4, 10, D * 2 + 4, { tint: 0xc8c0b0 });
  b.box('stoneWin', -6, 4, 0, W * 2 - 12, wallH - 4, D * 2, { tint: 0xe0d8c8 });
  gableRoof(b, 'tile', W - 6, D, wallH, H - wallH, { tint: 0x8a8a84, overhang: 5, fasciaTint: 0xd8d0c0 });
  const cols = Math.max(4, Math.round(D / 12));
  for (let i = 0; i < cols; i++) {
    const z = ((i + 0.5) / cols * 2 - 1) * (D - 4);
    b.cyl('ceramic', W - 4, 4, z, 3.2, wallH - 8, { tint: 0xd8d0c0 });
    b.box('stone', W - 4, wallH - 4, z, 8, 4, 8, { tint: 0xd8d0c0, cast: false });
  }
  b.box('stone', W - 4, wallH, 0, 12, 5, D * 2 + 2, { tint: 0xd8d0c0 });
  for (let i = 0; i < 3; i++) b.box('stone', W + 2 + i * 3, -4 + 0, 0, 4, 8 - i * 3, D * 1.4 - i * 4, { tint: 0xbab2a2, cast: false });
  door(b, W - 12, 0, HALF_PI, 1, 0, { w: 16, h: 30, y: 4, tint: 0x4a3020, lamp: false });
  for (const s of [-1, 1]) b.lamp(W + 1, 28, s * (D - 10), 2.6, { intensity: 0.8 });
  b.cyl('metalLight', W + 12, 0, D * 0.8, 0.8, H * 0.9);
  b.box('canvas', W + 12, H * 0.9 - 14, D * 0.8 + 9, 0.5, 12, 18, { tint: 0x5a7a9a, sway: 3, cast: false });
}

const RUIN = { brick: ['brickWin', 0xffffff], concrete: ['panelWin', 0xd8d4cc], stone: ['stoneWin', 0xd8d0c0] };

/** Burnt-out shell: broken walls at uneven heights (with empty windows), a fallen floor slab, rebar and rubble. */
export function ruin(b, k) {
  const [surf, tint] = RUIN[k.style] ?? RUIN.brick;
  const { W, D, H } = k, t = 5;
  k.damage = 0.62;
  for (const [cx, cz, half, , nx] of walls(W - 2, D - 2)) {
    const alongZ = nx !== 0, segs = Math.max(2, Math.round(half / 18));
    for (let i = 0; i < segs; i++) {
      if (chance(b, 0.22)) continue;
      const len = (half * 2) / segs, off = -half + len * (i + 0.5), h = clamp(H * range(b, 0.35, 1.1), 14, H * 1.1);
      b.box(surf, alongZ ? cx : cx + off, -4, alongZ ? cz + off : cz, alongZ ? t : len + 0.4, h + 4, alongZ ? len + 0.4 : t, { tint });
      if (chance(b, 0.45)) {
        b.beam('rust', alongZ ? cx : cx + off, h, alongZ ? cz + off : cz, (alongZ ? cx : cx + off) + range(b, -6, 6), h + range(b, 6, 14),
          (alongZ ? cz + off : cz) + range(b, -6, 6), 0.8, { cast: false });
      }
    }
  }
  b.box('concreteDark', 0, H * 0.32, D * 0.25, W * 1.2, 3, D * 0.9, { rx: 0.28, rz: 0.12 });
  for (let i = 0; i < Math.round(W * D / 500) + 3; i++) {
    const s = range(b, 8, 22);
    b.add('rubble', pick(b, b.chips), range(b, -0.8, 0.8) * W, s * 0.2, range(b, -0.8, 0.8) * D, s * 1.6, s * 0.8,
      s * 1.4, { ry: range(b, 0, 6.3), tint: 0x8a7a6a });
  }
  if (chance(b, 0.35)) b.smoke(range(b, -0.4, 0.4) * W, 10, range(b, -0.4, 0.4) * D, 14, 0.35);
}

/** All city kinds by obstacle kind. */
export const CITY = { apartment, highrise, building, ruin };
