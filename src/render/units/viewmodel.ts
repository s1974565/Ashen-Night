// First-person view model on the camera: the mech's arms with its main gun, shoulders, rocket pod and the hull under the cockpit, and the pilot's sidearm.
// Every gun is built and warmed up; the one of the world's weapon shows.
import * as swatch from '../../theme/materials.ts';
import type { World, Player, GameEvent } from '../../sim/types.ts';
import type { Model } from '../../models/kit.ts';
import type { RenderEnv, RenderView } from '../types.ts';
import type { ViewMaterials } from './materials.ts';
import type { Variant } from '../../config/records.ts';
import type * as Three from 'three';
import * as THREE from 'three';
import { FIRST_WEAPON, VISUALS, WEAPONS } from '../../config/index.ts';
import { TAU, angleDiff, clamp, lerp, smoothstep } from '../../core/math.ts';
import { buildMechArmsModel, buildMechGunModel, buildMechHullModel, buildPistolModel, createFlameTexture } from '../models.ts';
import { buildPassenger } from './passenger.ts';

type Spring = ReturnType<typeof spring>;
type Arms = THREE.Group[];
type Sway = typeof viewModelLook.mech | typeof viewModelLook.pilot;
type Gun = ReturnType<typeof buildGun> extends Generator<unknown, infer Result> ? Result : never;

const viewModelLook = VISUALS.viewModel;
const SPRING_STEP = 1 / 120, SPRING_MAX = 0.25; // seconds per sub-step, and at most per frame

/** Damped recoil spring at rest. */
const spring = () => ({ x: 0, v: 0 });

/** Semi-implicit Euler in small sub-steps, so a long frame cannot blow the spring up. */
function stepSpring(state: Spring, dt: number, { spring: stiffness, damp }: { spring: number; damp: number } = viewModelLook.recoil) {
  for (let left = Math.min(dt, SPRING_MAX); left > 0; left -= SPRING_STEP) {
    const step = Math.min(left, SPRING_STEP);
    state.v += (-stiffness * state.x - damp * state.v) * step;
    state.x += state.v * step;
  }
}

/** Body and glow mesh of a model in one group. */
function assemble(model: Model, mats: ViewMaterials, glowMat: Three.Material = mats.glow) {
  const group = new THREE.Group();
  group.add(new THREE.Mesh(model.body, mats.body));
  if (model.glow) group.add(new THREE.Mesh(model.glow, glowMat));
  return group;
}

/** A flash at a muzzle: fire(size, time) lights it, every time a little different; step(dt) puts it out again. */
function muzzleFlash(mat: Three.SpriteMaterial, at: readonly number[]) {
  const sprite = new THREE.Sprite(mat);
  let left = 0;
  sprite.position.fromArray(at);
  sprite.visible = false;
  return {
    sprite,
    fire(size: number, time: number) {
      left = time;
      sprite.scale.setScalar(viewModelLook.muzzle.size * size * lerp(viewModelLook.muzzle.vary[0], viewModelLook.muzzle.vary[1], Math.random()));
    },
    step(dt: number) {
      left -= dt;
      sprite.visible = left > 0;
    },
  };
}

/** How far the arms are out of aim (0..1) and the barrels run back (0..1) at a share of the reload; 1: loaded. */
const lowering = (share: number, { down, up }: { down: number; up: number } = viewModelLook.reload) => smoothstep(0, 1, Math.min(share / down, (1 - share) / up));
const runBack = (share: number, { open, home, run }: { open: number; home: number; run: number } = viewModelLook.reload) => clamp(Math.min((share - open) / run, (home - share) / run), 0, 1);

function disposeModels(models: Model[]) {
  for (const model of models) { model.body.dispose(); model.glow?.dispose(); }
}

/** Something every shot raises toward a cap and that dies down after: barrel spin, the heat in the vents. cfg: {perShot, decay, max}. */
function createBuildUp({ perShot, decay, max }: { perShot: number; decay: number; max: number }) {
  let level = 0;
  return {
    fire() { level = Math.min(max, level + perShot); },
    step(dt: number) { return (level -= level * Math.min(1, decay * dt)); },
  };
}

/** Step generator: one of the main guns on both arms, hidden. */
function* buildGun(id: string, arms: Arms, mats: ViewMaterials, tess: number) {
  const cfg: Variant<typeof viewModelLook.guns[keyof typeof viewModelLook.guns]> = viewModelLook.guns[id as keyof typeof viewModelLook.guns], { glow: brightness, spin } = cfg, at = viewModelLook.mech.barrelAt;
  const model = yield* buildMechGunModel(id, tess);
  const vents = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, fog: false, color: swatch.black });
  const rest = new THREE.Color(brightness.color), hot = new THREE.Color(brightness.hot);
  const heat = createBuildUp(brightness), turning = spin && createBuildUp(spin);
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
    show(on: boolean) { for (const { group } of sides) group.visible = on; },
    fire() {
      heat.fire();
      turning?.fire();
    },
    /** kicks: how far each arm's spring is pushed back; share: of the reload that is done, 1: loaded. */
    sync(dt: number, kicks: Spring[], share: number) {
      const glow = lerp(brightness.rest, 1, heat.step(dt)) * (('charge' in brightness && brightness.charge) ? share : 1), back = (cfg.back ?? 0) * runBack(share);
      vents.color.copy(rest).lerp(hot, glow * glow).multiplyScalar(glow * viewModelLook.ventGain);
      if (turning) angle = (angle + turning.step(dt) * dt) % TAU;
      sides.forEach(({ barrels }, index) => {
        barrels.rotation.z = angle;
        barrels.position.z = Math.max(0, kicks[index].x) * cfg.slide + back;
      });
    },
    dispose() {
      disposeModels([model.sleeve, model.barrels]);
      vents.dispose();
    },
  };
}

/** Step generator: both arms with every main gun (one shown), the shoulder pauldrons and the rocket pod. */
function* buildCannons(mats: ViewMaterials, flashMat: Three.SpriteMaterial, tess: number) {
  const mechLook = viewModelLook.mech, sides = [1, -1];
  const models = yield* buildMechArmsModel(tess);
  const group = new THREE.Group();
  const arms = sides.map((side) => {
    const arm = assemble(models.arm, mats);
    arm.scale.set(side * mechLook.scale, mechLook.scale, mechLook.scale);
    group.add(arm);
    return arm;
  });
  const guns: Record<string, Gun> = {};
  for (const id in WEAPONS) guns[id] = yield* buildGun(id, arms, mats, tess);
  const flashes = arms.map((arm) => {
    const flash = muzzleFlash(flashMat, mechLook.barrelAt);
    arm.add(flash.sprite);
    return flash;
  });
  const shoulders = assemble(models.shoulders, mats);
  shoulders.position.set(0, mechLook.shoulder[1], mechLook.shoulder[2]);
  shoulders.scale.setScalar(mechLook.scale);
  const pod = assemble(models.pod, mats);
  pod.position.fromArray(viewModelLook.pod);
  pod.scale.setScalar(viewModelLook.podScale);
  group.add(shoulders, pod);
  const kicks = arms.map(spring), podKick = spring();
  let gun = guns[FIRST_WEAPON];

  return {
    group,
    get flash() { return gun.flash; },
    /** Mounts what a world's mech has with it. */
    equip({ weapon }: World) {
      gun = guns[weapon.id];
      for (const id in guns) guns[id].show(guns[id] === gun);
      for (const { sprite } of flashes) sprite.position.set(gun.muzzle[0], gun.muzzle[1], gun.muzzle[2] - 1);
    },
    /** Fires the right (side 1) or left (-1) arm with a flash of its size × k, no larger than `most`; writes where its muzzle light goes into `at`. */
    fire(at: Three.Vector3, side: number, gain: number, most: number) {
      const index = sides.indexOf(side), { flash, muzzle: [posX, posY, posZ] } = gun;
      kicks[index].v += gun.cfg.kick;
      flashes[index].fire(Math.min(most, flash.size * gain), flash.time);
      gun.fire();
      at.set((mechLook.arm[0] + posX * mechLook.scale) * side, mechLook.arm[1] + posY * mechLook.scale, mechLook.arm[2] + (posZ - viewModelLook.muzzle.ahead) * mechLook.scale);
    },
    /** The tip of the right (side 1) or left (-1) barrel in the world. */
    tip(side: number, out: Three.Vector3) {
      const arm = arms[sides.indexOf(side)];
      arm.updateWorldMatrix(true, false);
      return arm.localToWorld(out.fromArray(gun.muzzle));
    },
    launch() { podKick.v += 1; },
    /** share: of the reload that is done, 1: loaded. */
    sync(dt: number, share: number) {
      const reloadLook = viewModelLook.reload, low = lowering(share);
      for (let index = 0; index < sides.length; index++) {
        const kick = kicks[index];
        stepSpring(kick, dt, gun.cfg);
        arms[index].position.set(mechLook.arm[0] * sides[index], mechLook.arm[1] - reloadLook.drop * low, mechLook.arm[2] + kick.x * viewModelLook.recoil.kick);
        arms[index].rotation.x = kick.x * viewModelLook.recoil.pitch + reloadLook.pitch * low;
        arms[index].rotation.z = -sides[index] * reloadLook.roll * low;
        flashes[index].step(dt);
      }
      gun.sync(dt, kicks, share);
      stepSpring(podKick, dt);
      pod.position.z = viewModelLook.pod[2] + podKick.x * viewModelLook.rocketKick;
    },
    dispose() {
      disposeModels(Object.values(models));
      for (const id in guns) guns[id].dispose();
    },
  };
}

/** Step generator: the pilot's sidearm. */
function* buildSidearm(mats: ViewMaterials, flashMat: Three.SpriteMaterial, tess: number) {
  const pilotLook = viewModelLook.pilot;
  const model = yield* buildPistolModel(tess);
  const group = assemble(model, mats);
  group.scale.setScalar(pilotLook.scale);
  const flash = muzzleFlash(flashMat, pilotLook.flash.at);
  group.add(flash.sprite);
  const kick = spring();
  return {
    group,
    flash: { time: viewModelLook.muzzle.time, color: new THREE.Color(viewModelLook.muzzle.color), light: 1 },
    /** Fires; writes where the muzzle light goes into `at`. */
    fire(at: Three.Vector3) {
      kick.v += 1;
      flash.fire(pilotLook.flash.scale, viewModelLook.muzzle.time);
      const [posX, posY, posZ] = pilotLook.flash.light;
      at.set(pilotLook.gun[0] + posX, pilotLook.gun[1] + posY, pilotLook.gun[2] + posZ - viewModelLook.muzzle.ahead * pilotLook.scale);
    },
    tip(side: number, out: Three.Vector3) {
      group.updateWorldMatrix(true, false);
      return group.localToWorld(out.fromArray(pilotLook.flash.at));
    },
    sync(dt: number) {
      stepSpring(kick, dt);
      group.position.set(pilotLook.gun[0], pilotLook.gun[1], pilotLook.gun[2] + kick.x * viewModelLook.recoil.kick * pilotLook.scale);
      group.rotation.x = kick.x * viewModelLook.recoil.pitch * pilotLook.kickPitch;
      flash.step(dt);
    },
    dispose() { disposeModels([model]); },
  };
}

/** Step generator: the hull. It follows the eye's position and heading but not its pitch, so looking down reveals it; in the opening drop it stays where it stands as the eye leans out (seat). */
function* buildHull(camera: Three.PerspectiveCamera, mats: ViewMaterials, tess: number, seat: RenderEnv['seat']) {
  const model = yield* buildMechHullModel(tess);
  const group = assemble(model, mats);
  group.rotation.order = 'YXZ';
  const eye = new THREE.Vector3(), dir = new THREE.Vector3();
  return {
    group,
    sync(visible: boolean, bob: number) {
      group.visible = visible;
      if (!visible) return;
      camera.getWorldPosition(eye);
      camera.getWorldDirection(dir);
      group.position.copy(seat.falling ? seat.eye : eye);
      group.position.y -= bob * viewModelLook.hull.bob;
      group.rotation.set(0, Math.atan2(-dir.x, -dir.z), 0);
    },
    dispose() { disposeModels([model]); },
  };
}

/** Moves `root` with the view: lag behind camera turns, drift against sideways motion, bob with the walk cycle. */
function createSway(root: Three.Group) {
  let lastYaw: number | null = null, lag = 0, sway = 0, bob = 0;
  return {
    /** Returns the bob. */
    sync(player: Player, cfg: Sway, yaw: number, dt: number) {
      const turn = lastYaw === null || dt <= 0 ? 0 : angleDiff(lastYaw, yaw) / dt;
      lastYaw = yaw;
      const vx = player.vx || 0, vy = player.vy || 0;
      const side = vx * -Math.sin(yaw) + vy * Math.cos(yaw);
      const ease = Math.min(1, dt * viewModelLook.ease);
      lag += (clamp(turn * cfg.lagGain, -viewModelLook.maxLag, viewModelLook.maxLag) - lag) * ease;
      sway += (-side * cfg.swayGain - sway) * ease;
      const moving = player.air ? 0 : Math.min(1, Math.hypot(vx, vy) / viewModelLook.bobSpeed);
      const phase = ((player.walk || 0) / cfg.bobStride) * TAU;
      bob += (Math.abs(Math.sin(phase)) * cfg.bobAmp * moving - bob) * ease;
      root.position.set(sway, -bob, 0);
      root.rotation.set(0, lag, Math.sin(phase) * viewModelLook.bobRoll * moving);
      return bob;
    },
  };
}

/** Step generator: the whole view model, on the camera, with the light its muzzles throw. */
export function* buildViewModel(camera: Three.PerspectiveCamera, scene: Three.Scene, mats: ViewMaterials, tess: number, seat: RenderEnv['seat']) {
  if (!camera.parent) scene.add(camera); // children of the camera only render when the camera is in the scene
  const root = new THREE.Group();
  camera.add(root);
  const flameTex = createFlameTexture();
  const flashMat = new THREE.SpriteMaterial({ map: flameTex, color: viewModelLook.muzzle.color, blending: THREE.AdditiveBlending,
    depthWrite: false, toneMapped: false, fog: false });
  const cannons = yield* buildCannons(mats, flashMat, tess);
  const hull = yield* buildHull(camera, mats, tess, seat);
  scene.add(hull.group);
  const sidearm = yield* buildSidearm(mats, flashMat, tess), passenger = yield* buildPassenger(mats);
  const light = new THREE.PointLight(viewModelLook.muzzle.color, 0, viewModelLook.muzzle.lightDist, VISUALS.lights.decay);
  root.add(cannons.group, sidearm.group, passenger.group, light);
  const sway = createSway(root);
  const hot = new THREE.Color(viewModelLook.muzzle.hot);
  let lightT = 0, level = 1, calm = false, overcharged = false, dressed: World | null = null, lowered = 0; // lowered 0..1: the arms still down after a drop

  return {
    /** apart: one looks from elsewhere, where the player is not. */
    sync(world: World, dt: number, viewState: RenderView, apart: boolean = false) {
      if (world !== dressed) cannons.equip((dressed = world));
      const player = world.player;
      const mech = player.mode === 'mech', pilot = player.mode === 'pilot';
      cannons.group.visible = mech && !apart;
      sidearm.group.visible = pilot && !apart;
      const bob = sway.sync(player, pilot ? viewModelLook.pilot : viewModelLook.mech, viewState?.yaw ?? 0, dt);
      lowered = player.mode === 'dropping' ? 1 : lowered * Math.exp(-viewModelLook.raise.rate * dt);
      root.position.y -= viewModelLook.raise.drop * lowered;
      root.rotation.x -= viewModelLook.raise.pitch * lowered;
      hull.sync(!apart && (mech || !!world.opening || (!!world.lift?.from && world.lift.mode === 'mech')), bob);
      overcharged = player.overcharge > 0;
      calm = !!viewState?.reduceShake;
      const { color, time } = (pilot ? sidearm : cannons).flash;
      light.color.copy(overcharged ? hot : color);
      flashMat.color.copy(light.color).multiplyScalar(viewModelLook.muzzle.gain);
      cannons.sync(dt, mech && player.reload > 0 && world.status === 'running' ? 1 - player.reload / world.weapon.reload! : 1);
      sidearm.sync(dt);
      passenger.sync(world, dt);
      lightT -= dt;
      light.intensity = lightT > 0 ? viewModelLook.muzzle.light * level * (lightT / time) : 0;
    },
    /** Where the gun's barrel ends as drawn, in the world; side: 1 right, -1 left, 0 the sidearm's. */
    muzzleAt: (side: number, out: Three.Vector3) => (side ? cannons : sidearm).tip(side, out),
    handleEvent(ev: GameEvent) {
      if (ev.type === 'shot') {
        const gun = ev.mode === 'pilot' ? sidearm : cannons;
        gun.fire(light.position, ev.side, overcharged ? viewModelLook.muzzle.hotSize : 1, calm ? 1 : Infinity);
        flashMat.rotation = Math.random() * TAU;
        level = lerp(viewModelLook.muzzle.vary[0], viewModelLook.muzzle.vary[1], Math.random()) * (calm ? 1 : gun.flash.light);
        lightT = gun.flash.time;
      } else if (ev.type === 'rocketSalvo') {
        cannons.launch();
      }
    },
    dispose() {
      camera.remove(root);
      scene.remove(hull.group);
      for (const part of [cannons, hull, sidearm, passenger]) part.dispose();
      flashMat.dispose();
      flameTex.dispose();
    },
  };
}
