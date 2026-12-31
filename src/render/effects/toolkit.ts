// The shared effect toolkit: builds every pooled system once per world and hands it to the effect modules together with
// the helpers they compose (emitters.ts, transients.ts, flame fields, ground lookups).
import type { World } from '../../sim/types.ts';
import type { RenderContext, RenderEnv } from '../types.ts';
import type * as Three from 'three';
import * as THREE from 'three';
import { VISUALS, FX } from '../../config/index.ts';
import { TAU } from '../../core/math.ts';
import { stillness } from '../../sim/enemies.ts';
import { surfaceAt, waterAt } from '../../sim/terrain.ts';
import { rgb, rand, pick, memo, surfaceName, emits } from './util.ts';
import { buildNoiseTexture } from './noise.ts';
import { createFire, createRipples, createSmoke, createSparks } from './particles.ts';
import { createStir } from './stir.ts';
import { createStreaks } from './streaks.ts';
import { createMarks, MARK } from './marks.ts';
import { createDecals } from './decals.ts';
import { createOutline } from './outline.ts';
import { createDomes } from './domes.ts';
import { createDebris } from './debris.ts';
import { createLights, createSmokeLight } from './lightpool.ts';
import { createAsh } from './ash.ts';
import { createEmitters } from './emitters.ts';
import { createTrails } from './trails.ts';
import { createTransients } from './transients.ts';

export type Color = readonly number[];
export type Uniforms = Record<string, THREE.IUniform<unknown>>;
export type EffectContext = RenderContext & { fleet: boolean; muzzleAt: (side: number, out: THREE.Vector3) => void };
export type OnTrail = (posX: number, posY: number, posZ: number, mode: number) => void;
export type OnLand = (posX: number, posY: number, posZ: number, size: number, mode: number) => void;
export interface Dust { speed: number; size: readonly number[]; life: readonly number[]; drag: number; c: Color }
type Flame = typeof FX.strike.fire | typeof FX.burn;
export type Toolkit = ReturnType<typeof buildToolkit> extends Generator<unknown, infer Result> ? Result : never;

const explosionLook = FX.explosion;
const SP = FX.sprite;
const NO_WIND = Object.freeze([0, 0]);
const ONE_PX = new THREE.Vector2(1, 1);

/** Uniform objects shared by reference, so one update per frame reaches every material. */
const createUniforms = (noise: Three.Texture, env: RenderEnv) => ({
  uTime: { value: 0 }, uNoise: { value: noise }, uRes: { value: new THREE.Vector2(1, 1) }, uFocal: { value: 500 },
  uNear: { value: 2 }, uMinPx: { value: SP.minPx }, uNearFade: { value: new THREE.Vector2(...SP.nearFade) }, uSoft: { value: SP.groundSoft }, uShip: env.ship.drawn,
});

const createPalette = () => ({
  danger: rgb(VISUALS.team.danger), friendly: rgb(VISUALS.team.friendly), flash: rgb(explosionLook.flashColor), white: [1, 1, 1],
  ring: rgb(explosionLook.ringColor), smoke: rgb(explosionLook.smoke.color), column: rgb(explosionLook.smokeColumn.color), dust: rgb(FX.dust.color),
  xdust: rgb(explosionLook.dust.color), rock: rgb(FX.debris.rock), trailSmoke: rgb(FX.debris.trailSmoke), rocket: rgb(FX.tracer.rocketColor),
  ember: rgb(explosionLook.emberColor, explosionLook.ember.gain),
});

/** Step generator: the pools and helpers for one world. ctx = {scene, camera, renderer, heightAt(x, y), quality}. */
export function* buildToolkit(ctx: EffectContext, battle: World) {
  const { scene, camera, heightAt } = ctx;
  const { name, shadows } = ctx.quality;
  const quality = { name, ...FX.quality[name], shadows };
  const noise = yield* buildNoiseTexture();
  yield 0.4;
  // transparent meshes of one renderOrder are sorted by the order they are added in
  const uniforms = createUniforms(noise, ctx.env);
  const lights = createLights(scene, quality.lights, camera.position);
  const smokeLight = createSmokeLight(ctx);
  const detail = quality.detail ? { DETAIL: '' } : {};
  const fire = createFire(scene, quality.fire, uniforms, detail);
  yield;
  const [smoke, splash] = [quality.smoke, quality.splash].map((size) => createSmoke(scene, size, { ...uniforms, ...smokeLight.uniforms, ...lights.uniforms },
    lights.size ? { ...detail, FX_LIGHTS: lights.size } : detail));
  const trails = createTrails(scene, FX.trail.max, { ...uniforms, ...smokeLight.uniforms });
  yield;
  const sparks = createSparks(scene, quality.sparks, uniforms);
  yield 0.7;
  const ripples = createRipples(scene, quality.ripples, uniforms);
  const streaks = createStreaks(scene, FX.strike.streakMax, uniforms);
  const tracers = createStreaks(scene, FX.strike.fromShip.max, uniforms, true);
  const marks = createMarks(scene, FX.strike.markMax, uniforms);
  const decals = createDecals(scene, FX.decal.max, uniforms, heightAt), splats = createDecals(scene, FX.decal.splats, uniforms, heightAt); // stains of the swarm apart from blasts
  yield;
  const domes = createDomes(scene, FX.strike.domeMax, uniforms);
  const debris = createDebris(scene, quality.debris, quality.shadows);
  yield;
  const ash = createAsh(scene, quality.ash, uniforms);

  const colors = createPalette();
  const DUST = { base: { ...FX.dust, c: colors.dust }, blast: { ...explosionLook.dust, c: colors.xdust } };
  const emitters = createEmitters({ fire, smoke, splash, sparks, ripples });
  const { fireball, smokePuff, spark } = emitters;
  const transients = createTransients({ streaks, tracers, marks, domes });

  const { look: LOOK, cliff: CLIFF } = FX.telegraph;
  /** Highest ground on the way from (x, z), `far` along (ux, uz), up to the first cliff or wall that rises there; Infinity if one does and `all` of the way is asked for. */
  function highest(posX: number, posZ: number, ux: number, uz: number, far: number, all = false) {
    const count = Math.ceil(far / LOOK), step = far / count;
    let groundY = heightAt(posX, posZ);
    for (let index = 1, last = groundY; index <= count; index++) {
      const floorY = heightAt(posX + ux * step * index, posZ + uz * step * index);
      if (floorY - last > step * CLIFF) return all ? Infinity : groundY;
      groundY = Math.max(groundY, last = floorY);
    }
    return groundY;
  }

  /** Highest ground under a disc, so that large flat marks never sink into the terrain; one at the foot of a wall lies there and not up on it. */
  function discGround(posX: number, posY: number, radius: number) {
    let groundY = heightAt(posX, posY);
    if (radius > 40) for (const [ux, uz] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) groundY = Math.max(groundY, highest(posX, posY, ux, uz, radius));
    return groundY;
  }

  /** Does a cliff or a wall rise between (x0, z0) and (x, z)? */
  function isWalled(x0: number, z0: number, posX: number, posZ: number) {
    const far = Math.hypot(posX - x0, posZ - z0);
    return far > 0 && highest(x0, z0, (posX - x0) / far, (posZ - z0) / far, far, true) === Infinity;
  }

  const dustRing = (posX: number, posZ: number, posY: number, radius: number, count: number, style: Dust = DUST.base) => emitters.dustRing(posX, posZ, posY, radius, count, style);

  /**
   * A field of flames over a disc of radius r at sim (x, z): billowing flames, sparks, heat glow on the ground, rising
   * smoke and a flickering light. F holds the look (FX.strike.fire for napalm, FX.burn for lingering fires).
   */
  function flameField(posX: number, posZ: number, floor: number, radius: number, fade: number, dt: number, flame: Flame, color: Color, glow: Color, key: unknown, area = 1, lit = true) {
    const flameLook = FX.emit.flame, jitterLook = flameLook.jitter, SK = flameLook.spark, SM = flameLook.smoke;
    marks.add(MARK.GLOW, posX, floor + FX.telegraph.lift, posZ, 0, radius * flameLook.glow, radius * flameLook.glow, 0, glow, flame.glowAlpha * fade, 0, flameLook.glowPulse);
    for (let index = 0, particles = emits(flame.flamesPerSec * area * quality.emitScale * dt * fade); index < particles; index++) {
      const angle = Math.random() * TAU, distance = Math.sqrt(Math.random()) * radius;
      const px = posX + Math.cos(angle) * distance, pz = posZ + Math.sin(angle) * distance, gy = heightAt(px, pz);
      const scale = pick(flame.size) * (1.1 - 0.4 * (distance / radius)) * (0.6 + 0.4 * fade); // lower toward the rim and as the field dies
      fireball(px, gy + scale * 0.3, pz, rand(-jitterLook, jitterLook), pick(flame.rise) * 0.3, rand(-jitterLook, jitterLook), color, pick(flameLook.gain), scale * 0.7, scale,
        pick(flame.life), pick(flame.rise), flameLook.drag, 0, gy, flame.stretch);
      if (Math.random() < flame.sparkShare) {
        spark(px, gy + scale, pz, rand(-SK.side, SK.side), pick(SK.up), rand(-SK.side, SK.side), color, SK.gain, pick(SK.life),
          SK.width[0], SK.width[1], SK.gravity, 1, SK.trail, gy);
      }
    }
    if (Math.random() < flame.smokePerSec * dt * fade) {
      const angle = Math.random() * TAU, distance = Math.sqrt(Math.random()) * radius * SM.scatter;
      const px = posX + Math.cos(angle) * distance, pz = posZ + Math.sin(angle) * distance, sz = pick(flame.smokeSize);
      smokePuff(px, floor + sz * 0.5, pz, rand(-SM.jitter, SM.jitter), flame.smokeRise, rand(-SM.jitter, SM.jitter), colors.column, sz * SM.from,
        sz, pick(flame.smokeLife), flame.smokeRise, 1, 0, floor, 1);
    }
    if (lit) lights.pulse(posX, floor + flameLook.lightHeight, posZ, flame.glowColor, flame.light * fade * pick(flameLook.flicker), radius * flame.lightReach, flameLook.lightLife, key);
  }

  const tint = [0, 0, 0];
  /** Colour c × k in a scratch array (pools copy colours on emit, so it is reused at once). */
  const varied = (color: Color, gain: number) => { tint[0] = color[0] * gain; tint[1] = color[1] * gain; tint[2] = color[2] * gain; return tint; };
  /** Wind [x, z] (units/s) of the current map's weather. */
  const wind = (): readonly number[] => fx.map?.weather?.wind || NO_WIND;
  /** Surface name under sim (x, z) on the current map. */
  const surface = (posX: number, posZ: number): string => (fx.map ? surfaceName(surfaceAt(fx.map, posX, posZ)) : 'ash');
  /** Height of water (or the ground where none) at sim (x, z): ripples and splashes sit on it. */
  const waterY = (posX: number, posZ: number): number => Math.max(heightAt(posX, posZ), (fx.map && waterAt(fx.map, posX, posZ)) ?? -Infinity);
  /** Dust colour of a surface (FX.surfaces). */
  const surfaceDust = memo((name: string) => rgb(FX.surfaces[name]?.dust || explosionLook.dust.color));
  /** Blast dust tinted by the surface under it. */
  const blastDust = memo((name: string) => ({ ...explosionLook.dust, c: surfaceDust(name) }));

  const camPos = new THREE.Vector3();
  function fogTransmission(posX: number, posY: number, posZ: number) {
    const depth = Math.hypot(posX - camPos.x, posY - camPos.y, posZ - camPos.z) * (scene.fog?.density ?? 0);
    return Math.exp(-depth * depth);
  }
  /**
   * How much brighter a big far light has to be drawn at three (x, y, z) so that the fog takes no more than all but `floor` of it: what
   * marks a place from afar shines through the haze like the lamps and eyes of the units do.
   */
  function through(posX: number, posY: number, posZ: number, floor: number) {
    const left = fogTransmission(posX, posY, posZ);
    return left > 1e-4 ? Math.max(1, floor / left) : 0;
  }
  let now = 0, dtLast = 1 / 60;
  const fx = {
    scene, camera, muzzleAt: ctx.muzzleAt, env: ctx.env, Q: quality, em: quality.emitScale, U: uniforms, C: colors, DUST, ground: heightAt, discGround, isWalled,
    fire, smoke, sparks, ripples, streaks, tracers, trails, marks, decals, splats, domes, debris, lights, ash,
    ...emitters, outline: createOutline(streaks, heightAt), dustRing, transient: transients.start, flameField, surface,
    waterY, surfaceDust, blastDust, varied, wind,
    camPos, fogTransmission, through, world: battle, calm: false,
    get map(): World['map'] { return this.world.map; },
    stir: createStir({ env: ctx.env, camPos, surface, blastDust }),
    get now() { return now; },
    get dt() { return dtLast; },
    /** Per-frame uniforms and clocks (call first in sync). */
    begin(world: World, dt: number, time: number) {
      fx.world = world;
      now = time;
      dtLast = Math.max(1e-4, dt);
      ctx.renderer.getDrawingBufferSize(uniforms.uRes.value).max(ONE_PX); // a zero-sized canvas must never divide by zero in the capsule shader
      uniforms.uFocal.value = uniforms.uRes.value.y / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
      uniforms.uNear.value = camera.near * 1.02;
      uniforms.uTime.value = time;
      camera.updateMatrixWorld();
      camera.getWorldPosition(camPos);
      smokeLight.update(camera);
      streaks.begin(); tracers.begin(); trails.begin(time); marks.begin(); domes.begin();
    },
    /** Closes the per-frame batches and advances the pools (call last in sync). */
    end(dt: number, time: number, onTrail: OnTrail, onLand: OnLand) {
      transients.draw(dt);
      streaks.end(); tracers.end(); trails.end(); marks.end(); domes.end();
      fire.update(time);
      smoke.update(time);
      splash.update(time);
      sparks.update(time);
      ripples.update(time);
      decals.update();
      splats.update();
      debris.update(dt, camPos, onTrail, onLand);
      lights.update(dt);
      ash.update(camPos, dt, stillness(fx.world, camPos.x, camPos.z));
      fx.stir.update(dt);
    },
    dispose() {
      for (const system of [fire, smoke, splash, sparks, ripples, streaks, tracers, trails, marks, decals, splats, domes, debris, lights, ash]) system.dispose();
      noise.dispose();
    },
  };
  return fx;
}
