// Vehicles (instanced templates, one per style; body paint varies per instance): sedan, hatchback, pickup, van,
// police car, bus, cargo / tanker / military truck; and the burnt-out wreck (merged). Car bodies are side profiles
// extruded with rounded edges and wheel arches, under a glass greenhouse with painted pillars, on tyres with rims.
// Templates are modelled at the reference size in `ref` and scaled to each obstacle's footprint. Length runs along local X.
import { HALF_PI, pick, range, chance } from './parts.js';
import { FUEL_RED, fuelBarrel } from './fuel.js';
import { haulTruck } from './mine.js';
import { mergeVerts } from './templates.js';

const PAINT = [0x7a2a24, 0x2a3e58, 0xa8aaa6, 0x262628, 0x4e5a44, 0x8a7e66, 0x5a3a48, 0xc8c6bc, 0x7a6240, 0x46525a, 0x9a9890, 0x3a3c40];
const BUS = [0xc89a30, 0x3a5a82, 0xd0d0c8, 0x8a3a2a];

/** Side profile extruded across the width with rounded (bevelled) edges, arches cut over the wheels; smooth shaded. */
function bodyGeo(THREE, top, bottom, arches, r, width, bevel) {
  const s = new THREE.Shape(), front = top[top.length - 1];
  s.moveTo(front[0], bottom);
  for (const ax of [...arches].sort((p, q) => q - p)) {
    s.lineTo(ax + r, bottom);
    s.absarc(ax, bottom, r, 0, Math.PI, false);
  }
  for (const [x, y] of top) s.lineTo(x, y);
  const depth = Math.max(0.5, width - bevel * 2);
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel * 0.8, bevelSegments: 2, curveSegments: 6 });
  g.translate(0, 0, -depth / 2);
  const m = mergeVerts(THREE, g);
  m.computeVertexNormals();
  return m;
}

/** Glass greenhouse (windscreen, side and rear windows in one piece) on the beltline. */
function glassGeo(THREE, pts, width) {
  const s = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
  const g = new THREE.ExtrudeGeometry(s, { depth: width - 1, bevelEnabled: true, bevelThickness: 0.5, bevelSize: 0.4, bevelSegments: 1 });
  g.translate(0, 0, -(width - 1) / 2);
  return g;
}

/** Tyres with rims and hubs at axle x positions, track half width tz, radius r, tyre width w; dark liners fill the arches. */
export function wheels(b, xs, tz, r, w = 2.8, T = tz * 2 + w) {
  for (const x of xs) {
    b.box('rubber', x, r * 0.5, 0, r * 2.3, r * 1.6, T - w * 2 + 0.6, { cast: false });
    for (const s of [-1, 1]) {
      b.add('rubber', b.U.cyl, x, r, s * tz, r * 2, w, r * 2, { rx: HALF_PI, rough: 0.85 });
      b.add('metalLight', b.U.cyl8, x, r, s * (tz + w / 2 - 0.15), r * 1.1, 0.5, r * 1.1, { rx: HALF_PI, cast: false, rough: 0.45, tint: 0x9a9ea2 });
    }
  }
}

/** Headlamps (pale glass, unlit: abandoned), red tail lamps, bumpers and a rear plate. */
function lamps(b, fx, rx, y, tz, T) {
  for (const s of [-1, 1]) {
    b.box('ceramic', fx, y, s * tz, 0.9, 2.2, 3.8, { tint: 0xd8d8d0, cast: false, rough: 0.15 });
    b.box('paint', rx, y + 0.4, s * tz, 0.9, 2.4, 3.4, { tint: 0x6a1410, cast: false, rough: 0.25 });
  }
  b.box('rubber', fx - 0.2, 2.6, 0, 1.6, 2.6, T - 1.2, { rough: 0.7, tint: 0x3a3a3c });
  b.box('rubber', rx + 0.2, 2.6, 0, 1.6, 2.6, T - 1.2, { rough: 0.7, tint: 0x3a3a3c });
  b.box('ceramic', rx - 0.15, 4.4, 0, 0.5, 2.2, 6, { tint: 0xc8c4b0, cast: false });
}

/** Door seams, handles and mirrors on both sides between x0 and x1 (door split at xs). */
function doors(b, xs, y0, y1, tz, mirrorX) {
  for (const s of [-1, 1]) {
    for (const x of xs) b.box('metalDark', x, y0, s * (tz + 0.05), 0.25, y1 - y0, 0.3, { cast: false });
    for (const x of xs.slice(0, -1)) b.box('metalDark', x - 2.6, y1 - 2.2, s * (tz + 0.15), 1.8, 0.5, 0.4, { cast: false });
    b.box('paint', mirrorX, y1 + 0.2, s * (tz + 1.2), 1.4, 1.6, 2.2, { paint: true });
  }
}

const SEDAN = {
  body: [[-22, 2.6], [-22.4, 6], [-21.6, 9.1], [-13.6, 9.7], [9.6, 9.6], [21.3, 8.3], [22.4, 5.7], [22, 2.6]],
  glass: [[-13.4, 9.5], [-8.6, 14.4], [2, 14.6], [9.4, 9.5]], arches: [13, -12.5], len: 44,
};
const HATCH = {
  body: [[-19.4, 2.6], [-20, 6], [-19.4, 9.3], [-15.8, 9.6], [9.6, 9.6], [19.6, 8.4], [20.6, 5.7], [20.2, 2.6]],
  glass: [[-15.6, 9.5], [-14.6, 14.6], [2.2, 14.8], [9.4, 9.5]], arches: [12, -11.5], len: 40,
};

function sedanBody(b, v) {
  const T = 21, hatch = v === 'hatch', police = v === 'police', P = hatch ? HATCH : SEDAN;
  const body = { paint: !police, tint: police ? 0x18181c : undefined, rough: 0.4 };
  b.add('paint', b.template(`car:${hatch ? 'h' : 's'}`, (THREE) => bodyGeo(THREE, P.body, 2.6, P.arches, 4.5, T, 1.4)), 0, 0, 0, 1, 1, 1, body);
  b.add('glass', b.template(`carGlass:${hatch ? 'h' : 's'}`, (THREE) => glassGeo(THREE, P.glass, T - 2.6)), 0, 0, 0, 1, 1, 1, { rough: 0.06, metal: 0.4 });
  const [rx0, ry0] = P.glass[1], [rx1, ry1] = P.glass[2], [ax, ay] = P.glass[3], [cx, cy] = P.glass[0];
  b.box('paint', (rx0 + rx1) / 2, ry0 - 0.2, 0, rx1 - rx0 + 0.6, 0.9, T - 3.4, body);
  for (const s of [-1, 1]) {
    const z = s * (T / 2 - 1.9);
    b.beam('paint', ax - 0.3, ay, z, rx1, ry1, z, 0.9, { ...body, depth: 0.9 });
    b.beam('paint', cx + 0.3, cy, z, rx0, ry0, z, 1.3, { ...body, depth: 0.9 });
    b.beam('paint', -3, 9.6, z, -3, 14.4, z, 0.9, { ...body, depth: 0.9 });
  }
  if (police) {
    for (const s of [-1, 1]) b.add('paint', b.U.plane, 2, 6.4, s * (T / 2 + 0.75), 18, 5.2, 1, { ry: s > 0 ? 0 : Math.PI, tint: 0xe8e8e8, cast: false });
    b.box('metalDark', -3, ry0 + 0.6, 0, 4, 1, 14);
    b.box('neon', -3, ry0 + 1.5, -4, 3, 1.4, 5, { tint: 0xff2a1a, cast: false });
    b.box('neon', -3, ry0 + 1.5, 4, 3, 1.4, 5, { tint: 0x2a6aff, cast: false });
  }
  doors(b, hatch ? [-4, 9] : [-4, 8, -14], 3.4, 9.4, T / 2, 8.6);
  lamps(b, P.len / 2 + 0.2, -P.len / 2 - 0.1, 6.5, T / 2 - 3, T);
  wheels(b, P.arches, T / 2 - 1.6, 3.6);
}

function pickupBody(b) {
  const T = 22, body = { paint: true, rough: 0.45 };
  const top = [[-23, 3], [-23.4, 10.6], [-4.2, 10.6], [-3.4, 10.2], [10.6, 10.2], [22.4, 9.2], [23.6, 6.2], [23.2, 3]];
  b.add('paint', b.template('car:pickup', (THREE) => bodyGeo(THREE, top, 3, [14, -13], 5, T, 1.3)), 0, 0, 0, 1, 1, 1, body);
  b.add('glass', b.template('carGlass:pickup', (THREE) => glassGeo(THREE, [[-3.2, 10], [-3, 16.6], [5.4, 16.9], [10.4, 10]], T - 2.4)),
    0, 0, 0, 1, 1, 1, { rough: 0.06, metal: 0.4 });
  b.box('paint', 1.2, 16.3, 0, 9.2, 1, T - 3.4, body);
  for (const s of [-1, 1]) b.beam('paint', 10.1, 10.2, s * (T / 2 - 1.8), 5.4, 16.6, s * (T / 2 - 1.8), 1, { ...body, depth: 1 });
  b.box('metalDark', -13.6, 10.62, 0, 17.6, 0.2, T - 3, { cast: false, rough: 0.9 });
  if (chance(b, 0.6)) b.box('canvas', -13.6, 10.6, 0, 16, 3.5, T - 4, { tint: 0x55554a, cast: false });
  doors(b, [-3.3, 10], 3.8, 10, T / 2, 9.5);
  lamps(b, 23.8, -23.6, 7.2, T / 2 - 3, T);
  wheels(b, [14, -13], T / 2 - 1.6, 4.1, 3);
}

function vanBody(b) {
  const T = 22, body = { paint: true, rough: 0.45 };
  const top = [[-22, 2.8], [-22.3, 21], [-21, 23], [10.5, 23], [15.8, 15.2], [21, 12.6], [22.4, 9], [22, 2.8]];
  b.add('paint', b.template('car:van', (THREE) => bodyGeo(THREE, top, 2.8, [14, -13], 4.7, T, 1.5)), 0, 0, 0, 1, 1, 1, body);
  b.beam('glass', 15.9, 15.6, 0, 10.9, 22.6, 0, 0.4, { depth: T - 4, rough: 0.06, metal: 0.4, cast: false });
  for (const s of [-1, 1]) b.add('glass', b.U.plane, 9, 18.2, s * (T / 2 + 0.6), 9, 6.4, 1, { ry: s > 0 ? 0 : Math.PI, rough: 0.06, metal: 0.4, cast: false });
  if (chance(b, 0.5)) b.add('paint', b.U.plane, -6, 12, T / 2 + 0.62, 18, 12, 1, { tint: pick(b, [0xd8d4c8, 0x9a3a2a, 0x2a4a6a]), cast: false });
  doors(b, [4, -2, -21], 3.8, 21.5, T / 2, 15);
  lamps(b, 22.6, -22.4, 7.5, T / 2 - 3, T);
  wheels(b, [14, -13], T / 2 - 1.6, 3.9);
}

/** Car (decor-free obstacle): style picks the body; paint comes from the instance tint. */
export const car = {
  name: 'car', lod: 'vehicle', ref: () => ({ W: 22, D: 11, H: 16 }),
  tint: (k) => (k.style === 'police' ? undefined : k.rnd.next() < 0.12 ? 0x5e4434 : PAINT[Math.floor(k.rnd.next() * PAINT.length)]),
  model(b, v) {
    if (v === 'pickup') pickupBody(b);
    else if (v === 'van') vanBody(b);
    else sedanBody(b, v);
  },
  low(b, v) {
    const police = v === 'police';
    b.box('paint', 0, 2, 0, 44, v === 'van' ? 20 : 7.5, 21, { paint: !police, tint: police ? 0x18181c : undefined });
    if (v !== 'van') b.box('glass', -2, 9.5, 0, 22, 5, 18);
  },
};

/** City bus: long body, window band, destination board, big wheels. */
export const bus = {
  name: 'bus', lod: 'vehicle', ref: () => ({ W: 55, D: 14, H: 34 }), variant: () => 'base',
  tint: (k) => BUS[Math.floor(k.rnd.next() * BUS.length)],
  model(b) {
    const L = 108, T = 27;
    b.box('paint', 0, 4, 0, L, 28, T, { paint: true });
    for (const s of [-1, 1]) b.add('glass', b.U.plane, -4, 21, s * (T / 2 + 0.6), L - 22, 10, 1, { ry: s > 0 ? 0 : Math.PI });
    b.add('glass', b.U.plane, L / 2 + 0.6, 20, 0, T - 3, 14, 1, { ry: HALF_PI });
    b.box('warmGlow', L / 2 + 0.4, 28, 0, 0.8, 3, T - 8, { glow: 0.9, tint: 0xffb040, cast: false });
    b.add('metalDark', b.U.plane, L / 2 - 14, 14, T / 2 + 0.7, 10, 20, 1, { cast: false });
    b.box('paint', 0, 32, 0, L - 4, 2, T - 2, { tint: 0xd8d8d8 });
    b.box('metalDark', -L * 0.25, 34, 0, 18, 3, 14);
    for (let x = -L / 2 + 18; x < L / 2 - 20; x += 13) {
      for (const s of [-1, 1]) b.box('paint', x, 16, s * (T / 2 + 0.3), 1.4, 10, 0.8, { paint: true, cast: false });
    }
    lamps(b, L / 2 + 0.5, -L / 2 - 0.5, 9, T / 2 - 3, T);
    wheels(b, [L * 0.33, -L * 0.3], T / 2 - 2, 5.5, 3.4, T);
  },
  low(b) { b.box('paint', 0, 3, 0, 108, 30, 27, { paint: true }); },
};

/** Truck: cab and chassis with a box, a tank (red, or bare steel where it was left `empty` and does not go off), or a canvas-covered military bed; or the haul truck of a mine. */
export const truck = {
  name: 'truck', lod: 'vehicle', ref: (v) => (v === 'haul' ? { W: 46, D: 26, H: 51 } : { W: 40, D: 14, H: 36 }),
  variant: (k) => (k.style === 'tanker' && k.o.fuel === 'dry' ? 'empty' : k.style ?? 'base'),
  tint: (k) => (k.style === 'haul' ? 0xa8843e : k.style === 'military' ? 0x5a6a4a : PAINT[Math.floor(k.rnd.next() * PAINT.length)]),
  model(b, v) {
    if (v === 'haul') { haulTruck(b); return; }
    const L = 80, T = 26;
    b.box('metalDark', -4, 5, 0, L - 6, 4, T - 4);
    b.box('paint', L / 2 - 9, 5, 0, 16, 22, T, { paint: true });
    b.add('glass', b.U.plane, L / 2 - 0.4, 21, 0, T - 4, 8, 1, { ry: HALF_PI, rough: 0.06, metal: 0.4 });
    for (const s of [-1, 1]) {
      b.add('glass', b.U.plane, L / 2 - 6, 21, s * (T / 2 + 0.6), 7, 7, 1, { ry: s > 0 ? 0 : Math.PI, rough: 0.06, metal: 0.4, cast: false });
    }
    b.box('metalDark', L / 2, 5, 0, 1.6, 6, T - 2);
    lamps(b, L / 2 + 0.6, -L / 2 + 2, 10, T / 2 - 3, T);
    const bx = -10, bl = L - 22;
    if (v === 'tanker') {
      fuelBarrel(b, bx, 22, T - 2, bl);
    } else if (v === 'empty') {
      b.add('steel', b.U.cyl, bx, 22, 0, T - 2, bl, T - 2, { rz: HALF_PI });
    } else if (v === 'military') {
      b.box('wood', bx, 9, 0, bl, 8, T, { tint: 0x5a6a4a });
      b.add('canvas', b.U.cyl, bx, 17, 0, T, bl, 22, { rz: HALF_PI, tint: 0x5a6a48 });
      b.add('rubber', b.U.torus, L / 2 - 18, 16, T / 2 + 1, 10, 10, 4);
    } else {
      b.box('corrugated', bx, 9, 0, bl, 27, T, { tint: pick(b, [0xe0e0d8, 0x9a3a2a, 0x3a5a8a, 0xd8c8a0]) });
      b.box('metalDark', bx - bl / 2 - 0.5, 9, 0, 1, 27, T - 2, { cast: false });
    }
    wheels(b, [L / 2 - 12, -L * 0.18, -L * 0.34], T / 2 - 2, 5, 3.4, T);
  },
  low(b, v) {
    if (v === 'haul') haulTruck(b, true);
    else {
      b.box('paint', 0, 4, 0, 80, 32, 26, { paint: true });
      if (v === 'tanker') b.box('paint', -10, 9, 0, 58, 28, 27, FUEL_RED);
    }
  },
};

/** Burnt-out vehicle hulk: charred body sitting on its rims, a missing door, scattered panels. */
export function wreck(b, k) {
  const { W, D, H } = k;
  k.damage = 0.58;
  b.box('rust', 0, 3, 0, W * 1.9, H * 0.42, D * 1.75, { tint: pick(b, [0xffffff, 0xbbbbbb, 0x8a7a6a]), rz: range(b, -0.06, 0.06), rx: range(b, -0.05, 0.05) });
  b.box('charred', W * 0.4, 3 + H * 0.42, 0, W * 0.75, H * 0.4, D * 1.5, { rz: 0.1 });
  b.box('charred', -W * 0.35, 3 + H * 0.42, 0, W * 0.9, H * 0.24, D * 1.4, { rz: -0.08 });
  for (const sx of [-0.6, 0.6]) for (const sz of [-1, 1]) {
    if (chance(b, 0.35)) continue;
    b.add('metalDark', b.U.torus, sx * W, 3, sz * D * 0.9, 7, 7, 3);
  }
  b.box('rust', W * 1.2, 0, D * 1.1, W * 0.6, 1, D * 0.7, { ry: range(b, 0, 3), rz: 0.2, cast: false });
}

/** Vehicle obstacle kinds. */
export const VEHICLES = { car, bus, truck, wreck };
