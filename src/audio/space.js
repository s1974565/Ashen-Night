// Acoustic space: generated impulse responses per kind of place, and a listener-side read of the world that decides
// which space we are in (open plain, forest, town street, city canyon, industrial hall, frost), how enclosed it is,
// what is nearby (water, trees, roofs, zone) and whether a shot-blocking obstacle sits between listener and a source.
import { SURFACE, OBSTACLE_SHAPES } from '../config/catalog.js';
import { lineOfSight, surfaceAt } from '../sim/terrain.js';
import { clamp, TAU } from '../core/math.js';
import { Biquad, addBurst } from './dsp.js';

const WATERY = new Set(['water', 'shallow']);

/** Stereo impulse response: two-band exponential tail (rt60 low/high), early reflections, flutter and metallic combs. */
function impulse(p) {
  return {
    seconds: p.seconds, channels: 2, peak: null,
    make(chs, sr, rnd) {
      const n = chs[0].length;
      chs.forEach((d, ch) => {
        const lo = new Biquad(sr).set('lp', p.split, 0.6), hi = new Biquad(sr).set('hp', p.split, 0.6);
        const air = new Biquad(sr).set('lp', p.top, 0.5);
        const kLo = Math.log(1000) / (p.rtLow * sr), kHi = Math.log(1000) / (p.rtHigh * sr);
        const pre = Math.floor(p.predelay * sr), build = Math.max(1, Math.floor(p.build * sr));
        for (let i = pre; i < n; i++) {
          const k = i - pre;
          const dens = p.density >= 1 || rnd.next01() < p.density ? 1 / Math.sqrt(Math.min(1, p.density)) : 0;
          const w = rnd() * dens;
          const ramp = k < build ? k / build : 1;
          d[i] = air.run(lo.run(w) * Math.exp(-k * kLo) + hi.run(w) * Math.exp(-k * kHi) * p.bright) * ramp;
        }
        for (const [t, g, f] of p.early) {
          const jitter = (ch ? 1 : -1) * p.spread * rnd.next01();
          addBurst(d, sr, t + jitter, { type: 'lp', f, q: 0.5, attack: 0.0005, decay: 0.004, gain: g, gen: rnd });
        }
        if (p.flutter) {
          const { period, count, gain, f } = p.flutter;
          for (let k = 1; k <= count; k++) {
            addBurst(d, sr, p.predelay + k * period * (1 + 0.03 * rnd()), {
              type: 'bp', f, q: 0.7, attack: 0.0005, decay: 0.003, gain: gain * 0.8 ** k, gen: rnd,
            });
          }
        }
        if (p.combs) {
          const dry = d.slice();
          for (const [ms, fb, g] of p.combs) {
            const L = Math.max(1, Math.floor(ms * (ch ? 1.031 : 1) * sr / 1000)), buf = new Float32Array(L);
            for (let i = 0, j = 0; i < n; i++, j = (j + 1) % L) {
              const y = dry[i] + buf[j] * fb;
              buf[j] = y;
              d[i] += y * g;
            }
          }
        }
      });
      // unit energy, so SOUND.envs[*].wet sets the reverb level directly
      let e = 0;
      for (const d of chs) for (let i = 0; i < n; i++) e += d[i] * d[i];
      const k = 1 / Math.sqrt(e / 2 || 1);
      for (const d of chs) for (let i = 0; i < n; i++) d[i] *= k;
    },
  };
}

/** Generated impulse responses, one per acoustic space (SOUND.envs names them). */
export const SPACE_SAMPLES = {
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
 * @param {ReturnType<import('./engine.js').createEngine>} engine
 * @param {typeof import('../config/audio.js').SOUND} S
 */
export function createSpace(engine, S) {
  const A = S.acoustics;
  let world = null, map = null, rev = -1, grid = null, byId = new Map(), nextAt = 0, occCache = new Map(), occAt = 0, pending = null;
  const state = {
    env: 'open', openness: 1, density: 0, trees: 0, water: 0, roofs: 0, zone: null, zoneKind: null,
    biome: 'ashplain', weather: 'clear', intensity: 0, wind: 0, time: 'night', surface: 'ash',
  };

  function setWorld(w) {
    world = w;
    map = w?.map || null;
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
    rev = map.rev ?? 0;
    byId = new Map();
    const c = A.cell, x0 = -A.margin, y0 = -A.margin;
    const cols = Math.ceil(((map.arena?.w ?? world.arena.w) + 2 * A.margin) / c), rows = Math.ceil(((map.arena?.h ?? world.arena.h) + 2 * A.margin) / c);
    grid = { c, x0, y0, cols, rows, mass: new Float32Array(cols * rows), trees: new Float32Array(cols * rows) };
    for (const o of map.obstacles || []) {
      byId.set(o.id, o);
      if (o.dead || o.hp <= 0) continue;
      const col = Math.floor((o.x - x0) / c), row = Math.floor((o.y - y0) / c);
      if (col < 0 || row < 0 || col >= cols || row >= rows) continue;
      const i = row * cols + col;
      if (o.kind === 'tree' || o.kind === 'bush') { grid.trees[i] += 1; continue; }
      const area = (OBSTACLE_SHAPES[o.kind] === 'box' || o.shape === 'box') ? 4 * (o.hw || 10) * (o.hh || 10) : Math.PI * (o.r || 10) ** 2;
      grid.mass[i] += area * clamp((o.height || 20) / A.tall, 0.1, 2);
    }
  }

  function sum(arr, x, y, r) {
    const { c, x0, y0, cols, rows } = grid;
    const c0 = Math.max(0, Math.floor((x - r - x0) / c)), c1 = Math.min(cols - 1, Math.floor((x + r - x0) / c));
    const r0 = Math.max(0, Math.floor((y - r - y0) / c)), r1 = Math.min(rows - 1, Math.floor((y + r - y0) / c));
    let s = 0;
    for (let row = r0; row <= r1; row++) for (let col = c0; col <= c1; col++) s += arr[row * cols + col];
    return s;
  }

  function zoneAt(x, y) {
    let best = null;
    for (const z of map.zones || []) {
      const d = Math.hypot(z.x - x, z.y - y);
      if (d < z.r && (!best || z.r < best.r)) best = z;
    }
    return best;
  }

  function waterNear(x, y) {
    if (!map.surface) return 0;
    let n = 0;
    const R = A.waterRadius;
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * TAU;
      if (WATERY.has(SURFACE[surfaceAt(map, x + Math.cos(a) * R, y + Math.sin(a) * R)])) n++;
      if (WATERY.has(SURFACE[surfaceAt(map, x + Math.cos(a) * R * 0.45, y + Math.sin(a) * R * 0.45)])) n += 1.5;
    }
    return clamp(n / 10, 0, 1);
  }

  /** Classify the listener's surroundings into one of SOUND.envs and push it to the engine. */
  function classify() {
    const { x, y } = engine.L;
    const area = Math.PI * A.radius * A.radius;
    state.density = clamp(sum(grid.mass, x, y, A.radius) / area / A.denseFrac, 0, 1.5);
    state.trees = clamp(sum(grid.trees, x, y, A.radius) / A.forestTrees, 0, 1.5);
    state.roofs = clamp(sum(grid.mass, x, y, A.radius * 0.6) / (area * 0.36) / A.denseFrac, 0, 1);
    const z = zoneAt(x, y);
    state.zone = z?.name || null;
    state.zoneKind = z?.kind || null;
    state.water = waterNear(x, y);
    state.surface = SURFACE[surfaceAt(map, x, y)] || 'ash';
    const kind = state.zoneKind, b = state.biome;
    let env = 'open';
    if (b === 'frost' && state.density < 0.5) env = 'frost';
    else if (state.density > A.cityFrom || (b === 'metro' && state.density > A.townFrom)) env = 'city';
    else if ((kind === 'industrial' || kind === 'mining' || b === 'industrial') && state.density > A.hallFrom) env = 'hall';
    else if (state.density > A.townFrom) env = 'town';
    else if (state.trees > A.forestFrom || kind === 'forest') env = 'forest';
    else if (kind === 'canyon') env = 'town'; // rock walls: a slap close by
    if (env !== state.env && env !== pending) { pending = env; return; } // a new space must hold for two reads
    pending = null;
    state.env = env;
    state.openness = clamp(1 - state.density / A.cityFrom, 0, 1);
    engine.setEnv(env, state.openness);
  }

  /** True when a shot-blocking obstacle stands between the listener and (x, y); cached briefly per coarse cell. */
  function occluded(x, y) {
    const now = engine.ac.currentTime;
    if (now - occAt > A.occlusionCache) { occCache.clear(); occAt = now; }
    const key = (Math.round(x / A.occlusionCell) * 4099 + Math.round(y / A.occlusionCell)) | 0;
    let v = occCache.get(key);
    if (v === undefined) {
      v = !lineOfSight(map, engine.L.x, engine.L.y, x, y, engine.L.z);
      occCache.set(key, v);
    }
    return v;
  }

  return {
    state, setWorld,
    /** Obstacle by id (for styles and materials of hit/collapse events). */
    obstacle: (id) => byId.get(id),
    /** Surface name under a point (footsteps without a surface field). */
    surfaceAt: (x, y) => (map ? SURFACE[surfaceAt(map, x, y)] : null),
    update() {
      if (!map) return;
      const now = engine.ac.currentTime;
      if ((map.rev ?? 0) !== rev) { rebuild(); occCache.clear(); }
      if (now < nextAt) return;
      nextAt = now + A.every;
      occCache.clear();
      classify();
    },
    setZone(kind, name) { state.zoneKind = kind; state.zone = name; nextAt = 0; },
  };
}
