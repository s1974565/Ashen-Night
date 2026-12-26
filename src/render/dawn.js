// The light of a night's end: over RENDER.dawn.seconds sky, sun, fill light, haze and fog turn from the map's look toward an early
// dawn. Nothing is rebuilt: every value a look sets lives in a uniform, colour or light, so the scene takes on both looks once while
// it is loaded and only the numbers in between are written later. The sun is not the moon: the key light sinks to nothing, moves
// over to the east and comes up again.
import { RENDER } from '../config/index.js';
import { lerp, smoothstep } from '../core/math.js';
import { resolveLook } from './look.js';

const D = RENDER.dawn;

/** How a value gets from the night's to the dawn's: straight over, down to 0 and up again, or at once while the key light is out. */
const WAYS = {
  blend: (a, b, k) => lerp(a, b, k),
  dip: (a, b, k) => (k < 0.5 ? a * (1 - 2 * k) : b * (2 * k - 1)),
  swap: (a, b, k) => (k < 0.5 ? a : b),
};
/** A value that belongs to the look: `keys` of an object, and the way it goes. */
export const dial = (at, keys, way = 'blend') => ({ at, keys: keys.split(' '), way });
export const colorDial = (color, way) => dial(color, 'r g b', way);

/** The dawn after a map's night: its weather and biome under the light of RENDER.dawn, the moon still where it was but pale. */
function dawnLook(map, night) {
  const look = resolveLook(map, D.look), { moon } = night.T;
  return { ...look, T: { ...look.T, moon: { ...moon, intensity: moon.intensity * D.moon, halo: 0 } } };
}

/**
 * dials: every value a look sets; apply(look) sets them; turned(): the key light has a new direction.
 * Returns {measure(map, look): once per map, leaves `look` applied; update(world.dawn): every frame}.
 */
export function createDawn({ dials, apply, turned }) {
  const values = dials.flatMap(({ at, keys, way }) => keys.map((key) => ({ at, key, mix: WAYS[way], night: 0, dawn: 0 })));
  const note = (when) => { for (const v of values) v[when] = v.at[v.key]; };
  let shown = 0;

  function show(k) {
    for (const v of values) v.at[v.key] = v.mix(v.night, v.dawn, k);
    if (k < 0.5 !== shown < 0.5) turned();
    shown = k;
  }

  return {
    measure(map, look) {
      apply(dawnLook(map, look));
      note('dawn');
      apply(look);
      note('night');
      shown = 0;
    },
    update(dawn) {
      const k = dawn ? smoothstep(0, D.seconds, dawn.t) : 0;
      if (k !== shown) show(k);
    },
  };
}
