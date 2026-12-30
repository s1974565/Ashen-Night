// The power complex on the second night (WORKS, sim/worldgen/works.js): the wall its people put together in a day out of what lay about, a different stretch of it every few steps: shells of old
// turbines, lengths of pipe, tanks of transformers, rotors, and plate from the repair store over every gap, welded to girders and propped from behind. And what they are still building behind it:
// the finished steel of the inner line, banks of earth, the machines that do it (worksite.js). A piece of wall is modelled along X, its outer face toward -Z.
import { HALF_PI, chance, pick, range, truss } from './parts.js';

const SIDES = [-1, 1], TAU = Math.PI * 2;
const PLATE = [0x8f979c, 0x7d8a90, 0x9a5a44, 0x8a9088, 0xa39a86, 0x6f7a80], SHELL = [0x6f9184, 0x7f949c, 0xb3aa92, 0x64808c], PIPE = [0xb9b2a0, 0x8a959a, 0xb06a3c, 0x7f9a90];

/** A seam welded in a hurry: a dark, scaly line in a band the heat has coloured; the last ones still glow. */
function seam(b, x, y0, z, h, o = {}) {
  b.box('rust', x, y0, z, 4.2, h, 0.5, { cast: false, ...o });
  b.box('charred', x, y0, z, 1.3, h, 1.4, { cast: false, ...o });
  if (chance(b, 0.16)) b.box('fireGlow', x, y0 + h * range(b, 0.1, 0.5), z + Math.sign(z) * 0.4, 1, h * 0.3, 1.2, { glow: 0.7, cast: false, ...o });
}

/** Plates of all sizes set side by side from x0 to x1 so that nothing shows between them, each welded to the next. */
function plates(b, x0, x1, H, z = 0) {
  for (let x = x0; x < x1 - 2;) {
    const w = Math.min(x1 - x, range(b, 20, 38)), h = H * range(b, 0.86, 1.1), off = z + range(b, -1.4, 1.4), tint = pick(b, PLATE);
    b.box(chance(b, 0.28) ? 'corrugated' : 'metal', x + w / 2, -3, off, w + 3, h + 3, 2, { tint, rz: range(b, -0.025, 0.025) });
    if (chance(b, 0.4)) b.box('metal', x + w * range(b, 0.35, 0.65), h * range(b, 0.1, 0.45), off + 1.6, w * range(b, 0.4, 0.62), h * range(b, 0.3, 0.45), 1, { tint: pick(b, PLATE), rz: range(b, -0.1, 0.1), cast: false }); // a patch on it
    if (chance(b, 0.3)) b.box('hazard', x + w / 2, h * 0.8, off + 1.3, w * 0.8, 3, 0.4, { cast: false });
    x += w;
    if (x < x1 - 2) for (const s of SIDES) seam(b, x, 0, off + s * 1.3, h * 0.92);
  }
}

/** The outer half and the inner half of a steam turbine's casing, bolted back together and lying in the line: ribs, flanges with their bolts, stubs where the steam went in. */
function casings(b, L, H) {
  let x = -L + 4;
  while (x < L - 16) {
    const len = Math.min(L - 3 - x, range(b, 44, 62)), d = range(b, 0.94, 1.08) * H, y = d * 0.46, mid = x + len / 2, tint = pick(b, SHELL);
    b.add('metal', b.U.cyl, mid, y, 0, d, len - 4, d, { rz: HALF_PI, tint });
    b.box('metal', mid, y - 1.8, 0, len - 6, 3.6, d + 9, { tint });
    for (let u = x + 6; u < x + len - 5; u += 7) for (const s of SIDES) b.cyl('metalDark', u, y + 1.8, s * (d / 2 + 2.4), 1.1, 2.4, { cast: false });
    for (const u of [x + 3, x + len * 0.36, x + len * 0.68, x + len - 3]) b.add('metal', b.U.cyl, u, y, 0, d + 4, 3, d + 4, { rz: HALF_PI, tint: 0x5a6a6c });
    b.add('charred', b.U.cyl, mid, y, 0, d * 0.72, len - 1, d * 0.72, { rz: HALF_PI, cast: false });
    const u = x + len * range(b, 0.42, 0.6);
    b.cyl('metal', u, y + d * 0.36, d * 0.2, 5, d * 0.24, { tint });
    b.cyl('metalDark', u, y + d * 0.58, d * 0.2, 7, 2);
    for (const s of [-0.3, 0.3]) b.box('timber', mid + s * len, 0, d * 0.44, 7, 6, 9, { cast: false }); // chocks
    x += len;
  }
  plates(b, -L, L, H * 0.5, -H * 0.46);
}

/** Lengths of the cooling mains, two and one on top, chained to stakes. */
function pipes(b, L, H) {
  const d = H * 0.56;
  for (const [y, z] of [[d / 2, d * 0.52], [d / 2, -d * 0.52], [d * 1.36, 0]]) {
    const cut = range(b, -0.4, 0.4) * L, tint = pick(b, PIPE);
    for (const [x0, x1] of [[-L + 1, cut - 1.5], [cut + 1.5, L - 1]]) {
      b.add('metal', b.U.cyl, (x0 + x1) / 2, y, z, d, x1 - x0, d, { rz: HALF_PI, tint });
      for (const x of [x0 + 2, x1 - 2]) b.add('metalDark', b.U.cyl, x, y, z, d + 4, 3, d + 4, { rz: HALF_PI, tint: 0x8a8680 });
      b.add('charred', b.U.cyl, (x0 + x1) / 2, y, z, d * 0.8, x1 - x0 + 0.8, d * 0.8, { rz: HALF_PI, cast: false });
    }
  }
  for (const x of [-0.62, 0, 0.62]) {
    for (const s of SIDES) {
      b.beam('metalLight', x * L, -4, s * (d * 1.12), x * L, H * 0.92, s * d * 0.86, 2.4);
      b.beam('metalDark', x * L + 3, d * 1.7, 0, x * L + 3, d * 0.6, s * (d * 1.06), 0.9, { cast: false });
    }
  }
}

/** Emptied tanks of old transformers side by side, their cooling ribs still on, plate over the gaps. */
function housings(b, L, H) {
  plates(b, -L, L, H * 0.96);
  for (let x = -L + 5; x < L - 26;) {
    const w = Math.min(L - 4 - x, range(b, 34, 46)), h = H * range(b, 0.86, 1), tint = pick(b, [0x6f7f86, 0x7f8c84, 0x5f7480]), mid = x + w / 2;
    b.box('metal', mid, 0, 0, w - 5, h, 20, { tint });
    b.box('metalDark', mid, h, 0, w - 2, 2, 23, { tint: 0x7a8488 });
    for (let u = x + 6; u < x + w - 5; u += 5.5) for (const s of SIDES) b.box('metal', u, h * 0.12, s * 13, 1.4, h * 0.7, 6, { tint });
    for (const u of [0.28, 0.5, 0.72]) if (chance(b, 0.6)) b.cyl('ceramic', x + w * u, h + 2, range(b, -4, 4), 1.8, range(b, 3, 9), { tint: 0x8a5a48 });
    x += w;
  }
}

/** Rotors out of the store, taller than a man, stood up against the plate and welded to it. */
function rotors(b, L, H) {
  plates(b, -L, L, H);
  for (let x = -L + 22; x < L - 14; x += range(b, 40, 46)) {
    const r = range(b, 0.44, 0.52) * H, y = r + 1, z = 7;
    b.add('steel', b.U.cyl, x, y, z, r * 1.3, 3.4, r * 1.3, { rx: HALF_PI, tint: 0xb4babd });
    b.add('metalDark', b.U.cyl, x, y, z, r * 0.62, 8, r * 0.62, { rx: HALF_PI });
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * TAU;
      b.box('steel', x + Math.cos(a) * r * 0.82, y + Math.sin(a) * r * 0.82 - 0.9, z, r * 0.36, 1.8, 3, { rz: a, rx: 0.5, tint: 0xaab2b6, cast: false });
    }
    b.add('metal', b.U.torus, x, y, z, r * 2.2, r * 2.2, 5, { tint: 0x8a9296 });
    b.box('metalDark', x, 0, z + 3, r * 1.1, 3, 6);
    seam(b, x - r * 0.9, 2, z + 1.5, H * 0.3);
    seam(b, x + r * 0.9, 2, z + 1.5, H * 0.3);
  }
}

/** A piece of the outer wall: one of the above between two girders, gantry beams propping it, here and there a work light. */
function plant(b, L, T, H, damage) {
  const make = pick(b, [casings, pipes, housings, rotors, plateRun, casings, plateRun]);
  make(b, L, H);
  for (const s of SIDES) {
    b.box('metal', s * L, -4, 0, 2, H + range(b, 7, 11), 11, { tint: 0x7c5a48 });
    for (const z of [-5.6, 5.6]) b.box('metal', s * L, -4, z, 9, H + 8, 1.6, { tint: 0x7c5a48 });
  }
  for (const u of make === plateRun ? [-0.6, 0.05, 0.62] : [-0.45, 0.5]) {
    const x = (u + range(b, -0.1, 0.1)) * L, out = range(b, 26, 34);
    truss(b, 'metal', x, H * range(b, 0.78, 0.95), T, x + range(b, -7, 7), 1, T + out, 6, 5, 1.2);
    b.box('hazard', x, 0, T + out, 14, 3, 8, { ry: range(b, -0.3, 0.3), cast: false });
  }
  if (chance(b, 0.42)) { // a light on a stand, turned to the seams
    const x = range(b, -0.4, 0.4) * L, z = T + 46;
    for (const a of [0, 2.1, 4.2]) b.beam('metalDark', x, 26, z, x + Math.cos(a) * 9, 0, z + Math.sin(a) * 9, 1);
    b.box('hazard', x, 26, z, 9, 5, 3);
    b.lamp(x, 29, z - 2.4, 3.4, { color: 0xfff0cc, intensity: 1.3, distance: 1.1 });
    b.coneTo(x, 29, z - 3, x, 8, T, 24);
  }
  if (chance(b, 0.25)) for (let i = 0; i < 3; i++) b.box('metal', range(b, -0.3, 0.3) * L, i * 2, T + 22, 26, 2, 14, { ry: range(b, -0.5, 0.5), tint: pick(b, PLATE), cast: i === 2 }); // what was left over
}

/** Nothing but plate, two layers of it. */
function plateRun(b, L, H) {
  plates(b, -L, L, H * 0.98, -2);
  for (let x = -L + 14; x < L; x += range(b, 30, 46)) plates(b, x, Math.min(L, x + range(b, 14, 24)), H * range(b, 0.5, 0.8), 1.6);
  for (const y of [0.34, 0.74]) b.box('metal', 0, H * y, 3.4, L * 2, 4.5, 3.4, { tint: 0x7c5a48 });
}

/** The road's gate: two sheets as high as the wall, welded shut tonight, girders across, sandbags at the foot. */
function plantgate(b, L, T, H) {
  for (const s of SIDES) {
    b.box('corrugated', s * L * 0.49, 0, 0, L * 0.96, H + 6, 4, { tint: 0xa84a34 });
    b.box('hazard', s * L * 0.49, H * 0.5, 2.6, L * 0.9, 5, 0.8, { cast: false });
    b.box('metalDark', s * L, -4, 0, 9, H + 18, 14);
    b.lamp(s * L, H + 16, 6, 3.2, { color: 0xffd9a0, intensity: 1 });
    b.beam('metal', s * L * 0.9, 2, T, -s * L * 0.1, H, T, 5, { tint: 0x7c5a48 });
  }
  seam(b, 0, 0, 2.4, H + 4);
  for (const y of [0.25, 0.8]) b.box('metal', 0, H * y, T - 3, L * 2, 6, 5, { tint: 0x7c5a48 });
  for (let x = -L + 8; x < L; x += 13) b.box('sandbag', x, 0, T + 8, 13.5, 7, 12, { ry: range(b, -0.1, 0.1) });
}

/** The inner line as it is meant to be: ribbed plate in a frame, primed, all of one height. */
function inner(b, L, T, H) {
  b.box('metal', 0, -3, -2, L * 2, H + 3, 3, { tint: 0xa56a54 });
  for (let x = -L + 7; x < L; x += 14) b.box('metal', x, 0, 1.2, 2.4, H - 2, 4, { tint: 0x94604c });
  for (const y of [0, H * 0.5, H - 3]) b.box('metal', 0, y, 1, L * 2, 3, 5, { tint: 0x8a5a48 });
  b.box('hazard', 0, H, -1, L * 2, 2, 5, { cast: false });
  for (const s of SIDES) {
    b.box('metalDark', s * (L - 1), -4, 0, 5, H + 8, 9);
    b.beam('metalDark', s * (L - 8), H * 0.82, 3, s * (L - 8), 0, T + 20, 3);
    b.box('concreteDark', s * (L - 8), 0, T + 20, 9, 4, 9);
  }
}

/** Earth pushed up and beaten flat, planks to hold its back. */
function bank(b, L, D, H) {
  for (let i = 0; i < 4; i++) b.add('soil', pick(b, b.rocks), (i - 1.5) * L * 0.55, H * 0.32, range(b, -4, 4), L * 1.05, H * range(b, 1.3, 1.6), D * 2.1, { ry: range(b, 0, 6), tint: pick(b, [0xb8a48c, 0xa08c76, 0xc4b096]) });
  for (let x = -L + 5; x < L; x += 10) b.box('plank', x, -2, D * 0.86, 10.4, H * range(b, 0.5, 0.66), 2, { rx: -0.14, tint: pick(b, [0xffffff, 0xd8c8b0]) });
  for (const u of [-0.6, 0.1, 0.7]) b.beam('timber', u * L, 0, D * 1.15, u * L, H * 0.7, D * 0.8, 3);
}

/** The carrier of a mobile crane, on its outriggers; its boom belongs to the site (worksite.js). */
function rigcrane(b, L, T) {
  b.box('metalDark', 0, 6, 0, L * 1.96, 5, T * 1.5);
  b.box('paint', -L * 0.1, 11, 0, L * 1.5, 6, T * 1.7, { tint: 0xd8a62c });
  b.box('paint', L * 0.8, 7, 0, L * 0.36, 17, T * 1.7, { tint: 0xd8a62c });
  b.box('glass', L * 0.86, 15, 0, L * 0.26, 6, T * 1.74, { cast: false });
  b.box('paint', -L * 0.3, 17, 0, L * 0.8, 13, T * 1.2, { tint: 0xc89a28 });
  b.box('metalDark', -L * 0.78, 17, 0, L * 0.26, 12, T * 1.5);
  b.box('hazard', -L * 0.78, 12, 0, L * 0.3, 3, T * 1.76, { cast: false });
  for (const x of [-0.7, -0.35, 0.3, 0.68]) for (const s of SIDES) b.add('rubber', b.U.cyl, x * L, 6, s * T * 0.8, 12, 5, 12, { rx: HALF_PI });
  for (const x of [-0.95, 0.42]) for (const s of SIDES) {
    b.beam('paint', x * L, 9, 0, x * L, 9, s * T * 2, 3.4, { tint: 0xd8a62c });
    b.beam('metalLight', x * L, 9, s * T * 2, x * L, 1, s * T * 2, 2.4);
    b.box('metalDark', x * L, 0, s * T * 2, 8, 1.6, 8);
  }
  for (const s of SIDES) b.lamp(L + 0.5, 10, s * T * 0.6, 2, { color: 0xfff1c8, intensity: 0.5, light: s > 0 });
  b.halo(-L * 0.3, 33, 0, 16, 0xffa030, 0.8);
}

/** By the style of the wall: fn(b, half length, half thickness, height). */
export const WORKS_WALL = { plant, plantgate, inner, bank, rigcrane, solid() {} };

/** What is left of a piece: its plates bent down over what it was made of. */
export function plantRubble(b, W) {
  for (let x = -W; x < W; x += range(b, 12, 20)) {
    const w = range(b, 18, 34);
    b.box(chance(b, 0.3) ? 'corrugated' : 'metal', x, range(b, 0, 5), range(b, -10, 14), w, 2, range(b, 14, 26), { rx: range(b, -0.5, 0.5), rz: range(b, -0.4, 0.4), ry: range(b, -0.8, 0.8), tint: pick(b, PLATE) });
    if (chance(b, 0.4)) b.beam('rust', x, 0, range(b, -8, 8), x + range(b, -14, 14), range(b, 8, 24), range(b, -6, 16), 3);
  }
  b.add('metal', b.U.cyl, range(b, -0.4, 0.4) * W, 6, 6, 20, W * 0.7, 20, { rz: HALF_PI, ry: range(b, -0.4, 0.4), tint: pick(b, SHELL) });
  b.add('charred', b.U.cyl, 0, 0.2, 0, W * 2, 0.6, 46, { cast: false });
}

/** The generator set: a steam turbine in its three casings and the generator on one shaft, on a block of concrete, pipes as thick as a man bending into it, lit from its own rails. */
export function generatorSet(b, R) {
  const L = R * 0.94, green = 0x6fa08c, D = R * 0.44;
  b.box('concrete', 0, -6, 0, L * 2.1, 18, D * 2.5, { tint: 0xb8b4aa });
  for (const s of SIDES) b.box('hazard', 0, 11.5, s * D * 1.26, L * 2.1, 1.4, 2, { cast: false });
  let x = -L;
  for (const [len, d] of [[0.3, 0.74], [0.4, 0.98], [0.46, 1.24], [0.16, 0.5], [0.62, 0.9]]) {
    const w = len * L, dia = d * D * 1.24, gen = len === 0.62;
    b.add(gen ? 'paint' : 'metal', b.U.cyl, x + w / 2, 14 + dia * 0.42, 0, dia, w - 2, dia, { rz: HALF_PI, tint: gen ? 0x9ab0c0 : green });
    if (len > 0.2) {
      b.box('metal', x + w / 2, 12, 0, w - 4, dia * 0.44, dia + 5, { tint: gen ? 0x8096a8 : 0x5c8676 });
      for (const u of [0.1, 0.5, 0.9]) b.add('metalDark', b.U.cyl, x + w * u, 14 + dia * 0.42, 0, dia + 2.6, 2.4, dia + 2.6, { rz: HALF_PI, cast: false });
    }
    x += w;
  }
  for (const [u, z] of [[-0.78, 1], [-0.42, -1], [-0.1, 1]]) { // the steam
    b.add('metal', b.U.cyl8, u * L, 46, 0, 9, 34, 9, { tint: 0xc4beb0 });
    b.beam('metal', u * L, 60, 0, u * L, 60, z * D * 1.7, 9, { geo: b.U.cyl8, tint: 0xc4beb0 });
    b.beam('metal', u * L, 60, z * D * 1.7, u * L, 0, z * D * 1.7, 9, { geo: b.U.cyl8, tint: 0xc4beb0 });
    b.add('metal', b.U.torus, u * L, 50, 0, 18, 18, 6, { rx: HALF_PI, tint: 0xb8402c });
  }
  for (const s of SIDES) {
    b.lamp(s * L, 60, D * 1.3, 4, { color: 0xffe2b0, intensity: 1.3, distance: 1.4 });
    b.beam('metalDark', s * L, 0, D * 1.3, s * L, 60, D * 1.3, 2.2);
    b.box('allyGlow', L * 0.62, 24, s * D * 0.62, L * 0.4, 2.5, 1, { cast: false });
  }
  b.height = 74;
}

/** The transformers that carry the power out: three tanks in a row, radiators, bushings as high as a house, bus bars across. */
export function transformers(b, R) {
  b.box('concrete', 0, -6, 0, R * 1.9, 12, R * 1.5, { tint: 0xb0aca4 });
  for (const z of [-0.5, 0, 0.5]) {
    const w = R * 0.94, d = R * 0.36, h = R * 0.62;
    b.sub(0, 6, z * R, 0, () => {
      b.box('metal', 0, 0, 0, w, h, d, { tint: 0x7f939c });
      for (let i = 0; i < 7; i++) for (const s of SIDES) b.box('metal', s * (w / 2 + 5), 3, -d * 0.42 + (i * d * 0.84) / 6, 9, h * 0.8, 1.6, { tint: 0x6a7f88, cast: i % 3 === 0 });
      b.add('metal', b.U.cyl8, -w * 0.1, h + 9, d * 0.2, 11, w * 0.7, 11, { rz: HALF_PI, tint: 0x8fa3aa });
      for (const x of [-0.32, 0, 0.32]) {
        for (let i = 0; i < 4; i++) b.cyl('ceramic', x * w, h + i * 7, -d * 0.18, 5 - i * 0.7, 5, { tint: 0x9a6450 });
        b.cyl('metalLight', x * w, h + 28, -d * 0.18, 1.6, 9);
      }
      b.box('allyGlow', w * 0.5 + 0.8, h * 0.5, 0, 1, 5, 5, { cast: false });
    });
  }
  for (const x of [-0.32, 0, 0.32]) b.beam('steel', x * R * 0.94, 6 + R * 0.62 + 37, -R * 0.7, x * R * 0.94, 6 + R * 0.62 + 37, R * 0.6, 2.2);
  b.spark(0, R * 0.62 + 44, -R * 0.06);
  for (const s of SIDES) {
    b.beam('metalDark', R * 0.88, 0, s * R * 0.7, R * 0.88, 58, s * R * 0.7, 2.4);
    b.lamp(R * 0.88, 58, s * R * 0.7, 4, { color: 0xdcecff, intensity: 1.3, distance: 1.4 });
  }
  b.height = 76;
}
