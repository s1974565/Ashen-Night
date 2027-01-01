import * as swatch from '../../theme/materials.ts';
import type { World } from '../../sim/types.ts';
import type { Truck } from '../../sim/director.ts';
import type { Builder } from './builder.ts';
import type { LightCandidate, Emitter } from './lights.ts';
import type { ModelEnv } from './model.ts';
// The convoy's carriers (sim/director/convoy.ts): buses and lorries between two quarry loaders, with whatever plate people found welded on: no two sheets
// alike, mesh over the windows, sandbags round the gun on the roof, a stove-in blade for a bumper and a number painted on by hand. The outer
// sheets sit in object slots of their own, so they come off one lot after another as the hull goes down, and the bus shows underneath.
// Everything is modelled while loading and waits hidden. Frame: +X ahead, the middle of the wheelbase on the ground at the origin.
import { ARRIVAL, CONVOY, PROPS, armoredCarrier } from '../../config/index.ts';
import { angleDiff, approach, clamp } from '../../core/math.ts';
import { MODE } from './patterns.ts';
import { HALF_PI, chance, pick, range } from './parts.ts';
import { buildModel } from './model.ts';
import { wheels } from './vehicles.ts';

const props = PROPS, carrier = props.carrier, { L: length, W: halfWidth, H: height, floor } = carrier;

/** Two bodies by turns: a town bus, and a lorry with a box. */
const BODIES = [bus, lorry];

function bus(builder: Builder, tint: number) {
  const track = halfWidth * 2;
  builder.box('paint', 0, floor, 0, length, height - floor, track, { tint });
  for (const side of [-1, 1]) {
    builder.add('glass', builder.U.plane, -2, 23, side * (halfWidth + 0.3), length - 14, 11, 1, { ry: side > 0 ? 0 : Math.PI });
    for (let posX = -length / 2 + 10; posX < length / 2 - 6; posX += 13) builder.box('paint', posX, 17, side * (halfWidth + 0.2), 1.8, 12, 0.8, { tint, cast: false });
    builder.box('chain', -2, 17, side * (halfWidth + 1.6), length - 14, 12.5, 0.3, { cast: false });
  }
  builder.box('metalDark', -length / 2 + 12, height, 0, 18, 4, 16);
}

function lorry(builder: Builder, tint: number) {
  const track = halfWidth * 2, cab = 24, box = length - cab - 3;
  builder.box('metalDark', 0, floor, 0, length - 4, 4, track - 4);
  builder.box('paint', length / 2 - cab / 2, floor, 0, cab, 27 - floor + 4, track - 1, { tint });
  for (const side of [-1, 1]) {
    builder.add('glass', builder.U.plane, length / 2 - 9, 24, side * (halfWidth - 0.1), 12, 8, 1, { ry: side > 0 ? 0 : Math.PI });
    builder.box('chain', length / 2 - 9, 19, side * (halfWidth + 0.8), 14, 10, 0.3, { cast: false });
  }
  builder.box('corrugated', -length / 2 + box / 2, floor + 4, 0, box, height - floor - 4, track, { tint: swatch.sand732 });
  for (const side of [-1, 1]) for (const posX of [-length / 2 + 2, -length / 2 + box / 2, -length / 2 + box - 2]) builder.box(
    'rust', posX, floor + 2, side * (halfWidth + 0.4), 2.4, height - floor - 1, 1.4, { cast: false }
  );
}

/** A sheet of whatever there was, welded on a little askew. */
function sheet(builder: Builder, posX: number, posY: number, side: number, width: number, inputHeight: number, depth: number) {
  const [surf, tint] = pick(builder, carrier.sheets), rz = range(builder, -0.05, 0.05);
  builder.box(surf, posX, posY, side * depth, width, inputHeight, 1.5, { tint, rz });
  for (const entry of [-1, 1]) builder.box(
    'rust', posX + entry * (width / 2 - 1), posY + 1, side * (depth + 0.9), 1, inputHeight - 2, 0.5,
    { cast: false, rz, tint: swatch.umber692 }
  ); // the seams
}

/** The sheets of one lot (0..lots): every so many-th place along both sides, low ones over the wheels, higher ones with a slit left open under the roof. */
function sheets(builder: Builder, lot: number) {
  const { lots, along } = carrier, step = (length - 6) / along;
  for (const side of [-1, 1]) {
    for (let index = 0; index < along; index++) {
      const posX = -length / 2 + 3 + step * (index + 0.5);
      if ((index + (side > 0 ? 1 : 0)) % lots === lot) sheet(
        builder, posX, range(builder, 4, 6), side, step * range(builder, 1.02, 1.22), range(builder, 14, 17), halfWidth + 2.6 + (index % 2) * 0.9
      );
      if ((index * 2 + (side > 0 ? 0 : 1)) % lots === lot) sheet(
        builder, posX + range(builder, -2, 2), range(builder, 19, 21), side, step * range(builder, 0.7, 1.05),
        range(builder, 9, 14), halfWidth + 3.4 + (index % 2) * 0.8
      );
    }
  }
}

const SEGMENTS = ['abcdef', 'bc', 'abged', 'abgcd', 'fgbc', 'afgcd', 'afgedc', 'abc', 'abcdefg', 'abcdfg'];
const STROKE: Record<string, number[]> = { a: [0, 2, 1, 0], b: [0.5, 1.5, 0, 1], c: [0.5, 0.5, 0, 1], d: [0, 0, 1, 0], e: [-0.5, 0.5, 0, 1], f: [-0.5, 1.5, 0, 1], g: [0, 1, 1, 0] };

/** A digit in house paint, `size` high, at the origin of a frame that looks along +Z. */
function digit(builder: Builder, digitIndex: number, size: number) {
  const along = size / 2, thickness = size * 0.17;
  for (const offset of SEGMENTS[digitIndex]) {
    const [posX, posY, wide, tall] = STROKE[offset];
    builder.box(
      'paint', posX * along * 1.1, posY * along - (tall ? along / 2 : thickness / 2), 0,
      wide ? along * 1.1 + thickness : thickness, tall ? along : thickness, 0.4,
      { tint: carrier.number, cast: false, rz: range(builder, -0.05, 0.05) }
    );
  }
}

/** A number with its middle at the origin of such a frame. */
function number(builder: Builder, digitIndex: number, size: number) {
  const digits = [...String(digitIndex)].map(Number), step = size * 0.86;
  digits.forEach((depth, index) => builder.sub((index - (digits.length - 1) / 2) * step, 0, 0, 0, () => digit(builder, depth, size)));
}

/** What stays on to the end: the blade, the nose with its slit, the roof with its sandbags, the pipes, the lamps and the number. */
function dress(builder: Builder, digitIndex: number) {
  const track = halfWidth * 2, nose = length / 2;
  for (const side of [-1, 1]) { // the blade: two halves of a dozer or a hopper, stove in by what they met, on struts
    builder.box('rust', nose + 8.5, 2, side * 8, 2, 15, 19, { ry: side * -0.5, rz: 0.2, tint: side > 0 ? swatch.white : swatch.stone741 });
    builder.box('hazard', nose + 9.4, 13.5, side * 8, 1, 3.4, 18, { ry: side * -0.5, rz: 0.2, cast: false });
    builder.box('metalDark', nose + 11, 3 + (side > 0 ? 3 : 0), side * 11, 1.2, 7, 7, { ry: side * -0.8, rz: 0.34 });
    builder.beam('metalDark', nose - 3, 9, side * 9, nose + 9, 7, side * 9, 2.4);
    builder.box('metal', nose + 1.2, 17, side * 6.7, 1.6, 6, 13, { tint: side > 0 ? swatch.stone634 : swatch.umber534, rx: side * 0.03 });
    builder.box('metalLight', nose + 1.4, 26.4, side * 6.6, 1.8, 8, 12.6, { tint: side > 0 ? swatch.stone582 : swatch.stone655, rx: side * -0.03 });
    builder.add('headlight', builder.U.box, nose + 2.6, 15.4, side * (halfWidth - 3.4), 1.2, 3.4, 4.6, { cast: false });
    builder.box('metalDark', nose + 2.4, 13.4, side * (halfWidth - 3.4), 2.6, 1, 6.4);
    builder.add('tail', builder.U.box, -nose - 0.6, 10, side * (halfWidth - 3), 1, 3, 3.4, { cast: false });
    builder.cyl('rust', -nose + 5, 8, side * (halfWidth + 1.5), 1.7, height - 1, { tint: swatch.clay606 });
  }
  builder.box('glass', nose + 0.3, 22, 0, 0.8, 5, track - 3, { cast: false });
  builder.box('rust', -nose - 0.8, 6, 0, 1.4, 25, track - 5, { tint: swatch.stone792 });
  // the roof: a parapet of bags round the gun, what people would not leave behind on the rest
  const top = height + 1.6;
  builder.box('metal', 0, height, 0, length - 5, 1.6, track - 2, { tint: swatch.stone511 });
  for (let index = 0; index < 9; index++) {
    const angle = (index / 9) * Math.PI * 2;
    for (const posY of [0, 4]) builder.add(
      'sandbag', builder.U.ball6, Math.cos(angle + posY * 0.09) * 10.5, top + 2.2 + posY,
      Math.sin(angle + posY * 0.09) * 9.5, 5, 5, 8.4, { ry: -angle - posY * 0.09 }
    );
  }
  builder.cyl('metalDark', 0, height, 0, 1.6, 8);
  for (const posX of [-nose + 26, nose - 22]) {
    builder.box('canvas', posX, top, range(builder, -3, 3), range(builder, 12, 17), range(builder, 4, 7), track - 9, { tint: pick(builder, carrier.bundles), ry: range(builder, -0.1, 0.1) });
    builder.box('wood', posX + range(builder, -3, 3), top + 5, range(builder, -6, 6), 8, 3.6, 7, { ry: range(builder, 0, 1) });
  }
  if (chance(builder, 0.6)) builder.add('rubber', builder.U.torus, nose - 36, top + 2, halfWidth - 8, 11, 11, 7, { rx: HALF_PI });
  builder.sub(nose * 0.36, 7, halfWidth + 5.4, 0, () => number(builder, digitIndex, 13));
  builder.sub(-nose * 0.36, 7, -halfWidth - 5.4, Math.PI, () => number(builder, digitIndex, 13));
  builder.sub(-nose - 2.1, 14.5, 0, -HALF_PI, () => number(builder, digitIndex, digitIndex > 9 ? 11 : 14));
}

/** Deep quarry tyres. The cleats clear the ground by the same amount on both axles. */
function loaderWheels(builder: Builder, tint: number) {
  const hub = 13, track = halfWidth - 2.5;
  for (const x of [-29, 24]) {
    builder.add('metalDark', builder.U.cyl8, x, hub, 0, 7, track * 2, 7, { rx: HALF_PI });
    for (const side of [-1, 1]) {
      builder.add('rubber', builder.U.cyl, x, hub, side * track, 24, 10, 24, { rx: HALF_PI });
      for (let i = 0; i < 16; i++) {
        const a = i * Math.PI / 8;
        builder.add('rubber', builder.U.box, x + 12 * Math.cos(a), hub + 12 * Math.sin(a), side * track,
          2, 3.1, 10.5, { rz: a, cast: false, rough: 0.9 });
      }
      builder.add('paint', builder.U.cyl, x, hub, side * (track + 5), 13, 1.2, 13, { rx: HALF_PI, tint });
      builder.add('metalDark', builder.U.cyl8, x, hub, side * (track + 5.7), 9, 1, 9, { rx: HALF_PI });
      builder.add('rust', builder.U.cyl8, x, hub, side * (track + 6.5), 5, 1.4, 5, { rx: HALF_PI });
    }
  }
}

/** The two arms pass between the front wheels. The bucket's cutting edge takes the place of the bumper. */
function loaderBucket(builder: Builder, tint: number) {
  const nose = length / 2, width = halfWidth * 2 + 8;
  for (const side of [-1, 1]) {
    const z = side * 4.5;
    builder.beam('paint', 8, 18, z, 23, 29, z, 5, { tint, depth: 3.6 });
    builder.beam('paint', 21, 29, z, nose - 4, 8, z, 5, { tint, depth: 3.6 });
    builder.beam('metalDark', 10, 10, z, 20, 18, z, 3, { geo: builder.U.cyl8 });
    builder.beam('steel', 20, 18, z, 28, 24.4, z, 1.8, { geo: builder.U.cyl8 });
    builder.add('metalDark', builder.U.cyl8, 22, 28.2, z, 3, 4.4, 3, { rx: HALF_PI });
    builder.add('paint', builder.U.wedge, nose + 3, 7.5, side * (width / 2 - 1), 2, 11, 13, { ry: HALF_PI, tint });
    builder.box('metalDark', nose - 1, 12, side * (halfWidth - 3.4), 4, 5, 7);
    builder.add('headlight', builder.U.box, nose + 1.2, 15, side * (halfWidth - 3.4), 1, 3, 5, { cast: false });
  }
  builder.add('paint', builder.U.box, nose - 2, 8, 0, 3.4, 12, width, { tint, rz: 0.22 });
  builder.add('hazard', builder.U.box, nose - 1, 11, 0, 1, 2.5, width - 4, { rz: 0.22 });
  builder.add('metalDark', builder.U.box, nose + 5, 2.7, 0, 13, 2.4, width, { rz: -0.08 });
  for (let z = -15; z <= 15; z += 5) builder.add('steel', builder.U.box, nose + 12, 2, z, 5, 1.7, 2.6, { rz: -0.12 });
}

/** The operator sits above the waist, between the diesel engine and the lift pivots. */
function loader(builder: Builder, n: number) {
  const tint = n === 1 ? swatch.amber764 : swatch.amber714, rear = -length / 2;
  loaderWheels(builder, tint);
  builder.box('metalDark', -9, floor, 0, 71, 12, 12);
  builder.box('paint', rear + 3.2, 8, 0, 6.4, 18.5, halfWidth * 2, { tint });
  builder.box('corrugated', -28, 17, 0, 34, 10, 12);
  builder.box('paint', -29, 26.3, 0, 35, 3, 35, { tint, closed: true });
  builder.box('metalDark', -29, 29.3, 0, 19, 1, 18);
  for (let x = -37; x < -20; x += 4) builder.box('metal', x, 30.3, 0, 2, 1, 17, { rz: -0.25, cast: false });
  builder.cyl('rust', rear + 6, 26, 0, 1.7, 9);
  builder.box('hazard', rear - 0.5, 8, 0, 1, 3, 27);
  builder.box('metalDark', rear - 0.6, 11, 0, 1.4, 15, 16);
  builder.sub(rear - 1.6, 13, 0, -HALF_PI, () => number(builder, n, 11));

  builder.box('paint', -1, 8, 0, 21, 13, 21, { tint });
  builder.box('glass', -1, 21, 0, 19, 12, 18);
  for (const side of [-1, 1]) {
    builder.add('tail', builder.U.box, rear - 0.4, 21, side * 11, 1, 3, 4, { cast: false });
    for (const x of [-10.5, 8.5]) builder.box('paint', x, 20, side * 9, 2, 14, 2, { tint });
    builder.box('metalDark', -1, 6, side * 15, 15, 13, 10, { closed: true });
    builder.sub(-1, 7, side * 20.4, side > 0 ? 0 : Math.PI, () => number(builder, n, 11));
    builder.box('metal', -1, 4, side * 18, 16, 2, 7, { closed: true });
  }
  builder.box('metalDark', 8.6, 21, 0, 1, 12, 1.2);
  builder.box('paint', -1, 33, 0, 25, height - 33, 23, { tint, closed: true });
  builder.cyl('metalDark', 0, height, 0, 7, 2);
  builder.cyl('metal', 0, height + 2, 0, 4.5, 6);
  loaderBucket(builder, tint);
}

/** Overlapping plates skirt the wheels, leaving the hubs and the vehicle number visible. */
function loaderSheets(builder: Builder, lot: number) {
  for (const side of [-1, 1]) {
    switch ((lot + (side > 0 ? 1 : 0)) % carrier.lots) {
      case 0:
        sheet(builder, -35, 12, side, 24, 20, 19);
        sheet(builder, -17, 15, side, 17, 18, 20.5);
        builder.box('metal', -28, 30, side * 14, 37, 2, 11, { ry: side * 0.04, tint: swatch.stone811 });
        builder.box('metalLight', -32, 17, side * 20, 22, 2.3, 1.3, { rz: -0.09 });
        builder.box('metal', -45, 11, side * 16.4, 10, 17, 2.4, { ry: -side * 0.62, tint: swatch.stone811 });
        builder.box('steel', -34, 24, side * 20, 24, 2.2, 1.4, { rz: 0.08 });
        builder.box('hazard', -18, 26, side * 21.4, 13, 3, 0.6);
        break;
      case 1:
        sheet(builder, -1, 19, side, 24, 10, 13);
        builder.box('metal', -1, 31, side * 12.2, 26, 5, 1.5, { tint: swatch.stone811 });
        builder.box('rust', -1, 34, side * 10, 28, 3, 7);
        builder.box('metalDark', -1, 36, side * 10, 22, 5, 2, { rx: -side * 0.32, closed: true });
        builder.box('steel', -1, 40.5, side * 9.3, 22, 1, 2.4, { tint: swatch.stone811 });
        sheet(builder, 19, 15, side, 19, 15, 19.4);
        sheet(builder, 33, 12, side, 14, 16, 20.7);
        builder.box('metal', 24, 28, side * 14, 30, 2, 12, { tint: swatch.gray833 });
        builder.box('metalLight', 31, 19, side * 21.7, 14, 2, 1, { rz: 0.22 });
        break;
      case 2:
        builder.box('metal', -1, 18, side * 17.6, 19, 11, 2, { rx: -side * 0.48, tint: swatch.stone811, closed: true });
        for (const x of [-7, 5]) builder.box('rust', x, 18.8, side * 18.8, 1.6, 9.5, 1, { rx: -side * 0.48 });
        builder.box('metalDark', 20, 24, side * 9, 21, 6, 2.2, { rz: -0.16, closed: true });
        builder.box('hazard', 23, 26, side * 10.2, 12, 2.6, 0.5, { rz: -0.16, cast: false });
        sheet(builder, length / 2, 3, side, 18, 14, 19.5);
        builder.box('metalLight', length / 2 + 1, 14, side * 20.5, 16, 2, 1.2, { rz: -0.13 });
        builder.sub(0, 0, 0, HALF_PI, () => {
          sheet(builder, side * 6, 16, 1, 13, 12, 10.5 + side * 0.7);
          sheet(builder, side * 10, 5, 1, 20, 6, length / 2 + side * 0.8);
        });
        builder.box('metal', -32, 32, side * 13, 21, 4, 2, { tint: swatch.stone811 });
        break;
    }
  }
}

/** How far a sheet's lot holds on: the share of the hull below which it comes off. */
const comesOff = (lot: number) => (lot + 1) / (carrier.lots + 1);

/** The n-th carrier, hidden; its per-frame update shows it from the first call on. Object slots: 1 + PROPS.carrier.lots. */
export function* buildCarrier(env: ModelEnv, digitIndex: number, total: number) {
  const { ctx, slots, parent } = env;
  const armored = armoredCarrier(digitIndex, total);
  const hull = armored ? CONVOY.armored.hull : CONVOY.hull;
  const stretch = hull.half / CONVOY.hull.half, scale = hull.top / CONVOY.hull.top;
  const roof = height * scale, wheelbase = length * stretch;
  const slot = slots.alloc(0, 0, 0, roof), lots = Array.from({ length: carrier.lots }, () => slots.alloc(0, 0, 0, roof));
  const { group: root } = yield* buildModel(env, 0, slot, (builder) => {
    if (armored) loader(builder, digitIndex + 1);
    else {
      BODIES[digitIndex % BODIES.length](builder, carrier.paints[digitIndex % carrier.paints.length]);
      wheels(builder, [length * 0.33, -length * 0.2, -length * 0.34], halfWidth - 2, 5.6, 3.6, halfWidth * 2);
      dress(builder, digitIndex + 1);
    }
    lots.forEach((pid, offset) => {
      builder.begin(0, 0, 0, 0, { pid, chunk: 'dyn', cast: true, seed: slot + 7 });
      if (armored) loaderSheets(builder, offset);
      else sheets(builder, offset);
    });
  });
  const beams = new ctx.THREE.Group();
  for (const side of [-1, 1]) {
    const cone = new ctx.THREE.Mesh(new ctx.THREE.ConeGeometry(carrier.beam[1], carrier.beam[0], 12, 1, true), ctx.materials.beam);
    cone.rotation.z = HALF_PI;
    cone.position.set(length / 2 + carrier.beam[0] / 2, 15, side * (halfWidth - 3.4));
    beams.add(cone);
  }
  root.add(beams);
  root.scale.set(stretch, scale, scale);
  root.rotation.order = 'YXZ';
  root.visible = false;
  parent.add(root);
  const fire = { x: 0, y: 0, z: 0, h: roof, spread: 18, smoke: 0, fire: 0 }, pipe = { x: 0, y: 0, z: 0, h: roof, spread: 3, smoke: 0, fire: 0 };
  const light = { x: 0, y: 0, z: 0, color: carrier.headlight, intensity: 1.4, distance: 1.1 }, blaze = { x: 0, y: 0, z: 0, color: props.wreck.fireLight, intensity: 1.3, distance: 1.1, flicker: true };
  const at = { x: 0, y: 0, heading: 0 };
  let lastHp: number | null = null, fallen = 0, sag = 0;

  /** Sheets come off lot by lot as the hull goes down, all of them with the carrier; they do not come back with repairs. */
  function shed(frac: number, time: number) {
    while (fallen < carrier.lots && frac <= 1 - comesOff(fallen)) {
      slots.pivot(lots[fallen], root.position.x, root.position.y, root.position.z);
      slots.collapse(lots[fallen++], MODE.crumble, time, at.heading, carrier.shed.dur, carrier.shed.tilt);
    }
  }

  return (truck: Truck, dt: number, time: number, emitters: Emitter[], lights: LightCandidate[]) => {
    root.visible = truck.state !== 'arrived' || truck.x < env.map.arena.w + ARRIVAL.driveOut;
    if (!root.visible) return;
    if (lastHp === null) { at.heading = truck.heading; lastHp = truck.hp; }
    const lost = truck.state === 'lost', frac = clamp(truck.hp / (truck.maxHp || 1), 0, 1);
    at.heading += angleDiff(at.heading, truck.heading) * approach(6, dt);
    at.x = truck.x; at.y = truck.y;
    const cosine = Math.cos(at.heading), sine = Math.sin(at.heading), ground = (offset: number) => ctx.heightAt(
      at.x + cosine * wheelbase * offset, at.y + sine * wheelbase * offset
    ), hf = ground(0.4), hb = ground(-0.4);
    sag += ((lost ? 1 : 0) - sag) * approach(2, dt);
    const shake = lost ? 0 : carrier.shudder * (0.35 + Math.min(1, truck.v / CONVOY.drive.speed)); // the engine makes everything rattle
    root.position.set(at.x, (hf + hb) / 2 - sag * 3 + Math.sin(time * 31 + digitIndex * 2) * shake * 0.4, at.y);
    root.rotation.set(sag * carrier.sag * (digitIndex % 2 ? 1 : -1) + Math.sin(time * 23 + digitIndex) * shake * 0.012, -at.heading, Math.atan2(hf - hb, wheelbase * 0.8));
    beams.visible = !lost;
    if (truck.hp < lastHp - 1e-3) for (const point of [slot, ...lots]) slots.hit(point, time, props.flash.structure);
    lastHp = truck.hp;
    slots.setDamage(slot, lost ? 1 : 1 - frac);
    for (const point of lots) slots.setDamage(point, 1 - frac);
    shed(lost ? 0 : frac, time);
    fire.x = at.x; fire.y = root.position.y; fire.z = at.y;
    fire.smoke = lost ? 0.8 : frac < props.damage.smokeBelow ? 0.4 : 0;
    fire.fire = lost ? 0.8 : frac < props.damage.fireBelow ? 0.4 : 0;
    if (fire.smoke) emitters.push(fire);
    if (lost) { blaze.x = at.x; blaze.y = root.position.y + roof; blaze.z = at.y; lights.push(blaze); return; }
    pipe.x = at.x - cosine * wheelbase * 0.44; pipe.y = root.position.y; pipe.z = at.y - sine * wheelbase * 0.44;
    pipe.smoke = truck.v > 1 ? carrier.exhaust : carrier.exhaust * 0.3;
    emitters.push(pipe);
    light.x = at.x + cosine * (wheelbase * 0.5 + 60); light.y = root.position.y + 20 * scale; light.z = at.y + sine * (wheelbase * 0.5 + 60);
    lights.push(light);
  };
}

/** How many of them a world can show, and the object slots they need. */
export const carriersOf = (world: World) => Math.max(world.convoy?.total ?? 0, world.trucks?.length ?? 0);
export const carrierSlots = (world: World) => carriersOf(world) * (1 + carrier.lots);
