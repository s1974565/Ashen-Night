// The worlds a scenario can be staged on: a night, a free-play map, or a hand-made one (the sample map, or the same flat and empty).
import { createWorld } from '../../../src/sim/world.ts';
import { finalizeMap } from '../../../src/sim/terrain.ts';
import { SURFACE_ID } from '../../../src/config/index.ts';
import { makeSampleMap } from '../../fixtures/sample-map.js';
import { query, number, freePlay } from '../../lib/scene.js';

const CLEAR = { kind: 'clear', intensity: 0, wind: [18, 6] };
const LOADOUT = ['barrage', 'cluster', 'napalm', 'emp'];

/** The sample map without anything on it, level, all of one surface. */
function flatMap(options) {
  const map = makeSampleMap(options);
  map.height.data.fill(0);
  map.surface.data.fill(SURFACE_ID[query.get('ground') || 'dirt']);
  for (const things of ['water', 'roads', 'bridges', 'zones', 'obstacles', 'decor', 'rubble', 'caches']) map[things] = [];
  return map;
}

const HAND_MADE = { flat: flatMap, sample: makeSampleMap };

/** The map the game would make of the same options and seed. */
const freePlayWorld = (skirmish, seed) => createWorld('skirmish', { skirmish, seed, loadout: LOADOUT });

/** A scenario's `map` or `mission`, `look` ({ biome, weather, time }) and `edit(map)` say what it wants; ?map= and the look parameters win. */
export function stageWorld({ map: usual = 'flat', mission, look = {}, edit }) {
  const spec = query.get('map') || usual, seed = number('seed', 7);
  if (mission || !HAND_MADE[spec]) {
    const world = mission || +spec ? createWorld(mission || +spec, { seed, loadout: LOADOUT }) : freePlayWorld(freePlay(spec), seed);
    applyLook(world.map);
    return world;
  }
  const map = Object.assign(HAND_MADE[spec]({ seed, biome: query.get('biome') || look.biome }), { weather: CLEAR, time: 'night' }, look);
  applyLook(map);
  edit?.(map);
  const world = createWorld('skirmish', { map: finalizeMap(map), seed, loadout: LOADOUT });
  for (const things of ['structures', 'enemies', 'allies']) world[things].length = 0;
  return world;
}

function applyLook(map) {
  map.time = query.get('time') || map.time;
  map.weather = { ...map.weather };
  if (query.has('weather')) Object.assign(map.weather, { kind: query.get('weather'), intensity: 0.7 });
  map.weather.intensity = number('intensity', map.weather.intensity);
}
