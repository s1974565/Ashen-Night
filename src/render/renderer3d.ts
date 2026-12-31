// First-person three.js renderer: owns the WebGL renderer, camera, sky, weather and per-map world content; props, units and
// effects are built here and synced every frame. Lights, camera rig and post-processing have their own files.
// Nothing here blocks the page: a scene is built by the step generators of buildScene, which the app runs behind its loading screen.
//
// ctx (passed to every content module): { THREE, scene, camera, renderer, materials, textures, heightAt(x, y), quality, env } where
//   textures  procedural PBR texture library (render/textures.ts): textures.get(name) -> {map, normalMap, roughnessMap, aoMap, size}
// env describes the current map's look and is live every frame: see scenelook.ts.
import type { World, GameEvent } from '../sim/types.ts';
import type { RenderEnv, QualityName, WeatherFlash, RenderView, RenderContext } from './types.ts';
import type { CameraPose } from './camera.ts';
import type { Steps } from '../core/tasks.ts';
import * as THREE from 'three';
import { RENDER, LOADING } from '../config/index.ts';
import { blackout } from '../core/world/capital.ts';
import { fleetComes } from '../core/flight/fleet.ts';
import { heightAt } from '../sim/terrain.ts';
import { part } from '../core/tasks.ts';
import { createGpu, createGpuTimer, gpuName } from './gpu.ts';
import { createMaterials, disposeTree } from './materials.ts';
import { createTextureLibrary } from './textures.ts';
import { buildTerrain } from './terrain3d.ts';
import { createHush } from './sky/hush.ts';
import { createSky, installAtmosphere } from './sky.ts';
import { createCloudDeck } from './sky/clouddeck.ts';
import { createArk } from './sky/ark.ts';
import { createFleetShips } from './sky/fleet.ts';
import { createWeather } from './weather.ts';
import { resolveLook } from './look.ts';
import { createEnv, createSceneLook } from './scenelook.ts';
import { createLights } from './lights.ts';
import { createCameraRig } from './camera.ts';
import { buildTide } from './tide.ts';
import { createPost } from './post.ts';
import { createProjection } from './projection.ts';
import { buildProps } from './props/index.ts';
import { buildRoof } from './roof.ts';
import { buildUnits } from './units.ts';
import { buildEffects } from './effects/index.ts';
import { warmUp, holdMaterials } from './warmup.ts';

type Built<Builder extends (...args: never[]) => Steps<unknown>> = NonNullable<ReturnType<Builder> extends Steps<infer Result> ? Result : never>;
type Effects = Built<typeof buildEffects>;
interface Content {
  terrain: Built<typeof buildTerrain>;
  props: Built<typeof buildProps>;
  units: Built<typeof buildUnits>;
  effects: Effects;
  roof?: Built<typeof buildRoof>;
  tide?: Built<typeof buildTide>;
}
type Phase = 'terrain' | 'sky' | 'props' | 'units' | 'shaders';

const { progress } = LOADING;

function preset(requested: QualityName) {
  const name = Object.hasOwn(RENDER.quality, requested) ? requested : RENDER.defaultQuality;
  return { name, ...RENDER.quality[name] };
}

/** three.js on the canvas; throws an Error without WebGL2. */
function createWebGL(canvas: HTMLCanvasElement, checkShaders: boolean) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
  } catch (err) {
    throw new Error(`WebGL2 is not available: ${err instanceof Error ? err.message || err : err}`);
  }
  if (!renderer.capabilities.isWebGL2) throw new Error('WebGL2 is not available');
  renderer.debug.checkShaderErrors = checkShaders;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.info.autoReset = false; // stats() reports the whole frame, not just the last pass
  return renderer;
}

/**
 * Create the 3D renderer on a canvas. Throws an Error if WebGL2 is unavailable.
 * opts = { quality, checkShaders (report shader errors; makes every program wait for the driver, so only for development) }.
 * view = { yaw, pitch (radians, > 0 looks up), reduceShake, fov (vertical degrees, default RENDER.camera.fov) }.
 */
export function createRenderer(canvas: HTMLCanvasElement, opts: { quality?: QualityName; checkShaders?: boolean } = {}) {
  const renderer = createWebGL(canvas, !!opts.checkShaders);
  installAtmosphere(THREE);
  const gpu = createGpu(renderer), timer = createGpuTimer(gpu.gl), device = gpuName(gpu.gl);
  const scene = Object.assign(new THREE.Scene(), {
    fog: new THREE.FogExp2(RENDER.fog.color, RENDER.fog.density),
    background: new THREE.Color(RENDER.fog.color),
  });
  const camera = new THREE.PerspectiveCamera(RENDER.camera.fov, 1, RENDER.camera.near, RENDER.quality.medium.far);
  scene.add(camera);
  const materials = createMaterials(THREE);
  let envMap: THREE.WebGLRenderTarget | null = null; // PMREM render target baked from the sky per map look

  let world: World | null = null, map: World['map'] | null = null;
  const quality = preset(opts.quality ?? RENDER.defaultQuality);
  const lights = createLights(scene, camera);
  const env: RenderEnv = { ...createEnv(), lights, far: quality.far, aimPoint: () => rig.aimPoint() };
  const ctx: RenderContext = {
    THREE, scene, camera, renderer, materials, quality, env,
    textures: createTextureLibrary(THREE, renderer, quality.name, gpu),
    heightAt(posX, posY) {
      if (content?.terrain) return content.terrain.heightAt(posX, posY);
      return map ? heightAt(map, posX, posY) : 0;
    },
  };
  const sky = createSky(ctx);
  for (const group of sky.groups) scene.add(group);
  const deck = createCloudDeck(ctx);
  scene.add(deck.group);
  const fleet = createFleetShips(ctx);
  scene.add(fleet.group);
  let heldArk: RenderEnv['ark'] = null;
  const ark = createArk(ctx);
  scene.add(ark.group);
  const hush = createHush(ctx);
  const weather = createWeather(ctx);
  scene.add(weather.group);
  env.flash = weather.flash;
  const rig = createCameraRig(camera, ctx);
  const sceneLook = createSceneLook(ctx, { lights, sky, weather });
  let post: ReturnType<typeof createPost>, postLinked = false, content: Partial<Content> | null = null, time = 0;
  const fixtures = new Set(scene.children); // what stays from one battle to the next
  let freeOld = () => {};
  let shadowTime = -1;
  let whole = true; // false from a lost context (driver reset) on: what lived only on the GPU is gone until setQuality()
  const lost = () => { whole = false; };
  canvas.addEventListener('webglcontextlost', lost);

  /**
   * Apply a quality preset ('low' | 'medium' | 'high'); ctx.quality becomes { name, ...RENDER.quality[name] }. Textures, passes and
   * content all follow the preset, so the scene is gone afterwards: run prepare() and buildScene() again. Not while either runs.
   */
  function setQuality(qualityName = ctx.quality.name) {
    ctx.quality = preset(qualityName);
    clearScene();
    whole = true;
    ctx.textures.dispose();
    ctx.textures = createTextureLibrary(THREE, renderer, ctx.quality.name, gpu);
    applyQuality();
  }

  function clearScene() {
    disposeContent();
    freeOld();
    freeOld = () => {};
    world = null;
    map = null;
    renderer.setRenderTarget(null);
    renderer.clear();
  }

  function applyQuality() {
    const { quality } = ctx;
    const relit = renderer.shadowMap.enabled !== quality.shadows;
    renderer.shadowMap.enabled = quality.shadows;
    renderer.shadowMap.autoUpdate = !quality.shadowPerTick;
    if (relit) {
      scene.traverse((object) => {
        if (!('material' in object)) return;
        if (Array.isArray(object.material)) {
          for (const material of object.material) material.needsUpdate = true;
        } else if (object.material instanceof THREE.Material) object.material.needsUpdate = true;
      });
    }
    lights.applyQuality(quality);
    sky.setQuality(quality);
    camera.far = env.far = quality.far;
    post?.dispose();
    post = createPost(renderer, scene, camera, quality);
    postLinked = false;
    resize();
  }

  const css = { w: 1, h: 1 }; // the canvas in CSS pixels; reading it from the element between HUD writes would force a layout each time
  const project = createProjection(ctx, css);
  function resize() {
    const width = (css.w = canvas.clientWidth || window.innerWidth), height = (css.h = canvas.clientHeight || window.innerHeight);
    renderer.setDrawingBufferSize(width, height, window.devicePixelRatio);
    post.setSize(canvas.width, canvas.height);
    camera.aspect = width / Math.max(1, height);
    camera.updateProjectionMatrix();
  }

  function disposeContent() {
    for (const component of Object.values(content ?? {})) {
      component.dispose();
      if ('group' in component && component.group) scene.remove(component.group);
    }
    content = null;
    for (const stray of scene.children.filter((object) => !fixtures.has(object))) { // left by a load that failed halfway
      disposeTree(stray);
      scene.remove(stray);
    }
  }

  /** Steps: the sky of the current look and the image-based light baked from it. */
  function* buildSky(world: World, terrain: Content['terrain']) {
    const map = world.map;
    const { look } = env;
    yield* sky.buildLook(look, map, terrain.horizon);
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
  function buildScene(battle: World): [Phase, Steps][] {
    const next: Partial<Content> = {};
    let terrain: Content['terrain'];
    const phases: [Phase, () => Steps][] = [
      ['terrain', function* buildGround() {
        freeOld();
        freeOld = holdMaterials(scene, disposeContent);
        content = next;
        world = battle;
        map = battle.map;
        sceneLook.apply(resolveLook(map), map);
        next.terrain = terrain = yield* buildTerrain(ctx, map, battle.arena, env.look, env.uniforms);
        scene.add(terrain.group);
      }],
      ['sky', function* sky() { yield* buildSky(battle, terrain); }],
      ['props', function* props() {
        next.props = yield* buildProps(ctx, battle);
        scene.add(next.props.group);
        terrain.lit(next.props.lamps);
        const roof = yield* buildRoof(ctx, battle);
        if (roof) scene.add((next.roof = roof).group);
      }],
      ['units', function* units() {
        next.units = yield* part(buildUnits(ctx), 0, progress.units);
        const tide = yield* buildTide(ctx, battle);
        if (tide) scene.add((next.tide = tide).group);
        const effects = buildEffects({ ...ctx, muzzleAt: next.units.muzzleAt, fleet: fleetComes(battle) }, battle);
        next.effects = yield* part(effects, progress.units, 1);
      }],
      ['shaders', function* shaders() {
        rig.reset(battle);
        const view = { yaw: battle.player.aim, pitch: 0 };
        update(battle, view, 0);
        yield;
        yield* warmUp({ renderer, gpu, scene, camera, target: post.sceneTarget });
        freeOld();
        frame(battle, view, 0);
        yield gpu.fence();
      }],
    ];
    return phases.map(([id, steps]) => [id, steps()]);
  }

  /** A great blast lights the land and the clouds as a far flash does, where it is the brighter of the two; softer for whoever wants less flashing. */
  function outshine(flash: WeatherFlash, glare: ReturnType<Effects['glare']>, calm?: boolean) {
    const gain = calm ? RENDER.glareCalm : 1;
    if (!glare || glare.light * gain < flash.light) return;
    Object.assign(flash, { light: glare.light * gain, sky: Math.max(flash.sky, glare.sky * gain) });
    flash.at.set(glare.x, glare.y, glare.z);
    flash.dir.copy(flash.at).sub(camera.position).normalize();
  }

  /** Move everything to the world's current state, without drawing. */
  function update(battle: World, view: RenderView, dt: number) {
    const ready = content;
    if (!ready?.terrain || !ready.units || !ready.props || !ready.effects) throw new Error('renderer.frame: scene is incomplete');
    time += dt;
    rig.update(battle, view, dt);
    sceneLook.dawn(battle.dawn);
    lights.update(battle, rig, ctx, weather.flash, env.ark);
    weather.update(battle, camera, time, dt, lights.beam);
    outshine(weather.flash, ready.effects.glare(), view.reduceShake);
    sceneLook.update(time);
    ctx.env.ship.now = battle.ship;
    sky.update(camera, time, scene.fog, weather.flash, blackout(battle));
    deck.update(battle, camera, time, scene.fog, weather.flash, ctx.heightAt);
    fleet.update(battle, camera, time, weather.flash);
    ark.place(battle, heldArk);
    ark.update(camera, time, weather.flash);
    hush.update(battle);
    ready.terrain.update(time, camera.position);
    ready.props.update(battle, dt);
    ready.tide?.update(battle);
    ready.roof?.update(battle, dt, time);
    ready.units.sync(battle, dt, time, view);
    for (const ev of ready.units.felt) {
      rig.handleEvent(ev, battle);
      ready.effects.handleEvent(ev);
    }
    ready.effects.sync(battle, dt, time, view);
  }

  /** Render one frame of the world from the player's view. Its scene must have been built. */
  function frame(battle: World, view: RenderView, dt: number) {
    if (battle !== world) throw new Error('renderer.frame: build the scene of this world first');
    if (window.devicePixelRatio !== renderer.getPixelRatio()) resize(); // Moving between monitors can change the scale without resizing the window.
    renderer.info.reset();
    update(battle, view, dt);
    // Reuse shadows between simulation ticks on medium. Always replace the warm-up map on the first frame.
    if (ctx.quality.shadowPerTick && (dt === 0 || battle.time !== shadowTime)) {
      renderer.shadowMap.needsUpdate = true;
      shadowTime = battle.time;
    }
    timer.begin();
    try {
      post.render(dt, time, sky.keyDir);
    } finally {
      timer.end();
    }
  }

  function handleEvent(ev: GameEvent) {
    if (!world) return;
    rig.handleEvent(ev, world);
    weather.handleEvent(ev, time);
    content?.units?.handleEvent(ev);
    content?.effects?.handleEvent(ev);
    content?.props?.handleEvent(ev);
    content?.roof?.handleEvent(ev);
  }

  function dispose() {
    canvas.removeEventListener('webglcontextlost', lost);
    timer.dispose();
    freeOld();
    disposeContent();
    lights.key.shadow.dispose();
    sky.dispose();
    deck.dispose();
    disposeTree(fleet.group);
    disposeTree(ark.group);
    hush.dispose();
    weather.dispose();
    envMap?.dispose();
    post.dispose();
    materials.dispose();
    ctx.textures.dispose();
    renderer.dispose();
  }

  applyQuality();
  return {
    resize, prepare, buildScene, clearScene, handleEvent, frame, project, setQuality, dispose,
    gpuTime: () => timer.ms,
    /** Crosshair ray (screen centre, unshaken) hit on the ground -> sim {x, y}, or null when it hits nothing in range. */
    aimPoint: () => rig.aimPoint(),
    /** Figures of the last frame for the performance display (ui/perf.ts). */
    stats: () => ({
      calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, programs: renderer.info.programs?.length ?? 0,
      width: canvas.width, height: canvas.height, gpu: device, gpuMs: timer.ms, failed: [...gpu.failed],
    }),
    /** Whether what was built is still there and of this preset. If not: setQuality(), prepare(), buildScene(). */
    intact: (quality = ctx.quality.name, battle = world) => whole && ctx.quality.name === quality && battle === world,
    /** Dev only: force a camera pose {pos: [X, Y, Z], look: [X, Y, Z]} (three.js space), or null to return to the rig. */
    debugCamera: (pose: CameraPose | null) => rig.override(pose),
    /** Dev only: the ships of the fleet as they are drawn (env.fleet). */
    debugFleet: () => env.fleet,
    /** Dev only: the ark held as env.ark would have it (sky/ark.ts), or null to let it follow the battle. */
    debugArk: (held: RenderEnv['ark']) => { heldArk = held; },
  };
}
