// Walls and cover: walls (concrete, stone, brick, jersey barriers), fences (wood, chain-link, picket, barbed wire),
// sandbag lines, bunkers, watchtowers with a searchlight, supply crates, billboards (ad, warning, colony notice).
import { RAMPART } from '../../config/index.js';
import { locker, shelter } from './doors.js';
import { barbette, bulwark, cradle, gateTower, gatehouse, rampartPiece } from './rampart.js';
import { openGate } from './opengate.js';
import { gunstand } from './gunstand.js';
import { scrapstand } from './scrapstand.js';
import { junk } from './newfield.js';
import { shells } from './quarters.js';
import { powerbox } from './positions.js';
import { WORKS_WALL } from './works.js';
import { HALF_PI, pick, range, chance } from './parts.js';

/** Run fn in a frame whose local X runs along the obstacle's long axis; fn(L, T) gets the half length and half thickness. */
function alongLong(b, k, fn) {
  const long = k.W >= k.D;
  b.sub(0, 0, 0, long ? 0 : HALF_PI, () => fn(long ? k.W : k.D, long ? k.D : k.W));
}

/** Thrown up in a hurry: concrete blocks set close, a course of sandbags along their top, planks and stakes leaning out. */
function barricade(b, L, T, H) {
  const top = H * 0.66;
  for (const x of [-L / 2, L / 2]) b.add('concrete', b.U.taper, x, top / 2, 0, L - 1, top, T * 2, { tint: pick(b, [0xb8b4ac, 0xa8a49c]) });
  for (let x = -L + 6; x < L; x += 12) b.box('sandbag', x, top, range(b, -1, 1), 12.5, H - top, T * 1.3, { ry: range(b, -0.08, 0.08) });
  if (chance(b, 0.5)) b.box('hazard', pick(b, [-L / 2, L / 2]), top * 0.45, T * 0.86, L * 0.7, 3, 0.6, { cast: false });
  for (const side of [-1, 1]) b.beam('metalDark', side * L * 0.7, 1, 0, side * L * 0.7 + range(b, -4, 4), H + 5, side * (T + 5), 1.3);
}

/** Where that wall broke, and what was at hand to close it: stumps of it, scaffolding, and plates and doors of all sizes tied to that. */
function patch(b, L, T, H) {
  b.add('concrete', b.U.taper, range(b, -0.5, 0.5) * L, H * 0.16, 0, L * range(b, 0.5, 0.9), H * 0.34, T * 2.6, { ry: range(b, -0.3, 0.3), tint: 0x9c988e });
  for (const x of [-L + 2, 0, L - 2]) {
    b.beam('metalLight', x, -2, -T * 0.7, x + range(b, -3, 3), H + range(b, 2, 14), -T * 0.7, 1.4);
    b.beam('metalDark', x, H * 0.7, -T * 0.7, x + range(b, -4, 4), 0, -T * 0.7 - 24, 1.2);
  }
  b.beam('metalLight', -L, H * 0.55, -T * 0.7, L, H * 0.55 + range(b, -4, 4), -T * 0.7, 1.2);
  for (let x = -L + 8; x < L; x += range(b, 13, 19)) {
    if (chance(b, 0.16)) continue; // nothing was left for this one
    const wood = chance(b, 0.4), h = H * range(b, 0.5, 1);
    b.box(wood ? 'wood' : 'metalLight', x, range(b, -1, 6), range(b, -0.3, 0.3) * T, range(b, 12, 20), h, 1.6,
      { rz: range(b, -0.12, 0.12), ry: range(b, -0.06, 0.06), tint: pick(b, wood ? [0x9a7a58, 0x7a5c40] : [0x8a4a38, 0x5a7080, 0xa8a49c, 0xb08a3a]) });
  }
}

/** Wall: cast concrete with pilasters, stone with a capping, brick with piers, or a run of jersey barriers. */
export function wall(b, k) {
  alongLong(b, k, (L, T) => {
    const H = k.H, st = k.style ?? 'concrete';
    if (st === 'barrier') {
      for (let x = -L + 9; x < L; x += 19) {
        b.add('concrete', b.U.taper, x, H * 0.45, 0, 18, H * 0.9, T * 2.2, { ry: 0, tint: pick(b, [0xd8d4cc, 0xc8c4bc]), rx: 0 });
        b.box('hazard', x, H * 0.55, T + 0.6, 16, 3, 0.4, { cast: false, tint: chance(b, 0.5) ? 0xd84030 : 0xffffff });
      }
      return;
    }
    if (st === 'barricade') return barricade(b, L, T, H);
    if (st === 'rampart' || st === 'gatehouse' || st === 'bulwark') { // what holds everybody back stands out before the wall (RAMPART.crown)
      return b.sub(0, 0, RAMPART.crown.rail, 0, () => { ({ rampart: rampartPiece, gatehouse, bulwark })[st](b, L, H, k.damage, k.thirds, k.o.posts); });
    }
    if (st === 'gatetower') return gateTower(b, L, T, H, k.damage);
    if (st === 'opengate') return openGate(b, L, T, H);
    if (st === 'barbette') return barbette(b, L, H, k.damage);
    if (st === 'cradle') return cradle(b, L, T, H);
    if (st === 'patch') return patch(b, L, T, H);
    if (WORKS_WALL[st]) return WORKS_WALL[st](b, L, T, H);
    if (st === 'junk') return junk(b, L, T, H);
    if (st === 'gunstand') return gunstand(b, L, T, H);
    if (st === 'scrapstand') return scrapstand(b, L, T, H);
    if (st === 'powerbox') return powerbox(b, L, T, H);
    const surf = st === 'stone' ? 'stone' : st === 'brick' ? 'brick' : 'panel';
    b.box(surf, 0, -6, 0, L * 2, H + 6, T * 2, { tint: st === 'concrete' ? 0xd8d4cc : undefined });
    b.box(st === 'brick' ? 'stone' : 'concreteDark', 0, H, 0, L * 2 + 1.5, 2.4, T * 2 + 2, { tint: 0xb8b4ac });
    for (let x = -L + 25; x < L - 10; x += 50) {
      b.box(surf, x, -2, 0, st === 'brick' ? 8 : 5, H + 3, T * 2 + 3, { tint: st === 'concrete' ? 0xc8c4bc : undefined });
    }
    if (chance(b, 0.25)) {
      b.add('paint', b.U.plane, range(b, -0.5, 0.5) * L, H * 0.5, T + 0.6, range(b, 14, 30), H * 0.45, 1,
        { tint: pick(b, [0xc8402a, 0x3a8a9a, 0xd8d0c0]), cast: false });
    }
  });
}

/** Fence: wooden rails, chain-link mesh, white pickets, or barbed wire on steel posts. */
export function fence(b, k) {
  alongLong(b, k, (L) => {
    const H = k.H, st = k.style ?? 'chain';
    if (st === 'chain') {
      for (let x = -L; x <= L + 0.1; x += 36) b.cyl('metalLight', x, 0, 0, 0.9, H);
      for (const y of [2, H - 1]) b.beam('metalLight', -L, y, 0, L, y, 0, 0.9, { geo: b.U.pole });
      b.add('chain', b.U.plane, 0, H / 2, 0, L * 2, H - 2, 1);
      return;
    }
    if (st === 'barbed') {
      for (let x = -L; x <= L + 0.1; x += 30) {
        b.beam('metalDark', x, 0, 0, x, H, 0, 1.2);
        b.beam('metalDark', x, H, 0, x, H + 6, 4, 0.8);
      }
      for (const y of [4, H * 0.4, H * 0.7, H]) b.beam('metalDark', -L, y, 0, L, y, 0, 0.4, { geo: b.U.pole, cast: false });
      for (let x = -L; x < L; x += 3) b.add('metalDark', b.U.torus, x, H + 4, 2, 6, 6, 2, { ry: 0.4, cast: false });
      return;
    }
    const picket = st === 'picket';
    const tint = picket ? 0xf0ece4 : pick(b, [0x8a6a4a, 0x6a5038, 0x9a8a6a]);
    for (let x = -L; x <= L + 0.1; x += picket ? 40 : 30) b.box('wood', x, 0, 0, 3, H + 1, 3, { tint });
    for (const y of picket ? [H * 0.3, H * 0.75] : [H * 0.35, H * 0.7, H - 1]) b.box('wood', 0, y, picket ? 1.6 : 0, L * 2, 2.2, 1.2, { tint, cast: false });
    if (picket) for (let x = -L + 2; x < L; x += 5) b.add('wood', b.U.pyramid, x, (H - 2) / 2, 0, 3, H - 2, 1, { tint, cast: false });
    if (!picket && chance(b, 0.3)) b.box('wood', range(b, -0.5, 0.5) * L, 0, 0, 14, 1.6, 2, { rz: 0.6, tint, cast: false });
  });
}

/** Sandbag line: staggered bag courses, slightly curved, with a firing step. */
export function sandbag(b, k) {
  alongLong(b, k, (L, T) => {
    const H = k.H, rows = Math.max(2, Math.round(H / 6.5));
    for (let r = 0; r < rows; r++) {
      const inset = r * 0.8;
      b.box('sandbag', 0, r * 6.5, 0, L * 2 - inset * 2, 6.6, T * 2 - inset, { rz: 0, tint: pick(b, [0xffffff, 0xe8e0d0, 0xd8d0b8]) });
    }
    b.box('canvas', -L * 0.5, H, -T * 0.2, 10, 1, 8, { tint: 0x5a6a4a, cast: false });
  });
}

/** Bunker: concrete pillbox with a firing slit and an earth berm, or a sandbag ring under a timber and tarp roof. */
export function bunker(b, k) {
  if (k.style === 'shelter') return shelter(b, k);
  const W = k.W - 2, D = k.D - 2, H = k.H;
  if (k.style === 'sandbag') {
    for (let r = 0; r < 4; r++) for (const [cx, cz, half, , nx] of [[W, 0, D, 0, 1], [-W, 0, D, 0, -1], [0, D, W, 0, 0], [0, -D, W, 0, 0]]) {
      const alongZ = nx !== 0;
      if (r === 2 && nx > 0) continue;
      b.box('sandbag', cx, r * 6.5, cz, alongZ ? 10 : half * 2, 6.6, alongZ ? half * 2 : 10, { tint: pick(b, [0xffffff, 0xe0d8c8]) });
    }
    for (let x = -W; x <= W; x += 14) b.box('timber', x, H - 6, 0, 3, 3, D * 2 + 6, { cast: false });
    b.box('canvas', 0, H - 3, 0, W * 2 + 8, 1.5, D * 2 + 8, { tint: 0x4a5a3a });
    b.add('metalDark', b.U.cyl8, W + 2, 16, 0, 2, 22, 2, { rz: HALF_PI, cast: false });
    return;
  }
  b.add('soil', pick(b, b.rocks), -W * 0.2, H * 0.2, 0, W * 2.4, H * 0.9, D * 2.4, { tint: 0x6a5a48 });
  b.box('concrete', 0, -4, 0, W * 2, H + 4, D * 2, { tint: 0x9a968c });
  b.box('concrete', 0, H, 0, W * 2 + 8, 5, D * 2 + 8, { tint: 0x8a8680 });
  b.add('glass', b.U.plane, W + 0.6, H * 0.6, 0, D * 1.2, 4, 1, { ry: HALF_PI, tint: 0x020202 });
  b.box('concrete', W + 2, H * 0.6 + 2, 0, 4, 2, D * 1.3, { tint: 0x8a8680, cast: false });
  b.add('plank', b.U.plane, -W - 0.6, 12, 0, 10, 20, 1, { ry: -HALF_PI, tint: 0x4a4a44, cast: false });
  b.lamp(-W - 3, 24, 0, 2.2, { intensity: 0.6, color: 0xffb070 });
  b.add('metalDark', b.U.cyl8, W + 4, H * 0.6, D * 0.3, 1.6, 14, 1.6, { rz: HALF_PI, cast: false });
}

/** Watchtower: four braced legs, a ladder, a sandbagged cabin with a roof and a sweeping searchlight cone. */
export function watchtower(b, k) {
  const W = k.W - 1, H = k.H, deck = H * 0.68;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.beam('timber', sx * W, 0, sz * W, sx * W * 0.75, deck, sz * W * 0.75, 3);
  for (let y = 0; y < deck - 10; y += deck / 3) for (const [ax, az, bx, bz] of [[-1, 1, 1, 1], [1, -1, -1, -1], [1, 1, 1, -1], [-1, -1, -1, 1]]) {
    b.beam('timber', ax * W * 0.95, y, az * W * 0.95, bx * W * 0.82, y + deck / 3, bz * W * 0.82, 1.2, { cast: false });
  }
  b.box('timber', 0, deck, 0, W * 1.9, 3, W * 1.9);
  for (const [cx, cz, half, , nx] of [[W * 0.9, 0, W, 0, 1], [-W * 0.9, 0, W, 0, -1], [0, W * 0.9, W, 0, 0], [0, -W * 0.9, W, 0, 0]]) {
    const alongZ = nx !== 0;
    b.box('sandbag', cx, deck + 3, cz, alongZ ? 4 : half * 1.9, 9, alongZ ? half * 1.9 : 4, { cast: false });
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.beam('timber', sx * W * 0.85, deck + 3, sz * W * 0.85, sx * W * 0.85, H - 8, sz * W * 0.85, 1.6);
  b.add('roofMetal', b.U.pyramid, 0, H - 4, 0, W * 2.4, 8, W * 2.4, { tint: 0x5a6058 });
  b.beam('metalDark', 0, 0, W + 3, 0, deck, W + 3, 0.8, { cast: false });
  b.box('metalDark', W * 0.7, deck + 12, W * 0.4, 5, 5, 5);
  b.lamp(W * 0.7 + 3, deck + 14.5, W * 0.4, 2.6, { color: 0xeaf2ff, intensity: 1.4, distance: 1.4 });
  b.coneTo(W * 0.7 + 3, deck + 14, W * 0.4, W * 0.7 + 3 + deck * 0.9, 0, W * 0.4 + deck * 0.3, deck * 0.3);
}

/** Supply crates: wooden or steel, with a smaller one on top, a tarp, stencil bands. */
export function crate(b, k) {
  if (k.style === 'locker') return locker(b, k);
  if (k.style === 'shells') return shells(b, k);
  const { W, D, H } = k, steel = chance(b, 0.35), surf = steel ? 'metal' : 'wood';
  const tint = steel ? pick(b, [0x5a6a4a, 0x4a5a6a]) : 0xb08a60;
  b.box(surf, 0, 0, 0, W * 1.9, H * 0.6, D * 1.9, { tint });
  for (const y of [0.1, 0.5]) b.box(steel ? 'metalDark' : 'timber', 0, H * 0.6 * y, 0, W * 1.94, 1.6, D * 1.94, { cast: false });
  b.add('paint', b.U.plane, W * 0.95 + 0.6, H * 0.35, 0, D * 0.9, 3, 1, { ry: HALF_PI, tint: 0xd8d0a0, cast: false });
  if (chance(b, 0.7)) b.box(surf, range(b, -0.2, 0.2) * W, H * 0.6, range(b, -0.2, 0.2) * D, W * 1.1, H * 0.4, D * 1.1, { ry: range(b, -0.4, 0.4), tint });
  if (chance(b, 0.4)) b.box('canvas', W * 0.4, 0, D * 0.4, W * 0.9, H * 0.35, D * 0.9, { ry: range(b, 0, 1), tint: 0x4a5a3a });
}

const BOARD = { ad: 0, warning: 1, colony: 2 };

/** Billboard on two posts: lit board (ad, warning or colony notice), catwalk and small floodlights. */
export function billboard(b, k) {
  alongLong(b, k, (L, T) => {
    const H = k.H, bh = H * 0.42, by = H - bh;
    for (const s of [-0.55, 0.55]) {
      b.cyl('metalDark', s * L, 0, 0, 2.2, by + bh * 0.5);
      b.beam('metalDark', s * L, by * 0.5, 0, s * L * 0.3, by, 0, 1);
    }
    b.box('metalDark', 0, by - 1, 0, L * 2 + 2, bh + 2, T * 0.8);
    b.add('billboard', b.U.plane, 0, by + bh / 2, T * 0.4 + 0.6, L * 2 - 2, bh - 2, 1, { style: BOARD[k.style] ?? 0, cast: false });
    b.box('metalDark', 0, by - 3, T + 3, L * 2, 1, 6, { cast: false });
    for (const x of [-L * 0.6, 0, L * 0.6]) {
      b.beam('metalDark', x, by - 2, T * 0.4, x, by - 2, T + 10, 0.8, { cast: false });
      b.lamp(x, by - 2, T + 10, 1.8, { color: 0xfff0d0, intensity: 0.5, distance: 0.7, light: x === 0, haloScale: 3.5, haloAlpha: 0.4 });
    }
  });
}

/** All military / cover kinds by obstacle kind. */
export const MILITARY = { wall, fence, sandbag, bunker, watchtower, crate, billboard };
