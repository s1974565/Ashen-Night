// Resolves a map's look (time of day × biome × weather) into one flat description the sky, lights, ground, water and weather
// read. Pure data: no scene objects.
import type { GameMap } from '../sim/terrain.ts';
import type { ResolvedLook } from './types.ts';
import type { Variant } from '../config/records.ts';
import { BIOME_DEFS, RENDER, SURFACE, BIOMES, WEATHER, TIME_OF_DAY } from '../config/index.ts';
import { clamp, lerp, smoothstep } from '../core/math.ts';
import { plainOf } from '../core/world/plateau.ts';

type TimeLook = typeof RENDER.time[keyof typeof RENDER.time] & { envIntensity?: number };
type BiomeLook = Omit<typeof RENDER.biomes.ashplain, 'skyline' | 'ashfall' | 'palette'> & {
  skyline: 'town' | 'industrial' | 'metro' | null;
  snowCover?: number; ashfall?: number; dark?: boolean; quarry?: boolean;
  strata?: typeof RENDER.places.valley.strata; thicker?: typeof RENDER.places.pit.thicker;
  settled?: typeof RENDER.places.ashvalley.settled & Partial<typeof RENDER.places.pit.settled>;
  growth?: typeof RENDER.places.pit.growth;
  overgrown?: typeof RENDER.places.ashvalley.overgrown;
  palette: Record<string, { a?: number; b?: number; rough?: number }>;
};

const weatherLook = RENDER.weather, OVERCAST = RENDER.sky.overcast;
const times: Record<string, TimeLook> = RENDER.time;
const biomes: Record<string, BiomeLook> = RENDER.biomes;
const places: Record<string, Partial<BiomeLook>> = RENDER.places;
const kinds: Record<string, Variant<typeof weatherLook.kinds[keyof typeof weatherLook.kinds]>> = weatherLook.kinds;
const surfaces: Record<string, typeof RENDER.terrain.surfaces[keyof typeof RENDER.terrain.surfaces]> = RENDER.terrain.surfaces;

/** How much brighter the sky lights the land for an eye that high over it (RENDER.light.aloft). */
export const aloftGain = (up: number, { snowy }: { snowy?: boolean } = {}) => lerp(1, RENDER.light.aloft[snowy ? 3 : 0], smoothstep(RENDER.light.aloft[1], RENDER.light.aloft[2], up));

/** Unit vector of an [x, y, z] array (falls back to straight up). */
export function unit3([x, y, z]: readonly number[]): [number, number, number] {
  const distance = Math.hypot(x, y, z);
  return distance > 1e-6 ? [x / distance, y / distance, z / distance] : [0, 1, 0];
}

/** sRGB hex colour -> [r, g, b] in 0..255. */
export const channels = (hex: number) => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];

/** Lerp two sRGB hex colours channel-wise (t in 0..1). */
function mixHex(first: number, second: number, share: number) {
  const channelsB = channels(second);
  return channels(first).reduce((out, channel, index) => (out << 8) | Math.round(lerp(channel, channelsB[index], share)), 0);
}

/** The light of a time of day with its moon in another place and `gain` times as bright. */
function underMoon(preset: TimeLook, moon: GameMap['moon']) {
  if (!moon) return preset;
  return {
    ...preset,
    key: { ...preset.key, dir: moon.dir, intensity: preset.key.intensity * moon.gain },
    moon: { ...preset.moon, dir: moon.dir },
  };
}

/**
 * The look of a map (under the light of `preset`, shaped like an entry of RENDER.time, instead of its own time's):
 * { time, biome, weather, intensity, T (time preset), B (biome preset), K (weather kind), key {dir, color, intensity},
 * floor (height of the low ground, where the mist lies), fogColor, fogDensity, thicker (haze by the place of the eye) | null, wet, snow (or ash: B.settled), cloud, stars, aurora, snowy (its ground is), wind [x, z], particles {name: 0..1}, fires [4] }.
 */
export function resolveLook(map: GameMap, preset: ReturnType<typeof underMoon> | null = null) {
  const time = TIME_OF_DAY.includes(map.time) ? map.time : 'night';
  const biome = BIOMES.includes(map.biome) ? map.biome : 'ashplain';
  const weather = WEATHER.includes(map.weather?.kind) ? map.weather.kind : 'clear';
  const intensity = clamp(map.weather?.intensity ?? 0.5, 0, 1);
  const lighting = preset ?? underMoon(times[time], map.moon);
  const biomeLook = { ...biomes[biome], ...(map.place && places[map.place]) };
  const weatherKind = kinds[weather];
  const from = (floor: number) => floor + (1 - floor) * intensity; // weather effects scale with intensity, never vanish entirely
  const gain = (value: number) => value * from(weatherLook.floor.effect);
  const wind = map.weather?.wind || weatherLook.defaultWind;
  const fogColor = mixHex(biomeLook.fog, lighting.fog, RENDER.fog.timeMix);
  const cloudy = clamp(gain(weatherKind.cloud) * weatherLook.overcastGain, 0, 1);
  const particles = Object.fromEntries(weatherKind.particles.map((particle) => [
    particle, particle === 'mist' && weather !== 'fog' ? intensity * weatherLook.mist.beside : from(weatherLook.floor.particles),
  ]));
  if (biomeLook.ashfall && !particles.rain && !particles.snow) particles.ash = Math.max(particles.ash ?? 0, biomeLook.ashfall);
  return {
    floor: plainOf(map.plateau), snowy: BIOME_DEFS[biome].surface.base === 'snow',
    time, biome, weather, intensity, T: lighting, B: biomeLook, K: weatherKind,
    key: { dir: unit3(lighting.key.dir), color: lighting.key.color, intensity: lighting.key.intensity * lerp(1, weatherKind.dim, from(weatherLook.floor.light)) },
    fogColor: weatherKind.pale ? mixHex(fogColor, RENDER.fog.pale, weatherKind.pale * intensity) : fogColor,
    fogDensity: Math.min(
      weatherLook.maxFogDensity,
      RENDER.fog.density * (map.plateau ? RENDER.fog.above : 1) * biomeLook.fogMul * lerp(1, weatherKind.fogMul, from(weatherLook.floor.light))
    ),
    thicker: biomeLook.thicker ?? null,
    wet: clamp(gain(weatherKind.wet), 0, 1),
    snow: clamp(Math.max(gain(weatherKind.snow), biomeLook.snowCover ?? 0, biomeLook.settled?.amount ?? 0), 0, 1),
    cloud: gain(weatherKind.cloud),
    cloudy,
    heaps: map.weather?.open ? 0 : weatherKind.heaps,
    stars: lighting.stars * lerp(1, weatherKind.stars, from(weatherLook.floor.stars)),
    aurora: lighting.aurora * biomeLook.aurora * (1 - cloudy * OVERCAST.aurora),
    wind: [wind[0] * weatherKind.wind, wind[1] * weatherKind.wind],
    particles,
    fires: biomeLook.fires.map((fire) => fire * (1 - cloudy * OVERCAST.fires)),
  };
}

/** Per-surface palette (sRGB 0..255 a/b colours and material numbers) with the biome's overrides applied. */
export function surfacePalette(look: ResolvedLook) {
  return SURFACE.map((name) => {
    const palette = { ...surfaces[name], ...look.B.palette[name] };
    return { name, ...palette, A: channels(palette.a), B: channels(palette.b) };
  });
}
