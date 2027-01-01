import { CROWDS, ENDLESS, type Formation, type FormationPool } from '../config/index.ts';
import type { Mix, World } from './types.ts';

const costs: Mix = CROWDS.points;
const levelOne = Object.values(CROWDS.regular[1]);
const levelTwo = Object.values(CROWDS.regular[2]);
const pools: Record<FormationPool, readonly Mix[]> = { 1: levelOne, 2: levelTwo, mixed: [...levelOne, ...levelTwo] };

export const crowding = (world: World) => world.diff.count * world.swarm;

function available(world: World, type: string) {
  if (!world.endless) return true;
  if (type === 'brood') return world.endless.bigN > 0;
  return world.time >= (ENDLESS.unlock as Mix)[type];
}

/** Roll once per group. A special is selected only by an explicit mission order. */
function pointShares(world: World, formation: Formation): Mix {
  if (typeof formation === 'object') return pointShares(world, formation.pool);
  if (formation !== 1 && formation !== 2 && formation !== 'mixed') return CROWDS.special[formation];
  const pool = pools[formation];
  const eligible = world.endless ? pool.filter(row => Object.keys(row).some(type => available(world, type))) : pool;
  if (!eligible.length) return CROWDS.special.mites;
  const profile = world.rng.pick(eligible);
  const weights = Object.entries(profile).filter(([type]) => available(world, type));
  const total = weights.reduce((sum, [, weight]) => sum + weight, 0);
  const mite = world.diff.mites * 100;
  const shares: Mix = { mite };
  for (const [type, weight] of weights) shares[type] = (100 - mite) * weight / total;
  return shares;
}

function useBasic(mix: Mix, formation: Formation) {
  if (typeof formation === 'object' && mix.mite) {
    mix[formation.basic] = (mix[formation.basic] ?? 0) + mix.mite;
    delete mix.mite;
  }
  return mix;
}

/** Continuous horizon streams keep one composition for the stage. */
export function flowOf(world: World, formation: Formation) {
  const shares = pointShares(world, formation), mix: Mix = {};
  let per = 0;
  for (const type in shares) {
    mix[type] = shares[type] / (100 * costs[type]);
    per += mix[type];
  }
  for (const type in mix) mix[type] /= per;
  return { mix: useBasic(mix, formation), per: per * crowding(world) };
}

/** Whole bodies for one launch. The warning and the spawn share this exact roll. */
export function planWave(world: World, budget: number, formation: Formation) {
  const points = Math.round(budget * crowding(world));
  const shares = pointShares(world, formation), mix: Mix = {};
  const basic = Math.round(points * (shares.mite ?? 0) / 100);
  if (basic) mix.mite = basic;
  let left = points - basic, count = basic, weight = 100 - (shares.mite ?? 0);

  // Round costly units first. Redistribute the balance among the remaining species.
  const species = Object.keys(shares).filter(type => type !== 'mite').sort((first, second) => costs[second] - costs[first]);
  for (const type of species) {
    const cost = costs[type];
    const target = left * shares[type] / weight;
    const units = Math.min(Math.round(target / cost), Math.floor(left / cost));
    weight -= shares[type];
    if (!units) continue;
    mix[type] = units;
    count += units;
    left -= units * cost;
  }
  if (left && shares.mite) {
    mix.mite = basic + left;
    count += left;
  }
  return { n: count, mix: useBasic(mix, formation) };
}

/** Smooth weighted round-robin. A full cycle of integer weights emits the exact planned counts. */
export function drawKind(world: World, mix: Mix) {
  let state = world.draws.get(mix);
  if (!state) {
    state = { total: Object.values(mix).reduce((sum, weight) => sum + weight, 0), owed: {} };
    world.draws.set(mix, state);
  }
  const { owed } = state;
  let next = '';
  for (const type in mix) {
    owed[type] = (owed[type] ?? 0) + mix[type];
    if (!next || owed[type] > owed[next]) next = type;
  }
  owed[next] -= state.total;
  return next;
}

/** Join two integer rosters without reissuing any bodies already drawn from the older one. */
export function addRemaining(world: World, target: Mix, roster: { mix: Mix; n: number; sent?: number }) {
  const { mix, n, sent = 0 } = roster;
  const remaining = n - sent;
  const owed = world.draws.get(mix)?.owed;
  for (const type in mix) {
    // Round-robin debt equals sent * weight - emitted * n.
    const count = owed ? Math.round((remaining * mix[type] + owed[type]) / n) : mix[type];
    if (count > 0) target[type] = (target[type] ?? 0) + count;
  }
  return remaining;
}
