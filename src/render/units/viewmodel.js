// First-person view model on the camera: the mech's arms with its main gun, shoulders, rocket pod and the hull under the cockpit, and the pilot's sidearm.
// Every gun is built and warmed up; the one of the world's weapon shows.
import * as THREE from 'three';
import { FIRST_WEAPON, VISUALS, WEAPONS } from '../../config/index.js';
import { TAU, angleDiff, clamp, lerp, smoothstep } from '../../core/math.js';
import { buildMechArmsModel, buildMechGunModel, buildMechHullModel, buildPistolModel, createFlameTexture } from '../models.js';
import { buildPassenger } from './passenger.js';

const C = VISUALS.viewModel;
const SPRING_STEP = 1 / 120, SPRING_MAX = 0.25; // seconds per sub-step, and at most per frame

/** Damped recoil spring at rest. */
const spring = () => ({ x: 0, v: 0 });

/** Semi-implicit Euler in small sub-steps, so a long frame cannot blow the spring up. */
function stepSpring(s, dt, { spring: k, damp } = C.recoil) {
  for (let left = Math.min(dt, SPRING_MAX); left > 0; left -= SPRING_STEP) {
    const h = Math.min(left, SPRING_STEP);
    s.v += (-k * s.x - damp * s.v) * h;
    s.x += s.v * h;
  }
}

/** Body and glow mesh of a model in one group. */
function assemble(model, mats, glowMat = mats.glow) {
  const group = new THREE.Group();
  group.add(new THREE.Mesh(model.body, mats.body));
  if (model.glow) group.add(new THREE.Mesh(model.glow, glowMat));
  return group;
}

/** A flash at a muzzle: fire(size, time) lights it, every time a little different; step(dt) puts it out again. */
function muzzleFlash(mat, at) {
  const sprite = new THREE.Sprite(mat);
  let left = 0;
  sprite.position.set(...at);
  sprite.visible = false;
  return {
    sprite,
    fire(size, time) {
      left = time;
      sprite.scale.setScalar(C.muzzle.size * size * lerp(...C.muzzle.vary, Math.random()));
    },
    step(dt) {
      left -= dt;
      sprite.visible = left > 0;
    },
  };
}

/** How far the arms are out of aim (0..1) and the barrels run back (0..1) at a share of the reload; 1: loaded. */
const lowering = (share, { down, up } = C.reload) => smoothstep(0, 1, Math.min(share / down, (1 - share) / up));
const runBack = (share, { open, home, run } = C.reload) => clamp(Math.min((share - open) / run, (home - share) / run), 0, 1);

function disposeModels(models) {
  for (const m of models) { m.body.dispose(); m.glow?.dispose(); }
}

/** Something every shot raises toward a cap and that dies down after: barrel spin, the heat in the vents. cfg: {perShot, decay, max}. */
function createBuildUp({ perShot, decay, max }) {
  let level = 0;
  return {
    fire() { level = Math.min(max, level + perShot); },
    step(dt) { return (level -= level * Math.min(1, decay * dt)); },
  };
}

/** Step generator: one of the main guns on both arms, hidden. */
function* buildGun(id, arms, mats, tess) {
  const cfg = C.guns[id], { glow: G, spin } = cfg, at = C.mech.barrelAt;
  const model = yield* buildMechGunModel(id, tess);
  const vents = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, fog: false, color: 0x000000 });
  const rest = new THREE.Color(G.color), hot = new THREE.Color(G.hot);
  const heat = createBuildUp(G), turning = spin && createBuildUp(spin);
  const muzzle = [at[0], at[1], at[2] - model.muzzle], flash = { ...cfg.flash, color: new THREE.Color(cfg.flash.color) };
  let angle = 0;
  const sides = arms.map((arm) => {
    const group = new THREE.Group(), barrels = assemble(model.barrels, mats, vents);
    group.position.fromArray(at);
    group.visible = false;
    group.add(assemble(model.sleeve, mats, vents), barrels);
    arm.add(group);
    return { group, barrels };
  });
  return {
    cfg, muzzle, flash,
    show(on) { for (const { group } of sides) group.visible = on; },
    fire() {
      heat.fire();
      turning?.fire();
    },
    /** kicks: how far each arm's spring is pushed back; share: of the reload that is done, 1: loaded. */
    sync(dt, kicks, share) {
      const glow = lerp(G.rest, 1, heat.step(dt)) * (G.charge ? share : 1), back = (cfg.back ?? 0) * runBack(share);
      vents.color.copy(rest).lerp(hot, glow * glow).multiplyScalar(glow * C.ventGain);
      if (turning) angle = (angle + turning.step(dt) * dt) % TAU;
      sides.forEach(({ barrels }, i) => {
        barrels.rotation.z = angle;
        barrels.position.z = Math.max(0, kicks[i].x) * cfg.slide + back;
      });
    },
    dispose() {
      disposeModels([model.sleeve, model.barrels]);
      vents.dispose();
    },
  };
}

/** Step generator: both arms with every main gun (one shown), the shoulder pauldrons and the rocket pod. */
function* buildCannons(mats, flashMat, tess) {
  const M = C.mech, sides = [1, -1];
  const models = yield* buildMechArmsModel(tess);
  const group = new THREE.Group();
  const arms = sides.map((s) => {
    const arm = assemble(models.arm, mats);
    arm.scale.set(s * M.scale, M.scale, M.scale);
    group.add(arm);
    return arm;
  });
  const guns = {};
  for (const id in WEAPONS) guns[id] = yield* buildGun(id, arms, mats, tess);
  const flashes = arms.map((arm) => {
    const flash = muzzleFlash(flashMat, M.barrelAt);
    arm.add(flash.sprite);
    return flash;
  });
  const shoulders = assemble(models.shoulders, mats);
  shoulders.position.set(0, M.shoulder[1], M.shoulder[2]);
  shoulders.scale.setScalar(M.scale);
  const pod = assemble(models.pod, mats);
  pod.position.fromArray(C.pod);
  pod.scale.setScalar(C.podScale);
  group.add(shoulders, pod);
  const kicks = arms.map(spring), podKick = spring();
  let gun = guns[FIRST_WEAPON];

  return {
    group,
    get flash() { return gun.flash; },
    /** Mounts what a world's mech has with it. */
    equip({ weapon }) {
      gun = guns[weapon.id];
      for (const id in guns) guns[id].show(guns[id] === gun);
      for (const { sprite } of flashes) sprite.position.set(gun.muzzle[0], gun.muzzle[1], gun.muzzle[2] - 1);
    },
    /** Fires the right (side 1) or left (-1) arm with a flash of its size × k, no larger than `most`; writes where its muzzle light goes into `at`. */
    fire(at, side, k, most) {
      const i = sides.indexOf(side), { flash, muzzle: [x, y, z] } = gun;
      kicks[i].v += gun.cfg.kick;
      flashes[i].fire(Math.min(most, flash.size * k), flash.time);
      gun.fire();
      at.set((M.arm[0] + x * M.scale) * side, M.arm[1] + y * M.scale, M.arm[2] + (z - C.muzzle.ahead) * M.scale);
    },
    /** The tip of the right (side 1) or left (-1) barrel in the world. */
    tip(side, out) {
      const arm = arms[sides.indexOf(side)];
      arm.updateWorldMatrix(true, false);
      return arm.localToWorld(out.fromArray(gun.muzzle));
    },
    launch() { podKick.v += 1; },
    /** share: of the reload that is done, 1: loaded. */
    sync(dt, share) {
      const R = C.reload, low = lowering(share);
      for (let i = 0; i < sides.length; i++) {
        const kick = kicks[i];
        stepSpring(kick, dt, gun.cfg);
        arms[i].position.set(M.arm[0] * sides[i], M.arm[1] - R.drop * low, M.arm[2] + kick.x * C.recoil.kick);
        arms[i].rotation.x = kick.x * C.recoil.pitch + R.pitch * low;
        arms[i].rotation.z = -sides[i] * R.roll * low;
        flashes[i].step(dt);
      }
      gun.sync(dt, kicks, share);
      stepSpring(podKick, dt);
      pod.position.z = C.pod[2] + podKick.x * C.rocketKick;
    },
    dispose() {
      disposeModels(Object.values(models));
      for (const id in guns) guns[id].dispose();
    },
  };
}

/** Step generator: the pilot's sidearm. */
function* buildSidearm(mats, flashMat, tess) {
  const P = C.pilot;
  const model = yield* buildPistolModel(tess);
  const group = assemble(model, mats);
  group.scale.setScalar(P.scale);
  const flash = muzzleFlash(flashMat, P.flash.at);
  group.add(flash.sprite);
  const kick = spring();
  return {
    group,
    flash: { time: C.muzzle.time, color: new THREE.Color(C.muzzle.color), light: 1 },
    /** Fires; writes where the muzzle light goes into `at`. */
    fire(at) {
      kick.v += 1;
      flash.fire(P.flash.scale, C.muzzle.time);
      const [x, y, z] = P.flash.light;
      at.set(P.gun[0] + x, P.gun[1] + y, P.gun[2] + z - C.muzzle.ahead * P.scale);
    },
    tip(side, out) {
      group.updateWorldMatrix(true, false);
      return group.localToWorld(out.fromArray(P.flash.at));
    },
    sync(dt) {
      stepSpring(kick, dt);
      group.position.set(P.gun[0], P.gun[1], P.gun[2] + kick.x * C.recoil.kick * P.scale);
      group.rotation.x = kick.x * C.recoil.pitch * P.kickPitch;
      flash.step(dt);
    },
    dispose() { disposeModels([model]); },
  };
}

/** Step generator: the hull. It follows the eye's position and heading but not its pitch, so looking down reveals it; in the opening drop it stays where it stands as the eye leans out (seat). */
function* buildHull(camera, mats, tess, seat) {
  const model = yield* buildMechHullModel(tess);
  const group = assemble(model, mats);
  group.rotation.order = 'YXZ';
  const eye = new THREE.Vector3(), dir = new THREE.Vector3();
  return {
    group,
    sync(visible, bob) {
      group.visible = visible;
      if (!visible) return;
      camera.getWorldPosition(eye);
      camera.getWorldDirection(dir);
      group.position.copy(seat.falling ? seat.eye : eye);
      group.position.y -= bob * C.hull.bob;
      group.rotation.set(0, Math.atan2(-dir.x, -dir.z), 0);
    },
    dispose() { disposeModels([model]); },
  };
}

/** Moves `root` with the view: lag behind camera turns, drift against sideways motion, bob with the walk cycle. */
function createSway(root) {
  let lastYaw = null, lag = 0, sway = 0, bob = 0;
  return {
    /** Returns the bob. */
    sync(p, cfg, yaw, dt) {
      const turn = lastYaw === null || dt <= 0 ? 0 : angleDiff(lastYaw, yaw) / dt;
      lastYaw = yaw;
      const vx = p.vx || 0, vy = p.vy || 0;
      const side = vx * -Math.sin(yaw) + vy * Math.cos(yaw);
      const ease = Math.min(1, dt * C.ease);
      lag += (clamp(turn * cfg.lagGain, -C.maxLag, C.maxLag) - lag) * ease;
      sway += (-side * cfg.swayGain - sway) * ease;
      const moving = p.air ? 0 : Math.min(1, Math.hypot(vx, vy) / C.bobSpeed);
      const phase = ((p.walk || 0) / cfg.bobStride) * TAU;
      bob += (Math.abs(Math.sin(phase)) * cfg.bobAmp * moving - bob) * ease;
      root.position.set(sway, -bob, 0);
      root.rotation.set(0, lag, Math.sin(phase) * C.bobRoll * moving);
      return bob;
    },
  };
}

/** Step generator: the whole view model, on the camera, with the light its muzzles throw. */
export function* buildViewModel(camera, scene, mats, tess, seat) {
  if (!camera.parent) scene.add(camera); // children of the camera only render when the camera is in the scene
  const root = new THREE.Group();
  camera.add(root);
  const flameTex = createFlameTexture();
  const flashMat = new THREE.SpriteMaterial({ map: flameTex, color: C.muzzle.color, blending: THREE.AdditiveBlending,
    depthWrite: false, toneMapped: false, fog: false });
  const cannons = yield* buildCannons(mats, flashMat, tess);
  const hull = yield* buildHull(camera, mats, tess, seat);
  scene.add(hull.group);
  const sidearm = yield* buildSidearm(mats, flashMat, tess), passenger = yield* buildPassenger(mats);
  const light = new THREE.PointLight(C.muzzle.color, 0, C.muzzle.lightDist, VISUALS.lights.decay);
  root.add(cannons.group, sidearm.group, passenger.group, light);
  const sway = createSway(root);
  const hot = new THREE.Color(C.muzzle.hot);
  let lightT = 0, level = 1, calm = false, overcharged = false, dressed = null, lowered = 0; // lowered 0..1: the arms still down after a drop

  return {
    /** apart: one looks from elsewhere, where the player is not. */
    sync(world, dt, viewState, apart = false) {
      if (world !== dressed) cannons.equip((dressed = world));
      const p = world.player;
      const mech = p.mode === 'mech', pilot = p.mode === 'pilot';
      cannons.group.visible = mech && !apart;
      sidearm.group.visible = pilot && !apart;
      const bob = sway.sync(p, pilot ? C.pilot : C.mech, viewState?.yaw ?? 0, dt);
      lowered = p.mode === 'dropping' ? 1 : lowered * Math.exp(-C.raise.rate * dt);
      root.position.y -= C.raise.drop * lowered;
      root.rotation.x -= C.raise.pitch * lowered;
      hull.sync(!apart && (mech || !!world.opening || (!!world.lift?.from && world.lift.mode === 'mech')), bob);
      overcharged = p.overcharge > 0;
      calm = !!viewState?.reduceShake;
      const { color, time } = (pilot ? sidearm : cannons).flash;
      light.color.copy(overcharged ? hot : color);
      flashMat.color.copy(light.color).multiplyScalar(C.muzzle.gain);
      cannons.sync(dt, mech && p.reload > 0 && world.status === 'running' ? 1 - p.reload / world.weapon.reload : 1);
      sidearm.sync(dt);
      passenger.sync(world, dt);
      lightT -= dt;
      light.intensity = lightT > 0 ? C.muzzle.light * level * (lightT / time) : 0;
    },
    /** Where the gun's barrel ends as drawn, in the world; side: 1 right, -1 left, 0 the sidearm's. */
    muzzleAt: (side, out) => (side ? cannons : sidearm).tip(side, out),
    handleEvent(ev) {
      if (ev.type === 'shot') {
        const gun = ev.mode === 'pilot' ? sidearm : cannons;
        gun.fire(light.position, ev.side, overcharged ? C.muzzle.hotSize : 1, calm ? 1 : Infinity);
        flashMat.rotation = Math.random() * TAU;
        level = lerp(...C.muzzle.vary, Math.random()) * (calm ? 1 : gun.flash.light);
        lightT = gun.flash.time;
      } else if (ev.type === 'rocketSalvo') {
        cannons.launch();
      }
    },
    dispose() {
      camera.remove(root);
      scene.remove(hull.group);
      for (const p of [cannons, hull, sidearm, passenger]) p.dispose();
      flashMat.dispose();
      flameTex.dispose();
    },
  };
}
