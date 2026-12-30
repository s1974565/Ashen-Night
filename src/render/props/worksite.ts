import * as swatch from '../../theme/materials.ts';
import type * as Three from 'three';
import type { Obstacle } from '../../sim/terrain.ts';
import type { World } from '../../sim/types.ts';
import type { Builder } from './builder.ts';
import type { LightCandidate, Emitter } from './lights.ts';
import type { ModelEnv, Haloed } from './model.ts';
// What moves at the building sites of the power complex (world.works): bulldozers that push earth up to a bank, cranes that hold a turret over its bed and let it down as the work goes on, and
// what lies about at every site: plate, gas bottles, a welding set, timber. The turret itself is one of units/support.ts, hung where `loadOf` says.
import { WORKS as W } from '../../config/index.ts';
import { smoothstep } from '../../core/math.ts';
import { HALF_PI, chance, pick, range, truss } from './parts.ts';
import { buildModel } from './model.ts';

const SIDES = [-1, 1], TIP = 118, FOOT = 26, ROPE = 20; // heights of the boom's head and foot, of the sling over a load

/** Every turret that is being set up: {job, done (0..1)}; its bed is ready at `bed`, and from `drop` on the crane lets it down. */
export const STAGE = { bed: 0.25, drop: [0.3, 0.92] };
export function* turretsToCome({ crews }: NonNullable<World['works']>) {
  for (const crew of crews) {
    for (let index = crew.at; index < crew.jobs.length; index++) {
      const job = crew.jobs[index];
      if (job.kind !== 'pit') continue;
      const done = index === crew.at ? crew.done : job.done;
      if (done < 1) yield { job, done };
    }
  }
}

/** How high over the ground a turret of so much work hangs, and how it turns in the wind. */
export function loadOf(done: number, time: number, seed: number) {
  const up = 1 - smoothstep(STAGE.drop[0], STAGE.drop[1], done);
  return { up: up * 44, turn: Math.sin(time * 0.4 + seed) * 0.5 * up, sway: Math.sin(time * 0.9 + seed * 2) * 2.4 * up };
}

/** A bulldozer toward +X, 60 long. */
function dozer(builder: Builder) {
  const yellow = swatch.amber764;
  for (const side of SIDES) {
    builder.box('rubber', -3, 1, side * 12.5, 42, 10, 8);
    for (const posX of [-24, 18]) builder.add('rubber', builder.U.cyl, posX, 6, side * 12.5, 10, 8, 10, { rx: HALF_PI });
    for (let posX = -24; posX < 20; posX += 5) builder.box('metalDark', posX, 11, side * 12.5, 2, 1, 8.6, { cast: false });
    builder.box('metalDark', -3, 5, side * 16.6, 30, 3, 0.8, { cast: false });
    builder.beam('paint', 4, 7, side * 18, 29, 5, side * 18, 3.4, { tint: yellow });
    builder.beam('metalLight', 14, 18, side * 7, 28, 11, side * 9, 1.8);
  }
  builder.box('paint', 8, 8, 0, 26, 13, 15, { tint: yellow });
  builder.box('metalDark', 21.4, 9, 0, 1, 10, 12, { cast: false });
  builder.box('paint', -14, 8, 0, 18, 9, 19, { tint: yellow });
  builder.box('glass', -12, 17, 0, 15, 11, 15);
  builder.box('paint', -12, 28, 0, 19, 2.4, 19, { tint: yellow });
  for (const posX of [-19.4, -4.6]) for (const side of SIDES) builder.beam('paint', posX, 17, side * 7.6, posX, 28, side * 7.6, 1.6, { tint: yellow });
  builder.cyl('metalDark', 12, 21, 4, 1.3, 11);
  for (const [posY, posX] of [[1, 31.4], [6, 30], [11, 30.4]]) builder.box('metal', posX, posY, 0, 2, 6, 44, { rz: (posY - 6) * -0.05, tint: swatch.amber726 });
  builder.add('soil', builder.rocks[1], 38, 3, 0, 16, 12, 40, { tint: swatch.umber730 });
  builder.add('soil', builder.rocks[2], 41, 1.5, 9, 14, 7, 24, { tint: swatch.umber652 });
  for (const side of SIDES) {
    builder.halo(-3, 29, side * 7, 20, swatch.sand960, 0.9);
    builder.halo(-22, 27, side * 7, 9, swatch.red646, 0.7);
    builder.box('headlight', -3, 28, side * 7, 1.4, 3, 4, { cast: false });
    builder.coneTo(-3, 29, side * 7, 170, 0, side * 26, 44);
  }
  builder.halo(-12, 34, 0, 18, swatch.orange785, 0.9);
}

/** What a crew has around it at its site, in the frame of the job (+X outward). */
function litter(builder: Builder, { kind }: { kind: string }) {
  if (kind === 'pit') {
    builder.cyl('concrete', 0, -6, 0, W.pit.r, W.pit.up + 5, { tint: swatch.stone809 });
    builder.cyl('hazard', 0, W.pit.up - 5, 0, W.pit.r + 0.4, 2.6, { cast: false });
    builder.cyl('metalDark', 0, W.pit.up - 1, 0, W.pit.r * 0.62, 1);
    for (let index = 0; index < 12; index++) { const angle = (index / 12) * 6.283; builder.cyl('metalLight', Math.cos(angle) * 17, W.pit.up - 1, Math.sin(angle) * 17, 0.8, 3, { cast: false }); }
    for (let index = -3; index <= 3; index++) builder.box('sandbag', W.pit.r + 6, 0, index * 12, 11, 7, 12.6, { ry: range(builder, -0.1, 0.1) });
    for (let index = -2; index <= 2; index++) builder.box('sandbag', W.pit.r + 7, 7, index * 12 + 4, 10, 6.6, 12.6, { ry: range(builder, -0.1, 0.1) });
  }
  if (kind === 'bank') return;
  const back = kind === 'wall' ? -50 : -72;
  for (const posZ of [-30, 34]) for (let index = 0; index < 5; index++) builder.box(
    index % 2 && kind === 'wall' ? 'corrugated' : 'metal', back, index * 2.2, posZ, 24, 2, 40,
    { ry: range(builder, -0.14, 0.14), tint: pick(builder, [swatch.brick582, swatch.brick548, swatch.steel671]) }
  );
  for (const posZ of [-2, 4]) builder.cyl(posZ < 0 ? 'paint' : 'metal', back + 22, 0, posZ, 2.4, 17, { tint: posZ < 0 ? swatch.flame539 : swatch.mist559 }); // gas for the torches
  builder.box('paint', back + 8, 0, 0, 12, 13, 9, { tint: swatch.amber752 });
  builder.beam('rubber', back + 14, 9, 0, -22, 1, range(builder, -16, 16), 1, { cast: false });
  if (kind === 'wall') for (const posZ of [-46, 0, 46]) { // a scaffold on this side of it
    for (const side of SIDES) builder.beam('metalLight', -17, 0, posZ + side * 14, -17, 40, posZ + side * 14, 1.4);
    builder.box('plank', -19, 18, posZ, 9, 1.4, 34);
    builder.beam('metalLight', -17, 2, posZ - 14, -17, 34, posZ + 14, 1, { cast: false });
  }
  for (const posZ of [-62, 66]) if (chance(builder, 0.8)) {
    builder.beam('metalDark', back, 0, posZ, back, 40, posZ, 2);
    builder.box('metalDark', back + 1, 39, posZ, 3, 6, 10);
    builder.lamp(back + 4, 42, posZ, 4, { color: swatch.sand958, intensity: 1.5, distance: 1.3 });
    builder.coneTo(back + 4, 42, posZ, 0, 0, posZ * 0.3, 46);
  }
}

/** Per-frame update (world, time, emitters, lights) of everything at the sites, or null on nights without. */
export function* buildWorksite(env: ModelEnv, haloed: Haloed, world: World) {
  const { ctx, parent, map } = env, { works } = world, { THREE } = ctx;
  if (!works) return null;
  const jobs = works.crews.flatMap((crew) => crew.jobs);
  parent.add(haloed(yield* buildModel(env, 0, 0, (builder) => {
    for (const site of jobs) builder.sub(site.x, ctx.heightAt(site.x, site.y), site.y, -site.aim, () => litter(builder, site));
  })));
  const cranes = map.obstacles.filter((obstacle) => obstacle.style === 'rigcrane');
  const booms: { job: typeof jobs[number]; crane: Obstacle; boom: Three.Group; rope: Three.Group; hook: Three.Group; bed: number }[] = [];
  for (const job of jobs) {
    if (job.kind !== 'pit') continue;
    const distance = (crane: Obstacle) => Math.hypot(crane.x - job.x, crane.y - job.y);
    const crane = cranes.reduce((nearest, candidate) => distance(candidate) < distance(nearest) ? candidate : nearest);
    const ground = ctx.heightAt(crane.x, crane.y), bed = ctx.heightAt(job.x, job.y) + W.pit.up;
    const dx = job.x - crane.x, dz = job.y - crane.y;
    const tip = TIP + bed - W.pit.up - ground, boom = haloed(yield* buildModel(env, 0, 0, (builder) => {
      const { beam } = builder;
      builder.beam = (name, ax, ay, az, bx, by, bz, thickness, options) => beam.call(builder, name, ax, ay, az, bx, by, bz, thickness, { ...options, tint: swatch.amber764 });
      truss(builder, 'paint', -dx * 0.06, FOOT, -dz * 0.06, dx, tip, dz, 8, 12, 1.7);
      builder.beam = beam;
      builder.beam('metalLight', dx * 0.1, FOOT - 4, dz * 0.1, dx * 0.4, FOOT + (TIP - FOOT) * 0.36, dz * 0.4, 5);
      builder.box('metalDark', dx, tip - 5, dz, 7, 8, 7);
      builder.blink(dx, tip + 6, dz, 3);
    }));
    boom.position.set(crane.x, ground, crane.y);
    const rope = haloed(yield* buildModel(env, 0, 0, (builder) => {
      builder.beam('metalDark', 0, 0, 0, 0, 1, 0, 0.9, { cast: false });
    }));
    const hook = haloed(yield* buildModel(env, 0, 0, (builder) => {
      builder.box('hazard', 0, 0, 0, 4, 7, 4);
      for (const [posX, posZ] of [[9, 0], [-9, 0], [0, 9], [0, -9]]) builder.beam('metalDark', 0, 0, 0, posX, -ROPE, posZ, 0.7, { cast: false });
    }));
    parent.add(boom, rope, hook);
    booms.push({ job, crane, boom, rope, hook, bed });
  }
  const slot = env.slots.alloc(0, 0, 0, 30), model = haloed(yield* buildModel(env, 0, slot, dozer));
  const roots = works.dozers.map((_, index) => {
    const root = new THREE.Group();
    root.rotation.order = 'YXZ';
    root.add(index ? model.clone() : model);
    parent.add(root);
    return { root, smoke: { x: 0, y: 0, z: 0, h: 2, spread: 3, smoke: 0.5, fire: 0 }, light: { x: 0, y: 0, z: 0, color: swatch.sand960, intensity: 1.5, distance: 1.3 } };
  });
  const left = new Map<typeof jobs[number], number>();
  return (inputWorld: World, time: number, emitters: Emitter[], lights: LightCandidate[]) => {
    const current = inputWorld.works;
    if (!current) return;
    left.clear();
    for (const { job, done } of turretsToCome(current)) left.set(job, done);
    booms.forEach(({ job, crane, boom, rope, hook, bed }, index) => {
      const done = left.get(job);
      const load = done === undefined ? null : loadOf(done, time, index);
      const up = load ? load.up + ROPE + 26 : 40, sway = load ? load.sway : 0;
      boom.visible = rope.visible = hook.visible = !crane.dead;
      hook.position.set(job.x + sway, bed + up, job.y);
      rope.position.set(job.x + sway * 0.5, bed + up, job.y);
      rope.scale.set(1, Math.max(1, TIP - W.pit.up - up - 4), 1);
    });
    current.dozers.forEach((bulldozer, index) => {
      const { root, smoke, light } = roots[index];
      const cosine = Math.cos(bulldozer.aim), sine = Math.sin(bulldozer.aim);
      const front = ctx.heightAt(bulldozer.x + cosine * 22, bulldozer.y + sine * 22);
      const back = ctx.heightAt(bulldozer.x - cosine * 22, bulldozer.y - sine * 22);
      const posY = (front + back) / 2, running = bulldozer.v > 1;
      root.position.set(bulldozer.x, posY + (running ? Math.sin(time * 31 + index) * 0.25 : 0), bulldozer.y);
      root.rotation.set(0, -bulldozer.aim, Math.atan2(front - back, 44));
      Object.assign(smoke, { x: bulldozer.x + cosine * 12, y: posY + 30, z: bulldozer.y + sine * 12, smoke: current.stopped ? 0 : running ? 0.5 : 0.25 });
      if (smoke.smoke) emitters.push(smoke);
      lights.push(Object.assign(light, { x: bulldozer.x + cosine * 60, y: posY + 24, z: bulldozer.y + sine * 60 }));
    });
  };
}
