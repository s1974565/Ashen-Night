// Resolves a map's look (time of day × biome × weather) into one flat description the sky, lights, ground, water and weather
// read. Pure data: no scene objects.
import { BIOME_DEFS, RENDER, SURFACE, BIOMES, WEATHER, TIME_OF_DAY } from '../config/index.js';
import { clamp, lerp, smoothstep } from '../core/math.js';
import { plainOf } from '../core/plateau.js';

const W = RENDER.weather, OVERCAST = RENDER.sky.overcast;

/** How much brighter the sky lights the land for an eye that high over it (RENDER.light.aloft). */
export const aloftGain = (up, { snowy } = {}) => lerp(1, RENDER.light.aloft[snowy ? 3 : 0], smoothstep(RENDER.light.aloft[1], RENDER.light.aloft[2], up));

/** Unit vector of an [x, y, z] array (falls back to straight up). */
export const unit3 = (v) => { const l = Math.hypot(v[0], v[1], v[2]); return l > 1e-6 ? v.map((x) => x / l) : [0, 1, 0]; };

/** sRGB hex colour -> [r, g, b] in 0..255. */
export const channels = (hex) => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];

/** Lerp two sRGB hex colours channel-wise (t in 0..1). */
function mixHex(a, b, t) {
  const B = channels(b);
  return channels(a).reduce((out, v, i) => (out << 8) | Math.round(lerp(v, B[i], t)), 0);
}

/** The light of a time of day with its moon in another place and `gain` times as bright. */
const underMoon = (T, moon) => (moon ? { ...T, key: { ...T.key, dir: moon.dir, intensity: T.key.intensity * moon.gain }, moon: { ...T.moon, dir: moon.dir } } : T);

/**
 * The look of a map (under the light of `preset`, shaped like an entry of RENDER.time, instead of its own time's):
 * { time, biome, weather, intensity, T (time preset), B (biome preset), K (weather kind), key {dir, color, intensity},
 * floor (height of the low ground, where the mist lies), fogColor, fogDensity, thicker (haze by the place of the eye) | null, wet, snow (or ash: B.settled), cloud, stars, aurora, snowy (its ground is), wind [x, z], particles {name: 0..1}, fires [4] }.
 */
export function resolveLook(map, preset = null) {
  const time = TIME_OF_DAY.includes(map.time) ? map.time : 'night';
  const biome = BIOMES.includes(map.biome) ? map.biome : 'ashplain';
  const wk = WEATHER.includes(map.weather?.kind) ? map.weather.kind : 'clear';
  const I = clamp(map.weather?.intensity ?? 0.5, 0, 1);
  const T = preset ?? underMoon(RENDER.time[time], map.moon), B = { ...RENDER.biomes[biome], ...RENDER.places[map.place] }, K = W.kinds[wk];
  const from = (floor) => floor + (1 - floor) * I; // weather effects scale with intensity, never vanish entirely
  const k = (v) => v * from(W.floor.effect);
  const wind = map.weather?.wind || W.defaultWind;
  const fogColor = mixHex(B.fog, T.fog, RENDER.fog.timeMix);
  const cloudy = clamp(k(K.cloud) * W.overcastGain, 0, 1);
  const particles = Object.fromEntries(K.particles.map((p) => [p, p === 'mist' && wk !== 'fog' ? I * W.mist.beside : from(W.floor.particles)]));
  if (B.ashfall && !particles.rain && !particles.snow) particles.ash = Math.max(particles.ash ?? 0, B.ashfall);
  return {
    floor: plainOf(map.plateau), snowy: BIOME_DEFS[biome].surface.base === 'snow',
    time, biome, weather: wk, intensity: I, T, B, K,
    key: { dir: unit3(T.key.dir), color: T.key.color, intensity: T.key.intensity * lerp(1, K.dim, from(W.floor.light)) },
    fogColor: K.pale ? mixHex(fogColor, RENDER.fog.pale, K.pale * I) : fogColor,
    fogDensity: Math.min(W.maxFogDensity, RENDER.fog.density * (map.plateau ? RENDER.fog.above : 1) * B.fogMul * lerp(1, K.fogMul, from(W.floor.light))),
    thicker: B.thicker ?? null,
    wet: clamp(k(K.wet), 0, 1),
    snow: clamp(Math.max(k(K.snow), B.snowCover ?? 0, B.settled?.amount ?? 0), 0, 1),
    cloud: k(K.cloud),
    cloudy,
    heaps: map.weather?.open ? 0 : K.heaps,
    stars: T.stars * lerp(1, K.stars, from(W.floor.stars)),
    aurora: T.aurora * B.aurora * (1 - cloudy * OVERCAST.aurora),
    wind: [wind[0] * K.wind, wind[1] * K.wind],
    particles,
    fires: B.fires.map((f) => f * (1 - cloudy * OVERCAST.fires)),
  };
}

/** Per-surface palette (sRGB 0..255 a/b colours and material numbers) with the biome's overrides applied. */
export function surfacePalette(look) {
  return SURFACE.map((name) => {
    const s = { ...RENDER.terrain.surfaces[name], ...(look.B.palette[name] || {}) };
    return { name, ...s, A: channels(s.a), B: channels(s.b) };
  });
}
