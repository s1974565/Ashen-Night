import * as swatch from '../../theme/materials.ts';
import type { Truck } from '../../sim/director.ts';
import type * as Three from 'three';
import type { RenderContext } from '../types.ts';
import type { World } from '../../sim/types.ts';
import type { Structure } from '../../sim/director.ts';
import type { Builder } from './builder.ts';
import type { LightCandidate, Emitter } from './lights.ts';
import type { Shading } from './shader.ts';
import type { Slots } from './slots.ts';
import type { ModelEnv, BuiltModel, Rotor } from './model.ts';
// Dynamic props that follow sim state: defended structures (clinic, generator, relay, core), gates (the defence's and the swarm's,
// gates.ts), the convoy's carriers (convoy.ts), trains, buses, building sites, the people on foot, the seal
// of the mine and the mech wreck. They use the shared prop material with their own object slots (damage char, hit flash, collapse). Everything is
// modelled while loading: trucks still to come and the wreck wait hidden, so nothing new reaches the GPU in a fight.
import { PROPS, STRUCTURES } from '../../config/index.ts';
import { clamp } from '../../core/math.ts';
import { runLeft } from '../../sim/director.ts';
import { buildModel } from './model.ts';
import { buildCarrier, carriersOf } from './convoy.ts';
import { MODE } from './patterns.ts';
import { HALF_PI, lattice } from './parts.ts';
import { rubbleModel } from './rubble.ts';
import { createHalos } from './lights.ts';
import { buildGates, isGate } from './gates.ts';
import { buildArrivalGate } from './opengate.ts';
import { buildSeal } from './mouthseal.ts';
import { stationHall } from './newfield.ts';
import { controlBuilding } from './outskirts.ts';
import { buildTrains } from './train.ts';
import { buildEvacuation } from './evacuation.ts';
import { buildPeople } from './people.ts';
import { generatorSet, transformers } from './works.ts';
import { buildWorksite } from './worksite.ts';
import { buildPositions } from './positions.ts';
import { buildResidents } from './residents.ts';
import { buildEcho } from './echo.ts';

const props = PROPS;

/** Structures, trucks and wreck views; update() returns the plume emitters for this frame, lights collects fire/head lights. */
export function* buildDynamic(ctx: RenderContext, world: World, parent: Three.Group, shading: Shading, slots: Slots) {
  const structures: ((
    site: Structure, dt: number, time: number, emitters: Emitter[], lights: LightCandidate[]
  ) => void)[] = [], trucks: ((truck: Truck, dt: number, time: number, emitters: Emitter[], lights: LightCandidate[]) => void)[] = [];
  const emitters: Emitter[] = [], lights: LightCandidate[] = [];
  const face = world.map.anchors?.player;
  const env = { ctx, shading, slots, parent, map: world.map };
  const sites = world.structures ?? [], walls = world.barriers ?? [], gates = yield* buildGates(env, [...sites, ...walls]);
  for (const side of sites) structures.push(isGate(side) ? gates!.view(side) : yield* buildStructure(env, side, face));
  const barriers = walls.map((side) => gates!.view(side));
  const arrivalGate = yield* buildArrivalGate(env);
  const count = carriersOf(world);
  for (let index = 0; index < count; index++) trucks.push(yield* buildCarrier(env, index, count));
  const glows: { setScale(): void }[] = []; // materials of the halos on what moves
  const haloed = ({ group, b: builder }: BuiltModel) => {
    if (!builder.out.halos.length) return group;
    const halos = createHalos(ctx, builder.out.halos, shading, 'movingHalos');
    glows.push(halos.material);
    return group.add(halos);
  };
  const trains = world.trains.length ? yield* buildTrains(env, haloed, world.trains) : null;
  const leaving = world.evacuation ? yield* buildEvacuation(env, haloed, world) : null;
  const worksite = yield* buildWorksite(env, haloed, world), people = buildPeople(env, world);
  const positions = yield* buildPositions(env, haloed, world), residents = buildResidents(env, world), echo = yield* buildEcho(env, world);
  const wreck = yield* buildWreck(env), seal = yield* buildSeal(env, world);
  return {
    lights,
    update(inputWorld: World, dt: number, time: number) {
      emitters.length = 0;
      lights.length = 0;
      for (const glow of glows) glow.setScale();
      for (let index = 0; index < structures.length; index++) structures[index](inputWorld.structures[index], dt, time, emitters, lights);
      for (let index = 0; index < barriers.length; index++) barriers[index](inputWorld.barriers[index], dt, time, emitters, lights);
      gates?.update();
      gates?.clock(runOf(inputWorld), time);
      arrivalGate?.(inputWorld);
      for (let index = 0; index < Math.min(trucks.length, inputWorld.trucks?.length ?? 0); index++) trucks[index](inputWorld.trucks[index], dt, time, emitters, lights);
      worksite?.(inputWorld, time, emitters, lights);
      positions?.(inputWorld, time, lights);
      people?.(inputWorld);
      trains?.(inputWorld.trains, lights, emitters);
      leaving?.(inputWorld.evacuation!, inputWorld.player, lights);
      residents?.(inputWorld, time);
      echo?.(inputWorld, time, lights);
      wreck(inputWorld.wreck, emitters, lights);
      seal?.(inputWorld, time);
      return emitters;
    },
  };
}

/** The run for the next line of doors, for the clocks over them: {line, left (s until they are down), share (of the time)}, or null. */
function runOf(world: World) {
  const depth = world.defence;
  if (depth?.phase !== 'fallback') return null;
  const left = runLeft(world);
  return { line: depth.index, left, share: left / depth.total };
}

const MODELS = {
  clinic: stationHall,
  generator: (builder: Builder, radius: number, rotors: Rotor[]) => controlBuilding(builder, radius, rotors, fanModel),
  relay: relayModel, core: coreModel, refuge: refugeModel, turbine: generatorSet, transformer: transformers
};

/** A defended structure with its rotors, halos and the rubble that rises when it falls; returns its per-frame update. */
function* buildStructure(env: ModelEnv, structure: Structure, face: number[] | undefined) {
  const { ctx, slots, parent } = env;
  const facing = face ? Math.atan2(face[1] - structure.y, face[0] - structure.x) : 0;
  const radius = structure.radius || 60, base = ctx.heightAt(structure.x, structure.y) - 2;
  const rotors: Rotor[] = [];
  const slot = slots.alloc(structure.x, base, structure.y, radius * 0.9);
  const model = yield* buildModel(env, -facing, slot, (builder) => (MODELS[structure.kind as keyof typeof MODELS] || genericStructure)(builder, radius, rotors));
  const rubbleSlot = slots.alloc(structure.x, base, structure.y, radius * 0.3);
  slots.collapse(rubbleSlot, MODE.appear, 1e9, 0, props.collapse.appear.dur, 0);
  const rubble = yield* buildModel(env, -facing, rubbleSlot, (builder) => rubbleModel(builder,
    { kind: 'building', style: 'concrete', hw: radius * 0.9, hh: radius * 0.7, height: radius * 0.3 }, null));
  const root = new ctx.THREE.Group();
  root.position.set(structure.x, base, structure.y);
  root.add(model.group, rubble.group);
  const spinners: Three.Group[] = [];
  for (const { at, fn } of rotors) {
    const { group } = yield* buildModel(env, 0, slot, fn);
    group.position.set(...at);
    model.group.add(group);
    spinners.push(group);
  }
  const halos = createHalos(ctx, model.b.out.halos, env.shading, 'structureHalos');
  root.add(halos);
  parent.add(root);
  const height = model.b.height ?? radius * 0.7;
  const staticLights = model.b.out.lights.map((position) => ({ ...position, x: position.x + structure.x, y: position.y + base, z: position.z + structure.y }));
  const emitter = { x: structure.x, y: base, z: structure.y, h: height, spread: radius * 0.5, smoke: 0, fire: 0 };
  const fireLight = { x: structure.x, y: base + 30, z: structure.y, color: props.wreck.fireLight, intensity: 1.3, distance: 1.2, flicker: true };
  let lastHp = structure.hp, down = false;
  return (st: Structure, dt: number, time: number, emitters: Emitter[], lights: LightCandidate[]) => {
    const frac = st.maxHp ? clamp(st.hp / st.maxHp, 0, 1) : 1;
    if (st.hp < lastHp - 1e-3) slots.hit(slot, time, props.flash.structure);
    lastHp = st.hp;
    slots.setDamage(slot, 1 - frac);
    if (st.hp <= 0 && !down) {
      down = true;
      slots.collapse(slot, MODE.crumble, time, facing, props.collapse.crumble.dur, props.collapse.crumble.tilt);
      slots.collapse(rubbleSlot, MODE.appear, time + props.collapse.crumble.dur * props.collapse.appear.crumbleDelay, 0, props.collapse.appear.dur, 0);
    }
    if (!down) for (const geometry of spinners) geometry.rotation.y += dt * props.turbine.speed;
    halos.material.setScale();
    emitter.h = down ? 10 : height;
    emitter.smoke = down ? 1 : frac < props.damage.smokeBelow ? 1 - (frac / props.damage.smokeBelow) * 0.6 : 0;
    emitter.fire = down ? 0.6 : frac < props.damage.fireBelow ? 1 : 0;
    if (emitter.smoke || emitter.fire) emitters.push(emitter);
    if (emitter.fire) lights.push(fireLight);
    if (!down) for (const length of staticLights) lights.push(length);
  };
}

function genericStructure(builder: Builder, radius: number) {
  builder.box('concreteDark', 0, -6, 0, radius * 1.4, radius * 0.8, radius * 1.4);
  builder.height = radius * 0.8;
}

/** Cooling fan that turns on top of the generator's drums. */
function fanModel(builder: Builder) {
  for (let index = 0; index < 5; index++) {
    const angle = (index / 5) * Math.PI * 2;
    builder.box('metalLight', Math.cos(angle) * 9, 0, Math.sin(angle) * 9, 18, 1.5, 5, { ry: -angle, rx: 0.3 });
  }
  builder.cyl('metalDark', 0, -1.5, 0, 3.5, 4);
}

/** The way down to a shelter: a vault of concrete half in the earth, its two steel doors open to the light inside, lamps over them, air shafts on its back. */
function refugeModel(builder: Builder, radius: number) {
  const halfWidth = radius * 0.92, halfDepth = radius * 0.8, height = radius * 0.62;
  builder.add('concrete', builder.U.taper, -radius * 0.1, height * 0.36, 0, halfWidth * 2.1, height * 0.95, halfDepth * 2.5, { tint: swatch.moss658 });
  builder.add('concrete', builder.U.taper, radius * 0.05, height * 0.62, 0, halfWidth * 1.5, height * 0.9, halfDepth * 1.75, { tint: swatch.moss772 });
  builder.box('concreteDark', halfWidth * 0.78, -4, 0, radius * 0.44, height * 1.02, halfDepth * 1.5, { tint: swatch.moss691 });
  builder.box('panel', halfWidth * 0.78, height * 0.98, 0, radius * 0.62, 6, halfDepth * 1.72, { tint: swatch.moss838 });
  builder.box('hazard', halfWidth + 11, height * 0.98, 0, 1.4, 5, halfDepth * 1.5, { cast: false });
  builder.box('allyGlow', halfWidth + 11.4, height * 0.98 + 7, 0, 2, 3, halfDepth * 1.3, { cast: false });
  for (const side of [-1, 1]) {
    const posZ = side * halfDepth * 0.36;
    builder.box('warmGlow', halfWidth + 4.6, 0, posZ, 1, height * 0.7, halfDepth * 0.42, { glow: 1.3, cast: false });
    builder.box('metal', halfWidth + 13, -2, posZ + side * halfDepth * 0.31, 17, height * 0.76, 5, { ry: side * 0.35, tint: swatch.steel546 });
    builder.lamp(halfWidth + 12, height * 0.86, posZ, 5, { color: swatch.amber904, intensity: 1.3 });
    builder.box('concrete', halfWidth + 34, -4, side * halfDepth * 0.92, 52, 17, 11, { tint: swatch.moss743 });
    builder.cyl('metalDark', -halfWidth * 0.45, height * 0.9, posZ, 8, 26);
    builder.cyl('metalLight', -halfWidth * 0.45, height * 0.9 + 26, posZ, 12, 5);
  }
  builder.light(halfWidth + 46, 34, 0, swatch.amber870, 1.5, 1.8);
  builder.height = height + 30;
}

/** A radio mast; one wider than the usual relay (the homing mast of the defence) is as much taller, and dressed as the heart of a stronghold. */
function relayModel(builder: Builder, radius: number) {
  const offset = radius / STRUCTURES.relay.radius, height = 150 * offset;
  lattice(builder, 'metalLight', radius * 0.5, radius * 0.1, 0, height, 6, 1.6 * offset);
  builder.add('paint', builder.U.dome, 6 * offset, 120 * offset, 0, 34 * offset, 12 * offset, 34 * offset, { rz: -HALF_PI });
  builder.box('metalDark', 0, 0, 0, radius * 0.8, 18, radius * 0.8);
  builder.add('allyGlow', builder.U.ball6, 0, height + 6, 0, 5 * offset, 5 * offset, 5 * offset, { cast: false });
  if (offset > 1) homingGear(builder, radius, height);
  builder.height = height;
}

/** Emitter collars up the mast, more dishes, guy wires to their anchors, a plinth with generators, and the light it sends out. */
function homingGear(builder: Builder, radius: number, height: number) {
  builder.cyl('concrete', 0, -8, 0, radius * 0.95, 14);
  builder.add('allyGlow', builder.U.cyl, 0, 6.5, 0, radius * 1.93, 1.6, radius * 1.93, { cast: false, glow: props.homing.ring });
  for (const [at, wide] of [[0.34, 0.9], [0.56, 0.66], [0.78, 0.44]]) {
    builder.cyl('metalDark', 0, height * at, 0, radius * wide * 0.5 + 3, 7);
    builder.add('allyGlow', builder.U.cyl, 0, height * at + 3.5, 0, radius * wide + 7.5, 2.2, radius * wide + 7.5, { cast: false });
  }
  for (let index = 0; index < 4; index++) {
    const angle = Math.PI / 4 + index * HALF_PI, posX = Math.cos(angle), posZ = Math.sin(angle);
    builder.beam('metalDark', posX * radius * 0.92, 6, posZ * radius * 0.92, posX * 5, height * 0.8, posZ * 5, 1.2, { cast: false });
    builder.box('concreteDark', posX * radius * 0.86, 4, posZ * radius * 0.86, 12, 9, 12, { ry: -angle });
    builder.sub(0, 0, 0, index * HALF_PI, () => {
      builder.box('metal', radius * 0.58, 6, 0, 16, 24, 30, { tint: swatch.slate687 });
      builder.box('allyGlow', radius * 0.58 + 8.2, 12, 0, 0.8, 10, 20, { cast: false });
      if (index % 2) builder.add('paint', builder.U.dome, radius * 0.24, height * 0.62, 0, 26, 9, 26, { rz: -HALF_PI });
    });
  }
  builder.beam('metalLight', 0, height, 0, 0, height + 34, 0, 2);
  builder.add('allyGlow', builder.U.ball6, 0, height + 36, 0, 7, 7, 7, { cast: false });
  builder.halo(0, height + 34, 0, 90, props.homing.color);
  builder.light(0, 46, radius, props.homing.color, props.homing.light, 1.2);
}

function coreModel(builder: Builder, radius: number) {
  builder.add('metalDark', builder.U.ball, 0, radius * 0.45, 0, radius * 1.8, radius * 1.2, radius * 1.8, { tint: swatch.umber554 });
  for (const posY of [0.25, 0.5, 0.75]) {
    const depth = radius * 1.85 * Math.sin(posY * Math.PI) + 4;
    builder.add('enemyGlow', builder.U.cyl, 0, radius * 1.2 * posY, 0, depth, 2.5, depth, { cast: false });
  }
  for (let index = 0; index < 9; index++) {
    const angle = (index / 9) * Math.PI * 2;
    builder.beam(
      'rust', Math.cos(angle) * radius * 0.7, radius * 0.3, Math.sin(angle) * radius * 0.7,
      Math.cos(angle) * radius * 1.1, radius * 0.9, Math.sin(angle) * radius * 1.1, 6, { geo: builder.U.cone }
    );
  }
  builder.height = radius * 1.1;
}

/** The player's burning mech wreck, hidden while there is none. */
function* buildWreck(env: ModelEnv) {
  const { ctx, parent } = env;
  const model = yield* buildModel(env, 0.7, 0, (builder) => {
    builder.box('metalDark', 0, 8, 0, 44, 22, 36, { rz: 0.32, rx: -0.12, tint: swatch.gray569, closed: true });
    builder.box('charred', 6, 26, 0, 26, 12, 26, { rz: 0.4 });
    builder.add('glass', builder.U.plane, 22, 22, 0, 18, 8, 1, { ry: HALF_PI, rz: 0.3 });
    builder.beam('metalDark', -14, 0, 14, -24, 18, 26, 9);
    builder.beam('metalDark', -24, 18, 26, -10, 10, 30, 8);
    builder.beam('charred', 16, 2, -26, -30, 6, -40, 6, { geo: builder.U.cyl8 });
    builder.add('fireGlow', builder.U.ball6, 4, 20, 4, 18, 8, 18, { cast: false });
  });
  const root = model.group;
  parent.add(root);
  const emitter = { x: 0, y: 0, z: 0, h: 28, spread: 16, smoke: 1, fire: 1 };
  const light = { x: 0, y: 0, z: 0, color: props.wreck.fireLight, intensity: 1.4, distance: 1, flicker: true };
  root.visible = false;
  return (position: World['wreck'], emitters: Emitter[], lights: LightCandidate[]) => {
    root.visible = !!position;
    if (!position) return;
    const posY = ctx.heightAt(position.x, position.y);
    root.position.set(position.x, posY, position.y);
    emitter.x = position.x; emitter.y = posY; emitter.z = position.y;
    emitter.fire = Math.max(0.3, 1 - position.t / 20);
    emitters.push(emitter);
    light.x = position.x; light.y = posY + 30; light.z = position.y;
    lights.push(light);
  };
}
