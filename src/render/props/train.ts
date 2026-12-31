import * as swatch from '../../theme/materials.ts';
import type * as Three from 'three';
import type { RenderContext } from '../types.ts';
import type { Train } from '../../sim/director.ts';
import type { Builder } from './builder.ts';
import type { LightCandidate, Emitter } from './lights.ts';
import type { ModelEnv, Haloed } from './model.ts';
// The evacuation trains (world.trains, sim/director/train.ts): a power car at either end and carriages between them whose windows light up one after another as they fill, its lamps look the way
// it goes. Commuter trains with every sheet of steel the yard had welded over them. One that is lost lies burnt out across its bed. Every part is modelled once and shown as often as it is needed.
import { buildModel } from './model.ts';
import { EXODUS, PROPS as P, TRAIN } from '../../config/index.ts';
import { HALF_PI, chance, pick, range } from './parts.ts';

type TrainParts = Record<'car' | 'lit' | 'power' | 'lamps' | 'burnt', Three.Group>;

const SIDES = [-1, 1], HULL = swatch.white, DARK = swatch.steel313, BAND = swatch.cyan579, BEAM = 520;

function bogies(builder: Builder, length: number) {
  for (const side of SIDES) {
    builder.box('metalDark', side * length * 0.33, 1, 0, 30, 8, 24, { tint: DARK });
    for (const width of [-9, 9]) for (const posZ of SIDES) builder.add('metalDark', builder.U.cyl8, side * length * 0.33 + width, 5, posZ * 10, 10, 3, 10, { rx: HALF_PI });
  }
  builder.box('metalDark', 0, 5, 0, length * 0.36, 8, 22, { tint: DARK });
}

/** The body of a carriage: a rounded roof, a band of glass, doors, ribs, the gear on its roof. Along X. */
function carriage(builder: Builder, length: number) {
  bogies(builder, length);
  builder.box('metal', 0, 10, 0, length - 5, 26, 32, { tint: HULL });
  builder.box('metal', 0, 36, 0, length - 7, 5, 29, { tint: HULL });
  builder.box('metal', 0, 41, 0, length - 12, 3, 22, { tint: swatch.steel706 });
  builder.box('rubber', length / 2, 12, 0, 6, 26, 22);
  for (const posZ of SIDES) {
    builder.box('paint', 0, 13, posZ * 16.3, length - 6, 5, 0.6, { tint: BAND, cast: false });
    builder.box('metalDark', 0, 23, posZ * 16.3, length - 14, 10, 0.6, { tint: DARK, cast: false });
    for (const posX of TRAIN.doors) {
      builder.box('metal', posX * length, 11, posZ * 16.6, 17, 24, 0.8, { tint: swatch.gray849, cast: false });
      builder.box('allyGlow', posX * length, 36.5, posZ * 16.4, 14, 1, 1, { glow: 0.7, cast: false });
    }
    builder.add('medical', builder.U.box, 0, 17, posZ * 16.9, 3, 9, 0.6, { cast: false });
    builder.add('medical', builder.U.box, 0, 20, posZ * 16.9, 9, 3, 0.6, { cast: false });
  }
  for (const posX of [-0.24, 0.02, 0.28]) builder.box('metalDark', posX * length, 44, 0, 20, 4, 16, { tint: swatch.steel494 });
}

/** The doors only open at the platform, so all the entrances on a track share one static model. */
function platformDoors(builder: Builder, ctx: RenderContext, train: Train) {
  for (let car = 1; car <= TRAIN.cars; car++) for (const door of TRAIN.doors) {
    const along = train.nose + (car + 0.5 + door) * TRAIN.car;
    const floor = ctx.heightAt(train.x, along) + 3;
    for (const side of SIDES) {
      const across = train.x + side * 17.2;
      builder.box('metalDark', across, floor + 1, along, 0.5, 28, 14, { cast: false });
      builder.box('warmGlow', across + side * 0.4, floor + 3, along, 0.5, 21, 12, { glow: 0.85, cast: false });
      builder.box('hazard', across + side * 1.5, floor + 1, along, 4, 1, 14, { cast: false });
    }
  }
}

/** What shines once people are in it. */
function lights(builder: Builder, length: number) {
  for (const posZ of SIDES) for (const posX of [-0.42, -0.19, -0.08, 0.08, 0.19, 0.42]) builder.box('warmGlow', posX * length, 24.5, posZ * 16.8, 11, 7, 0.8, { glow: 1.9, cast: false });
  builder.halo(0, 28, 0, 90, swatch.amber869, 0.2);
}

/** A power car, its nose toward +X: a sloping front with armour over it, a plough, the current collector raised. */
function powerCar(builder: Builder, length: number) {
  bogies(builder, length);
  builder.box('metal', -10, 10, 0, length - 26, 30, 32, { tint: HULL });
  builder.box('metal', -14, 40, 0, length - 40, 5, 26, { tint: swatch.steel706 });
  builder.box('metal', length / 2 - 18, 10, 0, 26, 20, 31, { tint: HULL });
  builder.box('metal', length / 2 - 21, 28, 0, 28, 10, 30, { rz: -0.42, tint: HULL });
  builder.box('glass', length / 2 - 14, 28, 0, 20, 6, 25, { rz: -0.52, cast: false });
  builder.box('metalDark', length / 2 - 3, 3, 0, 12, 14, 33, { rz: -0.3, tint: DARK });
  builder.box('hazard', length / 2 + 2, 10, 0, 2, 4, 32, { rz: -0.3, cast: false });
  for (const posZ of SIDES) {
    builder.box('paint', -8, 13, posZ * 16.3, length - 26, 5, 0.6, { tint: BAND, cast: false });
    for (let index = 0; index < 5; index++) builder.box('metalDark', -length * 0.36 + index * 15, 22, posZ * 16.4, 10, 12, 0.8, { tint: DARK, cast: false });
  }
  builder.beam('metalDark', -30, 45, 0, -12, 58, 0, 2);
  builder.beam('metalDark', -12, 58, 0, -30, 72, 0, 2);
  builder.box('metalLight', -30, 72, 0, 3, 1.6, 34, { cast: false });
}

function headlamps(builder: Builder, length: number) {
  for (const posZ of SIDES) {
    builder.box('headlight', length / 2 - 1, 20, posZ * 11, 3, 5, 7, { cast: false });
    builder.halo(length / 2 + 3, 22, posZ * 11, 60, swatch.slate973, 0.7);
    builder.coneTo(length / 2, 22, posZ * 11, length / 2 + BEAM, 8, posZ * 34, 58);
  }
}

/** What the yard had in steel, on both flanks: sheets of any size and colour askew over the windows, slits left between them, seams, struts, sandbags along the roof. The doors stay free. */
function plates(builder: Builder, length: number) {
  const [first, last] = TRAIN.doors.map((depth) => depth * length), open = (posX: number, width: number) => Math.abs(posX - first) > width / 2 + 9 && Math.abs(posX - last) > width / 2 + 9;
  for (const side of SIDES) {
    for (let posX = -length / 2 + 8; posX < length / 2 - 6; posX += range(builder, 11, 15)) {
      const width = range(builder, 13, 20), [surf, tint] = pick(builder, P.carrier.sheets), rz = range(builder, -0.05, 0.05), height = range(builder, 13, 17);
      if (!open(posX, width)) continue;
      builder.box(surf, posX, range(builder, 5, 8), side * 18.4, width, height, 1.6, { tint, rz });
      if (chance(builder, 0.72)) builder.box(
        surf, posX + range(builder, -3, 3), range(builder, 24, 28), side * 19, width * range(builder, 0.7, 1),
        range(builder, 9, 14), 1.4, { tint: pick(builder, P.carrier.sheets)[1], rz: -rz }
      );
      for (const entry of SIDES) builder.box('rust', posX + entry * (width / 2 - 1), 8, side * 19.4, 1, height - 4, 0.5, { rz, tint: swatch.umber692, cast: false });
    }
    builder.beam('rust', -length / 2 + 5, 22, side * 20, length / 2 - 5, 22 + range(builder, -1, 1), side * 20, 1.8, { tint: swatch.umber643 });
    for (let posX = -length / 2 + 14; posX < length / 2 - 10; posX += 10.5) builder.add(
      'sandbag', builder.U.ball6, posX, 44 + range(builder, 0, 1), side * 10, 9.4, 4.6, 5.6,
      { ry: range(builder, -0.2, 0.2) }
    );
  }
  for (const posX of [-0.12, 0.14]) builder.box('rust', posX * length, 43.4, 0, 28, 1.6, 23, { tint: pick(builder, [swatch.stone693, swatch.clay552]), ry: range(builder, -0.06, 0.06) });
}

/** A blade before the nose of a power car, struts, plates over its glass with a slit to look through. */
function ram(builder: Builder, length: number) {
  for (const side of SIDES) {
    builder.box('rust', length / 2 + 11, 1, side * 9.5, 2.4, 22, 23, { ry: side * -0.55, rz: 0.2, tint: side > 0 ? swatch.stone861 : swatch.stone690 });
    builder.box('hazard', length / 2 + 12.4, 17, side * 9.5, 1, 4, 22, { ry: side * -0.55, rz: 0.2, cast: false });
    builder.beam('metalDark', length / 2 - 4, 12, side * 11, length / 2 + 11, 9, side * 10, 2.8);
    for (let index = 0; index < 5; index++) {
      const [surf, tint] = pick(builder, P.carrier.sheets);
      builder.box(surf, -length * 0.36 + index * 17, range(builder, 7, 11), side * 18.2, range(builder, 15, 20), range(builder, 20, 27), 1.6, { tint, rz: range(builder, -0.05, 0.05) });
    }
  }
  builder.box('rust', length / 2 - 8, 27, 0, 2, 5.4, 27, { rz: -0.52, tint: swatch.stone725 });
  builder.box('metal', length / 2 - 15, 34, 0, 2, 7, 28, { rz: -0.52, tint: swatch.stone562 });
}

/** What is left of a carriage: its ribs, a bent floor, the plates hanging off it. */
function burnt(builder: Builder, length: number) {
  bogies(builder, length);
  builder.box('charred', 0, 9, 0, length - 6, 5, 31);
  for (const side of SIDES) {
    for (let posX = -length / 2 + 6; posX < length / 2; posX += 15) builder.beam(
      'charred', posX, 12, side * 15.5, posX + range(builder, -4, 4), range(builder, 24, 41),
      side * range(builder, 9, 17), 2.4
    );
    for (let posX = -length / 2 + 14; posX < length / 2 - 8; posX += 24) if (chance(builder, 0.7)) builder.box(
      'charred', posX, 8, side * 17, range(builder, 14, 24), range(builder, 10, 24), 1.6,
      { rz: range(builder, -0.2, 0.2), rx: side * range(builder, 0, 0.5) }
    );
    builder.box('rust', range(builder, -30, 30), 0, side * 34, 22, 2, 15, { ry: range(builder, 0, 3), rz: range(builder, -0.2, 0.2), tint: swatch.clay480 });
  }
  builder.box('charred', range(builder, -14, 14), 34, 0, length * 0.5, 2.4, 24, { rz: range(builder, -0.12, 0.12) });
}

/** Its per-frame update (trains, lights, emitters); `haloed` adds the halos of a model to it. */
export function* buildTrains(env: ModelEnv, haloed: Haloed, trains: Train[]) {
  const { ctx, slots, parent } = env, car = TRAIN.car, count = TRAIN.cars + 2, slot = slots.alloc(0, 0, 0, 30);
  const make = function* (fn: (builder: Builder, length: number) => void) { return haloed(yield* buildModel(env, 0, slot, (builder) => fn(builder, car))); };
  const parts = {
    car: yield* make((second) => { carriage(second, car); plates(second, car); }), lit: yield* make(lights),
    power: yield* make((second) => { powerCar(second, car); ram(second, car); }), lamps: yield* make(headlamps),
    burnt: yield* make(burnt)
  };
  const views: ReturnType<typeof view>[] = [];
  for (const train of trains) {
    const doors = yield* make((builder) => platformDoors(builder, ctx, train));
    doors.visible = false;
    parent.add(doors);
    views.push(view(ctx, parent, parts, train, car, count, doors));
    yield;
  }
  return (list: Train[], lightList: LightCandidate[], emitters: Emitter[]) => views.forEach((show, index) => show(list[index], lightList, emitters));
}

function view(ctx: RenderContext, parent: Three.Group, parts: TrainParts, train: Train, length: number, count: number, doors: Three.Group) {
  const cars = Array.from({ length: count }, (_, index) => {
    const root = new ctx.THREE.Group(), end = index === 0 || index === count - 1, whole = parts[end ? 'power' : 'car'].clone(), shine = parts[end ? 'lamps' : 'lit'].clone(), wreck = parts.burnt.clone();
    root.add(whole, shine, wreck);
    root.rotation.order = 'YXZ';
    root.visible = wreck.visible = false;
    parent.add(root);
    const fire = { x: train.x, y: 0, z: 0, h: 36, spread: 40, smoke: index % 2 ? 1 : 0.6, fire: index % 3 ? 1 : 0 };
    return { root, whole, shine, wreck, fire, i: index, turn: index === 0 ? HALF_PI : -HALF_PI };
  });
  const lamp = { x: train.x, y: 0, z: 0, color: swatch.slate973, intensity: 1.6, distance: 1.8 }, blaze = { x: train.x, y: 0, z: 0, color: P.wreck.fireLight, intensity: 1.8, distance: 1.9, flicker: true };
  const hurt = { x: train.x, y: 0, z: 0, h: 46, spread: 26, smoke: 0, fire: 0 };
  return (inputTrain: Train, lightList: LightCandidate[], emitters: Emitter[]) => {
    doors.visible = inputTrain.state === 'stand' && inputTrain.stood >= EXODUS.boarding.doorsOpen && inputTrain.stood < TRAIN.stand - EXODUS.boarding.close;
    const there = inputTrain.state !== 'away', lost = inputTrain.state === 'wreck', nose = inputTrain.y - inputTrain.half, full = (inputTrain.aboard / TRAIN.seats) * TRAIN.cars, leaving = inputTrain.state === 'out' || inputTrain.stood > TRAIN.stand * 0.6;
    for (const { root, whole, shine, wreck, fire, i: index, turn } of cars) {
      root.visible = there;
      if (!there) continue;
      const posZ = nose + (index + 0.5) * length, front = ctx.heightAt(inputTrain.x, posZ - length * 0.35), back = ctx.heightAt(inputTrain.x, posZ + length * 0.35), rise = Math.atan2(front - back, length * 0.7);
      const off = lost ? Math.sin(index * 2.7 + inputTrain.line) : 0;
      root.position.set(inputTrain.x + off * 5, (front + back) / 2 + (lost ? 0 : 3), posZ);
      root.rotation.set(off * 0.16, turn + off * 0.07, turn > 0 ? rise : -rise);
      whole.visible = !lost;
      wreck.visible = lost;
      shine.visible = !lost && (index === 0 ? !leaving : index === count - 1 ? leaving : full >= index - 0.4);
      if (lost) emitters.push(Object.assign(fire, { y: front, z: posZ }));
    }
    if (!there) return;
    if (lost) {
      lightList.push(Object.assign(blaze, { y: ctx.heightAt(inputTrain.x, inputTrain.y) + 40, z: inputTrain.y - inputTrain.half * 0.4 }));
      return;
    }
    const worn = 1 - inputTrain.hp / inputTrain.maxHp;
    if (worn > 0.35) emitters.push(Object.assign(hurt, { y: ctx.heightAt(inputTrain.x, inputTrain.y), z: inputTrain.y - inputTrain.half * 0.3, smoke: worn, fire: worn > 0.7 ? 1 : 0 }));
    lamp.z = leaving ? nose + count * length + 90 : nose - 90;
    lamp.y = ctx.heightAt(inputTrain.x, lamp.z) + 30;
    lightList.push(lamp);
  };
}
