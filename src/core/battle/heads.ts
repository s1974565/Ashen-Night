// How many come at the player's setting of the numbers (SETTINGS.swarm, world.swarm), on either side: of the player's machines and of the colossi of the swarm. Its crowds are counted in sim/crowd.ts, by what they are worth as well.

/** `n` at the usual number, × `by`: never nobody where somebody comes. */
export const scaled = (count: number, by: number) => (count > 0 ? Math.max(1, Math.round(count * by)) : 0);

/** The same of a squad {type: n}, kind by kind. */
export const scaledForce = (force: Record<string, number>, by: number) => Object.fromEntries(Object.entries(force).map(([type, count]) => [type, scaled(count, by)]));

/** Of those that come a few at a time: how many of the next `n`, after `before` of them, so that all together are as many as they should be. It may be nobody. */
export const nextShare = (before: number, count: number, by: number) => scaled(before + count, by) - scaled(before, by);

/** Of `places`, one for each at the usual number: those that are taken, spread over all of them, kind by kind (kindOf), and beside(place) for each that finds none left. */
export function taken<Place>(places: readonly Place[], by: number, kindOf: (place: Place) => string, beside: (place: Place) => Place) {
  const times = new Map<Place, number>();
  for (const kind of new Set(places.map(kindOf))) {
    const of = places.filter((place) => kindOf(place) === kind), count = scaled(of.length, by);
    for (let index = 0; index < count; index++) {
      const place = of[Math.floor(((index + 0.5) * of.length) / count)];
      times.set(place, (times.get(place) ?? 0) + 1);
    }
  }
  return places.flatMap((place) => (times.has(place) ? [place, ...Array.from({ length: times.get(place)! - 1 }, () => beside(place))] : []));
}
