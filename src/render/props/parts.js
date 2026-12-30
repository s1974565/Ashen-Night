// Shared modelling parts used by the kind modules: wall faces, windows, doors, roofs, lattices, roof clutter.
// All take the builder `b` in its current local frame (origin on the ground, +X = front).
import { lerp } from '../../core/math.js';
import { ashOnFlat, ashOnSlope } from './drifts.js';

export const HALF_PI = Math.PI / 2;

/** The four walls of a W x D (half sizes) footprint: [centre x, centre z, half length, yaw for a +Z-facing plane, normal x, normal z]. */
export function walls(W, D) {
  return [[W, 0, D, HALF_PI, 1, 0], [-W, 0, D, -HALF_PI, -1, 0], [0, D, W, 0, 0, 1], [0, -D, W, Math.PI, 0, -1]];
}

/** Pick from a list with the builder's deterministic random. */
export const pick = (b, list) => list[Math.floor(b.rand() * list.length) % list.length];
export const range = (b, a, c) => a + (c - a) * b.rand();
export const chance = (b, p) => b.rand() < p;

/** Muted tint for natural stone. */
export function stoneTint(b, warm = 0) {
  const v = range(b, 0.78, 1), w = warm + range(b, -0.05, 0.05);
  const ch = (k) => Math.round(Math.max(0, Math.min(1, k)) * 255);
  return (ch(v + w) << 16) | (ch(v) << 8) | ch(v - w);
}

/**
 * One window pane (lit-able glass drawn by the shader) with a sill, set into a wall facing (nx, nz) at (x, z).
 * o {shutters: surface name, tint, frame: surface, box: flower box}.
 */
export function pane(b, x, y, z, w, h, ry, nx, nz, o = {}) {
  b.add(o.surf ?? 'window', b.U.plane, x + nx * 0.6, y + h / 2, z + nz * 0.6, w, h, 1, { ry, cast: false, tint: o.paneTint, glow: o.glow });
  const ax = Math.abs(nz), az = Math.abs(nx);
  b.box(o.frame ?? 'paint', x + nx * 0.9, y - 1.4, z + nz * 0.9, ax * (w + 2.4) + az * 1.6, 1.4, az * (w + 2.4) + ax * 1.6,
    { tint: o.frameTint ?? 0xd8d2c6, cast: false });
  if (o.lintel) b.box(o.lintel, x + nx * 0.8, y + h, z + nz * 0.8, ax * (w + 4) + az * 1.6, 2.2, az * (w + 4) + ax * 1.6, { cast: false });
  if (o.shutters) {
    for (const s of [-1, 1]) {
      const off = s * (w / 2 + 3);
      b.box(o.shutters, x + nx * 0.9 + ax * off, y - 0.5, z + nz * 0.9 + az * off, ax * 5 + az * 0.8, h + 1,
        az * 5 + ax * 0.8, { tint: o.shutterTint, cast: false });
    }
  }
  if (o.box) b.box('wood', x + nx * 2.5, y - 5, z + nz * 2.5, ax * w + az * 4, 3.5, az * w + ax * 4, { tint: 0x9a6a4a, cast: false });
}

/** Rows of panes on every wall of a footprint between floors; skips a door gap on the +X wall when o.door. */
export function paneRows(b, W, D, floors, floorH, o = {}) {
  const sp = o.spacing ?? 26, w = o.w ?? 11, h = o.h ?? 14, sill = o.sill ?? 9, y0 = o.y0 ?? 0;
  for (const [cx, cz, half, ry, nx, nz] of walls(W, D)) {
    if (o.only && !o.only.includes(nx * 2 + nz)) continue;
    const n = Math.max(1, Math.floor((half * 2 - 8) / sp));
    for (let f = 0; f < floors; f++) for (let c = 0; c < n; c++) {
      const t = ((c + 0.5) / n) * 2 - 1, off = t * (half - 4) * (n > 1 ? 1 : 0);
      if (o.door && nx > 0 && f === 0 && Math.abs(off) < (o.doorGap ?? 14)) continue;
      pane(b, cx + Math.abs(nz) * off, y0 + f * floorH + sill, cz + Math.abs(nx) * off, w, h, ry, nx, nz, o);
    }
  }
}

/** Door on a wall facing (nx, nz), with a small lamp above. */
export function door(b, x, z, ry, nx, nz, o = {}) {
  const w = o.w ?? 10, h = o.h ?? 21;
  b.add(o.surf ?? 'plank', b.U.plane, x + nx * 0.7, (o.y ?? 0) + h / 2, z + nz * 0.7, w, h, 1, { ry, tint: o.tint ?? 0x7a5236, cast: false });
  const ax = Math.abs(nz), az = Math.abs(nx);
  b.box('paint', x + nx * 1, (o.y ?? 0) + h, z + nz * 1, ax * (w + 3) + az * 2, 2, az * (w + 3) + ax * 2, { tint: 0xcfc8bc, cast: false });
  if (o.lamp !== false) {
    b.lamp(x + nx * 3.5 + ax * (w / 2 + 3), (o.y ?? 0) + h + 3, z + nz * 3.5 + az * (w / 2 + 3), 2.2, { intensity: 0.55, distance: 0.6, haloScale: 6 });
  }
}

/** Gable roof over W x D from y0 rising `rise`; ridge along X unless alongZ. Overhang pads the eaves. */
export function gableRoof(b, surf, W, D, y0, rise, o = {}) {
  const ov = o.overhang ?? 4, along = o.alongZ ? { ry: HALF_PI } : {};
  const sx = (o.alongZ ? D : W) * 2 + ov * 2, sz = (o.alongZ ? W : D) * 2 + ov * 2;
  b.add(surf, o.hip ? b.U.hip : b.U.gable, 0, y0 + rise / 2, 0, sx, rise, sz, { tint: o.tint, ...along });
  if (!o.hip) {
    const slopes = () => { for (const s of [-1, 1]) ashOnSlope(b, sx, [y0 + rise, 0], [y0, (s * sz) / 2]); };
    if (o.alongZ) b.sub(0, 0, 0, HALF_PI, slopes);
    else slopes();
  }
  // fascia boards under the eaves
  if (o.fascia !== false) {
    const fw = (o.alongZ ? W : D) + ov, fl = (o.alongZ ? D : W) + ov;
    for (const s of [-1, 1]) {
      if (o.alongZ) b.box('paint', s * fw, y0 - 1.5, 0, 1.5, 2.5, fl * 2, { tint: o.fasciaTint ?? 0xd6d0c4, cast: false });
      else b.box('paint', 0, y0 - 1.5, s * fw, fl * 2, 2.5, 1.5, { tint: o.fasciaTint ?? 0xd6d0c4, cast: false });
    }
  }
}

/** Brick chimney stack with a cap, standing on the roof at local (x, z) from y0 to y1. */
export function chimneyStack(b, x, z, y0, y1, o = {}) {
  const s = o.size ?? 7;
  b.box(o.surf ?? 'brick', x, y0, z, s, y1 - y0, s, { tint: o.tint });
  b.box('concreteDark', x, y1, z, s + 2, 1.6, s + 2);
  if (o.pots !== false) b.cyl('rust', x, y1 + 1.6, z, 1.4, 3.5, { tint: 0x9a6a50 });
}

/** Flat-roof clutter: parapet, AC units, vents, water tank, antenna. */
export function flatRoof(b, W, D, y, o = {}) {
  const p = o.parapet ?? 4;
  ashOnFlat(b, W - 1.5, D - 1.5, y);
  if (p > 0) {
    for (const s of [-1, 1]) {
      b.box(o.surf ?? 'concreteDark', 0, y, s * (D - 1), W * 2 + 1, p, 2.5, { tint: o.tint, cast: false });
      b.box(o.surf ?? 'concreteDark', s * (W - 1), y, 0, 2.5, p, D * 2 + 1, { tint: o.tint, cast: false });
    }
  }
  const units = o.units ?? Math.min(6, Math.max(1, Math.round((W * D) / 1800)));
  for (let i = 0; i < units; i++) {
    const x = range(b, -0.65, 0.65) * W, z = range(b, -0.65, 0.65) * D;
    if (chance(b, 0.6)) {
      b.box('metalLight', x, y, z, range(b, 9, 16), range(b, 5, 8), range(b, 8, 13), { cast: false });
      b.cyl('metalDark', x, y + 6, z, 2.6, 1.2, { cast: false });
    } else b.cyl('metal', x, y, z, range(b, 1.5, 3), range(b, 5, 10), { cast: false });
  }
  if (o.tank) {
    const x = -W * 0.5, z = D * 0.4;
    for (const [lx, lz] of [[-4, -4], [4, -4], [-4, 4], [4, 4]]) b.beam('metalDark', x + lx, y, z + lz, x + lx * 0.8, y + 10, z + lz * 0.8, 1.2);
    b.cyl('wood', x, y + 10, z, 7, 12, { tint: 0x8a6a4a });
    b.add('roofMetal', b.U.cone6, x, y + 24, z, 15, 4, 15);
  }
  if (o.antenna) antenna(b, W * 0.55, y, -D * 0.5, o.antenna);
}

/** Mast with cross bars and a blinking light on top. */
export function antenna(b, x, y, z, h) {
  b.beam('metalDark', x, y, z, x, y + h, z, 1.3);
  for (let t = 0.3; t < 0.95; t += 0.22) b.beam('metalDark', x - 4, y + h * t, z, x + 4, y + h * t, z, 0.7);
  b.blink(x, y + h + 1.5, z, 2.2);
}

/** Four-legged tapered lattice from half-width a0 at y0 to a1 at y1. */
export function lattice(b, surf, a0, a1, y0, y1, sections, t, o = {}) {
  const corners = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
  for (let s = 0; s < sections; s++) {
    const ya = lerp(y0, y1, s / sections), yb = lerp(y0, y1, (s + 1) / sections);
    const aa = lerp(a0, a1, s / sections), ab = lerp(a0, a1, (s + 1) / sections);
    for (let c = 0; c < 4; c++) {
      const [px, pz] = corners[c], [qx, qz] = corners[(c + 1) % 4];
      b.beam(surf, px * aa, ya, pz * aa, px * ab, yb, pz * ab, t * 1.6, o);
      b.beam(surf, px * aa, ya, pz * aa, qx * ab, yb, qz * ab, t, o);
      if (!o.single) b.beam(surf, qx * aa, ya, qz * aa, px * ab, yb, pz * ab, t, o);
      b.beam(surf, px * ab, yb, pz * ab, qx * ab, yb, qz * ab, t, o);
    }
  }
}

/** Flat lattice girder between two points (top and bottom chords with diagonals), depth `h` downward. */
export function truss(b, surf, ax, ay, az, bx, by, bz, h, n, t) {
  b.beam(surf, ax, ay, az, bx, by, bz, t * 1.5);
  b.beam(surf, ax, ay - h, az, bx, by - h, bz, t * 1.5);
  for (let i = 0; i < n; i++) {
    const t0 = i / n, t1 = (i + 1) / n;
    const x0 = lerp(ax, bx, t0), y0 = lerp(ay, by, t0), z0 = lerp(az, bz, t0), x1 = lerp(ax, bx, t1), y1 = lerp(ay, by, t1), z1 = lerp(az, bz, t1);
    b.beam(surf, x0, y0, z0, x1, y1 - h, z1, t);
    b.beam(surf, x1, y1, z1, x1, y1 - h, z1, t);
  }
}

/** Ladder of two rails and rungs between local heights, against a wall (along X at offset z). */
export function ladder(b, x, z, y0, y1, o = {}) {
  const w = o.w ?? 5;
  for (const s of [-1, 1]) b.beam('metalDark', x, y0, z + s * w / 2, x, y1, z + s * w / 2, 0.8);
  for (let y = y0 + 4; y < y1; y += 5) b.beam('metalDark', x, y, z - w / 2, x, y, z + w / 2, 0.6);
}

/** Striped canvas awning over a wall facing (nx, nz): wedge sloping down and out. */
export function awning(b, x, y, z, len, depth, nx, nz, tint) {
  b.add('canvas', b.U.wedge, x + nx * depth / 2, y, z + nz * depth / 2, len, 6, depth, { ry: Math.atan2(nx, nz), tint, cast: false });
}

/** Neon glyph board: dark backing, glowing strokes, halo and light. Board faces +X locally at (x, y, z) with width w (along Z). */
export function neonBoard(b, x, y, z, w, h, color, o = {}) {
  b.box('metalDark', x, y, z, 2.5, h, w, { cast: false });
  const glyphs = Math.max(2, Math.round(w / (h * 0.8)));
  const cell = w / glyphs;
  for (let g = 0; g < glyphs; g++) {
    const cz = z - w / 2 + (g + 0.5) * cell;
    const n = 2 + Math.floor(b.rand() * 3);
    for (let i = 0; i < n; i++) {
      const horiz = b.rand() < 0.5, off = range(b, -0.3, 0.3) * h, len = range(b, 0.35, 0.7) * Math.min(cell, h);
      b.add('neon', b.U.box, x + 1.6, y + h / 2 + (horiz ? off : 0), cz + (horiz ? 0 : off * 0.6), 0.8, horiz ? 1.1 : len,
        horiz ? len : 1.1, { tint: color, cast: false });
    }
  }
  b.box('neon', x + 1.4, y + 0.6, z, 0.6, 0.9, w - 2, { tint: color, cast: false });
  b.halo(x + 5, y + h / 2, z, Math.max(w, h) * (o.halo ?? 1), color, 0.32);
  if (o.light !== false) b.light(x + 8, y + h / 2, z, color, 0.55, 0.8);
}
