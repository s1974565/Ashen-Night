import type * as Three from 'three';
import * as THREE from 'three';
import { SURFACE } from '../../config/index.ts';

/** Linear RGB triple (as array) from a CSS colour, optionally scaled. */
export const rgb = (hex: Three.ColorRepresentation, gain = 1) => new THREE.Color(hex).multiplyScalar(gain).toArray();
/** The CSS colour a share k of the way from a to b. */
export const blend = (first: Three.ColorRepresentation, second: Three.ColorRepresentation, share: number) => `#${new THREE.Color(first).lerp(new THREE.Color(second), share).getHexString()}`;
export const rand = (first: number, second: number) => first + Math.random() * (second - first);
export const pick = (radius: readonly number[]) => rand(radius[0], radius[1]);
/** Stable pseudo-random 0..1 from a number (for visuals that must not flicker between frames). */
export const hash = (amount: number) => {
  const sine = Math.sin(amount * 127.1 + 311.7) * 43758.5453;
  return sine - Math.floor(sine);
};
/** Whole number of emissions for a fractional expectation n (the fraction emits by chance), so low rates stay true at any frame rate. */
export const emits = (amount: number) => (amount > 0 ? Math.floor(amount) + (Math.random() < amount % 1 ? 1 : 0) : 0);
/** Rounded count, never below min. */
export const count = (amount: number, min = 0) => Math.max(min, Math.round(amount));
/** At most `rate` a second, `burst` at once: returns take(now), true while there is room. */
export function budget([rate, burst]: readonly number[]) {
  let left = burst, last = 0;
  return (now: number) => {
    left = Math.min(burst, left + Math.max(0, now - last) * rate);
    last = now;
    if (left < 1) return false;
    left--;
    return true;
  };
}
/** Memoizes a one-argument function by its key. */
export const memo = <Key, Value>(fn: (key: Key) => Value) => {
  const cache = new Map<Key, Value>();
  return (key: Key) => {
    if (!cache.has(key)) cache.set(key, fn(key));
    return cache.get(key)!;
  };
};
/** Particle floor that never clips. */
export const NO_FLOOR = -1e5;
/** Surfaces that splash instead of throwing dust. */
export const WET = new Set(['shallow', 'water']);
/** Surface name for an id from map.surface (config/world/catalog.ts SURFACE). */
export const surfaceName = (id: number) => SURFACE[id] || 'ash';

/** Takes the leading items of a list that are due, in order, and hands each to fn. */
export function drain<Item>(list: Item[], due: (item: Item) => boolean, fn: (item: Item) => void) {
  let amount = 0;
  while (amount < list.length && due(list[amount])) fn(list[amount++]);
  if (amount) list.splice(0, amount);
}
