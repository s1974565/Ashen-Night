// The shared effect toolkit: builds every pooled system once per world and hands it to the effect modules together with
// the helpers they compose (emitters.js, transients.js, flame fields, ground lookups).
import * as THREE from 'three';
import { VISUALS, FX } from '../../config/index.js';
import { TAU } from '../../core/math.js';
import { stillness } from '../../sim/enemies.js';
import { surfaceAt, waterAt } from '../../sim/terrain.js';
import { qualityOf } from '../units.js';
import { rgb, rand, pick, memo, surfaceName, emits } from './util.js';
import { buildNoiseTexture } from './noise.js';
import { createFire, createRipples, createSmoke, createSparks } from './particles.js';
import { createSmokeLight } from './smokelight.js';
import { createStir } from './stir.js';
import { createStreaks } from './streaks.js';
import { createMarks, MARK } from './marks.js';
import { createDecals } from './decals.js';
import { createOutline } from './outline.js';
import { createDomes } from './domes.js';
import { createDebris } from './debris.js';
import { createLights } from './lightpool.js';
import { createAsh } from './ash.js';
import { createEmitters } from './emitters.js';
import { createTrails } from './trails.js';
import { createTransients } from './transients.js';

const X = FX.explosion;
const SP = FX.sprite;
const NO_WIND = Object.freeze([0, 0]);
const ONE_PX = new THREE.Vector2(1, 1);

/** Effect budgets for the context's quality (pool sizes from FX, shadows from the unit renderer's quality). */
function fxQuality(ctx) {
  const q = ctx.quality;
  const name = typeof q === 'string' ? q : q?.name;
  return { name, ...(FX.quality[name] || FX.quality.medium), shadows: qualityOf(ctx).shadows };
}

/** Uniform objects shared by reference, so one update per frame reaches every material. */
const createUniforms = (noise, env) => ({
  uTime: { value: 0 }, uNoise: { value: noise }, uRes: { value: new THREE.Vector2(1, 1) }, uFocal: { value: 500 },
  uNear: { value: 2 }, uMinPx: { value: SP.minPx }, uNearFade: { value: new THREE.Vector2(...SP.nearFade) }, uSoft: { value: SP.groundSoft }, uShip: env.ship.drawn,
});

const createPalette = () => ({
  danger: rgb(VISUALS.team.danger), friendly: rgb(VISUALS.team.friendly), flash: rgb(X.flashColor), white: [1, 1, 1],
  ring: rgb(X.ringColor), smoke: rgb(X.smoke.color), column: rgb(X.smokeColumn.color), dust: rgb(FX.dust.color),
  xdust: rgb(X.dust.color), rock: rgb(FX.debris.rock), trailSmoke: rgb(FX.debris.trailSmoke), rocket: rgb(FX.tracer.rocketColor),
  ember: rgb(X.emberColor, X.ember.gain),
});

/** Step generator: the pools and helpers for one world. ctx = {scene, camera, renderer, heightAt(x, y), quality}. */
export function* buildToolkit(ctx) {
  const { scene, camera, heightAt } = ctx;
  const Q = fxQuality(ctx);
  const noise = yield* buildNoiseTexture();
  yield 0.4;
  // transparent meshes of one renderOrder are sorted by the order they are added in
  const U = createUniforms(noise, ctx.env);
  const lights = createLights(scene, Q.lights, camera.position);
  const smokeLight = createSmokeLight(ctx);
  const detail = Q.detail ? { DETAIL: '' } : {};
  const fire = createFire(scene, Q.fire, U, detail);
  yield;
  const [smoke, splash] = [Q.smoke, Q.splash].map((size) => createSmoke(scene, size, { ...U, ...smokeLight.uniforms, ...lights.uniforms },
    lights.size ? { ...detail, FX_LIGHTS: lights.size } : detail));
  const trails = createTrails(scene, FX.trail.max, { ...U, ...smokeLight.uniforms });
  yield;
  const sparks = createSparks(scene, Q.sparks, U);
  yield 0.7;
  const ripples = createRipples(scene, Q.ripples, U);
  const streaks = createStreaks(scene, FX.strike.streakMax, U);
  const tracers = createStreaks(scene, FX.strike.fromShip.max, U, true);
  const marks = createMarks(scene, FX.strike.markMax, U);
  const decals = createDecals(scene, FX.decal.max, U, heightAt), splats = createDecals(scene, FX.decal.splats, U, heightAt); // stains of the swarm apart from blasts
  yield;
  const domes = createDomes(scene, FX.strike.domeMax, U);
  const debris = createDebris(scene, Q.debris, Q.shadows);
  yield;
  const ash = createAsh(scene, Q.ash, U);

  const C = createPalette();
  const DUST = { base: { ...FX.dust, c: C.dust }, blast: { ...X.dust, c: C.xdust } };
  const emitters = createEmitters({ fire, smoke, splash, sparks, ripples });
  const { fireball, smokePuff, spark } = emitters;
  const transients = createTransients({ streaks, tracers, marks, domes });

  const { look: LOOK, cliff: CLIFF } = FX.telegraph;
  /** Highest ground on the way from (x, z), `far` along (ux, uz), up to the first cliff or wall that rises there; Infinity if one does and `all` of the way is asked for. */
  function highest(x, z, ux, uz, far, all = false) {
    const n = Math.ceil(far / LOOK), step = far / n;
    let h = heightAt(x, z);
    for (let i = 1, last = h; i <= n; i++) {
      const g = heightAt(x + ux * step * i, z + uz * step * i);
      if (g - last > step * CLIFF) return all ? Infinity : h;
      h = Math.max(h, last = g);
    }
    return h;
  }

  /** Highest ground under a disc, so that large flat marks never sink into the terrain; one at the foot of a wall lies there and not up on it. */
  function discGround(x, y, r) {
    let h = heightAt(x, y);
    if (r > 40) for (const [ux, uz] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) h = Math.max(h, highest(x, y, ux, uz, r));
    return h;
  }

  /** Does a cliff or a wall rise between (x0, z0) and (x, z)? */
  function isWalled(x0, z0, x, z) {
    const far = Math.hypot(x - x0, z - z0);
    return far > 0 && highest(x0, z0, (x - x0) / far, (z - z0) / far, far, true) === Infinity;
  }

  const dustRing = (x, z, y, r, n, style = DUST.base) => emitters.dustRing(x, z, y, r, n, style);

  /**
   * A field of flames over a disc of radius r at sim (x, z): billowing flames, sparks, heat glow on the ground, rising
   * smoke and a flickering light. F holds the look (FX.strike.fire for napalm, FX.burn for lingering fires).
   */
  function flameField(x, z, g, r, fade, dt, F, c, glow, key, area = 1, lit = true) {
    const E = FX.emit.flame, J = E.jitter, SK = E.spark, SM = E.smoke;
    marks.add(MARK.GLOW, x, g + FX.telegraph.lift, z, 0, r * E.glow, r * E.glow, 0, glow, F.glowAlpha * fade, 0, E.glowPulse);
    for (let i = 0, m = emits(F.flamesPerSec * area * Q.emitScale * dt * fade); i < m; i++) {
      const a = Math.random() * TAU, d = Math.sqrt(Math.random()) * r;
      const px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d, gy = heightAt(px, pz);
      const s = pick(F.size) * (1.1 - 0.4 * (d / r)) * (0.6 + 0.4 * fade); // lower toward the rim and as the field dies
      fireball(px, gy + s * 0.3, pz, rand(-J, J), pick(F.rise) * 0.3, rand(-J, J), c, pick(E.gain), s * 0.7, s,
        pick(F.life), pick(F.rise), E.drag, 0, gy, F.stretch);
      if (Math.random() < F.sparkShare) {
        spark(px, gy + s, pz, rand(-SK.side, SK.side), pick(SK.up), rand(-SK.side, SK.side), c, SK.gain, pick(SK.life),
          SK.width[0], SK.width[1], SK.gravity, 1, SK.trail, gy);
      }
    }
    if (Math.random() < F.smokePerSec * dt * fade) {
      const a = Math.random() * TAU, d = Math.sqrt(Math.random()) * r * SM.scatter;
      const px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d, sz = pick(F.smokeSize);
      smokePuff(px, g + sz * 0.5, pz, rand(-SM.jitter, SM.jitter), F.smokeRise, rand(-SM.jitter, SM.jitter), C.column, sz * SM.from,
        sz, pick(F.smokeLife), F.smokeRise, 1, 0, g, 1);
    }
    if (lit) lights.pulse(x, g + E.lightHeight, z, F.glowColor, F.light * fade * pick(E.flicker), r * F.lightReach, E.lightLife, key);
  }

  const tint = [0, 0, 0];
  /** Colour c × k in a scratch array (pools copy colours on emit, so it is reused at once). */
  const varied = (c, k) => { tint[0] = c[0] * k; tint[1] = c[1] * k; tint[2] = c[2] * k; return tint; };
  /** Wind [x, z] (units/s) of the current map's weather. */
  const wind = () => fx.map?.weather?.wind || NO_WIND;
  /** Surface name under sim (x, z) on the current map. */
  const surface = (x, z) => (fx.map ? surfaceName(surfaceAt(fx.map, x, z)) : 'ash');
  /** Height of water (or the ground where none) at sim (x, z): ripples and splashes sit on it. */
  const waterY = (x, z) => Math.max(heightAt(x, z), (fx.map && waterAt(fx.map, x, z)) ?? -Infinity);
  /** Dust colour of a surface (FX.surfaces). */
  const surfaceDust = memo((name) => rgb(FX.surfaces[name]?.dust || X.dust.color));
  /** Blast dust tinted by the surface under it. */
  const blastDust = memo((name) => ({ ...X.dust, c: surfaceDust(name) }));

  const camPos = new THREE.Vector3();
  /**
   * How much brighter a big far light has to be drawn at three (x, y, z) so that the fog takes no more than all but `floor` of it: what
   * marks a place from afar shines through the haze like the lamps and eyes of the units do.
   */
  function through(x, y, z, floor) {
    const d = Math.hypot(x - camPos.x, y - camPos.y, z - camPos.z) * (scene.fog?.density ?? 0), left = Math.exp(-d * d);
    return left > 1e-4 ? Math.max(1, floor / left) : 0;
  }
  let now = 0, dtLast = 1 / 60;
  const fx = {
    scene, camera, muzzleAt: ctx.muzzleAt, env: ctx.env, Q, em: Q.emitScale, U, C, DUST, ground: heightAt, discGround, isWalled,
    fire, smoke, sparks, ripples, streaks, tracers, trails, marks, decals, splats, domes, debris, lights, ash,
    ...emitters, outline: createOutline(streaks, heightAt), dustRing, transient: transients.start, flameField, surface,
    waterY, surfaceDust, blastDust, varied, wind,
    camPos, through, world: null, map: null,
    get now() { return now; },
    get dt() { return dtLast; },
    /** Per-frame uniforms and clocks (call first in sync). */
    begin(w, dt, time) {
      fx.world = w;
      fx.map = w.map || null;
      now = time;
      dtLast = Math.max(1e-4, dt);
      ctx.renderer.getDrawingBufferSize(U.uRes.value).max(ONE_PX); // a zero-sized canvas must never divide by zero in the capsule shader
      U.uFocal.value = U.uRes.value.y / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
      U.uNear.value = camera.near * 1.02;
      U.uTime.value = time;
      camera.updateMatrixWorld();
      camera.getWorldPosition(camPos);
      smokeLight.update(camera);
      streaks.begin(); tracers.begin(); trails.begin(time); marks.begin(); domes.begin();
    },
    /** Closes the per-frame batches and advances the pools (call last in sync). */
    end(dt, time, onTrail, onLand) {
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
      for (const s of [fire, smoke, splash, sparks, ripples, streaks, tracers, trails, marks, decals, splats, domes, debris, lights, ash]) s.dispose();
      noise.dispose();
    },
  };
  fx.stir = createStir(fx);
  return fx;
}
