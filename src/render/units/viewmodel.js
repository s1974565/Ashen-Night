// First-person view model on the camera: the mech's arms with its main gun, shoulders, rocket pod and hull lip, and the pilot's sidearm.
// Every gun is built and warmed up; the one of the world's weapon shows.
import * as THREE from 'three';
import { FIRST_WEAPON, VISUALS, WEAPONS } from '../../config/index.js';
import { TAU, angleDiff, clamp, lerp } from '../../core/math.js';
import { buildCowlModel, buildMechArmsModel, buildMechGunModel, buildPistolModel, createFlameTexture } from '../models.js';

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
    /** kicks: how far each arm's spring is pushed back. */
    sync(dt, kicks) {
      const glow = lerp(G.rest, 1, heat.step(dt));
      vents.color.copy(rest).lerp(hot, glow * glow).multiplyScalar(glow * C.ventGain);
      if (turning) angle = (angle + turning.step(dt) * dt) % TAU;
      sides.forEach(({ barrels }, i) => {
        barrels.rotation.z = angle;
        barrels.position.z = Math.max(0, kicks[i].x) * cfg.slide;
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
    equip({ weapon, abilities }) {
      gun = guns[weapon.id];
      for (const id in guns) guns[id].show(guns[id] === gun);
      for (const { sprite } of flashes) sprite.position.set(gun.muzzle[0], gun.muzzle[1], gun.muzzle[2] - 1);
      pod.visible = abilities.has('rockets');
    },
    /** Fires the right (side 1) or left (-1) arm with a flash of its size × k; writes where its muzzle light goes into `at`. */
    fire(at, side, k) {
      const i = sides.indexOf(side), { flash, muzzle: [x, y, z] } = gun;
      kicks[i].v += gun.cfg.kick;
      flashes[i].fire(flash.size * k, flash.time);
      gun.fire();
      at.set((M.arm[0] + x * M.scale) * side, M.arm[1] + y * M.scale, M.arm[2] + (z - C.muzzle.ahead) * M.scale);
    },
    launch() { podKick.v += 1; },
    sync(dt) {
      for (let i = 0; i < sides.length; i++) {
        const kick = kicks[i];
        stepSpring(kick, dt, gun.cfg);
        arms[i].position.set(M.arm[0] * sides[i], M.arm[1], M.arm[2] + kick.x * C.recoil.kick);
        arms[i].rotation.x = kick.x * C.recoil.pitch;
        flashes[i].step(dt);
      }
      gun.sync(dt, kicks);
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
    flash: { time: C.muzzle.time, color: new THREE.Color(C.muzzle.color) },
    /** Fires; writes where the muzzle light goes into `at`. */
    fire(at) {
      kick.v += 1;
      flash.fire(P.flash.scale, C.muzzle.time);
      const [x, y, z] = P.flash.light;
      at.set(P.gun[0] + x, P.gun[1] + y, P.gun[2] + z - C.muzzle.ahead * P.scale);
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

/** Step generator: the hull lip. It follows the eye's position and heading but not its pitch, so looking down reveals the hull. */
function* buildCowl(camera, mats, tess) {
  const model = yield* buildCowlModel(tess);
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
      group.position.copy(eye);
      group.position.y -= bob * C.cowl.bob;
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
export function* buildViewModel(camera, scene, mats, tess) {
  if (!camera.parent) scene.add(camera); // children of the camera only render when the camera is in the scene
  const root = new THREE.Group();
  camera.add(root);
  const flameTex = createFlameTexture();
  const flashMat = new THREE.SpriteMaterial({ map: flameTex, color: C.muzzle.color, blending: THREE.AdditiveBlending,
    depthWrite: false, toneMapped: false, fog: false });
  const cannons = yield* buildCannons(mats, flashMat, tess);
  const cowl = yield* buildCowl(camera, mats, tess);
  scene.add(cowl.group);
  const sidearm = yield* buildSidearm(mats, flashMat, tess);
  const light = new THREE.PointLight(C.muzzle.color, 0, C.muzzle.lightDist, VISUALS.lights.decay);
  root.add(cannons.group, sidearm.group, light);
  const sway = createSway(root);
  const hot = new THREE.Color(C.muzzle.hot);
  let lightT = 0, level = 1, overcharged = false, dressed = null, lowered = 0; // lowered 0..1: the arms still down after a drop

  return {
    sync(world, dt, viewState) {
      if (world !== dressed) cannons.equip((dressed = world));
      const p = world.player;
      const mech = p.mode === 'mech', pilot = p.mode === 'pilot';
      cannons.group.visible = mech;
      sidearm.group.visible = pilot;
      const bob = sway.sync(p, pilot ? C.pilot : C.mech, viewState?.yaw ?? 0, dt);
      lowered = p.mode === 'dropping' ? 1 : lowered * Math.exp(-C.raise.rate * dt);
      root.position.y -= C.raise.drop * lowered;
      root.rotation.x -= C.raise.pitch * lowered;
      cowl.sync(mech || !!world.opening, bob);
      overcharged = p.overcharge > 0;
      const { color, time } = (pilot ? sidearm : cannons).flash;
      light.color.copy(overcharged ? hot : color);
      flashMat.color.copy(light.color).multiplyScalar(C.muzzle.gain);
      cannons.sync(dt);
      sidearm.sync(dt);
      lightT -= dt;
      light.intensity = lightT > 0 ? C.muzzle.light * level * (lightT / time) : 0;
    },
    handleEvent(ev) {
      if (ev.type === 'shot') {
        const gun = ev.mode === 'pilot' ? sidearm : cannons;
        gun.fire(light.position, ev.side, overcharged ? C.muzzle.hotSize : 1);
        flashMat.rotation = Math.random() * TAU;
        level = lerp(...C.muzzle.vary, Math.random());
        lightT = gun.flash.time;
      } else if (ev.type === 'rocketSalvo') {
        cannons.launch();
      }
    },
    dispose() {
      camera.remove(root);
      scene.remove(cowl.group);
      for (const p of [cannons, cowl, sidearm]) p.dispose();
      flashMat.dispose();
      flameTex.dispose();
    },
  };
}
