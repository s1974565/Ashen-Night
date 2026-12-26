// Dynamic props that follow sim state: defended structures (clinic, generator, relay, core), gates (the defence's and the swarm's,
// gates.js), convoy trucks and the mech wreck. They use the shared prop material with their own object slots (damage char, hit flash,
// collapse). Everything is modelled while loading: trucks still to come and the wreck wait hidden, so nothing new reaches the GPU in a
// fight.
import { PROPS, STRUCTURES } from '../../config/index.js';
import { clamp, approach, angleDiff } from '../../core/math.js';
import { createBuilder, meshesFrom } from './builder.js';
import { MODE } from './patterns.js';
import { HALF_PI, lattice, paneRows, door, flatRoof } from './parts.js';
import { rubbleModel } from './rubble.js';
import { createHalos } from './lights.js';
import { buildGates, isGate } from './gates.js';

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
  for (let n = Math.max(world.convoy?.total ?? 0, world.trucks?.length ?? 0); n > 0; n--) trucks.push(yield* buildTruck(env));
  const wreck = yield* buildWreck(env);
  return {
    lights,
    update(w, dt, time) {
      emitters.length = 0;
      lights.length = 0;
      for (let i = 0; i < structures.length; i++) structures[i](w.structures[i], dt, time, emitters, lights);
      for (let i = 0; i < barriers.length; i++) barriers[i](w.barriers[i], dt, time, emitters, lights);
      gates?.update();
      for (let i = 0; i < Math.min(trucks.length, w.trucks?.length ?? 0); i++) trucks[i](w.trucks[i], dt, time, emitters, lights);
      wreck(w.wreck, emitters, lights);
      return emitters;
    },
    /** Somebody leans on a curtain of the swarm's. */
    touch(ev) { gates?.touch(ev); },
  };
}

/** Build a model into its own group (local frame at the origin) with object slot `pid`. */
function* buildModel(env, rotY, pid, fn) {
  const b = createBuilder(env.ctx);
  b.begin(0, 0, 0, rotY, { pid, chunk: 'dyn', cast: true, seed: pid + 3 });
  fn(b);
  yield;
  const group = new env.ctx.THREE.Group();
  for (const m of meshesFrom(env.ctx, env.shading, yield* b.buildGeometries())) { m.matrixAutoUpdate = true; group.add(m); }
  return { group, b };
}

const MODELS = { clinic: clinicModel, generator: generatorModel, relay: relayModel, core: coreModel };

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

function clinicModel(b, R) {
  const W = R * 0.85, D = R * 0.62, H = 44;
  b.box('plasterWin', 0, -8, 0, W * 2, H + 8, D * 2, { tint: 0xf0ece4 });
  b.box('concreteDark', 0, -8, 0, W * 2 + 2, 12, D * 2 + 2);
  flatRoof(b, W, D, H, { units: 2 });
  for (const s of [-1, 1]) {
    b.add('medical', b.U.box, 0, H - 4, s * (D + 0.4), W * 2, 1.6, 1, { cast: false });
    b.add('medical', b.U.box, s * (W + 0.4), H - 4, 0, 1, 1.6, D * 2, { cast: false });
  }
  b.box('plaster', -W * 0.3, -6, D + 18, W * 1.1, 30, 36, { tint: 0xe4e0d8 });
  b.box('concreteDark', -W * 0.3, 24, D + 18, W * 1.1 + 3, 2.5, 39);
  paneRows(b, W * 0.55, 18, 1, 30, { only: [1], y0: 0 });
  b.box('paint', W + 14, 26, 0, 28, 2.5, 46, { tint: 0xdde4e6 });
  for (const s of [-1, 1]) b.cyl('metalLight', W + 26, 0, s * 20, 1, 26);
  door(b, W, 0, HALF_PI, 1, 0, { w: 16, h: 22, surf: 'shopfront', lamp: false });
  const cross = (x, y, z, size) => {
    b.add('medical', b.U.box, x, y, z, 2, size, size * 0.34, { cast: false });
    b.add('medical', b.U.box, x, y, z, 2, size * 0.34, size, { cast: false });
  };
  b.box('metalDark', W - 6, H + 3, 0, 4, 34, 36);
  cross(W - 3.5, H + 20, 0, 28);
  cross(W + 14, 32, 0, 9);
  b.halo(W + 6, H + 20, 0, 60, P.clinicSign);
  b.light(W + 6, H + 20, 0, P.clinicSign, 0.9, 1.1);
  b.light(W + 14, 22, 0, 0xe8f6ff, 0.8, 0.8);
  for (const s of [-1, 1]) b.box('concrete', W + 40, 0, s * 48, 12, 9, 30, { tint: 0xbbbbbb });
  b.height = H + 30;
}

function generatorModel(b, R, rotors) {
  const W = R * 0.6, D = R * 0.42, H = 36;
  b.box('corrugated', 0, -6, 0, W * 2, H + 6, D * 2, { tint: 0x8a96a4 });
  b.box('metalDark', 0, H, 0, W * 2 + 3, 3, D * 2 + 3);
  paneRows(b, W, D, 1, 30, { only: [2, -2], sill: 14 });
  door(b, W, D * 0.4, HALF_PI, 1, 0, { surf: 'metal', tint: 0x6a7480 });
  for (const s of [-1, 1]) {
    const z = s * (D + 24);
    b.cyl('metalDark', 0, 0, z, 21, 36);
    b.add('allyGlow', b.U.cyl, 0, 30, z, 44, 2.5, 44, { cast: false });
    b.add('allyGlow', b.U.cyl, 0, 12, z, 44, 1.5, 44, { cast: false });
    rotors.push({ at: b.toWorld(0, 36.5, z), fn: fanModel });
  }
  b.add('concreteDark', b.U.taper, -W * 0.6, H + 25, 0, 10, 50, 10);
  b.lamp(W + 3, H - 6, D * 0.6, 3);
  b.height = H + 40;
}

/** Cooling fan that turns on top of the generator's drums. */
function fanModel(b) {
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    b.box('metalLight', Math.cos(a) * 9, 0, Math.sin(a) * 9, 18, 1.5, 5, { ry: -a, rx: 0.3 });
  }
  b.cyl('metalDark', 0, -1.5, 0, 3.5, 4);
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

/** A hidden convoy truck; its per-frame update shows it from the first call on. */
function* buildTruck(env) {
  const { ctx, slots, parent } = env;
  const S = P.truck.scale, L = 60 * S, Wd = 26 * S;
  const slot = slots.alloc(0, 0, 0, 30);
  const model = yield* buildModel(env, 0, slot, (b) => {
    b.box('paint', L * 0.36, 6 * S, 0, L * 0.26, 20 * S, Wd, { tint: 0x7a8a6a });
    b.add('glass', b.U.plane, L * 0.49 + 0.3, 20 * S, 0, Wd * 0.85, 8 * S, 1, { ry: HALF_PI });
    b.box('metalDark', -L * 0.12, 5 * S, 0, L * 0.72, 4 * S, Wd * 0.95);
    b.box('canvas', -L * 0.14, 9 * S, 0, L * 0.66, 20 * S, Wd, { tint: 0x9aa88a });
    for (const x of [L * 0.34, -L * 0.05, -L * 0.33]) {
      for (const s of [-1, 1]) b.add('rubber', b.U.cyl8, x, 5 * S, s * Wd * 0.45, 10 * S, 5 * S, 10 * S, { rx: HALF_PI });
    }
    for (const s of [-1, 1]) {
      b.add('headlight', b.U.box, L * 0.49 + 0.5, 11 * S, s * Wd * 0.36, 1, 3 * S, 4 * S, { cast: false });
      b.add('tail', b.U.box, -L * 0.47, 9 * S, s * Wd * 0.4, 1, 3 * S, 3 * S, { cast: false });
    }
  });
  const beams = new ctx.THREE.Group();
  for (const s of [-1, 1]) {
    const cone = new ctx.THREE.Mesh(new ctx.THREE.ConeGeometry(17 * S, P.truck.beamLength, 12, 1, true), ctx.materials.beam);
    cone.rotation.z = HALF_PI;
    cone.position.set(L * 0.49 + P.truck.beamLength / 2, 11 * S, s * Wd * 0.36);
    beams.add(cone);
  }
  const root = model.group;
  root.add(beams);
  root.rotation.order = 'YXZ';
  root.visible = false;
  parent.add(root);
  const state = { heading: 0, px: 0, py: 0 };
  const emitter = { x: 0, y: 0, z: 0, h: 24, spread: 18, smoke: 0, fire: 0 };
  const light = { x: 0, y: 0, z: 0, color: P.truck.headlight, intensity: 1.4, distance: 1.1 };
  let lastHp = null;
  return (tr, dt, time, emitters, lights) => {
    if (lastHp === null) {
      root.visible = true;
      state.px = tr.x; state.py = tr.y;
      lastHp = tr.hp;
    }
    const dx = tr.x - state.px, dy = tr.y - state.py;
    if (dx * dx + dy * dy > 0.25) state.heading += angleDiff(state.heading, Math.atan2(dy, dx)) * approach(8, dt);
    state.px = tr.x; state.py = tr.y;
    const c = Math.cos(state.heading), s = Math.sin(state.heading);
    const hf = ctx.heightAt(tr.x + c * L * 0.4, tr.y + s * L * 0.4), hb = ctx.heightAt(tr.x - c * L * 0.4, tr.y - s * L * 0.4);
    root.position.set(tr.x, (hf + hb) / 2, tr.y);
    root.rotation.set(0, -state.heading, Math.atan2(hf - hb, L * 0.8));
    const lost = tr.state === 'lost';
    beams.visible = !lost;
    if (tr.hp < lastHp - 1e-3) slots.hit(slot, time, P.flash.structure);
    lastHp = tr.hp;
    slots.setDamage(slot, lost ? 1 : 1 - clamp(tr.hp / (tr.maxHp || 1), 0, 1));
    emitter.x = tr.x; emitter.y = root.position.y; emitter.z = tr.y;
    emitter.smoke = lost ? 0.6 : tr.hp / tr.maxHp < P.damage.smokeBelow ? 0.4 : 0;
    emitter.fire = lost ? 0.5 : 0;
    if (emitter.smoke) emitters.push(emitter);
    if (!lost) {
      light.x = tr.x + c * (L * 0.5 + 60); light.y = root.position.y + 20; light.z = tr.y + s * (L * 0.5 + 60);
      lights.push(light);
    }
  };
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
