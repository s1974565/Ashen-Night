import * as swatch from '../../theme/materials.ts';
import type * as Three from 'three';
import type { Builder } from './builder.ts';
import type { ObstacleShape } from './place.ts';
// Vehicles (instanced templates, one per style; body paint varies per instance): sedan, hatchback, pickup, van,
// police car, bus, cargo / tanker / military truck; and the burnt-out wreck (merged). Car bodies are side profiles
// extruded with rounded edges and wheel arches, under a glass greenhouse with painted pillars, on tyres with rims.
// Templates are modelled at the reference size in `ref` and scaled to each obstacle's footprint. Length runs along local X.
import { HALF_PI, pick, range, chance } from './parts.ts';
import { FUEL_RED, fuelBarrel } from './fuel.ts';
import { haulTruck } from './mine.ts';
import { mergeVerts } from './templates.ts';

const PAINT = [swatch.red403, swatch.denim359, swatch.gray735, swatch.gray269, swatch.sage451, swatch.sand597, swatch.rose391, swatch.stone826, swatch.sand512, swatch.steel431, swatch.stone679, swatch.gray356];
const BUS = [swatch.amber713, swatch.denim461, swatch.moss855, swatch.flame455];

/** Side profile extruded across the width with rounded (bevelled) edges, arches cut over the wheels; smooth shaded. */
function bodyGeo(THREE: typeof Three, top: number[][], bottom: number, arches: readonly number[], radius: number, width: number, bevel: number) {
  const side = new THREE.Shape(), front = top[top.length - 1];
  side.moveTo(front[0], bottom);
  for (const ax of [...arches].sort((point, nextPoint) => nextPoint - point)) {
    side.lineTo(ax + radius, bottom);
    side.absarc(ax, bottom, radius, 0, Math.PI, false);
  }
  for (const [posX, posY] of top) side.lineTo(posX, posY);
  const depth = Math.max(0.5, width - bevel * 2);
  const geometry = new THREE.ExtrudeGeometry(side, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel * 0.8, bevelSegments: 2, curveSegments: 6 });
  geometry.translate(0, 0, -depth / 2);
  const material = mergeVerts(THREE, geometry);
  material.computeVertexNormals();
  return material;
}

/** Glass greenhouse (windscreen, side and rear windows in one piece) on the beltline. */
function glassGeo(THREE: typeof Three, pts: number[][], width: number) {
  const side = new THREE.Shape(pts.map(([posX, posY]) => new THREE.Vector2(posX, posY)));
  const geometry = new THREE.ExtrudeGeometry(side, { depth: width - 1, bevelEnabled: true, bevelThickness: 0.5, bevelSize: 0.4, bevelSegments: 1 });
  geometry.translate(0, 0, -(width - 1) / 2);
  return geometry;
}

/** Tyres with rims and hubs at axle x positions, track half width tz, radius r, tyre width w; dark liners fill the arches. */
export function wheels(builder: Builder, xs: readonly number[], tz: number, radius: number, width = 2.8, track = tz * 2 + width) {
  for (const posX of xs) {
    builder.box('rubber', posX, radius * 0.5, 0, radius * 2.3, radius * 1.6, track - width * 2 + 0.6, { cast: false });
    for (const side of [-1, 1]) {
      builder.add('rubber', builder.U.cyl, posX, radius, side * tz, radius * 2, width, radius * 2, { rx: HALF_PI, rough: 0.85 });
      builder.add('metalLight', builder.U.cyl8, posX, radius, side * (tz + width / 2 - 0.15), radius * 1.1, 0.5, radius * 1.1, { rx: HALF_PI, cast: false, rough: 0.45, tint: swatch.gray697 });
    }
  }
}

/** Headlamps (pale glass, unlit: abandoned), red tail lamps, bumpers and a rear plate. */
function lamps(builder: Builder, fx: number, rx: number, posY: number, tz: number, track: number) {
  for (const side of [-1, 1]) {
    builder.box('ceramic', fx, posY, side * tz, 0.9, 2.2, 3.8, { tint: swatch.moss880, cast: false, rough: 0.15 });
    builder.box('paint', rx, posY + 0.4, side * tz, 0.9, 2.4, 3.4, { tint: swatch.red345, cast: false, rough: 0.25 });
  }
  builder.box('rubber', fx - 0.2, 2.6, 0, 1.6, 2.6, track - 1.2, { rough: 0.7, tint: swatch.gray349 });
  builder.box('rubber', rx + 0.2, 2.6, 0, 1.6, 2.6, track - 1.2, { rough: 0.7, tint: swatch.gray349 });
  builder.box('ceramic', rx - 0.15, 4.4, 0, 0.5, 2.2, 6, { tint: swatch.stone818, cast: false });
}

/** Door seams, handles and mirrors on both sides between x0 and x1 (door split at xs). */
function doors(builder: Builder, xs: readonly number[], y0: number, y1: number, tz: number, mirrorX: number) {
  for (const side of [-1, 1]) {
    for (const posX of xs) builder.box('metalDark', posX, y0, side * (tz + 0.05), 0.25, y1 - y0, 0.3, { cast: false });
    for (const posX of xs.slice(0, -1)) builder.box('metalDark', posX - 2.6, y1 - 2.2, side * (tz + 0.15), 1.8, 0.5, 0.4, { cast: false });
    builder.box('paint', mirrorX, y1 + 0.2, side * (tz + 1.2), 1.4, 1.6, 2.2, { paint: true });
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

function sedanBody(builder: Builder, variant: string) {
  const track = 21, hatch = variant === 'hatch', police = variant === 'police', paint = hatch ? HATCH : SEDAN;
  const body = { paint: !police, tint: police ? swatch.gray211 : undefined, rough: 0.4 };
  builder.add('paint', builder.template(`car:${hatch ? 'h' : 's'}`, (THREE) => bodyGeo(THREE, paint.body, 2.6, paint.arches, 4.5, track, 1.4)), 0, 0, 0, 1, 1, 1, body);
  builder.add('glass', builder.template(`carGlass:${hatch ? 'h' : 's'}`, (THREE) => glassGeo(THREE, paint.glass, track - 2.6)), 0, 0, 0, 1, 1, 1, { rough: 0.06, metal: 0.4 });
  const [rx0, ry0] = paint.glass[1], [rx1, ry1] = paint.glass[2], [ax, ay] = paint.glass[3], [cx, cy] = paint.glass[0];
  builder.box('paint', (rx0 + rx1) / 2, ry0 - 0.2, 0, rx1 - rx0 + 0.6, 0.9, track - 3.4, body);
  for (const side of [-1, 1]) {
    const posZ = side * (track / 2 - 1.9);
    builder.beam('paint', ax - 0.3, ay, posZ, rx1, ry1, posZ, 0.9, { ...body, depth: 0.9 });
    builder.beam('paint', cx + 0.3, cy, posZ, rx0, ry0, posZ, 1.3, { ...body, depth: 0.9 });
    builder.beam('paint', -3, 9.6, posZ, -3, 14.4, posZ, 0.9, { ...body, depth: 0.9 });
  }
  if (police) {
    for (const side of [-1, 1]) builder.add('paint', builder.U.plane, 2, 6.4, side * (track / 2 + 0.75), 18, 5.2, 1, { ry: side > 0 ? 0 : Math.PI, tint: swatch.gray931, cast: false });
    builder.box('metalDark', -3, ry0 + 0.6, 0, 4, 1, 14);
    builder.box('neon', -3, ry0 + 1.5, -4, 3, 1.4, 5, { tint: swatch.red643, cast: false });
    builder.box('neon', -3, ry0 + 1.5, 4, 3, 1.4, 5, { tint: swatch.blue577, cast: false });
  }
  doors(builder, hatch ? [-4, 9] : [-4, 8, -14], 3.4, 9.4, track / 2, 8.6);
  lamps(builder, paint.len / 2 + 0.2, -paint.len / 2 - 0.1, 6.5, track / 2 - 3, track);
  wheels(builder, paint.arches, track / 2 - 1.6, 3.6);
}

function pickupBody(builder: Builder) {
  const track = 22, body = { paint: true, rough: 0.45 };
  const top = [[-23, 3], [-23.4, 10.6], [-4.2, 10.6], [-3.4, 10.2], [10.6, 10.2], [22.4, 9.2], [23.6, 6.2], [23.2, 3]];
  builder.add('paint', builder.template('car:pickup', (THREE) => bodyGeo(THREE, top, 3, [14, -13], 5, track, 1.3)), 0, 0, 0, 1, 1, 1, body);
  builder.add('glass', builder.template('carGlass:pickup', (THREE) => glassGeo(THREE, [[-3.2, 10], [-3, 16.6], [5.4, 16.9], [10.4, 10]], track - 2.4)),
    0, 0, 0, 1, 1, 1, { rough: 0.06, metal: 0.4 });
  builder.box('paint', 1.2, 16.3, 0, 9.2, 1, track - 3.4, body);
  for (const side of [-1, 1]) builder.beam('paint', 10.1, 10.2, side * (track / 2 - 1.8), 5.4, 16.6, side * (track / 2 - 1.8), 1, { ...body, depth: 1 });
  builder.box('metalDark', -13.6, 10.62, 0, 17.6, 0.2, track - 3, { cast: false, rough: 0.9 });
  if (chance(builder, 0.6)) builder.box('canvas', -13.6, 10.6, 0, 16, 3.5, track - 4, { tint: swatch.moss446, cast: false });
  doors(builder, [-3.3, 10], 3.8, 10, track / 2, 9.5);
  lamps(builder, 23.8, -23.6, 7.2, track / 2 - 3, track);
  wheels(builder, [14, -13], track / 2 - 1.6, 4.1, 3);
}

function vanBody(builder: Builder) {
  const track = 22, body = { paint: true, rough: 0.45 };
  const top = [[-22, 2.8], [-22.3, 21], [-21, 23], [10.5, 23], [15.8, 15.2], [21, 12.6], [22.4, 9], [22, 2.8]];
  builder.add('paint', builder.template('car:van', (THREE) => bodyGeo(THREE, top, 2.8, [14, -13], 4.7, track, 1.5)), 0, 0, 0, 1, 1, 1, body);
  builder.beam('glass', 15.9, 15.6, 0, 10.9, 22.6, 0, 0.4, { depth: track - 4, rough: 0.06, metal: 0.4, cast: false });
  for (const side of [-1, 1]) builder.add('glass', builder.U.plane, 9, 18.2, side * (track / 2 + 0.6), 9, 6.4, 1, { ry: side > 0 ? 0 : Math.PI, rough: 0.06, metal: 0.4, cast: false });
  if (chance(builder, 0.5)) builder.add('paint', builder.U.plane, -6, 12, track / 2 + 0.62, 18, 12, 1, { tint: pick(builder, [swatch.stone870, swatch.flame481, swatch.denim400]), cast: false });
  doors(builder, [4, -2, -21], 3.8, 21.5, track / 2, 15);
  lamps(builder, 22.6, -22.4, 7.5, track / 2 - 3, track);
  wheels(builder, [14, -13], track / 2 - 1.6, 3.9);
}

/** Car (decor-free obstacle): style picks the body; paint comes from the instance tint. */
export const car = {
  name: 'car', lod: 'vehicle', ref: () => ({ W: 22, D: 11, H: 16 }),
  tint: (shape: ObstacleShape) => (shape.style === 'police' ? undefined : shape.rnd.next() < 0.12 ? swatch.umber412 : PAINT[Math.floor(shape.rnd.next() * PAINT.length)]),
  model(builder: Builder, variant: string) {
    if (variant === 'pickup') pickupBody(builder);
    else if (variant === 'van') vanBody(builder);
    else sedanBody(builder, variant);
  },
  low(builder: Builder, variant: string) {
    const police = variant === 'police';
    builder.box('paint', 0, 2, 0, 44, variant === 'van' ? 20 : 7.5, 21, { paint: !police, tint: police ? swatch.gray211 : undefined });
    if (variant !== 'van') builder.box('glass', -2, 9.5, 0, 22, 5, 18);
  },
};

/** City bus: long body, window band, destination board, big wheels. */
export const bus = {
  name: 'bus', lod: 'vehicle', ref: () => ({ W: 55, D: 14, H: 34 }), variant: () => 'base',
  tint: (shape: ObstacleShape) => BUS[Math.floor(shape.rnd.next() * BUS.length)],
  model(builder: Builder) {
    const length = 108, track = 27;
    builder.box('paint', 0, 4, 0, length, 28, track, { paint: true });
    for (const side of [-1, 1]) builder.add('glass', builder.U.plane, -4, 21, side * (track / 2 + 0.6), length - 22, 10, 1, { ry: side > 0 ? 0 : Math.PI });
    builder.add('glass', builder.U.plane, length / 2 + 0.6, 20, 0, track - 3, 14, 1, { ry: HALF_PI });
    builder.box('warmGlow', length / 2 + 0.4, 28, 0, 0.8, 3, track - 8, { glow: 0.9, tint: swatch.amber815, cast: false });
    builder.add('metalDark', builder.U.plane, length / 2 - 14, 14, track / 2 + 0.7, 10, 20, 1, { cast: false });
    builder.box('paint', 0, 32, 0, length - 4, 2, track - 2, { tint: swatch.gray882 });
    builder.box('metalDark', -length * 0.25, 34, 0, 18, 3, 14);
    for (let posX = -length / 2 + 18; posX < length / 2 - 20; posX += 13) {
      for (const side of [-1, 1]) builder.box('paint', posX, 16, side * (track / 2 + 0.3), 1.4, 10, 0.8, { paint: true, cast: false });
    }
    lamps(builder, length / 2 + 0.5, -length / 2 - 0.5, 9, track / 2 - 3, track);
    wheels(builder, [length * 0.33, -length * 0.3], track / 2 - 2, 5.5, 3.4, track);
  },
  low(builder: Builder) { builder.box('paint', 0, 3, 0, 108, 30, 27, { paint: true }); },
};

/** Truck: cab and chassis with a box, a tank (red, or bare steel where it was left `empty` and does not go off), or a canvas-covered military bed; or the haul truck of a mine. */
export const truck = {
  name: 'truck', lod: 'vehicle', ref: (variant: string) => (variant === 'haul' ? { W: 46, D: 26, H: 51 } : { W: 40, D: 14, H: 36 }),
  variant: (shape: ObstacleShape) => (shape.style === 'tanker' && shape.o.fuel === 'dry' ? 'empty' : shape.style ?? 'base'),
  tint: (shape: ObstacleShape) => (shape.style === 'haul' ? swatch.amber634 : shape.style === 'military' ? swatch.sage502 : PAINT[Math.floor(shape.rnd.next() * PAINT.length)]),
  model(builder: Builder, variant: string) {
    if (variant === 'haul') { haulTruck(builder); return; }
    const length = 80, track = 26;
    builder.box('metalDark', -4, 5, 0, length - 6, 4, track - 4);
    builder.box('paint', length / 2 - 9, 5, 0, 16, 22, track, { paint: true });
    builder.add('glass', builder.U.plane, length / 2 - 0.4, 21, 0, track - 4, 8, 1, { ry: HALF_PI, rough: 0.06, metal: 0.4 });
    for (const side of [-1, 1]) {
      builder.add('glass', builder.U.plane, length / 2 - 6, 21, side * (track / 2 + 0.6), 7, 7, 1, { ry: side > 0 ? 0 : Math.PI, rough: 0.06, metal: 0.4, cast: false });
    }
    builder.box('metalDark', length / 2, 5, 0, 1.6, 6, track - 2);
    lamps(builder, length / 2 + 0.6, -length / 2 + 2, 10, track / 2 - 3, track);
    const bx = -10, bl = length - 22;
    if (variant === 'tanker') {
      fuelBarrel(builder, bx, 22, track - 2, bl);
    } else if (variant === 'empty') {
      builder.add('steel', builder.U.cyl, bx, 22, 0, track - 2, bl, track - 2, { rz: HALF_PI });
    } else if (variant === 'military') {
      builder.box('wood', bx, 9, 0, bl, 8, track, { tint: swatch.sage502 });
      builder.add('canvas', builder.U.cyl, bx, 17, 0, track, bl, 22, { rz: HALF_PI, tint: swatch.sage501 });
      builder.add('rubber', builder.U.torus, length / 2 - 18, 16, track / 2 + 1, 10, 10, 4);
    } else {
      builder.box('corrugated', bx, 9, 0, bl, 27, track, { tint: pick(builder, [swatch.moss904, swatch.flame481, swatch.blue466, swatch.sand836]) });
      builder.box('metalDark', bx - bl / 2 - 0.5, 9, 0, 1, 27, track - 2, { cast: false });
    }
    wheels(builder, [length / 2 - 12, -length * 0.18, -length * 0.34], track / 2 - 2, 5, 3.4, track);
  },
  low(builder: Builder, variant: string) {
    if (variant === 'haul') haulTruck(builder, true);
    else {
      builder.box('paint', 0, 4, 0, 80, 32, 26, { paint: true });
      if (variant === 'tanker') builder.box('paint', -10, 9, 0, 58, 28, 27, FUEL_RED);
    }
  },
};

/** Burnt-out vehicle hulk: charred body sitting on its rims, a missing door, scattered panels. */
export function wreck(builder: Builder, shape: ObstacleShape) {
  const { W: halfWidth, D: halfDepth, H: height } = shape;
  shape.damage = 0.58;
  builder.box(
    'rust', 0, 3, 0, halfWidth * 1.9, height * 0.42, halfDepth * 1.75,
    { tint: pick(builder, [swatch.white, swatch.gray792, swatch.stone590]), rz: range(builder, -0.06, 0.06), rx: range(builder, -0.05, 0.05) }
  );
  builder.box('charred', halfWidth * 0.4, 3 + height * 0.42, 0, halfWidth * 0.75, height * 0.4, halfDepth * 1.5, { rz: 0.1 });
  builder.box('charred', -halfWidth * 0.35, 3 + height * 0.42, 0, halfWidth * 0.9, height * 0.24, halfDepth * 1.4, { rz: -0.08 });
  for (const sx of [-0.6, 0.6]) for (const sz of [-1, 1]) {
    if (chance(builder, 0.35)) continue;
    builder.add('metalDark', builder.U.torus, sx * halfWidth, 3, sz * halfDepth * 0.9, 7, 7, 3);
  }
  builder.box('rust', halfWidth * 1.2, 0, halfDepth * 1.1, halfWidth * 0.6, 1, halfDepth * 0.7, { ry: range(builder, 0, 3), rz: 0.2, cast: false });
}

/** Vehicle obstacle kinds. */
export const VEHICLES = { car, bus, truck, wreck };
