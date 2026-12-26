// For the pages in test/pages: the scene of a world as the game loads it, and the page's query.
import { runSliced } from '../../src/core/tasks.js';

const HOW = { budget: 200 }; // ms: nobody plays here, so long slices are fine

export const query = new URLSearchParams(location.search);
export const number = (key, usual) => (query.has(key) ? Number(query.get(key)) : usual);
export const list = (key) => (query.get(key) || '').split(',').filter(Boolean);

/** What the loader does before the first world: textures and post-processing. Again after renderer.setQuality. */
export const prepare = (renderer) => runSliced(renderer.prepare(), HOW);

/** Builds a world's scene; afterwards renderer.frame(world, …) draws it. Needs prepare(). */
export async function showWorld(renderer, world) {
  for (const [, steps] of renderer.buildScene(world)) await runSliced(steps, HOW);
}

/** biome[:weather[:time[:size[:settlement]]]] as free-play options; the first four as in the game's ?skirmish=. */
export function freePlay(place) {
  const [biome, weather = 'random', time = 'random', size = 'medium', settlement = 'random'] = place.split(':');
  return { biome, settlement, size, weather, time };
}
