// Large ones that come one after another (RAMPART.cutters, `colossi` in MISSIONS): some set off together, and a while after one of them has fallen the next does, until there have been enough.
// A line of them: {list [{e, down}], next [time at which another sets off for one that has fallen]}, by whatever clock its owner goes.

export const newLine = () => ({ list: [], next: [] });

/** Those that have fallen since the last step; for each of them the next one is due `after` s from `now`, unless as many as may be there at once (`atOnce`) still are. */
export function justFallen({ list, next }, now, after, atOnce = Infinity) {
  const fallen = list.filter((c) => !c.down && c.e.dead), living = list.filter((c) => !c.e.dead).length;
  for (const c of fallen) {
    c.down = true;
    if (living + next.length < atOnce) next.push(now + after);
  }
  return fallen;
}

/** Does the next one set off now? Beyond the `most` there are to be nobody does. */
export function isNextDue({ list, next }, now, most) {
  if (!(now >= next[0])) return false;
  next.shift();
  return list.length < most;
}
