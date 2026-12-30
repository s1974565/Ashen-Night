import type * as Three from 'three';
import type { RenderEnv } from '../types.ts';
import type { GameMap } from '../../sim/terrain.ts';
import type { Shading, Settled } from './shader.ts';
// The prop shader's look for a map's biome, time and weather, and its live updates.
import { PROPS } from '../../config/index.ts';

const props = PROPS;
const litByTime: Record<string, number> = props.litByTime;
const cover: Record<string, number[]> = props.cover;
const wetWeather: Record<string, number> = props.wetWeather;
const moss: Record<string, number> = props.weather.moss;
const [posX, posY, posZ] = props.snowCover, SNOW = { x: posX, y: posY, z: posZ, w: 1 };

/** Set the shading uniforms from biome, time of day, weather and the ash that has settled there (RENDER.places[place].settled); returns the plume drift vector. */
export function applyEnvironment(shading: Shading, map: GameMap, settled: Settled | null = null) {
  const uniforms = shading.uniforms;
  uniforms.uPLit.value = litByTime[map.time] ?? props.windowLit;
  const [hex, amount] = settled ? [settled.color, settled.amount] : cover[map.biome] ?? cover.legacy;
  uniforms.uPAsh.value = settled?.amount ?? 0;
  const snow = map.weather?.kind === 'snow' ? props.coverSnowWeather * (map.weather.intensity ?? 1) : 0;
  const lin = (byte: number) => { // as the shader does for vertex colours
    const channel = (byte & 255) / 255;
    return channel * (channel * (channel * 0.305306011 + 0.682171111) + 0.012522878);
  };
  if (snow && map.biome !== 'frost') uniforms.uPCover.value.set(posX, posY, posZ, Math.min(1, amount * 0.5 + snow));
  else uniforms.uPCover.value.set(lin(hex >> 16), lin(hex >> 8), lin(hex), Math.min(1, amount + snow));
  uniforms.uPWet.value = (wetWeather[map.weather?.kind] ?? 0) * (map.weather?.intensity ?? 0);
  uniforms.uPMoss.value = moss[map.biome] ?? 0;
  const wind = map.weather?.wind;
  if (wind) uniforms.uPWind.value.set(wind[0] * props.swayScale, wind[1] * props.swayScale);
  else uniforms.uPWind.value.set(props.swayDefault, props.swayDefault * 0.4);
  return wind ? [wind[0], 0, wind[1]] : [...props.wind];
}

/** Follow the renderer's live weather and key light (ctx.env: wet, snow, wind, keyDir, keyColor) when it provides one. */
export function syncEnvironment(shading: Shading, env: RenderEnv, drift: number[], baseCover: Three.Vector4) {
  const uniforms = shading.uniforms;
  if (env.keyDir) uniforms.uPKey.value.copy(env.keyDir);
  if (env.keyColor) uniforms.uPKeyCol.value.copy(env.keyColor);
  if (typeof env.wet === 'number') uniforms.uPWet.value = env.wet;
  if (typeof env.snow === 'number') {
    const offset = Math.max(0, env.snow - baseCover.w);
    uniforms.uPCover.value.copy(baseCover).lerp(SNOW, offset > 0 ? Math.min(1, env.snow) : 0);
  }
  if (env.wind) {
    uniforms.uPWind.value.set(env.wind.x * props.swayScale, env.wind.z * props.swayScale);
    drift[0] = env.wind.x;
    drift[2] = env.wind.z;
  }
}
