// Homes and shops: houses (five styles), church, shops (five styles), kiosk, gas station.
// Model functions take (b, k): builder in the object's local frame, k {W, D, H, style, floors, biome}. +X is the front.
import { PROPS } from '../../config/index.js';
import { clamp } from '../../core/math.js';
import { ashHeap, ashOnSlope } from './drifts.js';
import { tornHouse } from './newfield.js';
import { fireSign } from './fuel.js';
import { openHouse } from './signalhouse.js';
import { HALF_PI, walls, pick, chance, paneRows, door, gableRoof, chimneyStack, flatRoof, awning, neonBoard } from './parts.js';

const FLOOR = 28;
const HOUSE = {
  cottage: { wall: 'plaster', tints: [0xe8dcc0, 0xd8e0d0, 0xe6cfc2, 0xc9d2dc, 0xf0e8d8], roof: 'shingle', roofTints: [0x8a5a4a, 0x5a6470, 0x6a6a5a],
    trim: 0xf0ece0, shutters: 'plank', chimney: 'brick' },
  timber: { wall: 'timber', tints: [0xb08060, 0x9a7050, 0x8a6448], roof: 'shingle', roofTints: [0x4a4440, 0x3a4038], trim: 0x5a4030,
    shutters: null, chimney: 'stone', logs: true },
  brick: { wall: 'brick', tints: [0xffffff, 0xd8b8a8, 0xb89080], roof: 'tile', roofTints: [0xffffff, 0xc09080, 0x8a8a8a], trim: 0xe8e4dc,
    shutters: null, chimney: 'brick', hip: true },
  prefab: { wall: 'siding', tints: [0xd8e0e4, 0xc8d4c4, 0xe4dcc8, 0xb8c8d8], roof: 'roofMetal', roofTints: [0xa0a8b0, 0x8a5a4a, 0x5a7080],
    trim: 0xe8e8e8, shutters: null, chimney: null, flatPitch: true },
  farmhouse: { wall: 'siding', tints: [0xf2efe6, 0xe8e0cc, 0xd8d8d0], roof: 'shingle', roofTints: [0x3a3a3e, 0x5a4a44], trim: 0xffffff,
    shutters: 'plank', chimney: 'brick', wrap: true },
};

/** Two-storey-ish home with a pitched roof, chimney, porch, lit windows. */
export function house(b, k) {
  if (k.style === 'torn') return tornHouse(b, k);
  if (k.style === 'open') return openHouse(b, k);
  const S = HOUSE[k.style] ?? HOUSE.cottage;
  const rise = Math.max(16, k.H * (S.flatPitch ? 0.2 : 0.36)), floors = clamp(Math.floor((k.H - rise - 4) / (FLOOR - 4)), 1, 3);
  const wallH = Math.min(floors * FLOOR + 4, k.H - rise);
  const porch = 9, W = k.W - porch / 2 - 2, D = k.D - 3, cx = -porch / 2;
  const tint = pick(b, S.tints);
  b.box('concrete', cx, -6, 0, W * 2 + 2, 9, D * 2 + 2, { tint: 0xaaa69c });
  b.sub(cx, 0, 0, 0, () => {
    b.box(S.wall, 0, 3, 0, W * 2, wallH - 3, D * 2, { tint });
    if (S.logs) {
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) for (let y = 6; y < wallH; y += 7) b.cyl('timber', sx * W, y, sz * D, 1.8, 3, { tint: 0x8a6040, cast: false });
      }
    } else {
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) b.box('paint', sx * (W + 0.3), 3, sz * (D + 0.3), 2, wallH - 3, 2, { tint: S.trim, cast: false });
      }
    }
    if (floors > 1 && S.wall === 'brick') b.box('stone', 0, FLOOR + 2, 0, W * 2 + 1.5, 2.2, D * 2 + 1.5, { cast: false });
    paneRows(b, W, D, floors, FLOOR, { y0: 3, door: true, w: 10, h: 14, sill: 8, spacing: 24, shutters: S.shutters ?? undefined,
      shutterTint: pick(b, [0x3a5a48, 0x5a3a30, 0x2e3e5a, 0xe8e4dc]), frameTint: S.trim, box: S.wall === 'plaster' && chance(b, 0.5) });
    door(b, W, 0, HALF_PI, 1, 0, { y: 3, tint: pick(b, [0x6a3a2a, 0x2e4a3a, 0x3a3a4a, 0x8a5a3a]) });
    gableRoof(b, S.roof, W, D, wallH, rise, { tint: pick(b, S.roofTints), hip: S.hip, alongZ: W < D * 0.9, fasciaTint: S.trim });
    if (S.chimney) {
      const cz = D * 0.35 * (chance(b, 0.5) ? 1 : -1);
      chimneyStack(b, -W * 0.55, cz, wallH - 4, wallH + rise + 6, { surf: S.chimney });
      if (!S.hip) ashHeap(b, -W * 0.55, wallH + rise * 0.72, cz * 0.6, 22, 9);
    }
    if (k.style === 'prefab') {
      b.box('metalLight', -W - 6, 3, D * 0.3, 7, 9, 10, { cast: false });
      b.add('metalLight', b.U.dome, -W * 0.3, wallH + rise * 0.6, -D * 0.5, 9, 4, 9, { rz: 0.9, cast: false });
    }
    for (const sz of [-1, 1]) b.cyl('metal', W + 0.5, 3, sz * (D + 0.5), 0.9, wallH - 4, { cast: false });
  });
  // porch: deck, posts, roof, steps
  const pw = S.wrap ? k.D - 1 : Math.min(D, 24), px = cx + W + porch / 2;
  b.box('wood', px, -2, 0, porch, 5, pw * 2, { tint: 0x8a7a68 });
  for (const sz of [-1, 1]) {
    b.beam('paint', px + porch / 2 - 1.5, 3, sz * (pw - 1.5), px + porch / 2 - 1.5, 3 + FLOOR - 4, sz * (pw - 1.5), 1.8, { tint: S.trim });
  }
  b.add(S.roof, b.U.wedge, px + 1, 3 + FLOOR - 2, 0, pw * 2 + 2, 4, porch + 4, { ry: HALF_PI, tint: pick(b, S.roofTints) });
  b.sub(px + 1, 0, 0, HALF_PI, () => ashOnSlope(b, pw * 2 + 2, [3 + FLOOR, -porch / 2 - 2], [FLOOR - 1, porch / 2 + 2]));
  b.box('wood', px + porch / 2 + 2, -2, 0, 5, 3, 12, { tint: 0x7a6a58, cast: false });
  b.box('wood', px + porch / 2 - 1.5, 3, 0, 1.2, 8, pw * 2 - 4, { tint: S.trim, cast: false });
  if (S.wrap) {
    b.box('wood', cx, -2, D + porch / 2, W * 2, 5, porch, { tint: 0x8a7a68 });
    b.add(S.roof, b.U.wedge, cx, 3 + FLOOR - 2, D + porch / 2 + 1, W * 2, 4, porch + 4, { tint: pick(b, S.roofTints) });
    for (let x = -W + 4; x < W; x += 22) b.beam('paint', cx + x, 3, D + porch - 1.5, cx + x, 3 + FLOOR - 4, D + porch - 1.5, 1.8, { tint: S.trim });
  }
  if (chance(b, 0.4)) b.light(cx, 18, 0, PROPS.window.color, 0.35, 0.6);
}

/** Stone or wooden church: nave with a steep roof, bell tower and spire at the front, stained-glass windows. */
export function church(b, k) {
  if (k.D > k.W) return b.sub(0, 0, 0, -HALF_PI, () => church(b, { ...k, W: k.D, D: k.W })); // the nave along the longer side of its ground
  const stone = k.style !== 'wood';
  const wall = stone ? 'stone' : 'plank', wt = stone ? pick(b, [0xffffff, 0xd8d0c0, 0xbab4a8]) : 0xeeeae0;
  const W = k.W - 2, D = k.D - 4, T = Math.min(D * 0.85, 24), towerX = W - T;
  const wallH = Math.max(32, k.H * 0.36), rise = k.H * 0.24, nave = (W * 2 - T * 2) / 2, nx = -W + nave;
  b.box('concreteDark', 0, -6, 0, W * 2 + 4, 8, D * 2 + 4);
  b.sub(nx, 0, 0, 0, () => {
    b.box(wall, 0, 0, 0, nave * 2, wallH, D * 2, { tint: wt });
    gableRoof(b, 'shingle', nave, D, wallH, rise, { tint: stone ? 0x4a5058 : 0x5a4a44, overhang: 3, fascia: false });
  });
  const glass = [0xff9a52, 0x6ab4ff, 0xffd76a, 0xc86aff, 0x7aff9a];
  for (const s of [-1, 1]) {
    for (let x = -W + 14; x < towerX - 10; x += 22) {
      b.add('warmGlow', b.U.plane, x, wallH * 0.42, s * (D + 0.6), 8, wallH * 0.55, 1,
        { ry: s > 0 ? 0 : Math.PI, tint: pick(b, glass), glow: 0.9, cast: false });
      b.add(wall, b.U.wedge, x + 7, wallH * 0.18, s * (D + 3), 5, wallH * 0.36, 6, { ry: s > 0 ? 0 : Math.PI, tint: wt });
    }
  }
  b.add('warmGlow', b.U.cyl, -W - 0.5, wallH + rise * 0.3, 0, 14, 1, 14, { rz: HALF_PI, tint: 0xd890ff, glow: 1.1, cast: false });
  b.halo(-W - 4, wallH + rise * 0.3, 0, 30, 0xc890ff, 0.4);
  // tower
  const th = k.H * 0.68, spire = k.H - th;
  b.box(wall, towerX, 0, 0, T * 2, th, T * 2, { tint: wt });
  b.box(stone ? 'stone' : 'paint', towerX, th, 0, T * 2 + 3, 3, T * 2 + 3, { tint: wt });
  for (const [cx, cz, , ry, fx, fz] of walls(T, T)) {
    b.add('glass', b.U.plane, towerX + cx + fx * 0.6, th - 14, cz + fz * 0.6, T * 0.9, 16, 1, { ry, cast: false });
    for (let y = th - 20; y < th - 7; y += 3) {
      b.box('timber', towerX + cx + fx * 1.2, y, cz + fz * 1.2, Math.abs(fz) * T + 1.2, 1, Math.abs(fx) * T + 1.2, { cast: false });
    }
  }
  b.add('ceramic', b.U.cyl, towerX + T + 0.6, th - 34, 0, 13, 1, 13, { rz: HALF_PI, cast: false });
  b.add('warmGlow', b.U.cyl, towerX + T + 0.9, th - 34, 0, 11, 0.5, 11, { rz: HALF_PI, glow: 0.35, cast: false });
  b.add(stone ? 'shingle' : 'roofMetal', b.U.pyramid, towerX, th + 3 + spire * 0.45, 0, T * 2, spire * 0.9, T * 2, { tint: stone ? 0x3a4448 : 0x6a7a74 });
  const top = th + 3 + spire * 0.9;
  b.beam('metalDark', towerX, top, 0, towerX, top + 14, 0, 1.4);
  b.beam('metalDark', towerX, top + 9, -4, towerX, top + 9, 4, 1.2);
  door(b, W, 0, HALF_PI, 1, 0, { w: 14, h: 26, tint: 0x5a3220, lamp: false });
  for (const s of [-1, 1]) b.lamp(W + 3, 30, s * 11, 2.4, { intensity: 0.8 });
  b.box('concrete', W + 4, -3, 0, 8, 4, 22, { tint: 0x9a968c, cast: false });
  if (k.H >= PROPS.roofBeaconAbove * 1.5) b.blink(towerX, top + 16, 0, 2.4);
}

const SHOP = {
  diner: { wall: 'metal', tint: 0xd8dcdf, band: 0xd04848, sign: 0x45e6ff },
  store: { wall: 'brick', tint: 0xffffff, band: 0x3a6a5a, sign: 0xffd06a },
  garage: { wall: 'corrugated', tint: 0xb8bcb4, band: 0xd8a030, sign: 0xffa63a },
  pharmacy: { wall: 'plaster', tint: 0xf0f0ea, band: 0x2a8a80, sign: 0x5ff0dc },
  bar: { wall: 'brick', tint: 0x7a6a64, band: 0x3a2a2a, sign: 0xffa63a },
};

/** One-storey shop: shopfront glass, awning, lit sign, roof clutter; garages get roll-up doors. */
export function shop(b, k) {
  const S = SHOP[k.style] ?? SHOP.store;
  const W = k.W - 4, D = k.D - 2, H = Math.max(30, k.H - 4);
  b.box('concreteDark', 0, -6, 0, W * 2 + 2, 7, D * 2 + 2);
  b.box(S.wall, 0, 1, 0, W * 2, H - 1, D * 2, { tint: S.tint });
  b.box('paint', W + 0.4, H - 12, 0, 1.2, 4, D * 2, { tint: S.band, cast: false });
  if (k.style === 'garage') {
    for (const s of [-1, 1]) {
      b.add('corrugated', b.U.plane, W + 0.6, 13, s * D * 0.45, D * 0.75, 24, 1, { ry: HALF_PI, tint: 0x8a9098, cast: false });
      b.box('hazard', W + 0.8, 0, s * D * 0.45, 1, 1.5, D * 0.75, { cast: false });
    }
    for (let i = 0; i < 3; i++) b.cyl('rust', W + 8, 0, D * 0.9 - i * 6, 3.2, 9, { tint: pick(b, [0x8a4130, 0x3d5a7a, 0x9a7a3a]), cast: false });
    b.lamp(W + 3, 28, 0, 2.6, { intensity: 0.9 });
  } else {
    b.add('shopfront', b.U.plane, W + 0.6, 2 + 11, 0, D * 2 - 10, 22, 1, { ry: HALF_PI, cast: false });
    b.box('metalDark', W + 0.8, 1, 0, 1.4, 1.5, D * 2 - 8, { cast: false });
    if (k.style !== 'bar') awning(b, W + 1, 27, 0, D * 2 - 6, 11, 1, 0, pick(b, [0xb03a30, 0x2e6a5a, 0x3a4a8a, 0xc08a30]));
    else b.lamp(W + 3, 24, D * 0.6, 2.2, { color: 0xff5a40, intensity: 0.7 });
  }
  if (k.style === 'diner') for (const [cx, cz, half, ry, nx, nz] of walls(W, D)) {
    if (nx > 0) continue;
    b.add('shopfront', b.U.plane, cx + nx * 0.6, 18, cz + nz * 0.6, half * 1.7, 12, 1, { ry, cast: false });
  } else paneRows(b, W, D, 1, 30, { only: [-2, 1, -1], sill: 12, h: 12, w: 10, spacing: 28 });
  // sign
  const signY = H - 10;
  if (k.style === 'bar' || k.style === 'diner') neonBoard(b, W + 1.5, signY - 2, 0, Math.min(D * 1.4, 44), 10, S.sign);
  else {
    b.box('coolGlow', W + 1.5, signY, 0, 1.6, 8, Math.min(D * 1.5, 46), { tint: S.sign, glow: 1.3, cast: false });
    for (let i = 0; i < 4; i++) b.box('metalDark', W + 2.5, signY + 2, -12 + i * 8, 0.4, 4, 5, { cast: false });
    b.halo(W + 6, signY + 4, 0, 40, S.sign, 0.45);
    b.light(W + 10, signY, 0, S.sign, 0.5, 0.8);
  }
  if (k.style === 'pharmacy') {
    b.beam('metalDark', W, H - 6, D - 4, W + 9, H - 6, D - 4, 1.2);
    b.box('medical', W + 9, H - 14, D - 4, 1.6, 10, 3.3, { cast: false });
    b.box('medical', W + 9, H - 10.6, D - 4, 1.6, 3.3, 10, { cast: false });
    b.halo(W + 11, H - 9, D - 4, 26, PROPS.clinicSign, 0.6);
  }
  if (k.style === 'diner') {
    for (const s of [-1, 1]) b.beam('metalDark', 0, H, s * 10, 0, H + 18, s * 10, 1.4);
    neonBoard(b, 0, H + 14, 0, 40, 14, S.sign, { halo: 1.5 });
  }
  flatRoof(b, W, D, H, { surf: S.wall === 'brick' ? 'brick' : 'concreteDark', tint: S.tint, units: 2 });
  door(b, -W, D * 0.4, -HALF_PI, -1, 0, { lamp: true, tint: 0x4a4a50 });
  b.box('metalDark', -W - 7, 0, -D * 0.4, 9, 9, 14, { tint: pick(b, [0x2e5a3a, 0x3a4a6a]), cast: false });
}

/** Small booth with a lit window band and a roof sign. */
export function kiosk(b, k) {
  const W = k.W - 1, D = k.D - 1, H = Math.max(20, k.H - 6);
  b.box('plaster', 0, 0, 0, W * 2, H * 0.45, D * 2, { tint: pick(b, [0x5a7a8a, 0x8a5a4a, 0x7a8a5a, 0xd8c8a0]) });
  b.add('shopfront', b.U.plane, W + 0.5, H * 0.45 + H * 0.2, 0, D * 2 - 2, H * 0.4, 1, { ry: HALF_PI, cast: false });
  for (const s of [-1, 1]) b.add('shopfront', b.U.plane, 0, H * 0.65, s * (D + 0.5), W * 2 - 2, H * 0.4, 1, { ry: s > 0 ? 0 : Math.PI, cast: false });
  b.box('glass', -W + 1, H * 0.45, 0, 2, H * 0.4, D * 2);
  b.box('concreteDark', 0, H * 0.85, 0, W * 2 + 8, 3, D * 2 + 6);
  b.box('warmGlow', 0, H * 0.85 + 3, 0, W * 1.6, 5, 2, { tint: pick(b, PROPS.neon.colors), glow: 1.2, cast: false });
  b.box('metalDark', W + 4, 0, D - 2, 3, 12, 6, { cast: false });
  b.light(W + 6, H * 0.6, 0, PROPS.window.color, 0.4, 0.5);
}

/** Fuel canopy with glowing underside, pump islands, a shop at the back and a tall price sign: all in red, since it goes off like a tank. */
export function gasstation(b, k) {
  const W = k.W - 2, D = k.D - 2, canopyY = Math.max(30, k.H * 0.62), shopW = W * 0.32;
  const brand = PROPS.fuel.red;
  // shop at the back (-X)
  const sx = -W + shopW;
  b.box('plaster', sx, 0, 0, shopW * 2, 34, D * 1.6, { tint: 0xe8e4dc });
  b.add('shopfront', b.U.plane, sx + shopW + 0.6, 13, 0, D * 1.3, 20, 1, { ry: HALF_PI, cast: false });
  b.box('paint', sx + shopW + 0.5, 26, 0, 1.4, 6, D * 1.6, { tint: brand, cast: false });
  flatRoof(b, shopW, D * 0.8, 34, { units: 1, parapet: 2 });
  // canopy
  const cx = W * 0.25, cw = W * 0.72, cd = D * 0.9;
  b.box('paint', cx, canopyY, 0, cw * 2, 6, cd * 2, { tint: 0xeeeeee });
  b.box('paint', cx, canopyY - 0.5, 0, cw * 2 + 0.6, 7, cd * 2 + 0.6, { tint: brand, cast: false });
  b.box('paint', cx, canopyY - 0.6, 0, cw * 2 + 1, 1.6, cd * 2 + 1, { tint: PROPS.fuel.band, cast: false });
  for (const [x, z, yaw] of [[cx + cw + 0.9, 0, HALF_PI], [cx, cd + 0.9, 0], [cx, -cd - 0.9, Math.PI]]) fireSign(b, x, canopyY + 3, z, 15, yaw);
  b.box('hazard', cx, canopyY - 0.4, 0, cw * 2 + 0.4, 0.8, cd * 2 + 0.4, { cast: false, tint: brand, pat: 'stripes' });
  for (const lx of [-0.5, 0.5]) for (const lz of [-0.5, 0.5]) {
    b.add('coolGlow', b.U.plane, cx + lx * cw, canopyY - 0.2, lz * cd, cw * 0.6, cd * 0.5, 1, { rx: HALF_PI, glow: 2, cast: false });
  }
  b.light(cx - cw * 0.4, canopyY - 6, 0, 0xe8f0ff, 1.3, 1.2);
  b.light(cx + cw * 0.4, canopyY - 6, 0, 0xe8f0ff, 1.3, 1.2);
  for (const s of [-1, 1]) {
    b.cyl('paint', cx, 0, s * cd * 0.55, 2.6, canopyY, { tint: brand });
    // pump island
    b.box('concrete', cx, 0, s * cd * 0.55, cw * 1.3, 2, 8, { tint: 0xb0aca4, cast: false });
    for (const p of [-1, 1]) {
      const px = cx + p * cw * 0.35, pz = s * cd * 0.55;
      b.box('paint', px, 2, pz, 6, 14, 5, { tint: brand });
      b.box('paint', px, 9, pz, 6.2, 3, 5.2, { tint: PROPS.fuel.band, cast: false });
      b.box('coolGlow', px, 12, pz + 2.6, 4, 2.4, 0.4, { glow: 1, tint: 0x9dffb0, cast: false });
      b.beam('rubber', px + 3, 10, pz, px + 4, 3, pz + 2, 0.8);
    }
  }
  // tall price sign
  const pz = -D + 3, ph = Math.min(90, k.H * 1.5);
  b.cyl('metalDark', W - 4, 0, pz, 2, ph);
  b.box('paint', W - 4, ph - 6, pz, 3, 24, 20, { tint: brand });
  b.box('neon', W - 2.4, ph + 2, pz, 0.6, 3, 14, { tint: 0xffe066, cast: false });
  for (let i = 0; i < 3; i++) b.box('neon', W - 2.4, ph - 4 + i * -5, pz, 0.6, 2, 12, { tint: 0x6aff9a, cast: false });
  b.halo(W + 2, ph + 2, pz, 46, brand, 0.5);
  b.box('rust', -W + 4, 0, D - 6, 8, 12, 8, { tint: 0xc04030, pat: 'stripes', cast: false });
}

/** All home/shop kinds by obstacle kind. */
export const HOMES = { house, church, shop, kiosk, gasstation };
