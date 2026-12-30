// The prop shader's look for a map's biome, time and weather, and its live updates.
import { PROPS } from '../../config/index.js';

const P = PROPS;
const [x, y, z] = P.snowCover, SNOW = { x, y, z, w: 1 };

/** Set the shading uniforms from biome, time of day, weather and the ash that has settled there (RENDER.places[place].settled); returns the plume drift vector. */
export function applyEnvironment(shading, map, settled = null) {
  const U = shading.uniforms;
  U.uPLit.value = P.litByTime[map.time] ?? P.windowLit;
  const [hex, amount] = settled ? [settled.color, settled.amount] : P.cover[map.biome] ?? P.cover.legacy;
  U.uPAsh.value = settled?.amount ?? 0;
  const snow = map.weather?.kind === 'snow' ? P.coverSnowWeather * (map.weather.intensity ?? 1) : 0;
  const lin = (byte) => { // as the shader does for vertex colours
    const c = (byte & 255) / 255;
    return c * (c * (c * 0.305306011 + 0.682171111) + 0.012522878);
  };
  if (snow && map.biome !== 'frost') U.uPCover.value.set(...P.snowCover, Math.min(1, amount * 0.5 + snow));
  else U.uPCover.value.set(lin(hex >> 16), lin(hex >> 8), lin(hex), Math.min(1, amount + snow));
  U.uPWet.value = (P.wetWeather[map.weather?.kind] ?? 0) * (map.weather?.intensity ?? 0);
  U.uPMoss.value = P.weather.moss[map.biome] ?? 0;
  const wind = map.weather?.wind;
  if (wind) U.uPWind.value.set(wind[0] * P.swayScale, wind[1] * P.swayScale);
  else U.uPWind.value.set(P.swayDefault, P.swayDefault * 0.4);
  return wind ? [wind[0], 0, wind[1]] : [...P.wind];
}

/** Follow the renderer's live weather and key light (ctx.env: wet, snow, wind, keyDir, keyColor) when it provides one. */
export function syncEnvironment(shading, env, drift, baseCover) {
  const U = shading.uniforms;
  if (env.keyDir) U.uPKey.value.copy(env.keyDir);
  if (env.keyColor) U.uPKeyCol.value.copy(env.keyColor);
  if (typeof env.wet === 'number') U.uPWet.value = env.wet;
  if (typeof env.snow === 'number') {
    const k = Math.max(0, env.snow - baseCover.w);
    U.uPCover.value.copy(baseCover).lerp(SNOW, k > 0 ? Math.min(1, env.snow) : 0);
  }
  if (env.wind) {
    U.uPWind.value.set(env.wind.x * P.swayScale, env.wind.z * P.swayScale);
    drift[0] = env.wind.x;
    drift[2] = env.wind.z;
  }
}
