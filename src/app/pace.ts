// How long loading takes on this machine: the last times of each kind are kept, and the next one probably takes as long as the longest of them.
import { GAME, LOADING } from '../config/index.ts';
import { clamp } from '../core/math.ts';
import { load, store } from '../core/storage.ts';

type Pace = Partial<Record<'drop' | 'redraw', number | number[]>>;

const { key, first, least, most, kept } = LOADING.pace, KEY = GAME.saveKey + key;
const timesOf = (kind: keyof Pace) => [load<Pace>(KEY)?.[kind]].flat().filter((time): time is number => Number.isFinite(time));

/** ms that a loading of this kind ('drop' | 'redraw') will probably take. */
export function expectedTime(kind: keyof Pace) {
  const times = timesOf(kind);
  return times.length ? clamp(Math.max(...times), least, most) : first;
}

export function noteTime(kind: keyof Pace, ms: number) { store(KEY, { ...load<Pace>(KEY), [kind]: [Math.round(ms), ...timesOf(kind)].slice(0, kept) }); }
