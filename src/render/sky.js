// The sky, made once per renderer: a camera-following dome, stars and ridge rings, plus the ship 등대 over the battlefield and the
// distant settlement on the far terrain, which have their place in the world. buildLook re-tints all of it for a map and
// buildEnvironment bakes it into the image-based light. Every material lives as long as the sky, so maps link nothing new.
import { RENDER } from '../config/index.js';
import { hash2 } from '../core/noise.js';
import { dial } from './dawn.js';
import { disposeTree } from './materials.js';
import { skyDome } from './sky/dome.js';
import { environmentBaker } from './sky/environment.js';
import { HAZE, setHaze } from './sky/haze.js';
import { mountainRing } from './sky/mountains.js';
import { createShip } from './sky/ship.js';
import { buildSkyline, skylineMaterial } from './sky/skyline.js';
import { starField } from './sky/twinkle.js';

export { installAtmosphere } from './sky/haze.js';

const S = RENDER.sky;

/** The map's own random numbers for its sky. */
const seeded = (map) => (k) => hash2(map.seed ?? 1, k, 77);

/** Run buildLook(look, map, horizon) per map, then buildEnvironment; update(camera, time, fog, flash) per frame. */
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
  const ship = createShip(ctx);
  const rings = S.mountains.map((ring, i) => {
    const m = mountainRing(THREE, ring, fogColor);
    m.mesh.renderOrder = -8 - i * 0.1; // far rings first so near ridges cover them (no depth write)
    ridge.add(m.mesh);
    return m;
  });
  const world = new THREE.Group(); // world-fixed: the distant settlement
  world.name = 'skyline';
  root.renderOrder = ridge.renderOrder = -10;
  const townMat = skylineMaterial(THREE);
  let quality = null, baker = null, townAz = null;
  const keyDir = new THREE.Vector3(...RENDER.light.moon.dir).normalize();

  /** Haze, dome and stars in the colours of a look. */
  function tint(look, rnd) {
    keyDir.set(...look.key.dir);
    setHaze(THREE, look, townAz);
    dome.setLook(look, rnd);
    stars.material.uniforms.gain.value = look.stars;
  }

  function clearTown() {
    for (const o of [...world.children]) { world.remove(o); o.geometry.dispose(); }
  }

  return {
    groups: [root, ridge, world, ship.group],
    /** Direction toward the key light (sun or moon) for god rays. */
    keyDir,
    /** What a look sets here besides shapes, and retint(look, map), which sets it (render/dawn.js). */
    dials: [dial(keyDir, 'x y z', 'swap'), dial(HAZE.hzGlow.value, 'x y z'), dial(HAZE.hzGlowDir.value, 'x y z w'), dial(HAZE.hzSun.value, 'x y z w', 'swap'),
      dial(HAZE.hzSunCol.value, 'x y z', 'dip'), dial(HAZE.hzP.value, 'w'), dial(stars.material.uniforms.gain, 'value'),
      ...dome.dials, ...rings.flatMap((ring) => ring.dials)],
    retint(look, map) {
      tint(look, seeded(map));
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
      clearTown();
      const rnd = seeded(map);
      townAz = null;
      if (look.B.skyline && horizon && (quality?.skyline ?? 1) > 0) {
        const town = yield* buildSkyline(THREE, townMat, look, rnd, quality?.skyline ?? 1, horizon);
        townAz = town.az;
        world.add(town.mesh);
      }
      tint(look, rnd);
      yield;
      for (const ring of rings) ring.setLook(look, (map.seed ?? 1) % 97);
      yield* ship.build();
      ship.setLook(look, map.arena);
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
    update(camera, time, fog, flash) {
      root.position.copy(camera.position);
      ridge.position.set(camera.position.x, 0, camera.position.z);
      const k = (camera.far * 0.9) / S.radius;
      root.scale.setScalar(k);
      ridge.scale.setScalar(Math.min(1, k));
      fogColor.value.copy(fog.color);
      dome.update(time, flash);
      stars.material.uniforms.time.value = time;
      stars.material.uniforms.pixelRatio.value = ctx.renderer.getPixelRatio();
      ship.update(camera, time, flash);
      townMat.uniforms.time.value = time;
    },
    dispose() {
      clearTown();
      townMat.dispose();
      disposeTree(root);
      disposeTree(ridge);
      disposeTree(ship.group);
      baker?.dispose();
    },
  };
}
