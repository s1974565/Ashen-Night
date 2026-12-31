export type Rng = ReturnType<typeof createRng>;

// Seeded PRNG (mulberry32) so simulations are reproducible in tests.
export function createRng(seed = 1) {
  let state = seed >>> 0;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let bits = state;
    bits = Math.imul(bits ^ (bits >>> 15), bits | 1);
    bits ^= bits + Math.imul(bits ^ (bits >>> 7), bits | 61);
    return ((bits ^ (bits >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    range: (minimum: number, maximum: number) => minimum + (maximum - minimum) * next(),
    int: (minimum: number, maximum: number) => Math.floor(minimum + (maximum - minimum + 1) * next()),
    pick: <Value>(arr: readonly Value[]) => arr[Math.floor(next() * arr.length)],
    chance: (probability: number) => next() < probability,
    /** Pick a key from an object of weights. */
    weighted<Key extends string>(weights: Partial<Record<Key, number>>): Key {
      let total = 0;
      for (const key in weights) total += weights[key] ?? 0;
      let threshold = next() * total;
      for (const key in weights) {
        threshold -= weights[key] ?? 0;
        if (threshold <= 0) return key;
      }
      return Object.keys(weights)[0] as Key;
    },
  };
}
