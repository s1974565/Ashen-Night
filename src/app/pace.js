// How long loading takes on this machine: the last times of each kind are kept, and the next one probably takes as long as the longest of them.
import { GAME, LOADING } from '../config/index.js';
import { clamp } from '../core/math.js';
import { load, store } from '../core/storage.js';

const { key, first, least, most, kept } = LOADING.pace, KEY = GAME.saveKey + key;
const timesOf = (kind) => [load(KEY)?.[kind]].flat().filter(Number.isFinite);

/** ms that a loading of this kind ('drop' | 'redraw') will probably take. */
export function expectedTime(kind) {
  const times = timesOf(kind);
  return times.length ? clamp(Math.max(...times), least, most) : first;
}

export function noteTime(kind, ms) { store(KEY, { ...load(KEY), [kind]: [Math.round(ms), ...timesOf(kind)].slice(0, kept) }); }
