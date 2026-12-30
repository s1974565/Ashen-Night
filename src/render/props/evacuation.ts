import * as swatch from '../../theme/materials.ts';
import type * as Three from 'three';
import type { World, Player } from '../../sim/types.ts';
import type { GameMap } from '../../sim/terrain.ts';
import type { LightCandidate } from './lights.ts';
import type { ModelEnv, Haloed } from './model.ts';
// The people who leave Reedwater on the first night, and their buses (world.evacuation, sim/director/evacuation.ts). The people are scenery and no more: they come out of the doors with what
// they can carry, families together, queue beside a bus and are in it before it leaves. One mesh holds them all; where each of them is follows from the time alone.
import { EVACUATION as E } from '../../config/index.ts';
import { clamp, dist, dist2 } from '../../core/math.ts';
import { objDist } from '../../core/geom.ts';
import { createRng } from '../../core/rng.ts';
import { buildModel } from './model.ts';
import { bus as townBus } from './vehicles.ts';
import { COATS, crowdOf, figure, showCrowd } from './figure.ts';

interface Passenger {
  bus: NonNullable<World['evacuation']>['buses'][number]; path: [number, number][]; long: number; queue: number; k: number; boards: number;
  start: number; v: number; beside: number; tall: number; coat: number; bag: number; step: number; waves?: boolean;
}

const scenePeople = E.people, BODY = [swatch.amber655, swatch.mist525, swatch.stone825, swatch.flame472];
/** Whether one can walk straight from a to b. */
function clear(map: GameMap, [ax, ay]: readonly number[], [bx, by]: readonly number[]) {
  const long = Math.hypot(bx - ax, by - ay), mx = (ax + bx) / 2, my = (ay + by) / 2;
  const near = map.obstacles.filter((obstacle) => !obstacle.dead && dist(obstacle.x, obstacle.y, mx, my) < long / 2 + 160);
  for (let side = 12; side < long; side += 14) for (const obstacle of near) if (objDist(obstacle, ax + ((bx - ax) * side) / long, ay + ((by - ay) * side) / long) < 6) return false;
  return true;
}

/** From a door to the queue at `corner`: straight, or over the pavement of the main street; null if something is in the way. */
function wayFrom(map: GameMap, depth: [number, number], corner: [number, number], street: number) {
  if (clear(map, depth, corner)) return [corner, depth];
  for (const posY of [depth[1], depth[1] + 90, depth[1] - 90, depth[1] + 200]) {
    const at: [number, number] = [street, posY];
    if (clear(map, depth, at) && clear(map, at, corner)) return [corner, at, depth];
  }
  return null;
}

/** Everybody who leaves: {bus, path [[x, y], ...] from the door of the bus back to where they come from, long (all of it), queue (its first stretch), k (place in the queue), boards (at which time), start, v, beside, tall, coat, bag (0 | 1), waves}. */
function everybody(map: GameMap, { buses, doors }: NonNullable<World['evacuation']>) {
  const rng = createRng(77), all: Passenger[] = [];
  for (const bus of buses) {
    const cosine = Math.cos(bus.aim), sine = Math.sin(bus.aim), side = Math.sign(E.curb), at = (along: number, across: number): [number, number] => [
      bus.x + cosine * along - sine * across * side, bus.y + sine * along + cosine * across * side
    ]; // u ahead, v away from the road
    const enter = at(E.long * 0.33, E.half + 2), corner = at(-E.long * 0.2, E.half + 9);
    const homes = doors.filter((door) => dist(...door, ...corner) < scenePeople.reach).map((door) => wayFrom(map, door, corner, corner[0] - side * 22)).filter(path => path !== null);
    const kerb = [300, 420, 540, -230, -330].map((along) => wayFrom(map, at(-along, 34 - 16 * rng.next()), corner, corner[0] - side * 22)).filter(path => path !== null);
    const from = [...homes, ...homes, ...kerb];
    all.push({
      bus, path: [at(E.long * 0.33 - 24, E.half + 10), at(E.long * 0.33 - 40, E.half + 14)], long: 0, queue: 0,
      k: 0, boards: bus.leaves - scenePeople.shut + 0.6, start: -100, v: 0, beside: 0, tall: 1.06,
      coat: scenePeople.vest, bag: 0, waves: true, step: rng.next() * 6
    });
    for (let column = 0; column < scenePeople.each;) {
      const family = rng.chance(0.45), many = Math.min(scenePeople.each - column, family ? rng.int(2, 4) : 1), home = from.length ? rng.pick(from) : [corner, at(-240, 30)], walk = rng.range(...scenePeople.walk) * (family ? 0.9 : 1), late = rng.chance(0.55) ? rng.range(...scenePeople.early) : rng.range(2, 16);
      for (let index = 0; index < many; index++, column++) {
        const child = family && index > 0 && rng.chance(scenePeople.child * 2.2), door = home.at(-1)!, path: [number, number][] = [
          enter, ...home.slice(0, -1), [door[0] + rng.range(-9, 9), door[1] + rng.range(-9, 9)]
        ], long = path.reduce((sum, nextPoint, count) => sum + (count ? dist(...nextPoint, ...path[count - 1]) : 0), 0);
        const boards = bus.leaves - scenePeople.shut - (scenePeople.each - 1 - column) * scenePeople.board;
        all.push({
          bus, path, long, queue: dist(...enter, ...corner), k: column, boards,
          start: boards - long / walk - late, v: walk, beside: index * 6 - (many - 1) * 3,
          tall: rng.range(...scenePeople.height) * (child ? 0.62 : 1) / 17, coat: rng.pick(COATS),
          bag: !child && rng.chance(scenePeople.bag) ? 1 : 0, step: rng.next() * 6
        });
      }
    }
  }
  return all;
}

/** Their per-frame update (evacuation, player, time, dt, lights); `haloed` adds the halos of a model to it. */
export function* buildEvacuation(env: ModelEnv, haloed: Haloed, world: World) {
  const { ctx, parent, map, slots } = env, { THREE } = ctx, { buses } = world.evacuation!, slot = slots.alloc(0, 0, 0, 30), models: Three.Group[] = [];
  for (const tint of BODY.slice(0, Math.min(BODY.length, buses.length))) {
    models.push(haloed(yield* buildModel(env, 0, slot, (builder) => {
      const add = builder.add; // the bus of the towns, in this one's colour, and lit inside
      builder.add = (name, template, posX, posY, posZ, sx, sy, sz, options = {}) => add(
        name === 'glass' && sx > 40 ? 'warmGlow' : name === 'paint' ? 'armour' : name, template, posX, posY,
        posZ, sx, sy, sz,
        { ...options, ...(options.paint && { paint: false, tint }), ...(name === 'glass' && sx > 40 && { glow: 0.55 }) }
      );
      try { townBus.model(builder); } finally { builder.add = add; }
      for (const side of [-1, 1]) {
        builder.halo(57, 9, side * 9, 30, swatch.sand960, 0.6);
        builder.coneTo(55, 9, side * 9, 250, 0, side * 22, 34);
        builder.halo(-56, 10, side * 10, 14, swatch.red646, 0.5);
      }
      builder.box('armour', 0, 4.4, 13.9 * Math.sign(E.curb), 100, 4, 0.6, { tint: swatch.stone943, cast: false });
      builder.box('warmGlow', 38, 5, 14.6 * Math.sign(E.curb), 11, 23, 0.6, { glow: 0.9, cast: false }); // the open door
    })));
    yield;
  }
  const roots = buses.map((_bus, index) => {
    const root = new THREE.Group();
    root.rotation.order = 'YXZ';
    root.add(models[index % models.length].clone());
    parent.add(root);
    return root;
  });
  const people = everybody(map, world.evacuation!), crowd = crowdOf(ctx, parent, figure(THREE), people.length), { mesh, gait } = crowd, color = new THREE.Color();
  people.forEach((passenger, index) => { mesh.setColorAt(index, color.set(passenger.coat)); gait.array[index * 3 + 2] = passenger.waves ? 2 : passenger.bag; });
  crowd.n = people.length;
  showCrowd(crowd);
  const matrix = new THREE.Matrix4(), rotation = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), at = new THREE.Vector3(), size = new THREE.Vector3();
  const lamps = buses.map(() => ({ x: 0, y: 0, z: 0, color: swatch.sand960, intensity: 1, distance: 1.1 })); // before each bus

  /** How far each of them still has to go at t: along its way, then up the queue as those before it get in. */
  const left = (passenger: Passenger, time: number) => Math.max(
    clamp(passenger.long - passenger.v * (time - passenger.start), 0, passenger.long),
    Math.min(passenger.k, Math.max(0, (passenger.boards - time) / scenePeople.board)) * scenePeople.step
  );

  function person(passenger: Passenger, index: number, time: number, player: Player) {
    const togo = left(passenger, time);
    if (time >= passenger.boards || time < passenger.start - 7) return false;
    const fast = clamp((left(passenger, time - 0.25) - togo) * 4, 0, 40);
    let segment = 1, rest = togo, stretch = dist(...passenger.path[0], ...passenger.path[1]);
    while (segment < passenger.path.length - 1 && rest > stretch) { rest -= stretch; segment++; stretch = dist(...passenger.path[segment - 1], ...passenger.path[segment]); }
    const start = passenger.path[segment - 1], end = passenger.path[segment], ratio = rest / Math.max(1, stretch), dx = start[0] - end[0], dy = start[1] - end[1], long = Math.hypot(dx, dy) || 1, off = passenger.beside * clamp((togo - passenger.queue) / 60, 0, 1);
    let posX = start[0] - dx * ratio - (dy / long) * off, posY = start[1] - dy * ratio + (dx / long) * off;
    const near = Math.sqrt(dist2(posX, posY, player.x, player.y));
    if (near < E.shy) { posX += ((posX - player.x) / (near || 1)) * (E.shy - near); posY += ((posY - player.y) / (near || 1)) * (E.shy - near); }

    gait.array[index * 3] = passenger.waves ? passenger.step + time * 1.6 : passenger.step + (passenger.long - togo) / (2.6 * passenger.tall);
    gait.array[index * 3 + 1] = clamp(fast / 24, 0, 1) * 0.62;
    const face = fast > 1 || passenger.waves || togo < passenger.queue ? Math.atan2(dy, dx) : Math.atan2(dy, dx) + Math.sin(passenger.boards * 7) * 1.2;
    mesh.setMatrixAt(index, matrix.compose(at.set(posX, ctx.heightAt(posX, posY), posY), rotation.setFromAxisAngle(up, -face), size.setScalar(passenger.tall)));
    return true;
  }

  return (evacuation: NonNullable<World['evacuation']>, player: Player, time: number, lights: LightCandidate[]) => {
    evacuation.buses.forEach((bus, index) => {
      const root = roots[index];
      root.visible = bus.state !== 'gone';
      if (!root.visible) return;
      const cosine = Math.cos(bus.aim) * 34, sine = Math.sin(bus.aim) * 34, front = ctx.heightAt(bus.x + cosine, bus.y + sine), back = ctx.heightAt(bus.x - cosine, bus.y - sine);
      root.position.set(bus.x, (front + back) / 2, bus.y);
      root.rotation.set(0, -bus.aim, Math.atan2(front - back, 68));
      if (bus.state === 'drive') lights.push(Object.assign(lamps[index], { x: bus.x + cosine * 4, y: front + 16, z: bus.y + sine * 4 }));
    });
    mesh.visible = time < evacuation.buses.reduce((last, bus) => Math.max(last, bus.leaves), 0);
    if (!mesh.visible) return;
    people.forEach((passenger, index) => { if (!person(passenger, index, time, player)) mesh.setMatrixAt(index, matrix.makeScale(0, 0, 0)); });
    mesh.instanceMatrix.needsUpdate = gait.needsUpdate = true;
  };
}
