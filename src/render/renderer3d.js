// First-person three.js renderer: owns the WebGL renderer, camera, sky, weather and per-map world content; props, units and
// effects are built here and synced every frame. Lights, camera rig, post-processing and dynamic resolution have their own files.
// Nothing here blocks the page: a scene is built by the step generators of buildScene, which the app runs behind its loading screen.
//
// ctx (passed to every content module): { THREE, scene, camera, renderer, materials, textures, heightAt(x, y), quality, env } where
//   textures  procedural PBR texture library (render/textures.js): textures.get(name) -> {map, normalMap, roughnessMap, aoMap, size}
// env describes the current map's look and is live every frame: see scenelook.js.
import * as THREE from 'three';
import { RENDER, LOADING } from '../config/index.js';
import { blackout } from '../core/capital.js';
import { fleetComes } from '../core/fleet.js';
import { heightAt } from '../sim/terrain.js';
import { part } from '../core/tasks.js';
import { createGpu, createGpuTimer, gpuName } from './gpu.js';
import { createMaterials, disposeTree } from './materials.js';
import { createTextureLibrary } from './textures.js';
import { buildTerrain } from './terrain3d.js';
import { createHush } from './sky/hush.js';
import { createSky, installAtmosphere } from './sky.js';
import { createCloudDeck } from './sky/clouddeck.js';
import { createArk } from './sky/ark.js';
import { createFleetShips } from './sky/fleet.js';
import { createWeather } from './weather.js';
import { resolveLook } from './look.js';
import { createEnv, createSceneLook } from './scenelook.js';
import { createLights } from './lights.js';
import { createCameraRig } from './camera.js';
import { buildTide } from './tide.js';
import { createPost } from './post.js';
import { createProjection } from './projection.js';
import { createDynamicResolution } from './resolution.js';
import { buildProps } from './props/index.js';
import { buildRoof } from './roof.js';
import { buildUnits } from './units.js';
import { buildEffects } from './effects/index.js';
import { warmUp, holdMaterials } from './warmup.js';

const { progress } = LOADING;

/** three.js on the canvas; throws an Error without WebGL2. */
function createWebGL(canvas, checkShaders) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
  } catch (err) {
    throw new Error(`WebGL2 is not available: ${err?.message || err}`);
  }
  if (!renderer.capabilities.isWebGL2) throw new Error('WebGL2 is not available');
  renderer.debug.checkShaderErrors = checkShaders;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.info.autoReset = false; // stats() reports the whole frame, not just the last pass
  return renderer;
}

/** Frees the geometries and materials of an object and all in it. */
function freeStray(object) {
  object.traverse((o) => {
    o.geometry?.dispose();
    for (const m of [o.material ?? []].flat()) m.dispose();
  });
}

/**
 * Create the 3D renderer on a canvas. Throws an Error if WebGL2 is unavailable.
 * opts = { quality, checkShaders (report shader errors; makes every program wait for the driver, so only for development) }.
 * view = { yaw, pitch (radians, > 0 looks up), reduceShake, fov (vertical degrees, default RENDER.camera.fov) }.
 */
export function createRenderer(canvas, opts = {}) {
  const renderer = createWebGL(canvas, !!opts.checkShaders);
  installAtmosphere(THREE);
  const gl = renderer.getContext(), gpu = createGpu(renderer), timer = createGpuTimer(gl), device = gpuName(gl);
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(RENDER.fog.color, RENDER.fog.density);
  scene.background = new THREE.Color(RENDER.fog.color);
  const camera = new THREE.PerspectiveCamera(RENDER.camera.fov, 1, RENDER.camera.near, RENDER.quality.medium.far);
  scene.add(camera);
  const materials = createMaterials(THREE);
  let envMap = null; // PMREM render target baked from the sky per map look

  let world = null, map = null;
  const env = createEnv();
  const ctx = { THREE, scene, camera, renderer, materials, textures: null, heightAt: (x, y) => (content?.terrain ? content.terrain.heightAt(x, y) : map ? heightAt(map, x, y) : 0), quality: null, env };
  const lights = (env.lights = createLights(scene, camera));
  const sky = createSky(ctx);
  for (const g of sky.groups) scene.add(g);
  const deck = createCloudDeck(ctx);
  scene.add(deck.group);
  const fleet = createFleetShips(ctx);
  scene.add(fleet.group);
  let heldArk = null;
  const ark = createArk(ctx);
  scene.add(ark.group);
  const hush = createHush(ctx);
  const weather = createWeather(ctx);
  scene.add(weather.group);
  env.flash = weather.flash;
  const rig = createCameraRig(camera, ctx);
  env.aimPoint = () => rig.aimPoint();
  const sceneLook = createSceneLook(ctx, { lights, sky, weather });
  let post = null, postLinked = false, content = null, time = 0;
  const fixtures = new Set(scene.children); // what stays from one battle to the next
  let freeOld = () => {};
  const dyn = createDynamicResolution(() => resize());
  let screenRatio = 0;
  let whole = true; // false from a lost context (driver reset) on: what lived only on the GPU is gone until setQuality()
  canvas.addEventListener('webglcontextlost', () => { whole = false; });

  /**
   * Apply a quality preset ('low' | 'medium' | 'high'); ctx.quality becomes { name, ...RENDER.quality[name] }. Textures, passes and
   * content all follow the preset, so the scene is gone afterwards: run prepare() and buildScene() again. Not while either runs.
   */
  function setQuality(q = ctx.quality.name) {
    const name = RENDER.quality[q] ? q : RENDER.defaultQuality;
    const Q = (ctx.quality = { name, ...RENDER.quality[name] });
    disposeContent();
    freeOld();
    freeOld = () => {};
    world = null;
    whole = true;
    ctx.textures?.dispose();
    ctx.textures = createTextureLibrary(THREE, renderer, name, gpu);
    const relit = renderer.shadowMap.enabled !== Q.shadows;
    renderer.shadowMap.enabled = Q.shadows;
    if (relit) {
      scene.traverse((o) => {
        for (const m of [o.material ?? []].flat()) m.needsUpdate = true;
      });
    }
    lights.applyQuality(Q);
    sky.setQuality(Q);
    screenRatio = 0;
    camera.far = env.far = Q.far;
    post?.dispose();
    post = createPost(renderer, scene, camera, Q);
    postLinked = false;
    resize();
  }

  const css = { w: 1, h: 1 }; // the canvas in CSS pixels; reading it from the element between HUD writes would force a layout each time
  const project = createProjection(ctx, css);
  function resize() {
    const w = (css.w = canvas.clientWidth || window.innerWidth), h = (css.h = canvas.clientHeight || window.innerHeight);
    if (window.devicePixelRatio !== screenRatio) {
      screenRatio = window.devicePixelRatio;
      dyn.reset(ctx.quality.pixelRatio.map((v) => Math.min(v, screenRatio)));
    }
    renderer.setPixelRatio(dyn.scale);
    renderer.setSize(w, h, false);
    post.setSize(w, h, renderer.getPixelRatio());
    camera.aspect = w / Math.max(1, h);
    camera.updateProjectionMatrix();
  }

  function disposeContent() {
    for (const c of Object.values(content ?? {})) {
      c.dispose();
      if (c.group) scene.remove(c.group);
    }
    content = null;
    for (const stray of scene.children.filter((o) => !fixtures.has(o))) { // left by a load that failed halfway
      freeStray(stray);
      scene.remove(stray);
    }
  }

  /** Steps: the sky of the current look and the image-based light baked from it. */
  function* buildSky() {
    const { look } = env;
    yield* sky.buildLook(look, map, content.terrain.horizon);
    const baked = yield* sky.buildEnvironment(gpu, scene.fog, look.T.env.ground, RENDER.light.env.groundGain * look.key.intensity);
    envMap?.dispose();
    envMap = baked;
    scene.environment = envMap.texture;
    weather.setLook(look, map, ctx.heightAt);
    sceneLook.measureDawn(look);
    yield* deck.build(world, look, ctx.heightAt);
    yield* fleet.build(world, look);
    if (fleetComes(world)) ark.build();
  }

  /** Steps that do not depend on a map: textures and post-processing programs. Run once per quality, best while a menu is open. */
  function* prepare() {
    yield gpu.back();
    if (!postLinked) yield* part(post.link(gpu), 0, progress.post);
    postLinked = true;
    yield* part(ctx.textures.load(), progress.post, 1);
  }

  /**
   * Replace the scene by a world's, as loading stages in this order: [[phase id, step generator]]. Needs
   * prepare(). After the last one the first frame is drawn and every program and buffer a fight can need is on the GPU.
   */
  function buildScene(w) {
    return [
      ['terrain', function* terrain() {
        freeOld = holdMaterials(scene, disposeContent);
        content = {};
        world = w;
        map = w.map;
        sceneLook.apply(resolveLook(map), map);
        content.terrain = yield* buildTerrain(ctx, map, w.arena, env.look, env.uniforms);
        scene.add(content.terrain.group);
      }],
      ['sky', () => buildSky()],
      ['props', function* props() {
        content.props = yield* buildProps(ctx, w);
        scene.add(content.props.group);
        content.terrain.lit(content.props.lamps);
        const roof = yield* buildRoof(ctx, w);
        if (roof) scene.add((content.roof = roof).group);
      }],
      ['units', function* units() {
        content.units = yield* part(buildUnits(ctx), 0, progress.units);
        const tide = yield* buildTide(ctx, w);
        if (tide) scene.add((content.tide = tide).group);
        content.effects = yield* part(buildEffects({ ...ctx, muzzleAt: content.units.muzzleAt, fleet: fleetComes(w) }), progress.units, 1);
      }],
      ['shaders', function* shaders() {
        rig.reset(w);
        const view = { yaw: w.player.aim, pitch: 0 };
        update(w, view, 0);
        yield;
        yield* warmUp({ renderer, gpu, scene, camera, target: post.sceneTarget });
        freeOld();
        frame(w, view, 0);
        yield gpu.fence();
      }],
    ].map(([id, steps]) => [id, steps()]);
  }

  /** A great blast lights the land and the clouds as a far flash does, where it is the brighter of the two; softer for whoever wants less flashing. */
  function outshine(flash, glare, calm) {
    const k = calm ? RENDER.glareCalm : 1;
    if (!glare || glare.light * k < flash.light) return;
    Object.assign(flash, { light: glare.light * k, sky: Math.max(flash.sky, glare.sky * k) });
    flash.at.set(glare.x, glare.y, glare.z);
    flash.dir.copy(flash.at).sub(camera.position).normalize();
  }

  /** Move everything to the world's current state, without drawing. */
  function update(w, view, dt) {
    time += dt;
    rig.update(w, view, dt);
    sceneLook.dawn(w.dawn);
    lights.update(w, rig, ctx, weather.flash, env.ark);
    weather.update(w, camera, time, dt, lights.beam);
    outshine(weather.flash, content.effects.glare(), view.reduceShake);
    sceneLook.update(time);
    ctx.env.ship.now = w.ship;
    sky.update(camera, time, scene.fog, weather.flash, blackout(w));
    deck.update(w, camera, time, scene.fog, weather.flash, ctx.heightAt);
    fleet.update(w, camera, time, weather.flash);
    ark.place(world, heldArk);
    ark.update(camera, time, weather.flash);
    hush.update(w);
    content.terrain.update(time, camera.position);
    content.props.update(w, dt, time);
    content.tide?.update(w);
    content.roof?.update(w, dt, time);
    content.units.sync(w, dt, time, view);
    for (const ev of content.units.felt) {
      rig.handleEvent(ev, w);
      content.effects.handleEvent(ev);
    }
    content.effects.sync(w, dt, time, view);
  }

  /** Render one frame of the world from the player's view. Its scene must have been built. */
  function frame(w, view, dt) {
    if (w !== world) throw new Error('renderer.frame: build the scene of this world first');
    if (window.devicePixelRatio !== screenRatio) resize(); // the window moved to a monitor with another scale, which is no resize event
    if (dt > 0) dyn.tick(performance.now());
    renderer.info.reset();
    update(w, view, dt);
    timer.begin();
    post.render(dt, time, sky.keyDir);
    timer.end();
  }

  function handleEvent(ev) {
    rig.handleEvent(ev, world);
    weather.handleEvent(ev, time);
    content?.units?.handleEvent(ev);
    content?.effects?.handleEvent(ev);
    content?.props?.handleEvent(ev);
    content?.roof?.handleEvent(ev);
  }

  function dispose() {
    disposeContent();
    sky.dispose();
    deck.dispose();
    disposeTree(fleet.group);
    disposeTree(ark.group);
    hush.dispose();
    weather.dispose();
    envMap?.dispose();
    post.dispose();
    materials.dispose();
    ctx.textures?.dispose();
    renderer.dispose();
  }

  setQuality(opts.quality || RENDER.defaultQuality);
  return {
    resize, prepare, buildScene, handleEvent, frame, project, setQuality, dispose,
    /** Crosshair ray (screen centre, unshaken) hit on the ground -> sim {x, y}, or null when it hits nothing in range. */
    aimPoint: () => rig.aimPoint(),
    /** Figures of the last frame for the performance display (ui/perf.js). */
    stats: () => ({
      calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, programs: renderer.info.programs.length,
      scale: dyn.scale, width: canvas.width, height: canvas.height, gpu: device, gpuMs: timer.ms, failed: [...gpu.failed],
    }),
    /** Whether what was built is still there and of this preset. If not: setQuality(), prepare(), buildScene(). */
    intact: (quality = ctx.quality.name) => whole && ctx.quality.name === quality,
    /** Dev only: force a camera pose {pos: [X, Y, Z], look: [X, Y, Z]} (three.js space), or null to return to the rig. */
    debugCamera: (pose) => rig.override(pose),
    /** Dev only: the ships of the fleet as they are drawn (env.fleet). */
    debugFleet: () => env.fleet,
    /** Dev only: the ark held as env.ark would have it (sky/ark.js), or null to let it follow the battle. */
    debugArk: (held) => { heldArk = held; },
  };
}
