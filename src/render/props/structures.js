// Dynamic props that follow sim state: defended structures (clinic, generator, relay, core), gates (the defence's and the swarm's,
// gates.js), the convoy's carriers (convoy.js), trains, buses, building sites, the people on foot, the seal
// of the mine and the mech wreck. They use the shared prop material with their own object slots (damage char, hit flash, collapse). Everything is
// modelled while loading: trucks still to come and the wreck wait hidden, so nothing new reaches the GPU in a fight.
import { PROPS, STRUCTURES } from '../../config/index.js';
import { clamp } from '../../core/math.js';
import { runLeft } from '../../sim/director.js';
import { buildModel } from './model.js';
import { buildCarrier, carriersOf } from './convoy.js';
import { MODE } from './patterns.js';
import { HALF_PI, lattice } from './parts.js';
import { rubbleModel } from './rubble.js';
import { createHalos } from './lights.js';
import { buildGates, isGate } from './gates.js';
import { buildSeal } from './mouthseal.js';
import { stationHall } from './newfield.js';
import { controlBuilding } from './outskirts.js';
import { buildTrains } from './train.js';
import { buildEvacuation } from './evacuation.js';
import { buildPeople } from './people.js';
import { generatorSet, transformers } from './works.js';
import { buildWorksite } from './worksite.js';
import { buildPositions } from './positions.js';
import { buildResidents } from './residents.js';
import { buildEcho } from './echo.js';

const P = PROPS;

/** Structures, trucks and wreck views; update() returns the plume emitters for this frame, lights collects fire/head lights. */
export function* buildDynamic(ctx, world, parent, shading, slots) {
  const structures = [], trucks = [];
  const emitters = [], lights = [];
  const face = world.map.anchors?.player;
  const env = { ctx, shading, slots, parent, map: world.map };
  const sites = world.structures ?? [], walls = world.barriers ?? [], gates = yield* buildGates(env, [...sites, ...walls]);
  for (const s of sites) structures.push(isGate(s) ? gates.view(s) : yield* buildStructure(env, s, face));
  const barriers = walls.map((s) => gates.view(s));
  for (let n = 0; n < carriersOf(world); n++) trucks.push(yield* buildCarrier(env, n));
  const glows = []; // materials of the halos on what moves
  const haloed = ({ group, b }) => {
    if (!b.out.halos.length) return group;
    const halos = createHalos(ctx, b.out.halos, shading, 'movingHalos');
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
    update(w, dt, time) {
      emitters.length = 0;
      lights.length = 0;
      for (const glow of glows) glow.setScale();
      for (let i = 0; i < structures.length; i++) structures[i](w.structures[i], dt, time, emitters, lights);
      for (let i = 0; i < barriers.length; i++) barriers[i](w.barriers[i], dt, time, emitters, lights);
      gates?.update();
      gates?.clock(runOf(w), time);
      for (let i = 0; i < Math.min(trucks.length, w.trucks?.length ?? 0); i++) trucks[i](w.trucks[i], dt, time, emitters, lights);
      worksite?.(w, time, emitters, lights);
      positions?.(w, time, lights);
      people?.(w);
      trains?.(w.trains, lights, emitters);
      leaving?.(w.evacuation, w.player, w.time, lights);
      residents?.(w, time);
      echo?.(w, time, lights);
      wreck(w.wreck, emitters, lights);
      seal?.(w, time);
      return emitters;
    },
  };
}

/** The run for the next line of doors, for the clocks over them: {line, left (s until they are down), share (of the time)}, or null. */
function runOf(w) {
  const d = w.defence;
  if (d?.phase !== 'fallback') return null;
  const left = runLeft(w);
  return { line: d.index, left, share: left / d.total };
}

const MODELS = { clinic: stationHall, generator: (b, R, rotors) => controlBuilding(b, R, rotors, fanModel), relay: relayModel, core: coreModel, refuge: refugeModel, turbine: generatorSet, transformer: transformers };

/** A defended structure with its rotors, halos and the rubble that rises when it falls; returns its per-frame update. */
function* buildStructure(env, s, face) {
  const { ctx, slots, parent } = env;
  const facing = face ? Math.atan2(face[1] - s.y, face[0] - s.x) : 0;
  const R = s.radius || 60, base = ctx.heightAt(s.x, s.y) - 2;
  const rotors = [];
  const slot = slots.alloc(s.x, base, s.y, R * 0.9);
  const model = yield* buildModel(env, -facing, slot, (b) => (MODELS[s.kind] || genericStructure)(b, R, rotors));
  const rubbleSlot = slots.alloc(s.x, base, s.y, R * 0.3);
  slots.collapse(rubbleSlot, MODE.appear, 1e9, 0, P.collapse.appear.dur, 0);
  const rubble = yield* buildModel(env, -facing, rubbleSlot, (b) => rubbleModel(b,
    { kind: 'building', style: 'concrete', hw: R * 0.9, hh: R * 0.7, height: R * 0.3 }, null));
  const root = new ctx.THREE.Group();
  root.position.set(s.x, base, s.y);
  root.add(model.group, rubble.group);
  const spinners = [];
  for (const { at, fn } of rotors) {
    const { group } = yield* buildModel(env, 0, slot, fn);
    group.position.set(...at);
    model.group.add(group);
    spinners.push(group);
  }
  const halos = createHalos(ctx, model.b.out.halos, env.shading, 'structureHalos');
  root.add(halos);
  parent.add(root);
  const height = model.b.height ?? R * 0.7;
  const staticLights = model.b.out.lights.map((l) => ({ ...l, x: l.x + s.x, y: l.y + base, z: l.z + s.y }));
  const emitter = { x: s.x, y: base, z: s.y, h: height, spread: R * 0.5, smoke: 0, fire: 0 };
  const fireLight = { x: s.x, y: base + 30, z: s.y, color: P.wreck.fireLight, intensity: 1.3, distance: 1.2, flicker: true };
  let lastHp = s.hp, down = false;
  return (st, dt, time, emitters, lights) => {
    const frac = st.maxHp ? clamp(st.hp / st.maxHp, 0, 1) : 1;
    if (st.hp < lastHp - 1e-3) slots.hit(slot, time, P.flash.structure);
    lastHp = st.hp;
    slots.setDamage(slot, 1 - frac);
    if (st.hp <= 0 && !down) {
      down = true;
      slots.collapse(slot, MODE.crumble, time, facing, P.collapse.crumble.dur, P.collapse.crumble.tilt);
      slots.collapse(rubbleSlot, MODE.appear, time + P.collapse.crumble.dur * P.collapse.appear.crumbleDelay, 0, P.collapse.appear.dur, 0);
    }
    if (!down) for (const g of spinners) g.rotation.y += dt * P.turbine.speed;
    halos.material.setScale();
    emitter.h = down ? 10 : height;
    emitter.smoke = down ? 1 : frac < P.damage.smokeBelow ? 1 - (frac / P.damage.smokeBelow) * 0.6 : 0;
    emitter.fire = down ? 0.6 : frac < P.damage.fireBelow ? 1 : 0;
    if (emitter.smoke || emitter.fire) emitters.push(emitter);
    if (emitter.fire) lights.push(fireLight);
    if (!down) for (const l of staticLights) lights.push(l);
  };
}

function genericStructure(b, R) {
  b.box('concreteDark', 0, -6, 0, R * 1.4, R * 0.8, R * 1.4);
  b.height = R * 0.8;
}

/** Cooling fan that turns on top of the generator's drums. */
function fanModel(b) {
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    b.box('metalLight', Math.cos(a) * 9, 0, Math.sin(a) * 9, 18, 1.5, 5, { ry: -a, rx: 0.3 });
  }
  b.cyl('metalDark', 0, -1.5, 0, 3.5, 4);
}

/** The way down to a shelter: a vault of concrete half in the earth, its two steel doors open to the light inside, lamps over them, air shafts on its back. */
function refugeModel(b, R) {
  const W = R * 0.92, D = R * 0.8, H = R * 0.62;
  b.add('concrete', b.U.taper, -R * 0.1, H * 0.36, 0, W * 2.1, H * 0.95, D * 2.5, { tint: 0x8f938c });
  b.add('concrete', b.U.taper, R * 0.05, H * 0.62, 0, W * 1.5, H * 0.9, D * 1.75, { tint: 0xb4b6ae });
  b.box('concreteDark', W * 0.78, -4, 0, R * 0.44, H * 1.02, D * 1.5, { tint: 0x9a9d96 });
  b.box('panel', W * 0.78, H * 0.98, 0, R * 0.62, 6, D * 1.72, { tint: 0xc8cbc4 });
  b.box('hazard', W + 11, H * 0.98, 0, 1.4, 5, D * 1.5, { cast: false });
  b.box('allyGlow', W + 11.4, H * 0.98 + 7, 0, 2, 3, D * 1.3, { cast: false });
  for (const s of [-1, 1]) {
    const z = s * D * 0.36;
    b.box('warmGlow', W + 4.6, 0, z, 1, H * 0.7, D * 0.42, { glow: 1.3, cast: false });
    b.box('metal', W + 13, -2, z + s * D * 0.31, 17, H * 0.76, 5, { ry: s * 0.35, tint: 0x5f7480 });
    b.lamp(W + 12, H * 0.86, z, 5, { color: 0xffd9a0, intensity: 1.3 });
    b.box('concrete', W + 34, -4, s * D * 0.92, 52, 17, 11, { tint: 0xaaada5 });
    b.cyl('metalDark', -W * 0.45, H * 0.9, z, 8, 26);
    b.cyl('metalLight', -W * 0.45, H * 0.9 + 26, z, 12, 5);
  }
  b.light(W + 46, 34, 0, 0xffc98a, 1.5, 1.8);
  b.height = H + 30;
}

/** A radio mast; one wider than the usual relay (the homing mast of the defence) is as much taller, and dressed as the heart of a stronghold. */
function relayModel(b, R) {
  const k = R / STRUCTURES.relay.radius, H = 150 * k;
  lattice(b, 'metalLight', R * 0.5, R * 0.1, 0, H, 6, 1.6 * k);
  b.add('paint', b.U.dome, 6 * k, 120 * k, 0, 34 * k, 12 * k, 34 * k, { rz: -HALF_PI });
  b.box('metalDark', 0, 0, 0, R * 0.8, 18, R * 0.8);
  b.add('allyGlow', b.U.ball6, 0, H + 6, 0, 5 * k, 5 * k, 5 * k, { cast: false });
  if (k > 1) homingGear(b, R, H);
  b.height = H;
}

/** Emitter collars up the mast, more dishes, guy wires to their anchors, a plinth with generators, and the light it sends out. */
function homingGear(b, R, H) {
  b.cyl('concrete', 0, -8, 0, R * 0.95, 14);
  b.add('allyGlow', b.U.cyl, 0, 6.5, 0, R * 1.93, 1.6, R * 1.93, { cast: false, glow: P.homing.ring });
  for (const [at, wide] of [[0.34, 0.9], [0.56, 0.66], [0.78, 0.44]]) {
    b.cyl('metalDark', 0, H * at, 0, R * wide * 0.5 + 3, 7);
    b.add('allyGlow', b.U.cyl, 0, H * at + 3.5, 0, R * wide + 7.5, 2.2, R * wide + 7.5, { cast: false });
  }
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + i * HALF_PI, x = Math.cos(a), z = Math.sin(a);
    b.beam('metalDark', x * R * 0.92, 6, z * R * 0.92, x * 5, H * 0.8, z * 5, 1.2, { cast: false });
    b.box('concreteDark', x * R * 0.86, 4, z * R * 0.86, 12, 9, 12, { ry: -a });
    b.sub(0, 0, 0, i * HALF_PI, () => {
      b.box('metal', R * 0.58, 6, 0, 16, 24, 30, { tint: 0x8f9cab });
      b.box('allyGlow', R * 0.58 + 8.2, 12, 0, 0.8, 10, 20, { cast: false });
      if (i % 2) b.add('paint', b.U.dome, R * 0.24, H * 0.62, 0, 26, 9, 26, { rz: -HALF_PI });
    });
  }
  b.beam('metalLight', 0, H, 0, 0, H + 34, 0, 2);
  b.add('allyGlow', b.U.ball6, 0, H + 36, 0, 7, 7, 7, { cast: false });
  b.halo(0, H + 34, 0, 90, P.homing.color);
  b.light(0, 46, R, P.homing.color, P.homing.light, 1.2);
}

function coreModel(b, R) {
  b.add('metalDark', b.U.ball, 0, R * 0.45, 0, R * 1.8, R * 1.2, R * 1.8, { tint: 0x8a6a5a });
  for (const y of [0.25, 0.5, 0.75]) {
    const d = R * 1.85 * Math.sin(y * Math.PI) + 4;
    b.add('enemyGlow', b.U.cyl, 0, R * 1.2 * y, 0, d, 2.5, d, { cast: false });
  }
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    b.beam('rust', Math.cos(a) * R * 0.7, R * 0.3, Math.sin(a) * R * 0.7, Math.cos(a) * R * 1.1, R * 0.9, Math.sin(a) * R * 1.1, 6, { geo: b.U.cone });
  }
  b.height = R * 1.1;
}

/** The player's burning mech wreck, hidden while there is none. */
function* buildWreck(env) {
  const { ctx, parent } = env;
  const model = yield* buildModel(env, 0.7, 0, (b) => {
    b.box('metalDark', 0, 8, 0, 44, 22, 36, { rz: 0.32, rx: -0.12, tint: 0x777777, closed: true });
    b.box('charred', 6, 26, 0, 26, 12, 26, { rz: 0.4 });
    b.add('glass', b.U.plane, 22, 22, 0, 18, 8, 1, { ry: HALF_PI, rz: 0.3 });
    b.beam('metalDark', -14, 0, 14, -24, 18, 26, 9);
    b.beam('metalDark', -24, 18, 26, -10, 10, 30, 8);
    b.beam('charred', 16, 2, -26, -30, 6, -40, 6, { geo: b.U.cyl8 });
    b.add('fireGlow', b.U.ball6, 4, 20, 4, 18, 8, 18, { cast: false });
  });
  const root = model.group;
  parent.add(root);
  const emitter = { x: 0, y: 0, z: 0, h: 28, spread: 16, smoke: 1, fire: 1 };
  const light = { x: 0, y: 0, z: 0, color: P.wreck.fireLight, intensity: 1.4, distance: 1, flicker: true };
  root.visible = false;
  return (w, emitters, lights) => {
    root.visible = !!w;
    if (!w) return;
    const y = ctx.heightAt(w.x, w.y);
    root.position.set(w.x, y, w.y);
    emitter.x = w.x; emitter.y = y; emitter.z = w.y;
    emitter.fire = Math.max(0.3, 1 - w.t / 20);
    emitters.push(emitter);
    light.x = w.x; light.y = y + 30; light.z = w.y;
    lights.push(light);
  };
}
