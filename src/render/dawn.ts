// The light of a night's end: over RENDER.dawn.seconds sky, sun, fill light, haze and fog turn from the map's look toward an early
// dawn. Nothing is rebuilt: every value a look sets lives in a uniform, colour or light, so the scene takes on both looks once while
// it is loaded and only the numbers in between are written later. The sun is not the moon: the key light sinks to nothing, moves
// over to the east and comes up again.
import type { World } from '../sim/types.ts';
import type { GameMap } from '../sim/terrain.ts';
import type { ResolvedLook } from './types.ts';
import type * as Three from 'three';
import { RENDER } from '../config/index.ts';
import { lerp, smoothstep } from '../core/math.ts';
import { resolveLook } from './look.ts';

interface DawnOptions {
  dials: ReturnType<typeof dial>[];
  apply: (look: ResolvedLook) => void;
  turned: () => void;
}

const dawnConfig = RENDER.dawn;

/** How a value gets from the night's to the dawn's: straight over, down to 0 and up again, or at once while the key light is out. */
const WAYS = {
  blend: (first: number, second: number, share: number) => lerp(first, second, share),
  dip: (first: number, second: number, share: number) => (share < 0.5 ? first * (1 - 2 * share) : second * (2 * share - 1)),
  swap: (first: number, second: number, share: number) => (share < 0.5 ? first : second),
};
/** A value that belongs to the look: `keys` of an object, and the way it goes. */
export const dial = (at: object, keys: string, way: keyof typeof WAYS = 'blend') => ({ at: at as Record<string, number>, keys: keys.split(' '), way });
export const colorDial = (color: Three.Color, way?: keyof typeof WAYS) => dial(color, 'r g b', way);

/** The dawn after a map's night: its weather and biome under the light of RENDER.dawn, the moon still where it was but pale. */
function dawnLook(map: GameMap, night: ResolvedLook) {
  const { moon, env } = night.T;
  return resolveLook(map, {
    ...dawnConfig.look,
    env, // The environment stays baked from the night.
    moon: { ...moon, intensity: moon.intensity * dawnConfig.moon, halo: 0 },
  });
}

/**
 * dials: every value a look sets; apply(look) sets them; turned(): the key light has a new direction.
 * Returns {measure(map, look): once per map, leaves `look` applied; update(world.dawn): every frame}.
 */
export function createDawn({ dials, apply, turned }: DawnOptions) {
  const values = dials.flatMap(({ at, keys, way }) => keys.map((key) => ({ at, key, mix: WAYS[way], night: 0, dawn: 0 })));
  const note = (when: 'night' | 'dawn') => { for (const value of values) value[when] = value.at[value.key]; };
  let shown = 0;

  function show(share: number) {
    for (const value of values) value.at[value.key] = value.mix(value.night, value.dawn, share);
    if (share < 0.5 !== shown < 0.5) turned();
    shown = share;
  }

  return {
    measure(map: GameMap, look: ResolvedLook) {
      apply(dawnLook(map, look));
      note('dawn');
      apply(look);
      note('night');
      shown = 0;
    },
    update(dawn: World['dawn']) {
      const gain = dawn ? smoothstep(0, dawnConfig.seconds, dawn.t) : 0;
      if (gain !== shown) show(gain);
    },
  };
}
