import * as swatch from '../../theme/materials.ts';
import type { Builder } from './builder.ts';
import type { ObstacleShape } from './place.ts';
// Industry and tall structures: warehouses, factories (plant, refinery, smelter), tower crane, pipe rack, rail wagons,
// containers, drilling rig, conveyor, mine mouth, tanks (fuel, water, gas sphere), chimney stack, water tower, comm tower,
// power pylon, wind turbine.
import { turbineHall } from './outskirts.ts';
import { PROPS } from '../../config/index.ts';
import { lerp } from '../../core/math.ts';
import { FUEL_LID, FUEL_RED, fuelBand, fuelBarrel } from './fuel.ts';
import { greatMouth } from './mine.ts';
import { HALF_PI, pick, range, chance, stoneTint, lattice, truss, ladder, flatRoof, door, pane, paneRows, chimneyStack } from './parts.ts';

const CONTAINER: Record<string, number> = { red: swatch.flame561, blue: swatch.blue513, green: swatch.green532, rust: swatch.umber513, white: swatch.gray890 };
const PIPE_TINTS = [swatch.gold773, swatch.slate711, swatch.umber513, swatch.gray843, swatch.sage590];

/** Roll-up dock door with a lamp over it, on the +X wall at z. */
function dockDoor(builder: Builder, posX: number, posZ: number, width: number, height: number) {
  builder.add('corrugated', builder.U.plane, posX + 0.7, height / 2 + 4, posZ, width, height, 1, { ry: HALF_PI, tint: swatch.slate543, cast: false });
  builder.box('hazard', posX + 1, 4, posZ - width / 2 - 1.5, 1.2, height, 2, { cast: false });
  builder.box('hazard', posX + 1, 4, posZ + width / 2 + 1.5, 1.2, height, 2, { cast: false });
  builder.lamp(posX + 3, height + 8, posZ, 2.4, { intensity: 0.9, distance: 0.9 });
}

/** Warehouse: metal shed with docks and skylights, brick with a sawtooth roof, or an arched hangar. */
export function warehouse(builder: Builder, shape: ObstacleShape) {
  const halfWidth = shape.W - 2, halfDepth = shape.D - 2, height = shape.H;
  builder.box('concreteDark', 0, -6, 0, halfWidth * 2 + 2, 8, halfDepth * 2 + 2);
  if (shape.style === 'hangar') {
    const wallH = height * 0.3;
    builder.box('corrugated', 0, 2, 0, halfWidth * 2, wallH, halfDepth * 2, { tint: swatch.moss698 });
    builder.add('roofMetal', builder.U.cyl, 0, wallH + 2, 0, (height - wallH) * 2, halfWidth * 2 + 2, halfDepth * 2 + 2, { rz: HALF_PI, tint: swatch.pine653 });
    builder.add('metalDark', builder.U.plane, halfWidth + 1.6, height * 0.36, 0, halfDepth * 1.5, height * 0.7, 1, { ry: HALF_PI, tint: swatch.slate362, cast: false });
    for (let posZ = -halfDepth * 0.7; posZ <= halfDepth * 0.7 + 0.1; posZ += halfDepth * 0.35) builder.box('metalDark', halfWidth + 1.8, 0, posZ, 1.5, height * 0.7, 1.5, { cast: false });
    for (const side of [-1, 1]) { builder.lamp(
      halfWidth + 4, height * 0.75, side * halfDepth * 0.5, 3, { intensity: 1.2, distance: 1.2 }
    ); builder.cone(halfWidth + 4, height * 0.75, side * halfDepth * 0.5, 40); }
    paneRows(builder, halfWidth, halfDepth, 1, 30, { only: [1, -1], sill: 12, h: 10, w: 16, spacing: 40 });
    return;
  }
  const brick = shape.style === 'brick', wallH = height * (brick ? 0.62 : 0.7);
  builder.box(brick ? 'brick' : 'corrugated', 0, 2, 0, halfWidth * 2, wallH - 2, halfDepth * 2, { tint: brick ? swatch.white : pick(builder, [swatch.steel752, swatch.moss708, swatch.stone759, swatch.steel678]) });
  builder.box('paint', 0, wallH - 10, 0, halfWidth * 2 + 0.8, 3, halfDepth * 2 + 0.8, { tint: pick(builder, [swatch.flame564, swatch.blue506, swatch.amber741]), cast: false });
  if (brick) {
    const teeth = Math.max(3, Math.round(halfWidth / 26)), tw = (halfWidth * 2) / teeth, rise = height - wallH;
    for (let index = 0; index < teeth; index++) {
      const posX = -halfWidth + tw * (index + 0.5);
      builder.add('roofMetal', builder.U.wedge, posX, wallH + rise / 2, 0, halfDepth * 2, rise, tw, { ry: -HALF_PI, tint: swatch.slate480 });
      builder.add('window', builder.U.plane, posX - tw / 2 + 0.6, wallH + rise / 2, 0, halfDepth * 1.9, rise * 0.8, 1, { ry: -HALF_PI, cast: false });
    }
    paneRows(builder, halfWidth, halfDepth, 1, 40, { sill: 14, h: 22, w: 12, spacing: 30, lintel: 'brick' });
    chimneyStack(builder, -halfWidth * 0.8, halfDepth * 0.7, wallH, height + 40, { size: 14 });
  } else {
    builder.add(
      'roofMetal', builder.U.gable, 0, wallH + (height - wallH) / 2, 0, halfWidth * 2 + 4, height - wallH,
      halfDepth * 2 + 4, { tint: pick(builder, [swatch.steel656, swatch.umber497, swatch.moss562]) }
    );
    for (let posX = -halfWidth * 0.7; posX <= halfWidth * 0.7; posX += halfWidth * 0.35) {
      builder.add('warmGlow', builder.U.plane, posX, wallH + (height - wallH) * 0.52, halfDepth * 0.45, 14, halfDepth * 0.75, 1, { rx: -HALF_PI + 0.5, glow: 0.55, cast: false });
    }
    const count = Math.max(1, Math.min(4, Math.round(halfDepth / 30)));
    for (let index = 0; index < count; index++) dockDoor(builder, halfWidth, ((index + 0.5) / count * 2 - 1) * halfDepth * 0.7, 20, 24);
    builder.box('concrete', halfWidth + 7, 0, 0, 14, 4, halfDepth * 1.6, { tint: swatch.stone674 });
    builder.smoke(-halfWidth * 0.5, height, -halfDepth * 0.3, 6, 0.15);
  }
  door(builder, -halfWidth, halfDepth * 0.5, -HALF_PI, -1, 0, { tint: swatch.slate488 });
}

/** Factory: plant with stacks and pipes, refinery columns with a flare, or a smelter with glowing furnaces. */
export function factory(builder: Builder, shape: ObstacleShape) {
  const halfWidth = shape.W - 2, halfDepth = shape.D - 2, height = shape.H;
  builder.box('concreteDark', 0, -6, 0, halfWidth * 2 + 2, 8, halfDepth * 2 + 2);
  if (shape.style === 'refinery') return refinery(builder, halfWidth, halfDepth, height);
  if (shape.style === 'turbines') return turbineHall(builder, halfWidth, halfDepth, height);
  const smelter = shape.style === 'smelter', hallH = height * (smelter ? 0.6 : 0.45);
  builder.box(smelter ? 'brick' : 'corrugated', -halfWidth * 0.15, 2, 0, halfWidth * 1.7, hallH, halfDepth * 2, { tint: smelter ? swatch.clay645 : swatch.gray741 });
  builder.add('roofMetal', builder.U.gable, -halfWidth * 0.15, hallH + 2 + 9, 0, halfWidth * 1.7 + 3, 18, halfDepth * 2 + 3, { tint: swatch.gray537 });
  builder.box('glass', -halfWidth * 0.15, hallH + 20, 0, halfWidth * 1.4, 7, 8);
  // office block at the front
  builder.box('officeWin', halfWidth * 0.72, 2, halfDepth * 0.4, halfWidth * 0.28 * 2, 44, halfDepth * 0.6 * 2, { tint: swatch.stone871 });
  flatRoof(builder, halfWidth * 0.28, halfDepth * 0.6, 46, { units: 1, parapet: 3 });
  const stacks = smelter ? 2 : 3;
  for (let index = 0; index < stacks; index++) {
    const posX = -halfWidth * 0.7 + index * 26, posZ = -halfDepth * 0.65, localHeight = height * range(builder, 1.05, 1.35);
    builder.add(smelter ? 'brick' : 'concrete', builder.U.taper, posX, localHeight / 2, posZ, 16, localHeight, 16, { tint: swatch.stone822 });
    builder.box('paint', posX, localHeight - 22, posZ, 11, 6, 11, { tint: swatch.flame564, cast: false });
    builder.blink(posX, localHeight + 1, posZ, 2);
    builder.smoke(posX, localHeight + 2, posZ, 6, smelter ? 1 : 0.6, smelter ? 0.15 : 0);
  }
  if (smelter) {
    for (const posZ of [-halfDepth * 0.4, halfDepth * 0.4]) {
      builder.add('fireGlow', builder.U.plane, halfWidth * 0.55 + 0.6, 16, posZ, 16, 22, 1, { ry: HALF_PI, glow: 3.5, cast: false });
      builder.light(halfWidth * 0.55 + 14, 14, posZ, swatch.flame725, 1.6, 1.1, true);
      builder.halo(halfWidth * 0.55 + 6, 16, posZ, 50, swatch.flame725, 0.5);
    }
    builder.beam('rust', -halfWidth, 2, halfDepth * 0.85, halfWidth * 0.2, hallH + 10, halfDepth * 0.85, 8);
    builder.box('rust', -halfWidth * 0.85, 0, halfDepth * 0.85, 24, 22, 24);
  } else {
    for (let index = 0; index < 4; index++) {
      const posY = 12 + index * 7, tint = pick(builder, PIPE_TINTS);
      builder.add('metal', builder.U.cyl8, -halfWidth * 0.15, posY, halfDepth + 4 + index * 1.5, 3, halfWidth * 1.6, 3, { rz: HALF_PI, tint });
    }
    for (const [posX, posZ] of [[halfWidth * 0.55, -halfDepth * 0.6], [halfWidth * 0.75, -halfDepth * 0.6]]) {
      builder.cyl('steel', posX, 0, posZ, 12, 34, { tint: swatch.gray890 });
      builder.add('steel', builder.U.dome, posX, 34, posZ, 24, 8, 24);
    }
  }
  builder.lamp(halfWidth * 1.0 + 1, 30, halfDepth * 0.4, 2.6, { intensity: 0.9 });
}

function refinery(builder: Builder, halfWidth: number, halfDepth: number, height: number) {
  const cols = [
    [-halfWidth * 0.55, -halfDepth * 0.4, 14, height], [-halfWidth * 0.2, -halfDepth * 0.5, 10, height * 0.8],
    [-halfWidth * 0.55, halfDepth * 0.35, 11, height * 0.9],
    [halfWidth * 0.15, halfDepth * 0.45, 8, height * 0.65]
  ];
  for (const [posX, posZ, radius, localHeight] of cols) {
    builder.cyl('steel', posX, 0, posZ, radius, localHeight, { tint: swatch.gray868 });
    builder.add('steel', builder.U.dome, posX, localHeight, posZ, radius * 2, radius * 0.6, radius * 2);
    for (let posY = 30; posY < localHeight - 10; posY += 34) {
      builder.cyl('metalDark', posX, posY, posZ, radius + 4, 1.2, { cast: false });
      builder.lamp(posX + radius + 3, posY + 4, posZ, 1.6, { light: false, haloScale: 9 });
    }
    ladder(builder, posX - radius - 2, posZ, 0, localHeight, { w: 4 });
  }
  piperackBody(builder, halfWidth * 1.6, 9, 40, -halfWidth * 0.15, 0);
  // gas spheres
  for (const posX of [halfWidth * 0.55, halfWidth * 0.82]) gasSphere(builder, posX, -halfDepth * 0.5, halfDepth * 0.32);
  // flare stack
  const fx = halfWidth * 0.75, fz = halfDepth * 0.6, fh = height * 1.25;
  builder.beam('metalDark', fx, 0, fz, fx, fh, fz, 4);
  lattice(builder, 'metalDark', 8, 3, 0, fh * 0.9, 6, 0.8, { single: true });
  builder.add('fireGlow', builder.U.cone, fx, fh + 10, fz, 9, 22, 9, { glow: 4, cast: false });
  builder.halo(fx, fh + 12, fz, 60, swatch.orange752, 0.5);
  builder.light(fx, fh + 10, fz, swatch.orange752, 2.2, 2, true);
  builder.smoke(fx, fh + 22, fz, 6, 0.6, 0.4);
  builder.blink(fx, fh * 0.6, fz + 5, 2);
}

/** Sphere tank for gas on legs with braces and a stair. */
function gasSphere(builder: Builder, posX: number, posZ: number, radius: number) {
  for (let index = 0; index < 6; index++) {
    const angle = (index / 6) * Math.PI * 2, lx = posX + Math.cos(angle) * radius * 0.85, lz = posZ + Math.sin(angle) * radius * 0.85;
    builder.beam('metalDark', lx, 0, lz, lx, radius * 1.1, lz, 3);
    const a2 = angle + Math.PI / 3, mx = posX + Math.cos(a2) * radius * 0.85, mz = posZ + Math.sin(a2) * radius * 0.85;
    builder.beam('metalDark', lx, 2, lz, mx, radius * 0.9, mz, 1);
  }
  builder.add('paint', builder.U.ball, posX, radius * 1.2, posZ, radius * 2, radius * 2, radius * 2, FUEL_RED);
  fuelBand(builder, posX, radius * 1.2, posZ, radius, radius * 0.42);
  builder.beam('metalDark', posX + radius * 1.3, 0, posZ, posX + radius * 0.5, radius * 2, posZ, 2.5);
}

/** Pipe rack body: frames every 30 units, two levels of pipes along local X, a walkway on top. */
function piperackBody(builder: Builder, length: number, thickness: number, height: number, cx = 0, cz = 0) {
  for (let posX = -length / 2; posX <= length / 2 + 0.1; posX += 30) {
    for (const side of [-1, 1]) builder.box('metalDark', cx + posX, 0, cz + side * thickness, 2.4, height, 2.4);
    for (const posY of [height * 0.5, height]) builder.box('metalDark', cx + posX, posY - 2, cz, 2.4, 2, thickness * 2 + 2.4);
  }
  for (const posY of [height * 0.5, height]) {
    const count = Math.max(2, Math.round(thickness / 3));
    for (let index = 0; index < count; index++) {
      const radius = range(builder, 1.4, 3);
      builder.add(
        'metal', builder.U.cyl8, cx, posY + radius, cz + ((index + 0.5) / count * 2 - 1) * thickness * 0.85,
        radius * 2, length, radius * 2, { rz: HALF_PI, tint: pick(builder, PIPE_TINTS) }
      );
    }
  }
}

/** Steel pipe rack. */
export function piperack(builder: Builder, shape: ObstacleShape) {
  const long = shape.W >= shape.D;
  builder.sub(0, 0, 0, long ? 0 : HALF_PI, () => piperackBody(builder, (long ? shape.W : shape.D) * 2, long ? shape.D : shape.W, Math.max(20, shape.H - 8)));
}

/** Rail wagon: boxcar, tanker, hopper or flat car, on two bogies. */
export function wagon(builder: Builder, shape: ObstacleShape) {
  const long = shape.W >= shape.D;
  builder.sub(0, 0, 0, long ? 0 : HALF_PI, () => {
    const length = (long ? shape.W : shape.D) * 2 - 2, thickness = (long ? shape.D : shape.W) * 2 - 1, height = shape.H;
    for (const localSide of [-1, 1]) {
      const posX = localSide * length * 0.33;
      builder.box('metalDark', posX, 2, 0, 18, 6, thickness * 0.8);
      for (const width of [-5, 5]) for (const side of [-1, 1]) builder.add('metalDark', builder.U.cyl8, posX + width, 4, side * thickness * 0.38, 8, 2, 8, { rx: HALF_PI });
    }
    builder.box('metalDark', 0, 8, 0, length, 3, thickness);
    for (const side of [-1, 1]) builder.box('metalDark', side * (length / 2 + 2), 8, 0, 4, 2, 3, { cast: false });
    const st = shape.style ?? 'box';
    if (st === 'tanker') {
      fuelBarrel(builder, 0, 11 + thickness * 0.45, thickness * 0.95, length - 4);
      builder.cyl('metal', 0, 11 + thickness * 0.9, 0, 3, 3, { tint: swatch.gray293 });
    } else if (st === 'hopper') {
      const localHeight = height - 12;
      builder.box('rust', 0, 11 + localHeight * 0.35, 0, length - 2, localHeight * 0.65, thickness, { tint: swatch.umber627 });
      for (let index = -1; index <= 1; index++) builder.add(
        'rust', builder.U.pyramid, index * length * 0.3, 11 + localHeight * 0.18, 0, length * 0.28,
        localHeight * 0.36, thickness * 0.9, { rx: Math.PI, tint: swatch.umber513 }
      );
      for (let posX = -length / 2 + 6; posX < length / 2; posX += 10) builder.box(
        'rust', posX, 11 + localHeight * 0.35, 0, 1.2, localHeight * 0.65, thickness + 0.8,
        { tint: swatch.umber458, cast: false }
      );
    } else if (st === 'flat') {
      const load = pick(builder, ['container', 'pipes', 'logs']);
      if (load === 'container') {
        builder.box('corrugated', 0, 11, 0, length * 0.8, height - 11, thickness * 0.95, { tint: pick(builder, Object.values(CONTAINER)) });
      } else {
        for (let index = 0; index < 5; index++) {
          builder.add(load === 'logs' ? 'bark' : 'rust', builder.U.cyl8, 0, 13 + (index % 2) * 4 + Math.floor(index / 2) * 3.5, (index % 3 - 1) * 4.5,
            4.5, length * 0.85, 4.5, { rz: HALF_PI });
        }
      }
    } else {
      builder.box('corrugated', 0, 11, 0, length, height - 11, thickness, { tint: pick(builder, [swatch.flame482, swatch.slate517, swatch.sand475, swatch.sand640]) });
      builder.add('corrugated', builder.U.plane, 0, 11 + (height - 11) / 2, thickness / 2 + 0.6, length * 0.28, height - 15, 1, { tint: swatch.umber479, cast: false });
      builder.box('metalDark', 0, height, 0, length + 1, 1.5, thickness + 1, { cast: false });
    }
  });
}

/** Shipping containers stacked to the obstacle height, ribbed sides, door ends with lock bars. */
export function container(builder: Builder, shape: ObstacleShape) {
  const stacks = Math.max(1, Math.round(shape.H / 26)), height = shape.H / stacks;
  const long = shape.W >= shape.D;
  builder.sub(0, 0, 0, long ? 0 : HALF_PI, () => {
    const length = long ? shape.W : shape.D, thickness = long ? shape.D : shape.W;
    for (let side = 0; side < stacks; side++) {
      const y0 = side * height, tint = side === 0 && shape.style ? CONTAINER[shape.style] ?? CONTAINER.rust : pick(builder, Object.values(CONTAINER)), shift = side ? range(builder, -4, 4) : 0;
      builder.box('corrugated', shift, y0, 0, length * 2, height - 0.5, thickness * 2, { tint, closed: side > 0 });
      for (const end of [-1, 1]) {
        builder.box('metal', shift + end * (length + 0.3), y0 + 1, 0, 1, height - 2.5, thickness * 2 - 1.5, { tint });
        for (const bar of [-0.25, 0.25]) builder.box('metalDark', shift + end * (length + 0.8), y0 + 2, bar * thickness * 2, 0.6, height - 4, 0.8, { cast: false });
      }
      for (const cx of [-1, 1]) for (const cz of [-1, 1]) builder.box('metalDark', shift + cx * (length - 1), y0, cz * (thickness - 1), 2.4, height - 0.5, 2.4, { cast: false });
    }
  });
}

/** Drilling rig: derrick lattice, drawworks house with a lit window, pipe rack, work lights. */
export function rig(builder: Builder, shape: ObstacleShape) {
  const { W: halfWidth, D: halfDepth, H: height } = shape, a0 = Math.min(halfWidth, halfDepth) * 0.5;
  builder.box('metalDark', 0, -4, 0, halfWidth * 2, 12, halfDepth * 2);
  lattice(builder, 'rust', a0, a0 * 0.25, 8, height * 0.95, 7, 1.8);
  builder.beam('metalLight', 0, 8, 0, 0, height * 0.8, 0, 4, { geo: builder.U.cyl8 });
  builder.box('corrugated', -halfWidth * 0.6, 8, halfDepth * 0.55, halfWidth * 0.7, 22, halfDepth * 0.6, { tint: swatch.sage820 });
  pane(builder, -halfWidth * 0.25 + 0.4, 16, halfDepth * 0.55, 10, 8, HALF_PI, 1, 0);
  for (let index = 0; index < 3; index++) builder.beam(
    'rust', halfWidth * 0.4 + index * 5, 10, -halfDepth * 0.8, halfWidth * 0.4 + index * 5, 10, halfDepth * 0.2,
    4, { geo: builder.U.cyl8 }
  );
  for (const posY of [height * 0.35, height * 0.65]) builder.lamp(a0 * 0.7, posY, a0 * 0.7, 3.5, { intensity: 1.2 });
  builder.blink(0, height + 2, 0, 4);
}

/** Inclined belt conveyor on trestles with a head house. */
export function conveyor(builder: Builder, shape: ObstacleShape) {
  const long = shape.W >= shape.D, length = long ? shape.W : shape.D, thickness = (long ? shape.D : shape.W) * 0.9;
  builder.sub(0, 0, 0, long ? 0 : HALF_PI, () => {
    const y0 = 8, y1 = shape.H - 6;
    builder.beam('metalDark', -length, y0, 0, length, y1, 0, thickness, { depth: 3 });
    builder.beam('rubber', -length, y0 + 2, 0, length, y1 + 2, 0, thickness * 0.8, { depth: 1, cast: false });
    for (const side of [-1, 1]) builder.beam('rust', -length, y0 + 4, side * thickness * 0.5, length, y1 + 4, side * thickness * 0.5, 1.6);
    for (let along = -length + 30; along < length; along += 60) {
      const posY = lerp(y0, y1, (along + length) / (2 * length));
      for (const side of [-1, 1]) builder.beam('rust', along, 0, side * thickness * 0.5, along, posY, side * thickness * 0.5, 2.2);
    }
    builder.box('corrugated', length - 10, y1 - 6, 0, 24, 18, 24, { tint: swatch.sand586 });
    builder.lamp(length - 10, y1 + 16, 0, 3);
  });
}

/** Mine portal in a rock ridge: timber frame, lamps, rails out of the dark, headframe on top. */
export function minemouth(builder: Builder, shape: ObstacleShape) {
  if (shape.style === 'great') { greatMouth(builder, shape); return; }
  const { W: halfWidth, D: halfDepth, H: height } = shape, tint = stoneTint(builder);
  for (const [bx, bz, bh, bs] of [[-0.45, 0, 1, 1.1], [-0.05, -0.55, 0.65, 0.75], [-0.05, 0.55, 0.6, 0.8], [0.25, 0, 0.45, 0.7]]) {
    builder.add(
      'rock', pick(builder, builder.rocks), bx * halfWidth, height * bh * 0.4, bz * halfDepth,
      halfWidth * 1.5 * bs, height * bh * 1.1, halfDepth * 1.4 * bs, { ry: range(builder, 0, 6.3), tint }
    );
  }
  const ow = Math.min(halfDepth * 0.4, 34), oh = Math.min(height * 0.25, 40), fx = halfWidth * 0.72;
  builder.box('charred', fx - 30, 0, 0, 64, oh, ow * 2, { tint: swatch.gray252 });
  builder.add('charred', builder.U.plane, fx + 2.2, oh / 2, 0, ow * 2, oh, 1, { ry: HALF_PI, tint: swatch.gray122 });
  for (const side of [-1, 1]) builder.box('timber', fx + 3, 0, side * (ow + 3), 6, oh + 4, 6);
  builder.box('timber', fx + 3, oh, 0, 7, 7, ow * 2 + 14);
  builder.box('concreteDark', fx - 6, oh + 7, 0, 18, 10, ow * 2 + 30, { tint: swatch.gray686 });
  for (const side of [-1, 1]) builder.lamp(fx + 8, oh + 12, side * (ow + 6), 3);
  for (const side of [-1, 1]) builder.beam('metalLight', fx + 2, 0.8, side * 9, fx + 160, 0.8, side * 9, 1.4);
  for (let along = fx + 6; along < fx + 160; along += 14) builder.box('timber', along, 0, 0, 4, 1, 26, { cast: false });
  const top = height * 0.95;
  lattice(builder, 'rust', 16, 8, height * 0.45, top, 4, 1.4);
  builder.add('metalDark', builder.U.cyl, 0, top + 4, 0, 22, 4, 22, { rx: HALF_PI });
  builder.blink(0, top + 14, 0, 3.5);
}

/** Tank: fuel (red with a white band, spiral stair, bund wall, warning lights), water (green) or a gas sphere (red). */
export function tank(builder: Builder, shape: ObstacleShape) {
  const radius = shape.W, height = shape.H;
  if (shape.style === 'gas') { gasSphere(builder, 0, 0, Math.min(radius * 0.8, height * 0.45)); builder.box('hazard', radius * 0.85, 0, 0, 1, 8, 16, { cast: false }); return; }
  const water = shape.style === 'water', localRadius = radius * 0.9, localHeight = height * 0.85;
  if (!water) for (let index = 0; index < 16; index++) {
    const angle = (index / 16) * Math.PI * 2;
    builder.box('concrete', Math.cos(angle) * radius * 0.98, 0, Math.sin(angle) * radius * 0.98, 5, 7, radius * 0.42, { ry: -angle, tint: swatch.stone674, cast: false });
  }
  builder.cyl('paint', 0, 0, 0, localRadius, localHeight, water ? { tint: swatch.jade604 } : FUEL_RED);
  builder.add('paint', builder.U.cone, 0, localHeight + 4, 0, localRadius * 2 + 1, 8, localRadius * 2 + 1, water ? { tint: swatch.jade550 } : FUEL_LID);
  for (let posY = 18; posY < localHeight; posY += 22) builder.cyl('metalLight', 0, posY, 0, localRadius + 0.5, 1, { cast: false });
  for (let index = 0; index < 20; index++) {
    const a0 = (index / 20) * Math.PI * 1.6, a1 = ((index + 1) / 20) * Math.PI * 1.6;
    builder.beam('metalDark', Math.cos(a0) * (localRadius + 3), (index / 20) * localHeight, Math.sin(a0) * (localRadius + 3), Math.cos(a1) * (localRadius + 3), ((index + 1) / 20) * localHeight,
      Math.sin(a1) * (localRadius + 3), 1.6, { cast: false });
  }
  if (!water) {
    fuelBand(builder, 0, localHeight * 0.62, 0, localRadius, localHeight * 0.24);
    builder.blink(0, localHeight + 9, 0, 2.2);
  }
}

/** Tall factory stack: tapered, red and white bands, platforms, aviation lights, a smoke plume. */
export function chimney(builder: Builder, shape: ObstacleShape) {
  const radius = shape.W, height = shape.H, brick = chance(builder, 0.4);
  builder.box('concreteDark', 0, -4, 0, radius * 2.6, 10, radius * 2.6);
  builder.add(brick ? 'brick' : 'concrete', builder.U.taper, 0, height / 2, 0, radius * 2, height, radius * 2, { tint: brick ? swatch.white : swatch.stone822 });
  for (const [factor, tint] of [[0.9, swatch.flame564], [0.84, swatch.stone944], [0.78, swatch.flame564]]) {
    const rr = radius * lerp(1, 0.64, factor);
    builder.cyl('paint', 0, height * factor - height * 0.03, 0, rr + 0.4, height * 0.06, { tint, cast: false });
  }
  for (const factor of [0.5, 0.95]) {
    const rr = radius * lerp(1, 0.64, factor);
    builder.cyl('metalDark', 0, height * factor, 0, rr + 4, 1.2, { cast: false });
    builder.blink(rr + 3, height * factor + 2, 0, 2.4);
  }
  ladder(builder, radius * 0.9, 0, 0, height * 0.95, { w: 4 });
  builder.smoke(0, height + 4, 0, radius * 0.8, 1);
}

/** Water tower: braced legs, tank with a conical roof and painted band, catwalk, ladder. */
export function watertower(builder: Builder, shape: ObstacleShape) {
  const radius = shape.W, height = shape.H, tankH = height * 0.32, legTop = height - tankH - 12, localRadius = radius * 0.95;
  const legs = 6;
  for (let index = 0; index < legs; index++) {
    const angle = (index / legs) * Math.PI * 2, b2 = ((index + 1) / legs) * Math.PI * 2;
    const x0 = Math.cos(angle) * radius * 1.05, z0 = Math.sin(angle) * radius * 1.05, x1 = Math.cos(angle) * localRadius * 0.75, z1 = Math.sin(angle) * localRadius * 0.75;
    builder.beam('metalDark', x0, 0, z0, x1, legTop, z1, 3.2);
    for (let side = 0; side < 3; side++) {
      const ya = (legTop / 3) * side, yb = (legTop / 3) * (side + 1), ta = ya / legTop, tb = yb / legTop;
      const ax = lerp(x0, x1, ta), az = lerp(z0, z1, ta), nx = lerp(Math.cos(b2) * radius * 1.05, Math.cos(b2) * localRadius * 0.75, tb),
        nz = lerp(Math.sin(b2) * radius * 1.05, Math.sin(b2) * localRadius * 0.75, tb);
      builder.beam('metalDark', ax, ya, az, nx, yb, nz, 1);
    }
  }
  builder.beam('metalDark', 0, 0, 0, 0, legTop, 0, 4, { geo: builder.U.cyl8 });
  builder.add('steel', builder.U.cone, 0, legTop + 2, 0, localRadius * 2, 8, localRadius * 2, { rx: Math.PI, tint: swatch.gray793 });
  builder.cyl('steel', 0, legTop + 6, 0, localRadius, tankH, { tint: pick(builder, [swatch.gray843, swatch.steel743, swatch.sage795]) });
  builder.cyl('paint', 0, legTop + 6 + tankH * 0.45, 0, localRadius + 0.3, tankH * 0.22, { tint: pick(builder, [swatch.blue513, swatch.jade478]), cast: false });
  builder.add('steel', builder.U.cone, 0, legTop + 6 + tankH + 6, 0, localRadius * 2 + 2, 12, localRadius * 2 + 2, { tint: swatch.slate651 });
  builder.cyl('metalDark', 0, legTop + 6, 0, localRadius + 4, 1.2, { cast: false });
  ladder(builder, radius * 1.05, 0, 0, legTop + 6, { w: 4 });
  builder.blink(0, legTop + tankH + 20, 0, 2.6);
}

/** Lattice comm tower with an equipment cabin and a beacon. */
export function tower(builder: Builder, shape: ObstacleShape) {
  const a0 = shape.W * 0.7, top = shape.H * 0.82;
  lattice(builder, 'metalDark', a0, a0 * 0.35, 0, top, 5, 1.6);
  builder.box('metalDark', 0, top, 0, a0 * 1.3, 3, a0 * 1.3);
  builder.box('rust', 0, top + 3, 0, a0 * 0.9, 16, a0 * 0.9);
  builder.add('warmGlow', builder.U.box, 0, top + 12, 0, a0 * 0.92, 4, a0 * 0.92, { glow: 1.4 });
  builder.beam('metalLight', 0, top + 19, 0, 0, shape.H, 0, 1.2);
  builder.blink(0, shape.H + 2, 0, 3.5);
  builder.light(0, top + 10, 0, PROPS.window.color, 0.7, 1);
  for (const side of [-1, 1]) builder.add('paint', builder.U.dome, side * a0 * 0.6, top - 20, 0, 12, 4, 12, { rz: side * HALF_PI, tint: swatch.gray882 });
}

/** Power pylon: tapered lattice, two cross arms with insulators (spark sources), beacon. */
export function pylon(builder: Builder, shape: ObstacleShape) {
  const halfWidth = shape.W, height = shape.H, a0 = halfWidth * 0.6;
  lattice(builder, 'metalLight', a0, a0 * 0.18, 0, height * 0.9, 6, 1.4);
  for (const [posY, span] of pylonArms(halfWidth, height)) {
    builder.beam('metalLight', -span, posY, 0, span, posY, 0, 2);
    for (const side of [-1, 1]) {
      builder.add('ceramic', builder.U.cyl8, side * span * 0.92, posY - 6, 0, 2.6, 10, 2.6, { tint: swatch.mist694 });
      builder.spark(side * span * 0.92, posY - 11, 0);
    }
  }
  builder.beam('metalLight', 0, height * 0.9, 0, 0, height, 0, 1.4);
  builder.blink(0, height + 2, 0, 4);
}

/** Cross-arm heights and half spans of a pylon (shared with the cable linker). */
export function pylonArms(halfWidth: number, height: number) { return [[height * 0.68, halfWidth * 1.5], [height * 0.82, halfWidth * 1.1]]; }

/** Wind turbine: tapered tower, nacelle, three-blade rotor turning in the wind. */
export function turbine(builder: Builder, shape: ObstacleShape) {
  const radius = shape.W, height = shape.H, hub = height * 0.8, blade = height * 0.32;
  builder.box('concrete', 0, -3, 0, radius * 3, 5, radius * 3, { tint: swatch.stone674 });
  builder.add('paint', builder.U.taper, 0, hub / 2, 0, radius * 2, hub, radius * 2, { tint: swatch.gray941 });
  builder.box('paint', -6, hub - 4, 0, 26, 9, 10, { tint: swatch.gray916 });
  builder.blink(-12, hub + 6, 0, 2);
  builder.spinner(8, hub + 1, 0, PROPS.turbine.speed * 0.6, (rb) => {
    rb.add('paint', rb.U.ball6, 2, 0, 0, 9, 8, 8, { tint: swatch.gray941 });
    for (let index = 0; index < 3; index++) {
      const angle = (index / 3) * Math.PI * 2, cosine = Math.cos(angle), sine = Math.sin(angle);
      rb.beam('paint', 0, cosine * 3, sine * 3, 0, cosine * blade * 0.45, sine * blade * 0.45, 1.6, { tint: swatch.gray960, depth: 9 });
      rb.beam('paint', 0, cosine * blade * 0.45, sine * blade * 0.45, 0, cosine * blade, sine * blade, 1.2, { tint: swatch.gray960, depth: 5 });
    }
  });
}

/** All industry kinds by obstacle kind. */
export const INDUSTRY = { warehouse, factory, crane, piperack, wagon, container, rig, conveyor, minemouth, tank, chimney, watertower, tower, pylon, turbine };

/** Tower crane: lattice mast, slewing deck and cab, long jib with a trolley and hook, counter-jib with weights. */
export function crane(builder: Builder, shape: ObstacleShape) {
  const height = shape.H, span = Math.min(shape.W, shape.D) * 0.9, mast = height * 0.82, jib = height * 0.62, cj = height * 0.2;
  builder.box('concrete', 0, -4, 0, span * 2.6, 8, span * 2.6, { tint: swatch.stone674 });
  lattice(builder, 'hazard', span, span, 4, mast, Math.round(mast / (span * 3)), 0.9, { single: true });
  builder.box('metalDark', 0, mast, 0, span * 2.4, 6, span * 2.4);
  builder.box('paint', span * 1.6, mast - 12, span * 1.4, 10, 12, 9, { tint: swatch.gold772 });
  pane(builder, span * 1.6 + 5, mast - 8, span * 1.4, 7, 6, HALF_PI, 1, 0);
  truss(builder, 'hazard', -cj, mast + 10, 0, jib, mast + 10, 0, 8, Math.round((jib + cj) / 12), 0.9);
  for (const side of [-1, 1]) builder.beam('hazard', -cj, mast + 2, side * 3, jib, mast + 2, side * 3, 1.1);
  builder.beam('metalDark', 0, mast + 6, 0, 0, mast + 32, 0, 2.4);
  builder.beam('metalDark', 0, mast + 32, 0, jib * 0.7, mast + 10, 0, 0.6);
  builder.beam('metalDark', 0, mast + 32, 0, -cj, mast + 10, 0, 0.6);
  for (let index = 0; index < 3; index++) builder.box('concrete', -cj + 4 + index * 6, mast - 4, 0, 5, 12, 10, { tint: swatch.stone622 });
  const tx = jib * range(builder, 0.35, 0.8), hook = range(builder, 0.25, 0.6) * mast;
  builder.box('metalDark', tx, mast, 0, 6, 3, 6);
  builder.beam('metalDark', tx, mast, 0, tx, hook, 0, 0.4, { cast: false });
  builder.box('hazard', tx, hook - 5, 0, 3, 5, 3);
  builder.blink(0, mast + 34, 0, 2.4);
  builder.blink(jib, mast + 11, 0, 2.2);
  builder.lamp(span * 1.2, mast - 2, 0, 2.6, { intensity: 1, distance: 1.2 });
}
