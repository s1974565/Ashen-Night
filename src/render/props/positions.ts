import * as swatch from '../../theme/materials.ts';
import type * as Three from 'three';
import type { World } from '../../sim/types.ts';
import type { Builder } from './builder.ts';
import type { LightCandidate } from './lights.ts';
import type { ModelEnv, Haloed } from './model.ts';
// The old positions of the canyon (world.positions): the box with the switch, a mast with a floodlight at every gun and a few over the yard. Dark while they sleep and under ash; each light comes on as what stands
// there wakes. The lamp at a gun says what is left of its rounds: green, amber once they run low, out when it has none.
import { ALLIES, POSITIONS } from '../../config/index.ts';
import { ashHeap } from './drifts.ts';
import { buildModel } from './model.ts';
import { HALF_PI } from './parts.ts';

const MAST = 34, OUT = 13, WHITE = swatch.sand958, TOP = { light: 25, turret: 36 }, LAMPS = { full: swatch.green891, low: swatch.amber788 };

/** The box, its front toward +Z: a steel cabinet on a block, a door half open on its switches, cables into the ground. Ash lies on it. */
export function powerbox(builder: Builder, length: number, thickness: number, height: number) {
  builder.box('concrete', 0, -6, 0, length * 2 + 8, 8, thickness * 2 + 8, { tint: swatch.stone758 });
  builder.box('metal', 0, 2, 0, length * 2, height - 4, thickness * 2, { tint: swatch.moss564 });
  builder.box('metalDark', 0, height - 2, 0, length * 2 + 3, 1.6, thickness * 2 + 3);
  builder.box('hazard', 0, 3, thickness + 0.3, length * 2 - 1, 2.4, 0.4, { cast: false });
  builder.box('charred', -length * 0.45, 6, thickness + 0.2, length * 0.9, height - 10, 0.4, { cast: false });
  for (let index = 0; index < 3; index++) builder.box('metalLight', -length * 0.45, 7.5 + index * 2.6, thickness + 0.7, length * 0.6, 1.2, 0.8, { cast: false });
  builder.box('metal', -length - 1.5, 5, thickness + 4, 0.8, height - 8, 8, { ry: 0.3, tint: swatch.moss564 });
  builder.cyl('metalDark', length * 0.5, 9, thickness + 0.8, 3, 1.2, { rx: HALF_PI });
  builder.beam('hazard', length * 0.5, 10, thickness + 1.6, length * 0.5 + 2.6, 14, thickness + 3, 1.2, { cast: false });
  for (const side of [-1, 1]) builder.beam('rubber', side * length * 0.6, 6, -thickness, side * (length + 12), 0, -thickness - 16, 1.6, { cast: false });
}

/** A mast beside gun g, its lamp turned outward with the gun. In the frame of the gun: +X the way it faces. */
function mast(builder: Builder, up: number) {
  builder.beam('metalDark', -OUT, 0, OUT, -OUT, up + MAST, OUT, 1.8);
  builder.beam('metalLight', -OUT, up + MAST - 2, OUT, -OUT + 7, up + MAST + 1, OUT, 1.2, { cast: false });
  builder.box('metalDark', -OUT + 8, up + MAST - 1, OUT, 4, 5, 9, { rz: -0.4 });
  builder.box('metalDark', -OUT, up + 15, OUT, 3.4, 5, 3.4, { cast: false });
}

function flood(builder: Builder, up: number) {
  builder.box('headlight', -OUT + 10.4, up + MAST - 1.4, OUT, 0.8, 3.6, 7.6, { rz: -0.4, cast: false });
  builder.halo(-OUT + 12, up + MAST + 1, OUT, 30, WHITE, 0.85);
  builder.coneTo(-OUT + 11, up + MAST, OUT, 150, 0, OUT, 46);
}

function lamp(builder: Builder, up: number, color: number) {
  builder.add('lamp', builder.U.ball6, -OUT, up + 21.5, OUT, 4, 4, 4, { cast: false, tint: color });
  builder.halo(-OUT, up + 21.5, OUT, 20, color, 0.95);
}

/** Per-frame update (world, time, lights), or null on nights without. */
export function* buildPositions(env: ModelEnv, haloed: Haloed, world: World) {
  const { ctx, parent } = env, { THREE } = ctx, { positions } = world;
  if (!positions) return null;
  const put = function* (posX: number, posY: number, aim: number, fn: (builder: Builder) => void, visible = false) {
    const root = new THREE.Group();
    root.add(haloed(yield* buildModel(env, 0, 0, fn)));
    root.position.set(posX, ctx.heightAt(posX, posY), posY);
    root.rotation.y = -aim;
    root.visible = visible;
    parent.add(root);
    return root;
  };
  type Position = NonNullable<World['positions']>[number];
  type Group = Three.Group;
  const guns: { g: Position['guns'][number]; pos: Position; light: LightCandidate; flood: Group; full: Group; low: Group }[] = [];
  const boxes: { pos: Position; off: Group; on: Group }[] = [];
  const covered: { one: { awake: boolean }; ash: Group }[] = []; // covered: the ash on what has not moved for years
  for (const pos of positions) {
    for (const crew of pos.crew) covered.push({ one: crew, ash: yield* put(crew.x, crew.y, crew.face, (builder) => ashHeap(builder, 0, ALLIES[crew.type].height - 3, 0, 15, 6), true) });
    const { x: posX, y: posY } = pos.box;
    boxes.push({
      pos, off: yield* put(posX, posY, 0, (builder) => builder.halo(5, 16, 7, 10, swatch.red653, 0.7), true),
      on: yield* put(posX, posY, 0, (builder) => { builder.halo(5, 16, 7, 14, LAMPS.full, 0.9); })
    });
    for (const gun of pos.guns) {
      covered.push({
        one: gun,
        ash: yield* put(gun.x, gun.y, gun.aim, (builder) => { ashHeap(builder, -4, gun.up! + TOP[gun.kind as keyof typeof TOP], 0, 20, 7); ashHeap(builder, 2, gun.up!, 8, 26, 6); }, true)
      });
      yield* put(gun.x, gun.y, gun.aim, (builder) => mast(builder, gun.up!), true);
      const cosine = Math.cos(gun.aim), sine = Math.sin(gun.aim), height = ctx.heightAt(gun.x, gun.y);
      guns.push({
        g: gun, pos, light: { x: gun.x + cosine * 40, y: height + gun.up! + 24, z: gun.y + sine * 40, color: WHITE, intensity: 1.6, distance: 1.6 },
        flood: yield* put(gun.x, gun.y, gun.aim, (builder) => flood(builder, gun.up!)),
        full: yield* put(gun.x, gun.y, gun.aim, (builder) => lamp(builder, gun.up!, LAMPS.full)), low: yield* put(gun.x, gun.y, gun.aim, (builder) => lamp(builder, gun.up!, LAMPS.low)),
      });
    }
  }
  return (inputWorld: World, time: number, lights: LightCandidate[]) => {
    for (const { one, ash } of covered) ash.visible = !one.awake;
    for (const { pos, off, on } of boxes) {
      on.visible = pos.state !== 'asleep';
      off.visible = !on.visible && time % 2.4 < 0.25; // the last of its battery
    }
    for (const { g: geometry, flood: beam, full, low, light } of guns) {
      const gun = geometry.gun, lit = !!gun && !gun.dead && !gun.empty, short = lit && gun.ammo < gun.maxAmmo * POSITIONS.low;
      beam.visible = lit;
      full.visible = lit && !short;
      low.visible = short;
      if (lit) lights.push(light);
    }
  };
}
