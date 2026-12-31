import * as swatch from '../../theme/materials.ts';
import type * as Three from 'three';
import type { World } from '../../sim/types.ts';
import type { Builder } from './builder.ts';
import type { ObstacleShape } from './place.ts';
import type { LightCandidate } from './lights.ts';
import type { ModelEnv, Haloed } from './model.ts';
import { ALLIES, STRIKE_RULES } from '../../config/index.ts';
import { ashHeap } from './drifts.ts';
import { buildModel } from './model.ts';
import { HALF_PI } from './parts.ts';

const MAST = 34, OUT = 13, WHITE = swatch.sand958, ACTIVE = swatch.green891;
const TOP = { light: 25, gun: 36, rocket: 34 };

/** Armoured vehicle bay. The apron and canopy face the yard along +X. */
export function motorpool(builder: Builder, { W: x, D: z, H: height }: ObstacleShape) {
  const bay = 27, top = 50, depth = z - bay;
  builder.box('concreteDark', 0, -10, 0, x * 2 + 4, 12, z * 2 + 4);
  builder.box('concrete', -12, 2, 0, x * 2 - 24, height - 6, z * 2, { tint: swatch.stone758 });
  builder.box('charred', x - 24, 1, 0, 2, top, bay * 2);
  builder.box('concreteDark', x - 12, top, 0, 24, height - top - 4, z * 2);
  builder.box('concrete', 0, height - 5, 0, x * 2 + 6, 5, z * 2 + 6);
  builder.box('metalDark', x + 4, top, 0, 58, 4, bay * 2 + 14, { closed: true });
  builder.box('hazard', x + 33, top, 0, 1, 4, bay * 2 + 14, { cast: false });
  builder.box('metalDark', x + 7, -2, 0, 60, 4, bay * 2);
  for (const side of [-1, 1]) {
    builder.box('concrete', x - 12, 2, side * (z - depth / 2), 24, height - 7, depth);
    builder.box('metal', x, 0, side * (bay + 3), 6, top, 6, { tint: swatch.sage484 });
    builder.beam('metalDark', x, top - 17, side * (bay + 3), x + 28, top, side * (bay + 3), 3);
    builder.box('paint', x + 7, 2, side * 18, 60, 0.3, 2, { tint: WHITE, cast: false });
    builder.box('corrugated', x, top + 9, side * 18, 1, 14, 28, { tint: swatch.slate441 });
    for (const along of [-0.7, 0, 0.7]) {
      builder.box('concreteDark', along * x, 0, side * z, 7, height - 5, 6);
    }
  }
}

export function guardhouse(builder: Builder, { W: halfWidth, D: halfDepth, H: height }: ObstacleShape) {
  const width = halfWidth * 2, depth = halfDepth * 2, sill = height - 21;
  builder.box('concreteDark', 0, -9, 0, width, 17, depth);
  builder.box('plaster', 0, 8, 0, width - 1, height - 12, depth - 1, { tint: swatch.stone871 });
  builder.box('paint', 0, sill - 6, 0, width, 5, depth, { tint: swatch.mist533 });
  builder.box('concrete', 0, height - 5, 0, width + 5, 5, depth + 5);
  builder.box('rust', 1, height - 6, 0, width + 8, 2, depth + 7);
  for (const side of [-1, 1]) {
    builder.box('glass', 0, sill, side * halfDepth, width - 10, 11, 1.5);
    builder.box('metalDark', 0, sill, side * halfDepth, 2, 11, 2);
    builder.box('wood', -6, sill + 3, side * (halfDepth + 1), width * 0.6, 3, 1.6, { rz: side * 0.23 });
  }
  const door = halfDepth * 0.5;
  builder.box('glass', halfWidth, sill, -door * 0.7, 1.5, 11, halfDepth);
  builder.box('metalDark', halfWidth, 0, door, 2, sill + 6, 19);
  builder.box('corrugated', halfWidth + 1, 2, door, 1.5, sill + 2, 16, { tint: swatch.stone720 });
  builder.box('hazard', halfWidth + 1, sill + 6, door, 2, 4, 20, { cast: false });
  builder.beam('rust', -12, height, -14, -12, height + 17, -14, 2);
  builder.beam('metalDark', -12, height + 17, -14, 5, height + 24, -10, 1);
  ashHeap(builder, -2, height, 5, 24, 6);
  ashHeap(builder, halfWidth, -1, door, 21, 12);
}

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
  const guns: { mount: Position['guns'][number]; light: LightCandidate; beam: Group; ready: Group; low: Group }[] = [];
  const boxes: { pos: Position; off: Group; on: Group }[] = [];
  const covered: { one: { awake: boolean }; ash: Group }[] = []; // covered: the ash on what has not moved for years
  for (const pos of positions) {
    for (const crew of pos.crew) covered.push({ one: crew, ash: yield* put(crew.x, crew.y, crew.face, (builder) => ashHeap(builder, 0, ALLIES[crew.type].height - 3, 0, 15, 6), true) });
    const { x: posX, y: posY } = pos.box;
    boxes.push({
      pos, off: yield* put(posX, posY, 0, (builder) => builder.halo(5, 16, 7, 10, swatch.red653, 0.7), true),
      on: yield* put(posX, posY, 0, (builder) => builder.halo(5, 16, 7, 14, ACTIVE, 0.9))
    });
    for (const mount of pos.guns) {
      const { x, y, up, aim, kind } = mount;
      covered.push({
        one: mount,
        ash: yield* put(x, y, aim, (builder) => { ashHeap(builder, -4, up + TOP[kind], 0, 20, 7); ashHeap(builder, 2, up, 8, 26, 6); }, true)
      });
      yield* put(x, y, aim, (builder) => mast(builder, up), true);
      guns.push({
        mount, beam: yield* put(x, y, aim, (builder) => flood(builder, up)),
        ready: yield* put(x, y, aim, (builder) => lamp(builder, up, ACTIVE)),
        low: yield* put(x, y, aim, (builder) => lamp(builder, up, swatch.amber788)),
        light: { x: x + Math.cos(aim) * 40, y: ctx.heightAt(x, y) + up + 24, z: y + Math.sin(aim) * 40, color: WHITE, intensity: 1.6, distance: 1.6 },
      });
    }
  }
  return (inputWorld: World, time: number, lights: LightCandidate[]) => {
    for (const { one, ash } of covered) ash.visible = !one.awake;
    for (const { pos, off, on } of boxes) {
      on.visible = pos.state !== 'asleep';
      off.visible = !on.visible && time % 2.4 < 0.25; // the last of its battery
    }
    for (const { mount, beam, ready, low, light } of guns) {
      const { gun } = mount;
      beam.visible = !!gun && !gun.dead && !gun.empty;
      low.visible = beam.visible && !!gun && gun.ammo < gun.maxAmmo * STRIKE_RULES.sentry.lowAmmo;
      ready.visible = beam.visible && !low.visible;
      if (beam.visible) lights.push(light);
    }
  };
}
