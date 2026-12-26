// Industry and tall structures: warehouses, factories (plant, refinery, smelter), tower crane, pipe rack, rail wagons,
// containers, drilling rig, conveyor, mine mouth, tanks (fuel, water, gas sphere), chimney stack, water tower, comm tower,
// power pylon, wind turbine.
import { PROPS } from '../../config/index.js';
import { lerp } from '../../core/math.js';
import { HALF_PI, pick, range, chance, stoneTint, lattice, truss, ladder, flatRoof, door, pane, paneRows, chimneyStack } from './parts.js';

const CONTAINER = { red: 0xb8503a, blue: 0x3a6a9a, green: 0x4a7a4a, rust: 0x8a5a3a, white: 0xd8dcd8 };
const PIPE_TINTS = [0xd8b040, 0x9aa3ac, 0x8a5a3a, 0xc8ccd0, 0x5a8a6a];

/** Roll-up dock door with a lamp over it, on the +X wall at z. */
function dockDoor(b, x, z, w, h) {
  b.add('corrugated', b.U.plane, x + 0.7, h / 2 + 4, z, w, h, 1, { ry: HALF_PI, tint: 0x6a7078, cast: false });
  b.box('hazard', x + 1, 4, z - w / 2 - 1.5, 1.2, h, 2, { cast: false });
  b.box('hazard', x + 1, 4, z + w / 2 + 1.5, 1.2, h, 2, { cast: false });
  b.lamp(x + 3, h + 8, z, 2.4, { intensity: 0.9, distance: 0.9 });
}

/** Warehouse: metal shed with docks and skylights, brick with a sawtooth roof, or an arched hangar. */
export function warehouse(b, k) {
  const W = k.W - 2, D = k.D - 2, H = k.H;
  b.box('concreteDark', 0, -6, 0, W * 2 + 2, 8, D * 2 + 2);
  if (k.style === 'hangar') {
    const wallH = H * 0.3;
    b.box('corrugated', 0, 2, 0, W * 2, wallH, D * 2, { tint: 0x9aa098 });
    b.add('roofMetal', b.U.cyl, 0, wallH + 2, 0, (H - wallH) * 2, W * 2 + 2, D * 2 + 2, { rz: HALF_PI, tint: 0x8a9290 });
    b.add('metalDark', b.U.plane, W + 1.6, H * 0.36, 0, D * 1.5, H * 0.7, 1, { ry: HALF_PI, tint: 0x3a3e44, cast: false });
    for (let z = -D * 0.7; z <= D * 0.7 + 0.1; z += D * 0.35) b.box('metalDark', W + 1.8, 0, z, 1.5, H * 0.7, 1.5, { cast: false });
    for (const s of [-1, 1]) { b.lamp(W + 4, H * 0.75, s * D * 0.5, 3, { intensity: 1.2, distance: 1.2 }); b.cone(W + 4, H * 0.75, s * D * 0.5, 40); }
    paneRows(b, W, D, 1, 30, { only: [1, -1], sill: 12, h: 10, w: 16, spacing: 40 });
    return;
  }
  const brick = k.style === 'brick', wallH = H * (brick ? 0.62 : 0.7);
  b.box(brick ? 'brick' : 'corrugated', 0, 2, 0, W * 2, wallH - 2, D * 2, { tint: brick ? 0xffffff : pick(b, [0xa8b0b4, 0x9aa49a, 0xb8b0a0, 0x8a9aa8]) });
  b.box('paint', 0, wallH - 10, 0, W * 2 + 0.8, 3, D * 2 + 0.8, { tint: pick(b, [0xc8402a, 0x2a6a9a, 0xd8a030]), cast: false });
  if (brick) {
    const teeth = Math.max(3, Math.round(W / 26)), tw = (W * 2) / teeth, rise = H - wallH;
    for (let i = 0; i < teeth; i++) {
      const x = -W + tw * (i + 0.5);
      b.add('roofMetal', b.U.wedge, x, wallH + rise / 2, 0, D * 2, rise, tw, { ry: -HALF_PI, tint: 0x5a5e62 });
      b.add('window', b.U.plane, x - tw / 2 + 0.6, wallH + rise / 2, 0, D * 1.9, rise * 0.8, 1, { ry: -HALF_PI, cast: false });
    }
    paneRows(b, W, D, 1, 40, { sill: 14, h: 22, w: 12, spacing: 30, lintel: 'brick' });
    chimneyStack(b, -W * 0.8, D * 0.7, wallH, H + 40, { size: 14 });
  } else {
    b.add('roofMetal', b.U.gable, 0, wallH + (H - wallH) / 2, 0, W * 2 + 4, H - wallH, D * 2 + 4, { tint: pick(b, [0x8a9298, 0x7a5a4a, 0x6a7a6a]) });
    for (let x = -W * 0.7; x <= W * 0.7; x += W * 0.35) {
      b.add('warmGlow', b.U.plane, x, wallH + (H - wallH) * 0.52, D * 0.45, 14, D * 0.75, 1, { rx: -HALF_PI + 0.5, glow: 0.55, cast: false });
    }
    const n = Math.max(1, Math.min(4, Math.round(D / 30)));
    for (let i = 0; i < n; i++) dockDoor(b, W, ((i + 0.5) / n * 2 - 1) * D * 0.7, 20, 24);
    b.box('concrete', W + 7, 0, 0, 14, 4, D * 1.6, { tint: 0x9a968c });
    b.smoke(-W * 0.5, H, -D * 0.3, 6, 0.15);
  }
  door(b, -W, D * 0.5, -HALF_PI, -1, 0, { tint: 0x5a606a });
}

/** Factory: plant with stacks and pipes, refinery columns with a flare, or a smelter with glowing furnaces. */
export function factory(b, k) {
  const W = k.W - 2, D = k.D - 2, H = k.H;
  b.box('concreteDark', 0, -6, 0, W * 2 + 2, 8, D * 2 + 2);
  if (k.style === 'refinery') return refinery(b, W, D, H);
  const smelter = k.style === 'smelter', hallH = H * (smelter ? 0.6 : 0.45);
  b.box(smelter ? 'brick' : 'corrugated', -W * 0.15, 2, 0, W * 1.7, hallH, D * 2, { tint: smelter ? 0x9a8a80 : 0xa8acaa });
  b.add('roofMetal', b.U.gable, -W * 0.15, hallH + 2 + 9, 0, W * 1.7 + 3, 18, D * 2 + 3, { tint: 0x6a6e72 });
  b.box('glass', -W * 0.15, hallH + 20, 0, W * 1.4, 7, 8);
  // office block at the front
  b.box('officeWin', W * 0.72, 2, D * 0.4, W * 0.28 * 2, 44, D * 0.6 * 2, { tint: 0xd8d4cc });
  flatRoof(b, W * 0.28, D * 0.6, 46, { units: 1, parapet: 3 });
  const stacks = smelter ? 2 : 3;
  for (let i = 0; i < stacks; i++) {
    const x = -W * 0.7 + i * 26, z = -D * 0.65, h = H * range(b, 1.05, 1.35);
    b.add(smelter ? 'brick' : 'concrete', b.U.taper, x, h / 2, z, 16, h, 16, { tint: 0xc8c4bc });
    b.box('paint', x, h - 22, z, 11, 6, 11, { tint: 0xc8402a, cast: false });
    b.blink(x, h + 1, z, 2);
    b.smoke(x, h + 2, z, 6, smelter ? 1 : 0.6, smelter ? 0.15 : 0);
  }
  if (smelter) {
    for (const z of [-D * 0.4, D * 0.4]) {
      b.add('fireGlow', b.U.plane, W * 0.55 + 0.6, 16, z, 16, 22, 1, { ry: HALF_PI, glow: 3.5, cast: false });
      b.light(W * 0.55 + 14, 14, z, 0xff7a30, 1.6, 1.1, true);
      b.halo(W * 0.55 + 6, 16, z, 50, 0xff7a30, 0.5);
    }
    b.beam('rust', -W, 2, D * 0.85, W * 0.2, hallH + 10, D * 0.85, 8);
    b.box('rust', -W * 0.85, 0, D * 0.85, 24, 22, 24);
  } else {
    for (let i = 0; i < 4; i++) {
      const y = 12 + i * 7, tint = pick(b, PIPE_TINTS);
      b.add('metal', b.U.cyl8, -W * 0.15, y, D + 4 + i * 1.5, 3, W * 1.6, 3, { rz: HALF_PI, tint });
    }
    for (const [x, z] of [[W * 0.55, -D * 0.6], [W * 0.75, -D * 0.6]]) {
      b.cyl('steel', x, 0, z, 12, 34, { tint: 0xd8dcd8 });
      b.add('steel', b.U.dome, x, 34, z, 24, 8, 24);
    }
  }
  b.lamp(W * 1.0 + 1, 30, D * 0.4, 2.6, { intensity: 0.9 });
}

function refinery(b, W, D, H) {
  const cols = [[-W * 0.55, -D * 0.4, 14, H], [-W * 0.2, -D * 0.5, 10, H * 0.8], [-W * 0.55, D * 0.35, 11, H * 0.9], [W * 0.15, D * 0.45, 8, H * 0.65]];
  for (const [x, z, r, h] of cols) {
    b.cyl('steel', x, 0, z, r, h, { tint: 0xd0d4d8 });
    b.add('steel', b.U.dome, x, h, z, r * 2, r * 0.6, r * 2);
    for (let y = 30; y < h - 10; y += 34) {
      b.cyl('metalDark', x, y, z, r + 4, 1.2, { cast: false });
      b.lamp(x + r + 3, y + 4, z, 1.6, { light: false, haloScale: 9 });
    }
    ladder(b, x - r - 2, z, 0, h, { w: 4 });
  }
  piperackBody(b, W * 1.6, 9, 40, -W * 0.15, 0);
  // gas spheres
  for (const x of [W * 0.55, W * 0.82]) gasSphere(b, x, -D * 0.5, D * 0.32);
  // flare stack
  const fx = W * 0.75, fz = D * 0.6, fh = H * 1.25;
  b.beam('metalDark', fx, 0, fz, fx, fh, fz, 4);
  lattice(b, 'metalDark', 8, 3, 0, fh * 0.9, 6, 0.8, { single: true });
  b.add('fireGlow', b.U.cone, fx, fh + 10, fz, 9, 22, 9, { glow: 4, cast: false });
  b.halo(fx, fh + 12, fz, 60, 0xff8a3a, 0.5);
  b.light(fx, fh + 10, fz, 0xff8a3a, 2.2, 2, true);
  b.smoke(fx, fh + 22, fz, 6, 0.6, 0.4);
  b.blink(fx, fh * 0.6, fz + 5, 2);
}

/** Sphere tank on legs with braces and a stair. */
function gasSphere(b, x, z, r) {
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2, lx = x + Math.cos(a) * r * 0.85, lz = z + Math.sin(a) * r * 0.85;
    b.beam('metalDark', lx, 0, lz, lx, r * 1.1, lz, 3);
    const a2 = a + Math.PI / 3, mx = x + Math.cos(a2) * r * 0.85, mz = z + Math.sin(a2) * r * 0.85;
    b.beam('metalDark', lx, 2, lz, mx, r * 0.9, mz, 1);
  }
  b.add('steel', b.U.ball, x, r * 1.2, z, r * 2, r * 2, r * 2, { tint: 0xe0e4e4 });
  b.cyl('metalLight', x, r * 1.2 - 1, z, r + 0.6, 2, { cast: false });
  b.beam('metalDark', x + r * 1.3, 0, z, x + r * 0.5, r * 2, z, 2.5);
}

/** Pipe rack body: frames every 30 units, two levels of pipes along local X, a walkway on top. */
function piperackBody(b, L, T, H, cx = 0, cz = 0) {
  for (let x = -L / 2; x <= L / 2 + 0.1; x += 30) {
    for (const s of [-1, 1]) b.box('metalDark', cx + x, 0, cz + s * T, 2.4, H, 2.4);
    for (const y of [H * 0.5, H]) b.box('metalDark', cx + x, y - 2, cz, 2.4, 2, T * 2 + 2.4);
  }
  for (const y of [H * 0.5, H]) {
    const n = Math.max(2, Math.round(T / 3));
    for (let i = 0; i < n; i++) {
      const r = range(b, 1.4, 3);
      b.add('metal', b.U.cyl8, cx, y + r, cz + ((i + 0.5) / n * 2 - 1) * T * 0.85, r * 2, L, r * 2, { rz: HALF_PI, tint: pick(b, PIPE_TINTS) });
    }
  }
}

/** Steel pipe rack. */
export function piperack(b, k) {
  const long = k.W >= k.D;
  b.sub(0, 0, 0, long ? 0 : HALF_PI, () => piperackBody(b, (long ? k.W : k.D) * 2, long ? k.D : k.W, Math.max(20, k.H - 8)));
}

/** Rail wagon: boxcar, tanker, hopper or flat car, on two bogies. */
export function wagon(b, k) {
  const long = k.W >= k.D;
  b.sub(0, 0, 0, long ? 0 : HALF_PI, () => {
    const L = (long ? k.W : k.D) * 2 - 2, T = (long ? k.D : k.W) * 2 - 1, H = k.H;
    for (const s of [-1, 1]) {
      const x = s * L * 0.33;
      b.box('metalDark', x, 2, 0, 18, 6, T * 0.8);
      for (const w of [-5, 5]) for (const side of [-1, 1]) b.add('metalDark', b.U.cyl8, x + w, 4, side * T * 0.38, 8, 2, 8, { rx: HALF_PI });
    }
    b.box('metalDark', 0, 8, 0, L, 3, T);
    for (const s of [-1, 1]) b.box('metalDark', s * (L / 2 + 2), 8, 0, 4, 2, 3, { cast: false });
    const st = k.style ?? 'box';
    if (st === 'tanker') {
      b.add('metal', b.U.cyl, 0, 11 + T * 0.45, 0, T * 0.95, L - 4, T * 0.95, { rz: HALF_PI, tint: pick(b, [0x2a2c30, 0xc8ccd0, 0x6a3a2a]) });
      b.cyl('metal', 0, 11 + T * 0.9, 0, 3, 3, { tint: 0x2a2c30 });
      b.box('hazard', 0, 11 + T * 0.4, T * 0.48, 10, 4, 0.5, { cast: false });
    } else if (st === 'hopper') {
      const h = H - 12;
      b.box('rust', 0, 11 + h * 0.35, 0, L - 2, h * 0.65, T, { tint: 0xb07a5a });
      for (let i = -1; i <= 1; i++) b.add('rust', b.U.pyramid, i * L * 0.3, 11 + h * 0.18, 0, L * 0.28, h * 0.36, T * 0.9, { rx: Math.PI, tint: 0x8a5a3a });
      for (let x = -L / 2 + 6; x < L / 2; x += 10) b.box('rust', x, 11 + h * 0.35, 0, 1.2, h * 0.65, T + 0.8, { tint: 0x7a4a2a, cast: false });
    } else if (st === 'flat') {
      const load = pick(b, ['container', 'pipes', 'logs']);
      if (load === 'container') {
        b.box('corrugated', 0, 11, 0, L * 0.8, 24, T * 0.95, { tint: pick(b, Object.values(CONTAINER)) });
      } else {
        for (let i = 0; i < 5; i++) {
          b.add(load === 'logs' ? 'bark' : 'rust', b.U.cyl8, 0, 13 + (i % 2) * 4 + Math.floor(i / 2) * 3.5, (i % 3 - 1) * 4.5,
            4.5, L * 0.85, 4.5, { rz: HALF_PI });
        }
      }
    } else {
      b.box('corrugated', 0, 11, 0, L, H - 11, T, { tint: pick(b, [0x8a4a32, 0x5a6a7a, 0x6a5a3a, 0x9a8a6a]) });
      b.add('corrugated', b.U.plane, 0, 11 + (H - 11) / 2, T / 2 + 0.6, L * 0.28, H - 15, 1, { tint: 0x6a5a4a, cast: false });
      b.box('metalDark', 0, H, 0, L + 1, 1.5, T + 1, { cast: false });
    }
  });
}

/** Shipping containers stacked to the obstacle height, ribbed sides, door ends with lock bars. */
export function container(b, k) {
  const stacks = Math.max(1, Math.round(k.H / 26)), h = k.H / stacks;
  const long = k.W >= k.D;
  b.sub(0, 0, 0, long ? 0 : HALF_PI, () => {
    const L = long ? k.W : k.D, T = long ? k.D : k.W;
    for (let s = 0; s < stacks; s++) {
      const y0 = s * h, tint = s === 0 && k.style ? CONTAINER[k.style] ?? CONTAINER.rust : pick(b, Object.values(CONTAINER)), shift = s ? range(b, -4, 4) : 0;
      b.box('corrugated', shift, y0, 0, L * 2, h - 0.5, T * 2, { tint, closed: s > 0 });
      for (const end of [-1, 1]) {
        b.box('metal', shift + end * (L + 0.3), y0 + 1, 0, 1, h - 2.5, T * 2 - 1.5, { tint });
        for (const bar of [-0.25, 0.25]) b.box('metalDark', shift + end * (L + 0.8), y0 + 2, bar * T * 2, 0.6, h - 4, 0.8, { cast: false });
      }
      for (const cx of [-1, 1]) for (const cz of [-1, 1]) b.box('metalDark', shift + cx * (L - 1), y0, cz * (T - 1), 2.4, h - 0.5, 2.4, { cast: false });
    }
  });
}

/** Drilling rig: derrick lattice, drawworks house with a lit window, pipe rack, work lights. */
export function rig(b, k) {
  const { W, D, H } = k, a0 = Math.min(W, D) * 0.5;
  b.box('metalDark', 0, -4, 0, W * 2, 12, D * 2);
  lattice(b, 'rust', a0, a0 * 0.25, 8, H * 0.95, 7, 1.8);
  b.beam('metalLight', 0, 8, 0, 0, H * 0.8, 0, 4, { geo: b.U.cyl8 });
  b.box('corrugated', -W * 0.6, 8, D * 0.55, W * 0.7, 22, D * 0.6, { tint: 0xc0c8b0 });
  pane(b, -W * 0.25 + 0.4, 16, D * 0.55, 10, 8, HALF_PI, 1, 0);
  for (let i = 0; i < 3; i++) b.beam('rust', W * 0.4 + i * 5, 10, -D * 0.8, W * 0.4 + i * 5, 10, D * 0.2, 4, { geo: b.U.cyl8 });
  for (const y of [H * 0.35, H * 0.65]) b.lamp(a0 * 0.7, y, a0 * 0.7, 3.5, { intensity: 1.2 });
  b.blink(0, H + 2, 0, 4);
}

/** Inclined belt conveyor on trestles with a head house. */
export function conveyor(b, k) {
  const long = k.W >= k.D, L = long ? k.W : k.D, T = (long ? k.D : k.W) * 0.9;
  b.sub(0, 0, 0, long ? 0 : HALF_PI, () => {
    const y0 = 8, y1 = k.H - 6;
    b.beam('metalDark', -L, y0, 0, L, y1, 0, T, { depth: 3 });
    b.beam('rubber', -L, y0 + 2, 0, L, y1 + 2, 0, T * 0.8, { depth: 1, cast: false });
    for (const s of [-1, 1]) b.beam('rust', -L, y0 + 4, s * T * 0.5, L, y1 + 4, s * T * 0.5, 1.6);
    for (let t = -L + 30; t < L; t += 60) {
      const y = lerp(y0, y1, (t + L) / (2 * L));
      for (const s of [-1, 1]) b.beam('rust', t, 0, s * T * 0.5, t, y, s * T * 0.5, 2.2);
    }
    b.box('corrugated', L - 10, y1 - 6, 0, 24, 18, 24, { tint: 0x8a7a5a });
    b.lamp(L - 10, y1 + 16, 0, 3);
  });
}

/** Mine portal in a rock ridge: timber frame, lamps, rails out of the dark, headframe on top. */
export function minemouth(b, k) {
  const { W, D, H } = k, tint = stoneTint(b);
  for (const [bx, bz, bh, bs] of [[-0.45, 0, 1, 1.1], [-0.05, -0.55, 0.65, 0.75], [-0.05, 0.55, 0.6, 0.8], [0.25, 0, 0.45, 0.7]]) {
    b.add('rock', pick(b, b.rocks), bx * W, H * bh * 0.4, bz * D, W * 1.5 * bs, H * bh * 1.1, D * 1.4 * bs, { ry: range(b, 0, 6.3), tint });
  }
  const ow = Math.min(D * 0.4, 34), oh = Math.min(H * 0.25, 40), fx = W * 0.72;
  b.box('charred', fx - 30, 0, 0, 64, oh, ow * 2, { tint: 0x222222 });
  b.add('charred', b.U.plane, fx + 2.2, oh / 2, 0, ow * 2, oh, 1, { ry: HALF_PI, tint: 0x060606 });
  for (const s of [-1, 1]) b.box('timber', fx + 3, 0, s * (ow + 3), 6, oh + 4, 6);
  b.box('timber', fx + 3, oh, 0, 7, 7, ow * 2 + 14);
  b.box('concreteDark', fx - 6, oh + 7, 0, 18, 10, ow * 2 + 30, { tint: 0x9a9a9a });
  for (const s of [-1, 1]) b.lamp(fx + 8, oh + 12, s * (ow + 6), 3);
  for (const s of [-1, 1]) b.beam('metalLight', fx + 2, 0.8, s * 9, fx + 160, 0.8, s * 9, 1.4);
  for (let t = fx + 6; t < fx + 160; t += 14) b.box('timber', t, 0, 0, 4, 1, 26, { cast: false });
  const top = H * 0.95;
  lattice(b, 'rust', 16, 8, H * 0.45, top, 4, 1.4);
  b.add('metalDark', b.U.cyl, 0, top + 4, 0, 22, 4, 22, { rx: HALF_PI });
  b.blink(0, top + 14, 0, 3.5);
}

/** Tank: fuel (white, spiral stair, bund wall, warning lights), water (green, low) or a gas sphere. */
export function tank(b, k) {
  const R = k.W, H = k.H;
  if (k.style === 'gas') { gasSphere(b, 0, 0, Math.min(R * 0.8, H * 0.45)); b.box('hazard', R * 0.85, 0, 0, 1, 8, 16, { cast: false }); return; }
  const water = k.style === 'water', r = R * (water ? 0.85 : 0.9), h = water ? H * 0.6 : H * 0.85;
  if (!water) for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    b.box('concrete', Math.cos(a) * R * 0.98, 0, Math.sin(a) * R * 0.98, 5, 7, R * 0.42, { ry: -a, tint: 0x9a968c, cast: false });
  }
  b.cyl(water ? 'paint' : 'steel', 0, 0, 0, r, h, { tint: water ? 0x6a8a7a : 0xe4e6e4 });
  b.add(water ? 'paint' : 'steel', b.U.cone, 0, h + 4, 0, r * 2 + 1, 8, r * 2 + 1, { tint: water ? 0x5a7a6a : 0xd8dadc });
  for (let y = 18; y < h; y += 22) b.cyl('metalLight', 0, y, 0, r + 0.5, 1, { cast: false });
  for (let i = 0; i < 20; i++) {
    const a0 = (i / 20) * Math.PI * 1.6, a1 = ((i + 1) / 20) * Math.PI * 1.6;
    b.beam('metalDark', Math.cos(a0) * (r + 3), (i / 20) * h, Math.sin(a0) * (r + 3), Math.cos(a1) * (r + 3), ((i + 1) / 20) * h,
      Math.sin(a1) * (r + 3), 1.6, { cast: false });
  }
  if (!water) {
    b.box('hazard', r * 0.72, h * 0.35, r * 0.72, 10, 8, 0.5, { ry: -Math.PI / 4, cast: false });
    b.add('paint', b.U.plane, r + 0.4, h * 0.6, 0, r * 0.9, 10, 1, { ry: HALF_PI, tint: pick(b, [0xc83a2a, 0x2a6a9a, 0xd8a030]), cast: false });
    b.blink(0, h + 9, 0, 2.2);
  }
}

/** Tall factory stack: tapered, red and white bands, platforms, aviation lights, a smoke plume. */
export function chimney(b, k) {
  const R = k.W, H = k.H, brick = chance(b, 0.4);
  b.box('concreteDark', 0, -4, 0, R * 2.6, 10, R * 2.6);
  b.add(brick ? 'brick' : 'concrete', b.U.taper, 0, H / 2, 0, R * 2, H, R * 2, { tint: brick ? 0xffffff : 0xc8c4bc });
  for (const [f, tint] of [[0.9, 0xc8402a], [0.84, 0xf0ece4], [0.78, 0xc8402a]]) {
    const rr = R * lerp(1, 0.64, f);
    b.cyl('paint', 0, H * f - H * 0.03, 0, rr + 0.4, H * 0.06, { tint, cast: false });
  }
  for (const f of [0.5, 0.95]) {
    const rr = R * lerp(1, 0.64, f);
    b.cyl('metalDark', 0, H * f, 0, rr + 4, 1.2, { cast: false });
    b.blink(rr + 3, H * f + 2, 0, 2.4);
  }
  ladder(b, R * 0.9, 0, 0, H * 0.95, { w: 4 });
  b.smoke(0, H + 4, 0, R * 0.8, 1);
}

/** Water tower: braced legs, tank with a conical roof and painted band, catwalk, ladder. */
export function watertower(b, k) {
  const R = k.W, H = k.H, tankH = H * 0.32, legTop = H - tankH - 12, r = R * 0.95;
  const legs = 6;
  for (let i = 0; i < legs; i++) {
    const a = (i / legs) * Math.PI * 2, b2 = ((i + 1) / legs) * Math.PI * 2;
    const x0 = Math.cos(a) * R * 1.05, z0 = Math.sin(a) * R * 1.05, x1 = Math.cos(a) * r * 0.75, z1 = Math.sin(a) * r * 0.75;
    b.beam('metalDark', x0, 0, z0, x1, legTop, z1, 3.2);
    for (let s = 0; s < 3; s++) {
      const ya = (legTop / 3) * s, yb = (legTop / 3) * (s + 1), ta = ya / legTop, tb = yb / legTop;
      const ax = lerp(x0, x1, ta), az = lerp(z0, z1, ta), nx = lerp(Math.cos(b2) * R * 1.05, Math.cos(b2) * r * 0.75, tb),
        nz = lerp(Math.sin(b2) * R * 1.05, Math.sin(b2) * r * 0.75, tb);
      b.beam('metalDark', ax, ya, az, nx, yb, nz, 1);
    }
  }
  b.beam('metalDark', 0, 0, 0, 0, legTop, 0, 4, { geo: b.U.cyl8 });
  b.add('steel', b.U.cone, 0, legTop + 2, 0, r * 2, 8, r * 2, { rx: Math.PI, tint: 0xb8bcc0 });
  b.cyl('steel', 0, legTop + 6, 0, r, tankH, { tint: pick(b, [0xc8ccd0, 0x9ab0b8, 0xb8c0a8]) });
  b.cyl('paint', 0, legTop + 6 + tankH * 0.45, 0, r + 0.3, tankH * 0.22, { tint: pick(b, [0x3a6a9a, 0xc8402a, 0x2a6a5a]), cast: false });
  b.add('steel', b.U.cone, 0, legTop + 6 + tankH + 6, 0, r * 2 + 2, 12, r * 2 + 2, { tint: 0x8a9098 });
  b.cyl('metalDark', 0, legTop + 6, 0, r + 4, 1.2, { cast: false });
  ladder(b, R * 1.05, 0, 0, legTop + 6, { w: 4 });
  b.blink(0, legTop + tankH + 20, 0, 2.6);
}

/** Lattice comm tower with an equipment cabin and a beacon. */
export function tower(b, k) {
  const a0 = k.W * 0.7, top = k.H * 0.82;
  lattice(b, 'metalDark', a0, a0 * 0.35, 0, top, 5, 1.6);
  b.box('metalDark', 0, top, 0, a0 * 1.3, 3, a0 * 1.3);
  b.box('rust', 0, top + 3, 0, a0 * 0.9, 16, a0 * 0.9);
  b.add('warmGlow', b.U.box, 0, top + 12, 0, a0 * 0.92, 4, a0 * 0.92, { glow: 1.4 });
  b.beam('metalLight', 0, top + 19, 0, 0, k.H, 0, 1.2);
  b.blink(0, k.H + 2, 0, 3.5);
  b.light(0, top + 10, 0, PROPS.window.color, 0.7, 1);
  for (const s of [-1, 1]) b.add('paint', b.U.dome, s * a0 * 0.6, top - 20, 0, 12, 4, 12, { rz: s * HALF_PI, tint: 0xd8d8d8 });
}

/** Power pylon: tapered lattice, two cross arms with insulators (spark sources), beacon. */
export function pylon(b, k) {
  const W = k.W, H = k.H, a0 = W * 0.6;
  lattice(b, 'metalLight', a0, a0 * 0.18, 0, H * 0.9, 6, 1.4);
  for (const [y, span] of pylonArms(W, H)) {
    b.beam('metalLight', -span, y, 0, span, y, 0, 2);
    for (const s of [-1, 1]) {
      b.add('ceramic', b.U.cyl8, s * span * 0.92, y - 6, 0, 2.6, 10, 2.6, { tint: 0x8aa0b0 });
      b.spark(s * span * 0.92, y - 11, 0);
    }
  }
  b.beam('metalLight', 0, H * 0.9, 0, 0, H, 0, 1.4);
  b.blink(0, H + 2, 0, 4);
}

/** Cross-arm heights and half spans of a pylon (shared with the cable linker). */
export function pylonArms(W, H) { return [[H * 0.68, W * 1.5], [H * 0.82, W * 1.1]]; }

/** Wind turbine: tapered tower, nacelle, three-blade rotor turning in the wind. */
export function turbine(b, k) {
  const R = k.W, H = k.H, hub = H * 0.8, blade = H * 0.32;
  b.box('concrete', 0, -3, 0, R * 3, 5, R * 3, { tint: 0x9a968c });
  b.add('paint', b.U.taper, 0, hub / 2, 0, R * 2, hub, R * 2, { tint: 0xe8ecee });
  b.box('paint', -6, hub - 4, 0, 26, 9, 10, { tint: 0xe0e4e6 });
  b.blink(-12, hub + 6, 0, 2);
  b.spinner(8, hub + 1, 0, PROPS.turbine.speed * 0.6, (rb) => {
    rb.add('paint', rb.U.ball6, 2, 0, 0, 9, 8, 8, { tint: 0xe8ecee });
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      rb.beam('paint', 0, c * 3, s * 3, 0, c * blade * 0.45, s * blade * 0.45, 1.6, { tint: 0xf0f2f4, depth: 9 });
      rb.beam('paint', 0, c * blade * 0.45, s * blade * 0.45, 0, c * blade, s * blade, 1.2, { tint: 0xf0f2f4, depth: 5 });
    }
  });
}

/** All industry kinds by obstacle kind. */
export const INDUSTRY = { warehouse, factory, crane, piperack, wagon, container, rig, conveyor, minemouth, tank, chimney, watertower, tower, pylon, turbine };

/** Tower crane: lattice mast, slewing deck and cab, long jib with a trolley and hook, counter-jib with weights. */
export function crane(b, k) {
  const H = k.H, a = Math.min(k.W, k.D) * 0.45, mast = H * 0.82, jib = H * 0.62, cj = H * 0.2;
  b.box('concrete', 0, -4, 0, a * 3.2, 8, a * 3.2, { tint: 0x9a968c });
  lattice(b, 'hazard', a, a, 4, mast, Math.round(mast / (a * 3)), 0.9, { single: true });
  b.box('metalDark', 0, mast, 0, a * 2.4, 6, a * 2.4);
  b.box('paint', a * 1.6, mast - 12, a * 1.4, 10, 12, 9, { tint: 0xd8b030 });
  pane(b, a * 1.6 + 5, mast - 8, a * 1.4, 7, 6, HALF_PI, 1, 0);
  truss(b, 'hazard', -cj, mast + 10, 0, jib, mast + 10, 0, 8, Math.round((jib + cj) / 12), 0.9);
  for (const s of [-1, 1]) b.beam('hazard', -cj, mast + 2, s * 3, jib, mast + 2, s * 3, 1.1);
  b.beam('metalDark', 0, mast + 6, 0, 0, mast + 32, 0, 2.4);
  b.beam('metalDark', 0, mast + 32, 0, jib * 0.7, mast + 10, 0, 0.6);
  b.beam('metalDark', 0, mast + 32, 0, -cj, mast + 10, 0, 0.6);
  for (let i = 0; i < 3; i++) b.box('concrete', -cj + 4 + i * 6, mast - 4, 0, 5, 12, 10, { tint: 0x8a8680 });
  const tx = jib * range(b, 0.35, 0.8), hook = range(b, 0.25, 0.6) * mast;
  b.box('metalDark', tx, mast, 0, 6, 3, 6);
  b.beam('metalDark', tx, mast, 0, tx, hook, 0, 0.4, { cast: false });
  b.box('hazard', tx, hook - 5, 0, 3, 5, 3);
  b.blink(0, mast + 34, 0, 2.4);
  b.blink(jib, mast + 11, 0, 2.2);
  b.lamp(a * 1.2, mast - 2, 0, 2.6, { intensity: 1, distance: 1.2 });
}
