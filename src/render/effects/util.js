import * as THREE from 'three';
import { SURFACE } from '../../config/index.js';

/** Linear RGB triple (as array) from a CSS colour, optionally scaled. */
export const rgb = (hex, k = 1) => new THREE.Color(hex).multiplyScalar(k).toArray();
/** The CSS colour a share k of the way from a to b. */
export const blend = (a, b, k) => `#${new THREE.Color(a).lerp(new THREE.Color(b), k).getHexString()}`;
export const rand = (a, b) => a + Math.random() * (b - a);
export const pick = (r) => rand(r[0], r[1]);
/** Stable pseudo-random 0..1 from a number (for visuals that must not flicker between frames). */
export const hash = (n) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};
/** Whole number of emissions for a fractional expectation n (the fraction emits by chance), so low rates stay true at any frame rate. */
export const emits = (n) => (n > 0 ? Math.floor(n) + (Math.random() < n % 1 ? 1 : 0) : 0);
/** Rounded count, never below min. */
export const count = (n, min = 0) => Math.max(min, Math.round(n));
/** At most `rate` a second, `burst` at once: returns take(now), true while there is room. */
export function budget([rate, burst]) {
  let left = burst, last = 0;
  return (now) => {
    left = Math.min(burst, left + Math.max(0, now - last) * rate);
    last = now;
    if (left < 1) return false;
    left--;
    return true;
  };
}
/** Memoizes a one-argument function by its key. */
export const memo = (fn) => {
  const m = new Map();
  return (key) => {
    if (!m.has(key)) m.set(key, fn(key));
    return m.get(key);
  };
};
/** Particle floor that never clips. */
export const NO_FLOOR = -1e5;
/** Surfaces that splash instead of throwing dust. */
export const WET = new Set(['shallow', 'water']);
/** Surface name for an id from map.surface (config/catalog.js SURFACE). */
export const surfaceName = (id) => SURFACE[id] || 'ash';

/** Takes the leading items of a list that are due, in order, and hands each to fn. */
export function drain(list, due, fn) {
  let n = 0;
  while (n < list.length && due(list[n])) fn(list[n++]);
  if (n) list.splice(0, n);
}
