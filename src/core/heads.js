// How many come at the player's setting of the numbers (SETTINGS.swarm, world.swarm), on either side: of the player's machines and of the colossi of the swarm. Its crowds are counted in sim/crowd.js, by what they are worth as well.

/** `n` at the usual number, × `by`: never nobody where somebody comes. */
export const scaled = (n, by) => (n > 0 ? Math.max(1, Math.round(n * by)) : 0);

/** The same of a squad {type: n}, kind by kind. */
export const scaledForce = (force, by) => Object.fromEntries(Object.entries(force).map(([type, n]) => [type, scaled(n, by)]));

/** Of those that come a few at a time: how many of the next `n`, after `before` of them, so that all together are as many as they should be. It may be nobody. */
export const nextShare = (before, n, by) => scaled(before + n, by) - scaled(before, by);

/** Of `places`, one for each at the usual number: those that are taken, spread over all of them, kind by kind (kindOf), and beside(place) for each that finds none left. */
export function taken(places, by, kindOf, beside) {
  const times = new Map();
  for (const kind of new Set(places.map(kindOf))) {
    const of = places.filter((place) => kindOf(place) === kind), n = scaled(of.length, by);
    for (let i = 0; i < n; i++) {
      const place = of[Math.floor(((i + 0.5) * of.length) / n)];
      times.set(place, (times.get(place) ?? 0) + 1);
    }
  }
  return places.flatMap((place) => (times.has(place) ? [place, ...Array.from({ length: times.get(place) - 1 }, () => beside(place))] : []));
}
