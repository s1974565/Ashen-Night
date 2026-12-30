// The sky, made once per renderer: a camera-following dome, stars and ridge rings, plus the ship 등대 over the battlefield and the
// distant settlement on the far terrain, which have their place in the world. buildLook re-tints all of it for a map and
// buildEnvironment bakes it into the image-based light. Every material lives as long as the sky, so maps link nothing new.
import type { GameMap } from '../sim/terrain.ts';
import type { RenderContext, RenderQuality, ResolvedLook, Gpu, WeatherFlash } from './types.ts';
import type * as Three from 'three';
import { CAPITAL, RENDER, SHIP } from '../config/index.ts';
import { throughAsh } from '../core/world/ashpall.ts';
import { gapAt } from '../core/world/capital.ts';
import { shipOver } from '../core/flight/ship.ts';
import { lerp, smoothstep } from '../core/math.ts';
import { hash2 } from '../core/noise.ts';
import { dial } from './dawn.ts';
import { disposeTree } from './materials.ts';
import { createAshPall } from './sky/ashpall.ts';
import { createCapital } from './sky/capital.ts';
import { skyDome } from './sky/dome.ts';
import { environmentBaker } from './sky/environment.ts';
import { HAZE, setHaze } from './sky/haze.ts';
import { mountainRing } from './sky/mountains.ts';
import { createShip } from './sky/ship.ts';
import { buildSkyline, skylineMaterial } from './sky/skyline.ts';
import { createVeil } from './sky/veil.ts';
import { starField } from './sky/twinkle.ts';
import { ridgesAt } from './terrain/downriver.ts';

type Horizon = ReturnType<typeof import('./terrain3d.ts').buildTerrain> extends Generator<unknown, infer Terrain> ? Terrain extends { horizon: infer Shape } ? Shape : never : never;

export { installAtmosphere } from './sky/haze.ts';

const skyLook = RENDER.sky;

/** The map's own random numbers for its sky. */
const seeded = (map: GameMap) => (gain: number) => hash2(map.seed ?? 1, gain, 77);

/** Run buildLook(look, map, horizon) per map, then buildEnvironment; update(camera, time, fog, flash, blackout) per frame. */
export function createSky(ctx: RenderContext) {
  const { THREE, materials } = ctx;
  const root = new THREE.Group(); // follows the camera fully
  const ridge = new THREE.Group(); // follows the camera on X/Z only
  root.name = 'sky';
  ridge.name = 'horizon';
  const fogColor = { value: new THREE.Color(RENDER.fog.color) };
  const dome = skyDome(THREE, fogColor);
  root.add(dome.mesh);
  const stars = starField(THREE, materials);
  root.add(stars);
  const ship = createShip(ctx, SHIP, ctx.env.ship);
  const rings = skyLook.mountains.map((ring, index) => {
    const mountains = mountainRing(THREE, ring, fogColor);
    mountains.mesh.renderOrder = -8 - index * 0.1; // far rings first so near ridges cover them (no depth write)
    ridge.add(mountains.mesh);
    return mountains;
  });
  const capital = createCapital(ctx, fogColor), pall = createAshPall(ctx), veil = createVeil(ctx);
  const world = new THREE.Group(); // world-fixed: the distant settlement
  world.name = 'skyline';
  root.renderOrder = ridge.renderOrder = -10;
  const townMat = skylineMaterial(THREE);
  const [share, from, to, reach] = RENDER.fog.aloft;
  let quality: RenderQuality | null = null;
  let baker: ReturnType<typeof environmentBaker> | null = null;
  let townAz: number | null = null;
  let density = RENDER.fog.density;
  let thicker: ResolvedLook['thicker'] = null;
  const keyDir = new THREE.Vector3(...RENDER.light.moon.dir).normalize();

  /** Haze, dome and stars in the colours of a look. */
  function tint(look: ResolvedLook, map: GameMap) {
    keyDir.set(...look.key.dir);
    setHaze(THREE, look, townAz, map.capital ? CAPITAL.glow : look.B.city, !!map.capital);
    dome.setLook(look, seeded(map));
    stars.material.uniforms.gain.value = look.stars;
    capital.tint(look);
    pall.tint(look);
  }

  function clearTown() {
    for (const object of world.children) {
      if (object instanceof THREE.Mesh) object.geometry.dispose();
    }
    world.clear();
  }

  return {
    groups: [root, ridge, capital.group, world, ship.group, pall.group, veil.mesh],
    /** Direction toward the key light (sun or moon) for god rays. */
    keyDir,
    /** What a look sets here besides shapes, and retint(look, map), which sets it (render/dawn.ts). */
    dials: [dial(keyDir, 'x y z', 'swap'), dial(HAZE.hzGlow.value, 'x y z'), dial(HAZE.hzGlowDir.value, 'x y z w'), dial(HAZE.hzSun.value, 'x y z w', 'swap'),
      dial(HAZE.hzSunCol.value, 'x y z', 'dip'), dial(HAZE.hzP.value, 'w'), dial(stars.material.uniforms.gain, 'value'),
      ...dome.dials, ...rings.flatMap((ring) => ring.dials), ...capital.dials],
    retint(look: ResolvedLook, map: GameMap) {
      tint(look, map);
      for (const ring of rings) ring.tint(look);
    },
    /** Cloud octaves follow the quality preset. */
    setQuality(detail: RenderQuality) {
      quality = detail;
      dome.mesh.material.defines.OCT = detail.clouds;
      dome.mesh.material.needsUpdate = true;
    },
    /**
     * Step generator: re-tint everything for a map: haze, dome colours, stars, aurora, clouds, ridge shapes and the distant
     * settlement (the slow part: every building stands on the far terrain).
     * horizon = { centre [x, y], radius (map half diagonal), heightAt(x, y) of the far terrain } (from buildTerrain).
     */
    * buildLook(look: ResolvedLook, map: GameMap, horizon: Horizon) {
      ({ fogDensity: density, thicker } = look);
      pall.arm(map, density);
      dome.veil(pall.lid);
      HAZE.hzCity.value.w = pall.far;
      clearTown();
      const rnd = seeded(map);
      const skylineDensity = quality?.skyline ?? 1;
      yield* capital.build(map, skylineDensity);
      townAz = map.capital?.az ?? null;
      if (!map.capital && look.B.skyline && horizon && skylineDensity > 0) {
        const town = yield* buildSkyline(THREE, townMat, look.B.skyline, rnd, skylineDensity, horizon);
        townAz = town.az;
        world.add(town.mesh);
      }
      tint(look, map);
      yield;
      for (const ring of rings) ring.setLook(look, (map.seed ?? 1) % 97, (az) => Math.min(gapAt(map.capital, az, CAPITAL.gap.ridge), ridgesAt(map, az)));
      yield* ship.build();
      ctx.env.ship.now = shipOver(map.arena); // until a battle has its own there
      ship.setLook(look);
    },
    /**
     * Step generator: image-based lighting from this sky: the dome (clouds, moon, horizon glow, aurora), the ridge rings and a
     * ground disc (groundHex, linear gain groundGain) rendered into a prefiltered PMREM environment, returned as its render
     * target (the caller disposes it). fog: the scene fog (haze colour). gpu: render/gpu.ts, for the wait on fresh programs.
     */
    * buildEnvironment(gpu: Gpu, fog: Three.FogExp2, groundHex: number, groundGain: number) {
      const environment = baker ??= environmentBaker(THREE, ctx.renderer);
      const bake = (link: boolean) => {
        const saved = [root, ridge].map((group) => [group, group.parent, group.position.clone(), group.scale.clone()] as const);
        fogColor.value.copy(fog.color);
        root.remove(stars); // sub-pixel points only alias in a cube face
        for (const group of [root, ridge]) { group.position.set(0, 0, 0); group.scale.setScalar(1); }
        try {
          return environment.bake([root, ridge], groundHex, groundGain, link);
        } finally {
          root.add(stars);
          for (const [group, parent, position, scale] of saved) {
            parent?.add(group);
            group.position.copy(position);
            group.scale.copy(scale);
          }
        }
      };
      bake(true).dispose();
      yield gpu.fence();
      return bake(false);
    },
    /** Keep the sky centred on the camera and scaled inside the far plane; haze follows the scene fog colour. */
    update(camera: Three.PerspectiveCamera, time: number, fog: Three.FogExp2, flash: WeatherFlash, blackout: boolean) {
      root.position.copy(camera.position);
      ridge.position.set(camera.position.x, 0, camera.position.z);
      const gain = (camera.far * 0.9) / skyLook.radius;
      root.scale.setScalar(gain);
      ridge.scale.setScalar(Math.min(1, gain));
      ridge.scale.y *= lerp(1, 0.04, smoothstep(skyLook.ridge.sink[0], skyLook.ridge.sink[1], camera.position.y)); // from high above they would be walls
      const { y: posY, z: posZ } = camera.position, thin = density * (thicker ? lerp(1, thicker.by, smoothstep(thicker.from, thicker.to, posZ)) : 1) * (pall.on ? 1 : lerp(1, share, smoothstep(from, to, posY))); // from high up the land shows farther out, and from very high all the way down to it, but never through closed ash
      fog.density = pall.update(camera, time, (posY > to && !pall.on ? Math.min(thin, reach / posY) : thin) * (1 + flash.dust * RENDER.weather.stir.by));
      veil.update(camera, time, fog, pall.on);
      fogColor.value.copy(fog.color);
      dome.update(time, flash);
      dome.veil(pall.lid);
      HAZE.hzCity.value.w = pall.far;
      stars.material.uniforms.color.value.set(skyLook.stars.color).multiplyScalar(throughAsh(pall.lid, 2)); // half up the sky
      stars.material.uniforms.time.value = time;
      stars.material.uniforms.pixelRatio.value = ctx.renderer.getPixelRatio();
      capital.update(camera, time, blackout, pall.far);
      ship.update(camera, time, flash, pall);
      townMat.uniforms.time.value = time;
    },
    dispose() {
      clearTown();
      capital.dispose();
      pall.dispose();
      veil.dispose();
      townMat.dispose();
      disposeTree(root);
      disposeTree(ridge);
      disposeTree(ship.group);
      baker?.dispose();
    },
  };
}
