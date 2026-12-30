// Newfield Station (STATION, sim/worldgen/station.js): the hall of the terminus with its two wings, the great roof over the heads of the tracks, platforms and buffers; and what those who wait there
// have made its barricades of: heaps of doors, panels, beams and benches, and the houses they took them from, half apart. Front +X.
import { PROPS as P } from '../../config/index.js';
import { HALF_PI, chance, pick, range } from './parts.js';

const SIDES = [-1, 1], COLD = 0xdcecff, WARM = 0xffd9a0, ROOF = 0x3f5a60, STONE = 0xc9b79c, BRICK = 0xb58e72;
const TIMBER = [0x8a6a48, 0x9c7a52, 0x74583e, 0xa8865c], DOORS = [0x6a3a2a, 0x2e4a5a, 0x8a5a3a, 0x3f5a48, 0xb8b0a0], PANELS = [0xd8cdb4, 0xb8c4c0, 0xc89a78, 0x9fae9a];

/** A round arch of light in a wall facing +X: `w` wide, `h` high to the crown, glazing bars before it. */
function archWindow(b, x, y, z, w, h, glow) {
  const r = w / 2;
  b.box('warmGlow', x, y, z, 1, h - r, w, { glow, cast: false });
  b.add('warmGlow', b.U.cyl, x, y + h - r, z, w, 1, w, { rz: HALF_PI, glow, cast: false });
  for (const s of [-0.25, 0, 0.25]) b.box('metalDark', x + 0.9, y, z + s * w, 1, h - r + Math.sqrt(0.25 - s * s) * w, 1.6, { cast: false });
  for (let v = 14; v < h - r; v += 16) b.box('metalDark', x + 0.9, y + v, z, 1, 1.6, w, { cast: false });
}

/** The hall: a high gabled nave whose whole front is one arch of glass, a clock over it, a tower beside; people come in under the canopy at the front and out to the tracks at the back. */
export function stationHall(b) {
  const W = 66, D = 108, H = 172;
  b.box('concreteDark', 0, -8, 0, W * 2 + 8, 11, D * 2 + 6);
  b.box('brick', 0, 2, 0, W * 2, H, D * 2, { tint: STONE });
  b.add('roofMetal', b.U.gable, 0, H + 25, 0, W * 2 + 12, 46, D * 2 + 12, { tint: ROOF });
  for (const s of SIDES) {
    for (const z of [-0.88, 0.88]) b.box('stone', s * (W + 2), 0, z * D, 7, H + 6, 13, { tint: 0xd8ccb4 });
    b.box('stone', s * (W + 2), H - 2, 0, 6, 6, D * 2 + 4, { tint: 0xd8ccb4 });
    b.sub(0, 0, 0, s > 0 ? 0 : Math.PI, () => {
      archWindow(b, W + 0.8, 38, 0, 132, 118, 1.35);
      for (const z of [-62, -31, 0, 31, 62]) {
        b.box('shopfront', W + 1, 2, z, 1.4, 25, 22, { cast: false });
        b.box('warmGlow', W + 1.6, 23, z, 1, 3, 20, { glow: 1.6, cast: false });
      }
    });
  }
  b.add('lamp', b.U.cyl, W + 5, H + 18, 0, 30, 2, 30, { rz: HALF_PI, tint: WARM, cast: false }); // the clock
  b.add('metalDark', b.U.cyl, W + 4, H + 18, 0, 34, 1.6, 34, { rz: HALF_PI, cast: false });
  b.box('metalDark', W + 6.6, H + 18, 0, 1, 12, 1.4, { cast: false });
  b.box('metalDark', W + 6.6, H + 17, 4, 1, 1.4, 9, { cast: false });
  b.box('roofMetal', W + 26, 31, 0, 56, 2.6, D * 2.05, { tint: 0x4d6a72 }); // the canopy before its doors
  for (const z of [-0.96, -0.34, 0.34, 0.96]) b.beam('metalLight', W + 48, 0, z * D, W + 48, 31, z * D, 3);
  b.box('coolGlow', W + 26, 29, 0, 3, 1, D * 1.9, { glow: 1.3, cast: false });
  b.box('metalDark', W + 53, 32, 0, 3, 15, 96);
  b.box('paint', W + 55, 37, 8, 1, 5, 64, { tint: 0xf4f4ee, cast: false });
  for (const size of [[11, 4], [4, 11]]) b.box('medical', W + 55, 39.5 - size[0] / 2, -34, 1.6, size[0], size[1], { cast: false });
  b.halo(W + 58, 40, -30, 60, P.clinicSign);
  const tz = -D + 20; // the tower
  b.box('brick', -W + 20, 2, tz, 40, H + 104, 40, { tint: BRICK });
  b.box('stone', -W + 20, H + 70, tz, 45, 6, 45, { tint: 0xd8ccb4 });
  b.add('roofMetal', b.U.pyramid, -W + 20, H + 128, tz, 52, 46, 52, { tint: ROOF });
  for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) b.add('lamp', b.U.cyl, -W + 20 + x * 20.6, H + 88, tz + z * 20.6, 25, 1.4, 25, { rx: x ? 0 : HALF_PI, rz: x ? HALF_PI : 0, tint: WARM, cast: false });
  b.blink(-W + 20, H + 154, tz, 4);
  for (const z of [-0.8, 0.8]) b.lamp(W + 30, 26, z * D, 6, { color: COLD, intensity: 1.3, distance: 1.7 });
  b.light(-W - 40, 40, 0, WARM, 1.3, 1.6);
  b.light(0, H + 90, tz + 28, WARM, 0.8, 1.2);
  b.height = H + 96;
}

/** A wing of the hall: two storeys of tall windows between pilasters, an arcade below, chimneys on a long low roof. */
export function stationWing(b, { W, D, H }) {
  const wall = H - 14, bays = Math.max(3, Math.round(D / 17)), step = (2 * D) / bays;
  b.box('concreteDark', 0, -8, 0, W * 2 + 4, 11, D * 2 + 2);
  b.box('brick', 0, 2, 0, W * 2, wall, D * 2, { tint: BRICK });
  b.add('roofMetal', b.U.gable, 0, wall + 9, 0, D * 2 + 8, 18, W * 2 + 10, { ry: HALF_PI, tint: ROOF });
  b.box('stone', 0, wall - 1, 0, W * 2 + 4, 4, D * 2 + 2, { tint: 0xd8ccb4 });
  for (const y of [0.32, 0.54, 0.76]) b.box('stone', 0, wall * y, 0, W * 2 + 3, 2.4, D * 2 + 1, { tint: 0xd8ccb4, cast: false });
  for (const s of SIDES) b.sub(0, 0, 0, s > 0 ? 0 : Math.PI, () => {
    for (let i = 0; i <= bays; i++) b.box('stone', W + 1, 0, -D + i * step, 4, wall, 5, { tint: 0xc8bca4 });
    for (let i = 0; i < bays; i++) {
      const z = -D + (i + 0.5) * step;
      b.box('warmGlow', W + 0.7, 6, z, 1, 19, step * 0.56, { glow: chance(b, 0.85) ? 1.3 : 0.3, cast: false });
      for (const y of [0.34, 0.56, 0.78]) b.box('warmGlow', W + 0.7, wall * y + 3, z, 1, 15, step * 0.42, { glow: chance(b, 0.6) ? 1 : 0.12, cast: false });
      b.box('metalDark', W + 1.4, 6, z, 1, wall - 14, 1.4, { cast: false });
    }
    b.box('roofMetal', W + 15, 26, 0, 30, 2.2, D * 1.96, { rz: -0.08, tint: 0x4d6a72 });
    for (let i = 0; i <= bays; i += 2) b.beam('metalLight', W + 28, 0, -D + i * step, W + 28, 26, -D + i * step, 2.4);
    for (const z of [-0.5, 0.5]) b.lamp(W + 16, 22, z * D, 5, { color: COLD, intensity: 1.1, distance: 1.4, light: z > 0 });
  });
  for (const z of [-0.6, 0.2]) b.box('brick', W * 0.2, wall + 6, z * D, 9, 24, 13, { tint: 0x8a6a58 });
}

/** The roof over the heads of the tracks: one span of steel ribs from wall to wall, glass in its flanks and most of its crown gone, rows of lamps hung under it. `len` along X. */
function shed(b, { len }) {
  const half = 318, foot = 84, rise = 118, ribs = Math.round(len / 72), parts = 14, at = (i) => { const a = Math.PI * (i / parts); return [foot + Math.sin(a) * rise, -Math.cos(a) * half]; };
  for (let k = 0; k <= ribs; k++) {
    const x = -len / 2 + (k * len) / ribs;
    for (let i = 0; i < parts; i++) {
      const [y0, z0] = at(i), [y1, z1] = at(i + 1), end = k === 0 || k === ribs;
      b.beam('metalLight', x, y0, z0, x, y1, z1, end ? 7 : 5, { tint: 0x6f8088 });
      b.beam('metalDark', x, y0 - 13, z0 * 0.97, x, y1 - 13, z1 * 0.97, 2.4, { cast: false });
      b.beam('metalDark', x, y0, z0, x, y1 - 13, z1 * 0.97, 1.6, { cast: false });
    }
    for (const s of SIDES) {
      b.box('stone', x, -4, s * half, 13, 26, 13, { tint: 0xb8ac94 });
      b.beam('metalLight', x, 20, s * half, x, foot, s * half, 7, { tint: 0x6f8088 });
    }
  }
  for (let i = 0; i <= parts; i++) {
    const [y, z] = at(i);
    b.beam('metalLight', -len / 2, y + 2, z, len / 2, y + 2, z, 3, { tint: 0x6f8088, cast: i % 2 === 0 });
  }
  for (let i = 0; i < parts; i++) for (let k = 0; k < ribs; k++) {
    const crown = i > 4 && i < 9; // most of the crown has fallen in over the years
    if (chance(b, crown ? 0.82 : 0.2)) continue;
    const [y0, z0] = at(i), [y1, z1] = at(i + 1), long = Math.hypot(y1 - y0, z1 - z0);
    b.box('glass', -len / 2 + ((k + 0.5) * len) / ribs, (y0 + y1) / 2 + 2, (z0 + z1) / 2, len / ribs - 4, 0.8, long - 3, { rx: -Math.atan2(y1 - y0, z1 - z0), cast: false });
  }
  for (const z of [-248, -124, 0, 124, 248]) for (let k = 0; k < ribs; k += 2) {
    const x = -len / 2 + ((k + 0.5) * len) / ribs;
    b.beam('metalDark', x, 92, z, x, foot + Math.sqrt(1 - (z / half) ** 2) * rise - 12, z, 0.8, { cast: false });
    b.box('metalDark', x, 90, z, 9, 4, 9, { cast: false });
    b.box('coolGlow', x, 89, z, 7, 1, 7, { glow: 2, cast: false });
    b.halo(x, 87, z, 46, COLD, 0.45);
    b.coneTo(x, 88, z, x, 2, z, 46);
    if (k % 4 === 0) b.light(x + 40, 74, z + 46, COLD, 1.2, 1.7);
  }
}

/** The marks of a platform: a white edge and a yellow line on both sides, boards with its number, waste and trolleys. `len` along X. */
function platform(b, { len }) {
  for (const s of SIDES) {
    b.box('concreteDark', 0, -5, s * 37, len, 6.6, 3, { tint: 0xc8c4ba, cast: false });
    b.box('paint', 0, 0.4, s * 30, len, 0.7, 2.2, { tint: 0xe8c23a, cast: false });
  }
  for (let x = -len / 2 + 90; x < len / 2 - 40; x += 250) {
    for (const z of [-7, 7]) b.beam('metalLight', x, 0, z, x, 58, z, 1.6);
    b.box('paint', x, 56, 0, 3, 12, 34, { tint: 0x1f6f78 });
    for (const s of SIDES) {
      b.box('paint', x + s * 1.8, 58, 6, 0.6, 8, 14, { tint: 0x8a9698, cast: false });
      b.box('warmGlow', x + s * 1.8, 60, -9, 0.6, 3, 11, { glow: 0.5, cast: false });
    }
    const z = range(b, -6, 6);
    b.box('metal', x + 60, 2, z, 17, 1.6, 9, { tint: 0x6a7a80, cast: false });
    for (let i = 0; i < 4; i++) b.box('canvas', x + 55 + (i % 2) * 9, 3.6 + (i >> 1) * 5, z + range(b, -2, 2), 8, 5, 7, { tint: pick(b, [0x5a4434, 0x34506a, 0x7a3a30, 0x4a5a44]), ry: range(b, -0.3, 0.3), cast: false });
  }
}

/** Where a track ends: a frame of rails, a red beam with a lamp, sand behind it. Against +X. */
function buffer(b) {
  for (const s of SIDES) {
    b.beam('metalLight', -4, 0, s * 9, 8, 17, s * 9, 3);
    b.beam('metalLight', -20, 0, s * 9, 6, 17, s * 9, 2.4);
  }
  b.box('hazard', 9, 12, 0, 4, 7, 32);
  b.box('tail', 11, 21, 0, 3, 3.4, 5, { glow: 1.8, cast: false });
  b.halo(13, 23, 0, 20, 0xff3020, 0.5);
}

const lean = (b, by) => range(b, -by, by);
/** One thing out of a house, leaning about at x along a heap: doors, wall panels, beams, a bench, a wardrobe, bricks. */
const THINGS = [
  (b, x, T, H) => b.box('wood', x, -1, lean(b, T * 0.4), range(b, 12, 15), Math.min(H * 1.05, 26), 1.6, { rx: lean(b, 0.35), rz: lean(b, 0.3), ry: lean(b, 0.3), tint: pick(b, DOORS) }),
  (b, x, T, H) => b.box(chance(b, 0.5) ? 'plaster' : 'siding', x, -2, lean(b, T * 0.5), range(b, 22, 32), H * range(b, 0.7, 1), 2.6, { rx: lean(b, 0.4), rz: lean(b, 0.22), tint: pick(b, PANELS) }),
  (b, x, T, H) => { for (let i = 0; i < 3; i++) b.beam('timber', x + range(b, -22, 6), -1, lean(b, T), x + range(b, 0, 26), H * range(b, 0.8, 1.35), lean(b, T), 2.4, { tint: pick(b, TIMBER) }); },
  (b, x, T, H) => { // a bench from the hall on its end or its back
    const z = lean(b, T * 0.4), a = chance(b, 0.4) ? 1.2 : lean(b, 0.2);
    b.box('wood', x, H * 0.3, z, 30, 2, 8, { rz: a, tint: 0xa8763a });
    b.box('wood', x, H * 0.5, z - 4, 30, 9, 1.6, { rz: a, tint: 0xa8763a });
  },
  (b, x, T, H) => b.box('wood', x, -1, lean(b, T * 0.3), 15, Math.min(24, H), 10, { rz: lean(b, 0.16), ry: lean(b, 0.5), tint: pick(b, TIMBER) }),
  (b, x, T) => b.box('canvas', x, -1, lean(b, T * 0.4), 22, 13, 6, { rx: 0.35, ry: lean(b, 0.4), tint: pick(b, [0xc8c0b0, 0x8a9aa8, 0xa86a5a]) }), // a mattress
];

/** A heap of it, `L` to both sides along X, on bricks and earth, tied with rope and wire. */
export function junk(b, L, T, H) {
  for (let x = -L + 5; x < L; x += range(b, 7, 11)) b.add('rubble', pick(b, b.chips), x, 2, lean(b, T), range(b, 13, 22), range(b, 8, 15), range(b, 11, 18), { ry: range(b, 0, 6), tint: pick(b, [0x9a6a52, 0x8a7a68, 0xa88a70]) });
  for (let x = -L + 8; x < L - 4; x += range(b, 10, 15)) pick(b, THINGS)(b, x, T, H);
  for (const y of [0.4, 0.72]) b.beam('metalDark', -L, H * y, T * 0.9, L, H * (y + lean(b, 0.1)), T * 0.9, 0.6, { cast: false });
}

/** A house they are taking apart: walls stripped to the studs on one side, half its roof only rafters, no door or window left in it, a ladder against it. */
export function tornHouse(b, { W, D, H }) {
  const wall = H * 0.56, tint = pick(b, [0xd8cdb4, 0xc4a488, 0xb8bcae, 0xcbb9a0]), w = W - 3, d = D - 3;
  b.box('concrete', 0, -6, 0, w * 2 + 2, 9, d * 2 + 2, { tint: 0xaaa69c });
  b.box('charred', 0, 2.4, 0, w * 2 - 4, 1, d * 2 - 4, { cast: false });
  for (const [x, z, alongX, whole] of [[0, -d, true, 0.9], [-w, 0, false, 0.8], [0, d, true, 0.36], [w, 0, false, 0.14]]) {
    const half = alongX ? w : d, n = Math.max(3, Math.round(half / 8));
    for (let i = 0; i < n; i++) {
      const s = -half + ((i + 0.5) * 2 * half) / n, at = alongX ? [x + s, z] : [x, z + s], long = (2 * half) / n;
      b.box('timber', at[0], 3, at[1], 2.4, wall - 3, 2.4, { tint: 0xa07c54 }); // the studs
      const gap = i % 3 === 1; // where a window or a door was
      if (!chance(b, whole)) continue;
      const put = (y, h) => b.box('siding', at[0], y, at[1], alongX ? long + 0.3 : 3, h, alongX ? 3 : long + 0.3, { tint });
      if (gap) { put(3, 11); put(wall - 8, 8); } else put(3, wall - 3 - (chance(b, 0.2) ? 10 : 0));
    }
    if (alongX) b.box('timber', x, wall - 1, z, w * 2, 3, 3.4, { tint: 0x8a6844 });
    else b.box('timber', x, wall - 1, z, 3.4, 3, d * 2, { tint: 0x8a6844 });
  }
  const rise = H - wall, n = 9;
  for (let i = 0; i <= n; i++) {
    const x = -w + (i * 2 * w) / n;
    for (const s of SIDES) if (i < 6 || s < 0 || chance(b, 0.5)) b.beam('timber', x, wall, s * (d + 4), x, H, 0, 2.6, { tint: 0x9a7650 });
  }
  b.beam('timber', -w, H, 0, w * 0.7, H, 0, 3, { tint: 0x8a6844 });
  const pitch = Math.atan2(rise, d + 4), slope = Math.hypot(rise, d + 4);
  b.box('shingle', -w * 0.45, wall + rise / 2 + 1, -(d + 4) / 2, w * 1.15, 2, slope, { rx: -pitch, tint: 0x5a4a44 });
  b.box('shingle', -w * 0.72, wall + rise / 2 + 1, (d + 4) / 2, w * 0.56, 2, slope, { rx: pitch, tint: 0x5a4a44 });
  for (const s of [-1.6, 1.6]) b.beam('wood', w * 0.2 + s * 3, 0, d + 22, w * 0.2 + s * 3, wall + 10, d + 3, 1.4, { tint: 0xb89a6a });
  for (let k = 1; k < 7; k++) b.beam('wood', w * 0.2 - 4.8, (k * (wall + 10)) / 7, d + 22 - (k * 19) / 7, w * 0.2 + 4.8, (k * (wall + 10)) / 7, d + 22 - (k * 19) / 7, 1, { tint: 0xb89a6a, cast: false });
  b.lamp(w * 0.6, wall - 4, 0, 5, { color: WARM, intensity: 0.9, distance: 1.1 });
  for (let i = 0; i < 6; i++) b.add('rubble', pick(b, b.chips), range(b, -0.7, 0.9) * w, 4, range(b, -0.7, 0.8) * d, 14, 8, 12, { ry: range(b, 0, 6), tint: 0x9a8a78 });
}

/** What waits to be carried to the line: boards and beams in a stack, a door on top, a barrow. */
function boards(b) {
  for (let y = 0; y < 4; y++) for (let i = 0; i < 4; i++) b.box('timber', lean(b, 3), 1 + y * 2.6, -9 + i * 6, 46, 2.2, 5, { ry: lean(b, 0.06), tint: pick(b, TIMBER), cast: y > 1 });
  b.box('wood', 4, 11.6, 0, 26, 1.6, 13, { ry: 0.3, tint: pick(b, DOORS) });
  b.box('metal', -34, 5, 10, 15, 7, 11, { rz: 0.2, tint: 0x4a7a5a });
  b.add('rubber', b.U.cyl8, -44, 3.6, 10, 7, 2.6, 7, { rx: HALF_PI });
}

const CLOTH = [0x4a6a8a, 0x8a5a3a, 0x5a6a4a, 0xb0a48a, 0x3a5a5a, 0x9a4a3a, 0xc09a4a], GEAR = [0x8a6a50, 0x4a7096, 0xa84a3a, 0x62785a, 0xb88a4a, 0x44444c, 0x8a749e, 0xb0a894];

/** What somebody sleeps under: a tarpaulin over a line or on poles, a hiking tent, blankets on cardboard; bags around it. Open toward +X. */
function shelter(b) {
  const tint = pick(b, CLOTH), kind = b.rand();
  if (kind < 0.45) { // a tarpaulin, low at the back
    const w = range(b, 15, 21), h = range(b, 20, 25);
    b.box('canvas', 0, h * 0.62, 0, 30, 0.7, w * 2, { rz: 0.42, tint });
    for (const s of SIDES) {
      b.beam('wood', 12, 0, s * (w - 1), 13, h, s * (w - 1), 1.2, { tint: 0x9a7a54 });
      b.beam('metalDark', 13, h, s * (w - 1), 25, 0, s * (w + 5), 0.35, { cast: false });
    }
    if (chance(b, 0.4)) b.box('canvas', -2, 0, w * (chance(b, 0.5) ? 1 : -1), 26, h * 0.5, 0.6, { tint: pick(b, CLOTH) });
  } else if (kind < 0.8) { // a ridge tent
    const l = range(b, 17, 22), h = range(b, 15, 19);
    for (const s of SIDES) b.box('canvas', 0, h * 0.5 - 0.5, s * 6.6, l * 2, 0.7, Math.hypot(h, 13), { rx: s * Math.atan2(h, 13), tint });
    b.beam('metalLight', -l, h, 0, l, h, 0, 0.8);
    b.add('canvas', b.U.box, -l, h * 0.3, 0, 0.6, h * 0.55, 11, { tint });
    if (chance(b, 0.5)) b.lamp(l - 6, h - 5, 0, 2, { color: WARM, intensity: 0.5, distance: 0.6, light: false });
  } else { // cardboard and blankets
    for (const z of [-7, 6]) b.box('canvas', 0, 0, z, 24, 1.6, 10, { ry: range(b, -0.15, 0.15), tint: pick(b, CLOTH), cast: false });
  }
  b.box('canvas', range(b, -4, 4), 0.2, range(b, -5, 5), 22, 1.8, 9, { ry: range(b, -0.2, 0.2), tint: pick(b, CLOTH), cast: false });
  for (let i = 0; i < 3; i++) b.box('canvas', range(b, -14, 16), 0, range(b, -16, 16), range(b, 5, 8), range(b, 4, 7), range(b, 3, 5), { ry: range(b, 0, 3), tint: pick(b, GEAR), cast: false });
}

/** A fire in an oil drum or between stones, a pot on it, crates to sit on, a line of washing now and then. */
function campfire(b) {
  if (chance(b, 0.45)) {
    b.cyl('rust', 0, 0, 0, 5, 13);
    b.add('fireGlow', b.U.cyl8, 0, 13.4, 0, 8, 1.6, 8, { cast: false });
    b.halo(0, 20, 0, 60, 0xff8a3a, 0.7);
  } else {
    for (let i = 0; i < 7; i++) b.add('stone', b.U.ball6, Math.cos(i * 0.9) * 8, 1, Math.sin(i * 0.9) * 8, 4.4, 3.4, 4.4);
    for (const a of [0.2, 1.3, 2.4]) b.box('charred', 0, 1, 0, 12, 2, 2.4, { ry: a });
    b.add('fireGlow', b.U.cone, 0, 5, 0, 6, 9, 6, { cast: false });
    for (const a of [0, 2.1, 4.2]) b.beam('metalDark', Math.cos(a) * 9, 0, Math.sin(a) * 9, 0, 21, 0, 0.8);
    b.add('metalDark', b.U.cyl8, 0, 12, 0, 8, 6, 8);
    b.halo(0, 9, 0, 56, 0xff8a3a, 0.7);
  }
  b.light(0, 18, 0, 0xff9a50, 1.5, 1.4);
  for (let i = 0; i < 5; i++) {
    const a = range(b, 0, 6.3);
    b.box('wood', Math.cos(a) * 24, 0, Math.sin(a) * 24, 8, 6, 8, { ry: a, tint: pick(b, TIMBER), cast: false });
  }
}

/** The aid post: a white tent with the cross on it, stretchers and boxes before it. */
function aid(b) {
  b.box('canvas', 0, 0, 0, 62, 24, 46, { tint: 0xe6e4da });
  b.add('canvas', b.U.gable, 0, 31, 0, 66, 15, 50, { tint: 0xf0eee4 });
  b.box('warmGlow', 31.4, 1, 0, 0.8, 20, 17, { glow: 0.9, cast: false });
  for (const s of SIDES) for (const [w, h] of [[14, 4.4], [4.4, 14]]) b.box('medical', 0, 14 - h / 2, s * 23.6, w, h, 0.8, { cast: false });
  for (const [w, h] of [[11, 3.4], [3.4, 11]]) b.box('medical', 31.8, 32 - h / 2, 0, 0.8, h, w, { cast: false });
  for (const z of [-20, 18, 34]) {
    b.box('canvas', 48, 6, z, 26, 1.6, 9, { tint: 0xcfd4cc });
    for (const x of [38, 58]) b.box('metalLight', x, 0, z, 1.4, 6, 9, { cast: false });
  }
  for (let i = 0; i < 5; i++) b.box('paint', 40 + i * 3, 0, -34 + i * 2, 9, 7, 8, { ry: range(b, 0, 1), tint: 0xe8e4d8, cast: false });
  b.lamp(36, 24, 14, 4, { color: COLD, intensity: 1.1, distance: 1.2 });
}

/** A table where names are taken down, a board with lists, a lamp, tape to stand along. */
function desk(b) {
  b.box('wood', 0, 9, 0, 13, 1.4, 44, { tint: 0x9a7a54 });
  for (const z of [-20, 20]) b.box('metalDark', 0, 0, z, 10, 9, 1.4);
  for (const z of [-12, 2, 14]) b.box('paint', range(b, -2, 2), 10.4, z, 7, 1, 5, { tint: 0xf0eee0, ry: range(b, -0.4, 0.4), cast: false });
  b.box('wood', -14, 6, 0, 2, 26, 46, { tint: 0x7a6248 });
  for (let i = 0; i < 9; i++) b.box('paint', -12.6, 10 + (i % 3) * 7, -18 + Math.floor(i / 3) * 15 + range(b, -2, 2), 0.6, 6, 10, { tint: 0xe8e4d4, rx: range(b, -0.08, 0.08), cast: false });
  b.lamp(-10, 36, 0, 4, { color: WARM, intensity: 1.2, distance: 1.2 });
  for (const z of [-26, 26]) for (let x = 14; x < 110; x += 24) {
    b.beam('metalLight', x, 0, z, x, 13, z, 1);
    b.box('hazard', x + 12, 11, z, 24, 1.6, 0.5, { cast: false });
  }
}

/** A tank of water on a trailer, taps along it, canisters in line. */
function cistern(b) {
  b.add('metal', b.U.cyl, 0, 17, 0, 19, 46, 19, { rz: HALF_PI, tint: 0x8fa8b0 });
  b.box('metalDark', 0, 5, 0, 52, 4, 15);
  for (const x of [-15, 15]) for (const z of SIDES) b.add('rubber', b.U.cyl8, x, 4, z * 9, 9, 3.6, 9, { rx: HALF_PI });
  b.box('paint', 0, 15, 9.8, 26, 7, 0.6, { tint: 0x2a6a9a, cast: false });
  for (let i = 0; i < 9; i++) b.box('paint', -24 + i * 6.4, 0, 20 + range(b, -2, 5), 4, 7, 5, { tint: pick(b, [0x2a6a9a, 0xd8d4c8, 0x9a3a2a]), ry: range(b, 0, 1), cast: false });
}

const suitcase = (b, x, z, a, y = 0) => {
  const w = range(b, 7, 11), h = range(b, 6, 8), tint = pick(b, GEAR);
  b.box('canvas', x, y, z, w, h, 3.4, { ry: a, tint });
  b.box('metalDark', x, y + h, z, 3, 1, 0.8, { ry: a, cast: false });
};
/** What people could not take along, one thing or a few of them. */
const LEFT = [
  (b) => suitcase(b, 0, 0, 0),
  (b) => { suitcase(b, -4, 0, 0.3); suitcase(b, 5, 3, -0.5); if (chance(b, 0.5)) suitcase(b, 1, -5, 1.2); },
  (b) => { // one that burst open, its clothes around it
    b.box('canvas', 0, 0, 0, 12, 1.6, 9, { tint: pick(b, GEAR), cast: false });
    b.box('canvas', -6, 3, 0, 1.4, 8, 9, { rz: 0.4, tint: pick(b, GEAR) });
    for (let i = 0; i < 6; i++) b.box('canvas', range(b, -5, 20), 0.2, range(b, -12, 12), range(b, 4, 8), 0.8, range(b, 3, 6), { ry: range(b, 0, 3), tint: pick(b, [...CLOTH, 0xe0dcd0, 0xc86a7a]), cast: false });
  },
  (b) => { // a rucksack
    b.box('canvas', 0, 0, 0, 6, 9, 5, { rz: 0.2, tint: pick(b, CLOTH) });
    b.add('canvas', b.U.cyl8, 0, 10, 0, 3.4, 7, 3.4, { rx: HALF_PI, tint: pick(b, CLOTH) });
  },
  (b) => { for (let i = 0; i < 4; i++) b.box('wood', range(b, -7, 7), i > 2 ? 6 : 0, range(b, -6, 6), range(b, 7, 10), 6, range(b, 6, 9), { ry: range(b, 0, 2), tint: 0xb08a5a, cast: i < 2 }); },
  (b) => { // a pram, its hood up
    for (const x of [-4, 4]) for (const z of SIDES) b.add('rubber', b.U.cyl8, x, 2.4, z * 3.4, 4.8, 0.9, 4.8, { rx: HALF_PI });
    b.box('canvas', 0, 5, 0, 11, 5, 6.4, { tint: 0x2f3a5a });
    b.add('canvas', b.U.dome, -3, 9, 0, 7, 6, 6.8, { tint: 0x2f3a5a });
    b.beam('metalLight', 5, 9, 0, 10, 13, 0, 0.8);
  },
  (b) => { // a bicycle on its side or against nothing
    const down = chance(b, 0.6) ? HALF_PI * 0.94 : 0.1;
    b.add('metalDark', b.U.torus, -6, down > 1 ? 1 : 4.6, 0, 9, 9, 5, { rx: down });
    b.add('metalDark', b.U.torus, 7, down > 1 ? 1 : 4.6, 0, 9, 9, 5, { rx: down });
    const y = down > 1 ? 1.4 : 7, z = down > 1 ? 5 : 0, tint = pick(b, [0xb8402a, 0x2a7a8a, 0xd0a83a]);
    b.beam('paint', -6, down > 1 ? 1 : 4.6, 0, 0, y + 1, z, 0.9, { tint });
    b.beam('paint', 0, y + 1, z, 7, down > 1 ? 1 : 4.6, 0, 0.9, { tint });
    b.beam('paint', 0, y + 1, z, 5, y + 2, z + 1, 0.9, { tint });
  },
  (b) => { // a bear and a ball
    b.add('canvas', b.U.ball6, 0, 2.2, 0, 3.6, 4.2, 3.4, { tint: 0x9a6a3a, cast: false });
    b.add('canvas', b.U.ball6, 0, 5, 0.2, 2.8, 2.8, 2.8, { tint: 0x9a6a3a, cast: false });
    for (const s of SIDES) b.add('canvas', b.U.ball6, 1.6, 1, s * 1.6, 3, 1.4, 1.4, { tint: 0x8a5a30, cast: false });
    b.add('paint', b.U.ball6, 9, 1.8, 4, 3.6, 3.6, 3.6, { tint: 0xd04030, cast: false });
  },
  (b) => { b.box('metalLight', 0, 3, 0, 15, 1.2, 8); b.beam('metalLight', 7, 3, 0, 11, 15, 0, 1); suitcase(b, -2, 0, HALF_PI, 4.2); suitcase(b, 3, 0, HALF_PI, 4.2); }, // a trolley
];
const leftbehind = (b) => pick(b, LEFT)(b);

/** What stands open and burns on a car nobody came back to. */
function leftcar(b, { style }) {
  const s = chance(b, 0.5) ? 1 : -1;
  if (chance(b, 0.7)) b.box('metalDark', 6, 5, s * 14, 11, 8, 1, { ry: s * 0.9, tint: 0x6a7078, cast: false });
  if (chance(b, 0.35)) { b.box('metalDark', -20, 14, 0, 10, 1, 16, { rz: 0.9, tint: 0x5a6068, cast: false }); suitcase(b, -29, 4, 0.6); }
  if (style !== 'lit') return;
  for (const z of SIDES) {
    b.halo(22, 7, z * 7, 20, 0xffecc0, 0.55);
    b.coneTo(22, 7, z * 7, 150, 0, z * 16, 26);
    b.halo(-22, 8, z * 7, 9, 0xff3020, 0.5);
  }
}

export const NEWFIELD_DECOR = { shed, platform, buffer, boards, shelter, campfire, aid, desk, cistern, leftbehind, leftcar };
