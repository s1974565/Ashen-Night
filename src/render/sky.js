// The sky, made once per renderer: a camera-following dome, stars and ridge rings, plus the ship 등대 over the battlefield and the
// distant settlement on the far terrain, which have their place in the world. buildLook re-tints all of it for a map and
// buildEnvironment bakes it into the image-based light. Every material lives as long as the sky, so maps link nothing new.
import { CAPITAL, RENDER, SHIP } from '../config/index.js';
import { throughAsh } from '../core/ashpall.js';
import { gapAt } from '../core/capital.js';
import { shipOver } from '../core/ship.js';
import { lerp, smoothstep } from '../core/math.js';
import { hash2 } from '../core/noise.js';
import { dial } from './dawn.js';
import { disposeTree } from './materials.js';
import { createAshPall } from './sky/ashpall.js';
import { createCapital } from './sky/capital.js';
import { skyDome } from './sky/dome.js';
import { environmentBaker } from './sky/environment.js';
import { HAZE, setHaze } from './sky/haze.js';
import { mountainRing } from './sky/mountains.js';
import { createShip } from './sky/ship.js';
import { buildSkyline, skylineMaterial } from './sky/skyline.js';
import { createVeil } from './sky/veil.js';
import { starField } from './sky/twinkle.js';
import { ridgesAt } from './terrain/downriver.js';

export { installAtmosphere } from './sky/haze.js';

const S = RENDER.sky;

/** The map's own random numbers for its sky. */
const seeded = (map) => (k) => hash2(map.seed ?? 1, k, 77);

/** Run buildLook(look, map, horizon) per map, then buildEnvironment; update(camera, time, fog, flash, blackout) per frame. */
export function createSky(ctx) {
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
  const rings = S.mountains.map((ring, i) => {
    const m = mountainRing(THREE, ring, fogColor);
    m.mesh.renderOrder = -8 - i * 0.1; // far rings first so near ridges cover them (no depth write)
    ridge.add(m.mesh);
    return m;
  });
  const capital = createCapital(ctx, fogColor), pall = createAshPall(ctx), veil = createVeil(ctx);
  const world = new THREE.Group(); // world-fixed: the distant settlement
  world.name = 'skyline';
  root.renderOrder = ridge.renderOrder = -10;
  const townMat = skylineMaterial(THREE);
  const [share, from, to, reach] = RENDER.fog.aloft;
  let quality = null, baker = null, townAz = null, density = RENDER.fog.density, thicker = null;
  const keyDir = new THREE.Vector3(...RENDER.light.moon.dir).normalize();

  /** Haze, dome and stars in the colours of a look. */
  function tint(look, map) {
    keyDir.set(...look.key.dir);
    setHaze(THREE, look, townAz, map.capital ? CAPITAL.glow : look.B.city, !!map.capital);
    dome.setLook(look, seeded(map));
    stars.material.uniforms.gain.value = look.stars;
    capital.tint(look);
    pall.tint(look);
  }

  function clearTown() {
    for (const o of [...world.children]) { world.remove(o); o.geometry.dispose(); }
  }

  return {
    groups: [root, ridge, capital.group, world, ship.group, pall.group, veil.mesh],
    /** Direction toward the key light (sun or moon) for god rays. */
    keyDir,
    /** What a look sets here besides shapes, and retint(look, map), which sets it (render/dawn.js). */
    dials: [dial(keyDir, 'x y z', 'swap'), dial(HAZE.hzGlow.value, 'x y z'), dial(HAZE.hzGlowDir.value, 'x y z w'), dial(HAZE.hzSun.value, 'x y z w', 'swap'),
      dial(HAZE.hzSunCol.value, 'x y z', 'dip'), dial(HAZE.hzP.value, 'w'), dial(stars.material.uniforms.gain, 'value'),
      ...dome.dials, ...rings.flatMap((ring) => ring.dials), ...capital.dials],
    retint(look, map) {
      tint(look, map);
      for (const ring of rings) ring.tint(look);
    },
    /** Cloud octaves follow the quality preset. */
    setQuality(Q) {
      quality = Q;
      dome.mesh.material.defines.OCT = Q.clouds;
      dome.mesh.material.needsUpdate = true;
    },
    /**
     * Step generator: re-tint everything for a map: haze, dome colours, stars, aurora, clouds, ridge shapes and the distant
     * settlement (the slow part: every building stands on the far terrain).
     * horizon = { centre [x, y], radius (map half diagonal), heightAt(x, y) of the far terrain } (from buildTerrain).
     */
    * buildLook(look, map, horizon) {
      ({ fogDensity: density, thicker } = look);
      pall.arm(map, density);
      dome.veil(pall.lid);
      HAZE.hzCity.value.w = pall.far;
      clearTown();
      const rnd = seeded(map);
      yield* capital.build(map, quality?.skyline ?? 1);
      townAz = map.capital?.az ?? null;
      if (!map.capital && look.B.skyline && horizon && (quality?.skyline ?? 1) > 0) {
        const town = yield* buildSkyline(THREE, townMat, look, rnd, quality?.skyline ?? 1, horizon);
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
     * target (the caller disposes it). fog: the scene fog (haze colour). gpu: render/gpu.js, for the wait on fresh programs.
     */
    * buildEnvironment(gpu, fog, groundHex, groundGain) {
      baker ||= environmentBaker(THREE, ctx.renderer);
      const bake = (link) => {
        const saved = [root, ridge].map((g) => [g, g.parent, g.position.clone(), g.scale.clone()]);
        fogColor.value.copy(fog.color);
        root.remove(stars); // sub-pixel points only alias in a cube face
        for (const g of [root, ridge]) { g.position.set(0, 0, 0); g.scale.setScalar(1); }
        const target = baker.bake([root, ridge], groundHex, groundGain, link);
        root.add(stars);
        for (const [g, parent, pos, scale] of saved) { parent?.add(g); g.position.copy(pos); g.scale.copy(scale); }
        return target;
      };
      bake(true).dispose();
      yield gpu.fence();
      return bake(false);
    },
    /** Keep the sky centred on the camera and scaled inside the far plane; haze follows the scene fog colour. */
    update(camera, time, fog, flash, blackout) {
      root.position.copy(camera.position);
      ridge.position.set(camera.position.x, 0, camera.position.z);
      const k = (camera.far * 0.9) / S.radius;
      root.scale.setScalar(k);
      ridge.scale.setScalar(Math.min(1, k));
      ridge.scale.y *= lerp(1, 0.04, smoothstep(...S.ridge.sink, camera.position.y)); // from high above they would be walls
      const { y, z } = camera.position, thin = density * (thicker ? lerp(1, thicker.by, smoothstep(thicker.from, thicker.to, z)) : 1) * (pall.on ? 1 : lerp(1, share, smoothstep(from, to, y))); // from high up the land shows farther out, and from very high all the way down to it, but never through closed ash
      fog.density = pall.update(camera, time, (y > to && !pall.on ? Math.min(thin, reach / y) : thin) * (1 + flash.dust * RENDER.weather.stir.by));
      veil.update(camera, time, fog, pall.on);
      fogColor.value.copy(fog.color);
      dome.update(time, flash);
      dome.veil(pall.lid);
      HAZE.hzCity.value.w = pall.far;
      stars.material.uniforms.color.value.set(S.stars.color).multiplyScalar(throughAsh(pall.lid, 2)); // half up the sky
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
