// Which machine a crowd sends next, and how many of them. A crowd is written as heads of a mix; what it is worth in points (CROWDS.points) stays, and is shared out anew: the mites get
// DIFFICULTY.mites of it, less where a night has more of the others (MISSIONS.special), and the others buy themselves in with the rest, by the points they have in the mix. A part of that rest
// goes to CROWDS.always whoever is in it. A mix of one kind, or without mites, is a troop of its own and comes as it is written.
import { CROWDS, ENDLESS } from '../config/index.js';

const { points: POINTS, always: ALWAYS } = CROWDS, COMMON = 'mite';

const sum = (weights) => Object.values(weights).reduce((all, n) => all + n, 0);
/** The same weights with a sum of 1. */
const shares = (weights) => { const all = sum(weights); return Object.fromEntries(Object.entries(weights).map(([type, n]) => [type, n / all])); };
const inPoints = (heads) => Object.fromEntries(Object.entries(heads).map(([type, n]) => [type, n * POINTS[type]]));
/** Has free play shown this kind by now? */
const isMet = ({ endless, time }, type) => !(endless && time < ENDLESS.unlock[type]);

/** The share of the points that the mites get tonight. */
const mitesOf = ({ diff, mission }) => Math.max(0, 1 - (1 - diff.mites) * (mission.special ?? 1));

function share(world, mix) {
  if (!mix[COMMON] || Object.keys(mix).length === 1) return { heads: shares(mix), per: 1 };
  const { [COMMON]: _, ...others } = shares(inPoints(mix)), own = shares(others), set = Object.fromEntries(Object.entries(ALWAYS).filter(([type]) => isMet(world, type)));
  const left = 1 - sum(set), mites = mitesOf(world), points = { [COMMON]: mites };
  for (const type of new Set([...Object.keys(own), ...Object.keys(set)])) points[type] = (1 - mites) * ((own[type] ?? 0) * left + (set[type] ?? 0));
  const heads = Object.fromEntries(Object.entries(points).map(([type, n]) => [type, n / POINTS[type]]));
  return { heads: shares(heads), per: (sum(inPoints(mix)) / sum(mix)) * sum(heads) };
}

/** What a crowd written as `mix` comes as: {heads: who, by shares of 1, per: how many for each one written}. */
export function sharedOut(world, mix) {
  if (world.endless) return share(world, mix); // more kinds join as time goes by
  if (!world.shared.has(mix)) world.shared.set(mix, share(world, mix));
  return world.shared.get(mix);
}

/**
 * One of a crowd written as `mix`: whoever is most behind their share of all that have been drawn so far this night (world.owed, by heads). So the shares hold over a few packs already, and nothing hangs on luck.
 */
export function drawKind(world, mix) {
  const { heads } = sharedOut(world, mix), { owed } = world;
  let next = null;
  for (const type in heads) {
    owed[type] = (owed[type] ?? 0) + heads[type];
    if (next === null || owed[type] > owed[next]) next = type;
  }
  owed[next]--;
  return next;
}
