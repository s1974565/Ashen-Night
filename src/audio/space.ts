// Acoustic space: generated impulse responses per kind of place, and a listener-side read of the world that decides
// which space we are in (open plain, forest, town street, city canyon, industrial hall, frost), how enclosed it is,
// what is nearby (water, trees, roofs, zone) and whether a shot-blocking obstacle sits between listener and a source.
import type { Environment, Sound, Engine } from './types.ts';
import type { GameMap, Obstacle, Zone } from '../sim/terrain.ts';
import type { Recipe, Recipes } from './synth.ts';
import type { Modes } from './dsp.ts';
import type { World } from '../sim/types.ts';
import { SURFACE, OBSTACLE_SHAPES } from '../config/world/catalog.ts';
import { lineOfSight, surfaceAt } from '../sim/terrain.ts';
import { clamp, TAU } from '../core/math.ts';
import { Biquad, addBurst } from './dsp.ts';

const WATERY = new Set(['water', 'shallow']);

/** Stereo impulse response: two-band exponential tail (rt60 low/high), early reflections, flutter and metallic combs. */
interface Impulse {
  seconds: number; split: number; top: number; rtLow: number; rtHigh: number;
  predelay: number; build: number; density: number; bright: number; spread: number;
  early: Modes; combs?: Modes; flutter?: { period: number; count: number; gain: number; f: number };
}
function impulse(profile: Impulse): Recipe {
  return {
    seconds: profile.seconds, channels: 2, peak: null,
    make(channels, sampleRate, random) {
      const sampleCount = channels[0].length;
      channels.forEach((samples, ch) => {
        const lo = new Biquad(sampleRate).set('lp', profile.split, 0.6), hi = new Biquad(sampleRate).set('hp', profile.split, 0.6);
        const air = new Biquad(sampleRate).set('lp', profile.top, 0.5);
        const kLo = Math.log(1000) / (profile.rtLow * sampleRate), kHi = Math.log(1000) / (profile.rtHigh * sampleRate);
        const pre = Math.floor(profile.predelay * sampleRate), build = Math.max(1, Math.floor(profile.build * sampleRate));
        for (let index = pre; index < sampleCount; index++) {
          const elapsed = index - pre;
          const dens = profile.density >= 1 || random.next01() < profile.density ? 1 / Math.sqrt(Math.min(1, profile.density)) : 0;
          const whiteSample = random() * dens;
          const ramp = elapsed < build ? elapsed / build : 1;
          samples[index] = air.run(lo.run(whiteSample) * Math.exp(-elapsed * kLo) + hi.run(whiteSample) * Math.exp(-elapsed * kHi) * profile.bright) * ramp;
        }
        for (const [time, levelGain, frequency] of profile.early) {
          const jitter = (ch ? 1 : -1) * profile.spread * random.next01();
          addBurst(samples, sampleRate, time + jitter, { type: 'lp', f: frequency, q: 0.5, attack: 0.0005, decay: 0.004, gain: levelGain, gen: random });
        }
        if (profile.flutter) {
          const { period, count, gain, f: frequency } = profile.flutter;
          for (let factor = 1; factor <= count; factor++) {
            addBurst(samples, sampleRate, profile.predelay + factor * period * (1 + 0.03 * random()), {
              type: 'bp', f: frequency, q: 0.7, attack: 0.0005, decay: 0.003, gain: gain * 0.8 ** factor, gen: random,
            });
          }
        }
        if (profile.combs) {
          const dry = samples.slice();
          for (const [ms, fb, levelGain] of profile.combs) {
            const delayFrames = Math.max(1, Math.floor(ms * (ch ? 1.031 : 1) * sampleRate / 1000)), buffer = new Float32Array(delayFrames);
            for (let index = 0, offset = 0; index < sampleCount; index++, offset = (offset + 1) % delayFrames) {
              const y = dry[index] + buffer[offset] * fb;
              buffer[offset] = y;
              samples[index] += y * levelGain;
            }
          }
        }
      });
      // unit energy, so SOUND.envs[*].wet sets the reverb level directly
      let energy = 0;
      for (const samples of channels) for (let index = 0; index < sampleCount; index++) energy += samples[index] * samples[index];
      const factor = 1 / Math.sqrt(energy / 2 || 1);
      for (const samples of channels) for (let index = 0; index < sampleCount; index++) samples[index] *= factor;
    },
  };
}

/** Generated impulse responses, one per acoustic space (SOUND.envs names them). */
export const SPACE_SAMPLES: Recipes = {
  // open ash plain: short sparse diffuse tail, then late echoes rolling back off the hills around the arena
  irOpen: impulse({ seconds: 3.2, rtLow: 1.6, rtHigh: 0.5, split: 600, top: 5000, bright: 0.5, predelay: 0.02, build: 0.06, density: 0.35,
    spread: 0.04, early: [[0.32, 0.5, 900], [0.61, 0.38, 700], [1.05, 0.3, 500], [1.6, 0.18, 400]] }),
  // forest: dense high scatter from trunks and leaves, quick low end
  irForest: impulse({ seconds: 1.8, rtLow: 0.8, rtHigh: 1.1, split: 900, top: 9000, bright: 1.1, predelay: 0.008, build: 0.03, density: 1,
    spread: 0.01, early: [[0.012, 0.7, 6000], [0.023, 0.5, 5000], [0.037, 0.45, 4000], [0.055, 0.35, 3500]] }),
  // town street: house fronts both sides, clear slapback, medium tail
  irTown: impulse({ seconds: 2.4, rtLow: 1.5, rtHigh: 0.9, split: 700, top: 7000, bright: 0.8, predelay: 0.012, build: 0.02, density: 1,
    spread: 0.006, early: [[0.028, 0.9, 5000], [0.047, 0.7, 4000], [0.071, 0.55, 3500], [0.11, 0.4, 3000]],
    flutter: { period: 0.052, count: 6, gain: 0.35, f: 2200 } }),
  // city canyon: tall facades, dense long tail and flutter between parallel walls
  irCity: impulse({ seconds: 3.4, rtLow: 2.6, rtHigh: 1.5, split: 650, top: 7500, bright: 0.85, predelay: 0.016, build: 0.035, density: 1,
    spread: 0.008, early: [[0.035, 0.9, 5000], [0.064, 0.75, 4500], [0.098, 0.6, 3800], [0.15, 0.5, 3000], [0.23, 0.35, 2500]],
    flutter: { period: 0.083, count: 10, gain: 0.45, f: 1800 } }),
  // industrial yard / mine hall: long, dark, metallic ringing from tanks, sheds and pipes
  irHall: impulse({ seconds: 4, rtLow: 3.4, rtHigh: 1.6, split: 500, top: 6000, bright: 0.7, predelay: 0.02, build: 0.05, density: 1,
    spread: 0.01, early: [[0.042, 0.8, 3000], [0.09, 0.6, 2500], [0.16, 0.45, 2000]],
    combs: [[11.3, 0.72, 0.06], [17.9, 0.68, 0.05], [23.7, 0.64, 0.04]] }),
  // frost: hard frozen ground and ice walls, bright thin long tail
  irFrost: impulse({ seconds: 3.4, rtLow: 2.0, rtHigh: 1.9, split: 800, top: 12000, bright: 1.25, predelay: 0.03, build: 0.04, density: 0.6,
    spread: 0.03, early: [[0.21, 0.45, 6000], [0.48, 0.32, 5000], [0.9, 0.22, 4000]] }),
};

/**
 * Listener-side world reader. update() refreshes `state` a few times a second.
 */
export function createSpace(engine: Engine, sound: Sound) {
  const acoustics = sound.acoustics;
  let world: World | null = null, map: GameMap | null = null, rev = -1, nextAt = 0, occAt = 0;
  let grid: { c: number; x0: number; y0: number; cols: number; rows: number; mass: Float32Array; trees: Float32Array };
  let byId = new Map<Obstacle['id'], Obstacle>(), pending: Environment | null = null;
  const occCache = new Map<number, boolean>();
  const state = {
    env: 'open' as Environment, openness: 1, density: 0, trees: 0, water: 0, roofs: 0, zoneKind: null as string | null,
    biome: 'ashplain', weather: 'clear', intensity: 0, wind: 0, time: 'night', surface: 'ash',
  };

  function setWorld(scene: World | null) {
    world = scene;
    map = scene?.map || null;
    rev = -1;
    occCache.clear();
    if (!map) { engine.setOcclusion(null); return; }
    state.biome = map.biome || 'ashplain';
    state.weather = map.weather?.kind || 'clear';
    state.intensity = map.weather?.intensity ?? (state.weather === 'clear' ? 0 : 0.6);
    state.wind = Math.hypot(...(map.weather?.wind || [0, 0]));
    state.time = map.time || 'night';
    engine.setOcclusion(map.index ? occluded : null);
    rebuild();
    nextAt = 0;
  }

  /** Coarse grid of built mass (footprint × height) and tree counts, rebuilt when the map changes. */
  function rebuild() {
    if (!map || !world) return;
    rev = map.rev ?? 0;
    byId = new Map();
    const cellSize = acoustics.cell, x0 = -acoustics.margin, y0 = -acoustics.margin;
    const cols = Math.ceil(((map.arena?.w ?? world.arena.w) + 2 * acoustics.margin) / cellSize), rows = Math.ceil(((map.arena?.h ?? world.arena.h) + 2 * acoustics.margin) / cellSize);
    grid = { c: cellSize, x0, y0, cols, rows, mass: new Float32Array(cols * rows), trees: new Float32Array(cols * rows) };
    for (const obstacle of map.obstacles || []) {
      byId.set(obstacle.id, obstacle);
      if (obstacle.dead || obstacle.hp <= 0) continue;
      const col = Math.floor((obstacle.x - x0) / cellSize), row = Math.floor((obstacle.y - y0) / cellSize);
      if (col < 0 || row < 0 || col >= cols || row >= rows) continue;
      const index = row * cols + col;
      if (obstacle.kind === 'tree' || obstacle.kind === 'bush') { grid.trees[index] += 1; continue; }
      const area = (OBSTACLE_SHAPES[obstacle.kind as keyof typeof OBSTACLE_SHAPES] === 'box' || obstacle.shape === 'box') ? 4 * (obstacle.hw || 10) * (obstacle.hh || 10) : Math.PI * (obstacle.r || 10) ** 2;
      grid.mass[index] += area * clamp((obstacle.height || 20) / acoustics.tall, 0.1, 2);
    }
  }

  function sum(values: Float32Array, x: number, y: number, radius: number) {
    const { c: cellSize, x0, y0, cols, rows } = grid;
    const c0 = Math.max(0, Math.floor((x - radius - x0) / cellSize)), c1 = Math.min(cols - 1, Math.floor((x + radius - x0) / cellSize));
    const r0 = Math.max(0, Math.floor((y - radius - y0) / cellSize)), r1 = Math.min(rows - 1, Math.floor((y + radius - y0) / cellSize));
    let total = 0;
    for (let row = r0; row <= r1; row++) for (let col = c0; col <= c1; col++) total += values[row * cols + col];
    return total;
  }

  function zoneAt(x: number, y: number) {
    if (!map) return null;
    let best = null;
    for (const z of map.zones || []) {
      const distance = Math.hypot(z.x - x, z.y - y);
      if (distance < z.r && (!best || z.r < best.r)) best = z;
    }
    return best;
  }

  function waterNear(x: number, y: number) {
    if (!map?.surface) return 0;
    let index = 0;
    const waterRadius = acoustics.waterRadius;
    for (let stepIndex = 0; stepIndex < 8; stepIndex++) {
      const angle = (stepIndex / 8) * TAU;
      if (WATERY.has(SURFACE[surfaceAt(map, x + Math.cos(angle) * waterRadius, y + Math.sin(angle) * waterRadius)])) index++;
      if (WATERY.has(SURFACE[surfaceAt(map, x + Math.cos(angle) * waterRadius * 0.45, y + Math.sin(angle) * waterRadius * 0.45)])) index += 1.5;
    }
    return clamp(index / 10, 0, 1);
  }

  /** Classify the listener's surroundings into one of SOUND.envs and push it to the engine. */
  function classify() {
    const { x, y } = engine.L;
    const area = Math.PI * acoustics.radius * acoustics.radius;
    state.density = clamp(sum(grid.mass, x, y, acoustics.radius) / area / acoustics.denseFrac, 0, 1.5);
    state.trees = clamp(sum(grid.trees, x, y, acoustics.radius) / acoustics.forestTrees, 0, 1.5);
    state.roofs = clamp(sum(grid.mass, x, y, acoustics.radius * 0.6) / (area * 0.36) / acoustics.denseFrac, 0, 1);
    const z = zoneAt(x, y);
    state.zoneKind = z?.kind || null;
    state.water = waterNear(x, y);
    state.surface = SURFACE[surfaceAt(map!, x, y)] || 'ash';
    const kind = state.zoneKind, biome = state.biome;
    let environment: Environment = 'open';
    if (biome === 'frost' && state.density < 0.5) environment = 'frost';
    else if (state.density > acoustics.cityFrom || (biome === 'metro' && state.density > acoustics.townFrom)) environment = 'city';
    else if ((kind === 'industrial' || kind === 'mining' || biome === 'industrial') && state.density > acoustics.hallFrom) environment = 'hall';
    else if (state.density > acoustics.townFrom) environment = 'town';
    else if (state.trees > acoustics.forestFrom || kind === 'forest') environment = 'forest';
    else if (kind === 'canyon') environment = 'town'; // rock walls: a slap close by
    if (environment !== state.env && environment !== pending) { pending = environment; return; } // a new space must hold for two reads
    pending = null;
    state.env = environment;
    state.openness = clamp(1 - state.density / acoustics.cityFrom, 0, 1);
    engine.setEnv(environment, state.openness);
  }

  /** True when a shot-blocking obstacle stands between the listener and (x, y); cached briefly per coarse cell. */
  function occluded(x: number, y: number) {
    const now = engine.ac.currentTime;
    if (now - occAt > acoustics.occlusionCache) { occCache.clear(); occAt = now; }
    const key = (Math.round(x / acoustics.occlusionCell) * 4099 + Math.round(y / acoustics.occlusionCell)) | 0;
    let value = occCache.get(key);
    if (value === undefined) {
      value = !lineOfSight(map!, engine.L.x, engine.L.y, x, y, engine.L.z);
      occCache.set(key, value);
    }
    return value;
  }

  return {
    state, setWorld,
    /** Obstacle by id (for styles and materials of hit/collapse events). */
    obstacle: (id: Obstacle['id']) => byId.get(id),
    /** Surface name under a point (footsteps without a surface field). */
    surfaceAt: (x: number, y: number) => (map ? SURFACE[surfaceAt(map, x, y)] : null),
    update() {
      if (!map) return;
      const now = engine.ac.currentTime;
      if ((map.rev ?? 0) !== rev) { rebuild(); occCache.clear(); }
      if (now < nextAt) return;
      nextAt = now + acoustics.every;
      occCache.clear();
      classify();
    },
    setZone(kind: Zone['kind']) { state.zoneKind = kind; nextAt = 0; },
  };
}
