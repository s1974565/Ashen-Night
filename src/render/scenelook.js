// How the scene looks on a map (time of day × biome × weather) and how that moves in a fight: lightning on the fog and wet ground, and
// the dawn. Only colours and numbers; the sky's own drawing is sky.js, the lamps are lights.js.
//
// env (part of the ctx of renderer3d.js) describes the current map's look and is live every frame:
//   env.look      resolved look (render/look.js): time, biome, weather, intensity, wet, snow, key {dir, color, intensity}...
//   env.wind      THREE.Vector3 wind (units/s, X/Z) for smoke, debris, flags, foliage
//   env.wet       0..1 rain wetness (props can darken and gloss surfaces)    env.snow  0..1 snow cover on flat tops
//   env.flash     { light 0..1 scene lightning flash, sky, dir, at (Vector3 strike point) }
//   env.ship      { now (the ship, core/ship.js), guns (how they lie, effects/gundeck.js), fire, charge, berth, drawn }; fire, charge 0..1: gun flashes on
//                  the ship's belly and its lamp feeding the sunlance (set by the effects);
//                  berth: where the ship lets the player go (a drop bay at (x, y, z), turned by yaw) and how it leaves for its place (shipLeaves of
//                  core/opening.js), set by the camera;
//                  drawn: uniform, how far away it is and how many times nearer and smaller it is drawn (sky/ship.js)
//   env.keyDir    THREE.Vector3 toward the key light (sun at dusk, moon otherwise); env.keyColor THREE.Color
//   env.lights    the lights that carry the look (render/lights.js): { key, hemi, ambient, fill }
//   env.uniforms  shared shader uniforms { gEnv (x wet, y snow, z rain, w time), gSnowCol, gSkyRefl } (see render/groundglsl.js)
import * as THREE from 'three';
import { RENDER } from '../config/index.js';
import { colorDial, createDawn, dial } from './dawn.js';
import { shipLeaves } from '../core/opening.js';
import { restingGuns } from './effects/gundeck.js';

const L = RENDER.light, LT = RENDER.weather.lightning;

/** An env before any map. */
export const createEnv = () => ({
  look: null,
  wind: new THREE.Vector3(),
  wet: 0,
  snow: 0,
  flash: null,
  ship: { now: null, guns: restingGuns(), fire: 0, charge: 0, berth: { x: 0, y: 0, z: 0, yaw: 0, ...shipLeaves(0, Infinity, {}) }, drawn: { value: new THREE.Vector2(1, 1) } },
  keyDir: new THREE.Vector3(...L.moon.dir).normalize(),
  keyColor: new THREE.Color(1, 1, 1),
  uniforms: {
    gEnv: { value: new THREE.Vector4() },
    gSnowCol: { value: new THREE.Color(RENDER.terrain.snowColor) },
    gSkyRefl: { value: new THREE.Color() },
  },
});

/** The look of ctx.scene and ctx.env, carried by the lights, sky and weather given. */
export function createSceneLook({ scene, env }, { lights, sky, weather }) {
  const skyRefl = new THREE.Color(), fogBase = new THREE.Color();
  let map = null;
  const dawn = createDawn({
    dials: [
      ...lights.dials, ...sky.dials, ...weather.dials,
      dial(env.keyDir, 'x y z', 'swap'), colorDial(env.keyColor, 'swap'),
      colorDial(skyRefl), colorDial(fogBase), dial(scene, 'environmentIntensity'),
    ],
    apply(look) {
      tint(look);
      sky.retint(look, map);
      weather.tint(look);
    },
    turned: lights.turn,
  });

  /** The light and the colours of a look, which are all that a dawn changes (dawn.js). */
  function tint(look) {
    env.keyDir.set(...look.key.dir);
    env.keyColor.set(look.key.color);
    skyRefl.set(look.T.sky.horizon).lerp(new THREE.Color(look.fogColor), L.sheen.fogMix).multiplyScalar(L.sheen.gain);
    fogBase.set(look.fogColor);
    scene.environmentIntensity = (look.T.envIntensity ?? L.env.intensity) * (1 - look.cloudy * L.env.cloudDim);
    lights.applyLook(look);
  }

  return {
    /** Everything about the look of a map that takes no time. */
    apply(look, nextMap) {
      map = nextMap;
      env.look = look;
      env.wind.set(look.wind[0], 0, look.wind[1]);
      env.wet = look.wet;
      env.snow = look.snow;
      env.uniforms.gEnv.value.set(look.wet, look.snow, look.particles.rain ? look.intensity : 0, 0);
      env.uniforms.gSnowCol.value.set(RENDER.terrain.snowColor).lerp(new THREE.Color(look.key.color), RENDER.terrain.snowKeyTint);
      tint(look);
      scene.fog.color.copy(fogBase);
      scene.fog.density = look.fogDensity;
      scene.background.copy(fogBase);
    },
    /** Notes where every dial stands at night and at dawn; once the sky of the look is built. */
    measureDawn: (look) => dawn.measure(map, look),
    /** Moves the look along with world.dawn (or null). */
    dawn: (state) => dawn.update(state),
    /** Per frame: fog and reflections in the light of the flash there is. */
    update(time) {
      const flash = weather.flash.light;
      scene.fog.color.copy(fogBase).multiplyScalar(1 + flash * LT.fogGain);
      env.uniforms.gEnv.value.w = time % RENDER.shaderTimeWrap;
      env.uniforms.gSkyRefl.value.copy(skyRefl).multiplyScalar(1 + flash * LT.reflectGain);
    },
  };
}
