// How the scene looks on a map (time of day × biome × weather) and how that moves in a fight: a flash on the fog and wet ground, and
// the dawn. Only colours and numbers; the sky's own drawing is sky.ts, the lamps are lights.ts.
//
// env (part of the ctx of renderer3d.ts) describes the current map's look and is live every frame:
//   env.look      resolved look (render/look.ts): time, biome, weather, intensity, wet, snow, key {dir, color, intensity}...
//   env.wind      THREE.Vector3 wind (units/s, X/Z) for smoke, debris, flags, foliage
//   env.wet       0..1 rain wetness (props can darken and gloss surfaces)    env.snow  0..1 snow cover on flat tops
//   env.flash     { light 0..1 on the scene, sky 0..1 in the clouds, dir, at (Vector3 what it is aimed at) }
//   env.ship      { now (the ship, core/flight/ship.ts), guns (how they lie, effects/gundeck.ts), fire, charge, berth, clear, drawn }; clear: share of the hull that the haze leaves; fire, charge 0..1: gun flashes on
//                  the ship's belly and its lamp feeding the sunlance (set by the effects);
//                  berth: where the ship lets the player go (a drop bay at (x, y, z), turned by yaw) and how it leaves for its place (shipLeaves of
//                  core/flight/opening.ts) or goes from one place to another (jumpLook of core/flight/ship.ts: also leaving, glow), set by the camera;
//                  drawn: uniform, how far away it is and how many times nearer and smaller it is drawn (sky/ship.ts)
//   env.fleet     { ships: the same of each of FLEET.ships, drawn (uniform: the nearest and the smallest drawn of all), at: s since the fleet showed, or -1 }: sky/fleet.ts; their planes are effects/fleetplanes.ts
//   env.keyDir    THREE.Vector3 toward the key light (sun at dusk, moon otherwise); env.keyColor THREE.Color
//   env.lights    the lights that carry the look (render/lights.ts): { key, hemi, ambient, fill }
//   env.uniforms  shared shader uniforms { gEnv (x wet, y snow, z rain, w time), gSnowCol, gSkyRefl, gAsh } (see render/groundglsl.ts)
import type { World } from '../sim/types.ts';
import type { GameMap } from '../sim/terrain.ts';
import type { RenderEnv, RenderContext, ResolvedLook } from './types.ts';
import type { ShipDesign } from './effects/gundeck.ts';
import * as THREE from 'three';
import { FLEET, RENDER, SHIP } from '../config/index.ts';
import { colorDial, createDawn, dial } from './dawn.ts';
import { shipLeaves } from '../core/flight/opening.ts';
import { restingGuns } from './effects/gundeck.ts';

interface SceneParts {
  lights: RenderEnv['lights'];
  sky: ReturnType<typeof import('./sky.ts').createSky>;
  weather: ReturnType<typeof import('./weather.ts').createWeather>;
}

const lightLook = RENDER.light, FL = RENDER.weather.flash;

/** How a ship of a design is before any battle. */
const shipState = (design: ShipDesign) => ({
  now: null, guns: restingGuns(design), fire: 0, charge: 0, clear: 1, berth: { x: 0, y: 0, z: 0, yaw: 0, ...shipLeaves(0, Infinity, {}) }, drawn: { value: new THREE.Vector2(1, 1) },
});

/** An env before any map. */
export const createEnv = (): Omit<RenderEnv, 'lights' | 'far' | 'aimPoint'> => ({
  look: null!,
  wind: new THREE.Vector3(),
  wet: 0,
  snow: 0,
  flash: null!, ark: null, arkDrawn: { value: new THREE.Vector2(1, 1) },
  ship: shipState(SHIP),
  fleet: { ships: FLEET.ships.map(shipState), drawn: { value: new THREE.Vector2(1, 1) }, at: -1 },
  // the seat of the opening drop (render/camera.ts): falling (its platform is in the air), eye, yaw, thrust, height, t (s since it began)
  seat: { falling: false, eye: new THREE.Vector3(), yaw: 0, thrust: 0, height: 0, t: 0 },
  apart: false, // one looks from elsewhere than the player's own eyes (render/camera.ts)
  stir: { share: 0, color: [0, 0, 0] },
  keyDir: new THREE.Vector3(...lightLook.moon.dir).normalize(),
  keyColor: new THREE.Color(1, 1, 1),
  uniforms: {
    gEnv: { value: new THREE.Vector4() },
    gSnowCol: { value: new THREE.Color(RENDER.terrain.snowColor) },
    gSkyRefl: { value: new THREE.Color() },
    gAsh: { value: 0 },
  },
});

/** The look of ctx.scene and ctx.env, carried by the lights, sky and weather given. */
export function createSceneLook({ scene, env }: RenderContext, { lights, sky, weather }: SceneParts) {
  const skyRefl = new THREE.Color(), fogBase = new THREE.Color();
  let map: GameMap;
  const dawn = createDawn({
    dials: [
      ...lights.dials, ...sky.dials, ...weather.dials,
      dial(env.keyDir, 'x y z', 'swap'), colorDial(env.keyColor, 'swap'),
      colorDial(skyRefl), colorDial(fogBase), dial(scene, 'environmentIntensity'),
    ],
    apply(look: ResolvedLook) {
      tint(look);
      sky.retint(look, map);
      weather.tint(look);
    },
    turned: lights.turn,
  });

  /** The light and the colours of a look, which are all that a dawn changes (dawn.ts). */
  function tint(look: ResolvedLook) {
    env.keyDir.set(...look.key.dir);
    env.keyColor.set(look.key.color);
    skyRefl.set(look.T.sky.horizon).lerp(new THREE.Color(look.fogColor), lightLook.sheen.fogMix).multiplyScalar(lightLook.sheen.gain);
    fogBase.set(look.fogColor);
    scene.environmentIntensity = (look.T.envIntensity ?? lightLook.env.intensity) * (1 - look.cloudy * lightLook.env.cloudDim);
    lights.applyLook(look);
  }

  return {
    /** Everything about the look of a map that takes no time. */
    apply(look: ResolvedLook, nextMap: GameMap) {
      map = nextMap;
      env.look = look;
      env.wind.set(look.wind[0], 0, look.wind[1]);
      env.wet = look.wet;
      env.snow = look.snow;
      env.uniforms.gEnv.value.set(look.wet, look.snow, look.particles.rain ? look.intensity : 0, 0);
      const { settled } = look.B;
      env.uniforms.gAsh.value = settled ? RENDER.terrain.settled.thick : 0;
      env.uniforms.gSnowCol.value.set(settled?.color ?? RENDER.terrain.snowColor).lerp(new THREE.Color(look.key.color), settled ? 0 : RENDER.terrain.snowKeyTint);
      tint(look);
      scene.fog.color.copy(fogBase);
      scene.fog.density = look.fogDensity;
      scene.background.copy(fogBase);
    },
    /** Notes where every dial stands at night and at dawn; once the sky of the look is built. */
    measureDawn: (look: ResolvedLook) => dawn.measure(map, look),
    /** Moves the look along with world.dawn (or null). */
    dawn: (state: World['dawn']) => dawn.update(state),
    /** Per frame: fog and reflections in the light of the flash there is. */
    update(time: number) {
      const flash = weather.flash.light;
      scene.fog.color.copy(fogBase).multiplyScalar(1 + flash * FL.fogGain);
      env.uniforms.gEnv.value.w = time % RENDER.shaderTimeWrap;
      env.uniforms.gSkyRefl.value.copy(skyRefl).multiplyScalar(1 + flash * FL.reflectGain);
    },
  };
}
