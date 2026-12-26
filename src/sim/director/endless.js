// Free play: waves without end. A push, a breather, a longer push; new machines join over time, big ones and ambushes come on
// clocks of their own.
import { ENDLESS, ENEMIES } from '../../config/index.js';
import { gainReinforcement } from '../perks.js';
import { flankPack, queueBurrow, spawnGroup } from './ambush.js';
import { startAssault } from './assault.js';
import { extracting } from './extract.js';
import { bossAround } from './giant.js';
import { callHorde, isSpent } from './horde.js';
import { offerPicks } from './picks.js';
import { startSide } from './sides.js';

export function setupEndless(world) {
  world.reinforce += ENDLESS.extraReinforce;
  world.endless = {
    wave: 0, phase: 'calm', t: ENDLESS.calm, rate: 0, ph: { rate: 0, mix: {} }, pushT: 0, surged: false, assaults: [], warned: false,
    bigN: 0, // walking hives and colossi so far
    next: { // when the clocks below strike
      big: ENDLESS.big.first, mortars: ENDLESS.mortars.first, reinforce: ENDLESS.reinforceEvery,
      flank: ENDLESS.flank.first, burrow: ENDLESS.burrow.first, side: ENDLESS.sides.first,
    },
  };
}

/** The part of a mix that has joined the waves by time t. */
export const joined = (mix, t) => Object.fromEntries(Object.entries(mix).filter(([type]) => t >= ENDLESS.unlock[type]));

/** What the stream sends now (director/packs.js): {rate, mix, size}. */
export function endlessStream(world) {
  const { wave, ph } = world.endless, { base, perWave, max, vary } = ENDLESS.pack;
  const size = Math.min(max, base + perWave * Math.max(0, wave - 1));
  return { rate: ph.rate * (extracting(world) ? ENDLESS.extract.rateMult : 1), mix: ph.mix, size: [size * (1 - vary), size * (1 + vary)] };
}

// ---------------------------------------------------------------- waves

function startBreather(world, s) {
  s.phase = 'breather';
  s.t = ENDLESS.breather;
  s.warned = false;
  s.ph.rate = s.rate * ENDLESS.breatherRate;
  world.events.emit('breather', { n: s.wave, t: s.t });
  if (s.wave >= ENDLESS.picksFrom) offerPicks(world, s.t);
}

/** Is this wave's push a horde and nothing else? */
const isHorde = (s) => s.phase === 'push' && s.wave % ENDLESS.horde.every === 0;

/** Each push is longer and denser than the last, with one or two assaults in it; every few waves it is a horde and nothing else. */
function startPush(world, s) {
  const k = s.wave++, P = ENDLESS.push, R = ENDLESS.rate, A = ENDLESS.assault;
  s.phase = 'push';
  s.t = s.pushT = Math.min(P.max, P.base + P.perWave * k);
  s.surged = false;
  s.rate = s.ph.rate = Math.min(R.max, R.base + R.perWave * k);
  s.assaults = A.at.slice(0, s.wave >= A.twoFrom ? 2 : 1).map((f) => s.t * (1 - f));
  world.events.emit('wave', { n: s.wave, phase: 'push' });
  if (!isHorde(s) || extracting(world)) return;
  s.surged = true;
  s.assaults.length = 0;
  callHorde(world, hordeOf(world, s.wave));
}

/** The waves build: the last part of each push surges, and the end of a breather is announced. */
function swell(world, s) {
  const U = ENDLESS.surge;
  if (s.phase === 'push' && !s.surged && s.t < s.pushT * (1 - U.from)) {
    s.surged = true;
    s.ph.rate = s.rate * U.mult;
    world.events.emit('surge', { n: s.wave });
  }
  if (s.phase !== 'push' && !s.warned && s.t <= ENDLESS.incoming) {
    s.warned = true;
    world.events.emit('waveIncoming', { n: s.wave + 1, t: s.t });
  }
}

/** The bodies in an assault of this wave. */
function assaultSize(wave) {
  const A = ENDLESS.assault;
  return Math.min(A.max, A.size + A.perWave * (wave - 1));
}

function hordeOf(world, wave) {
  const { size, step, max, every, mix } = ENDLESS.horde;
  return { count: Math.min(max, size + step * (wave / every - 1)), mix: joined(mix, world.time) };
}

/** Assaults at their moments of the push (s.assaults: what its clock reads then). An extraction under way has its own. */
function updateAssaults(world, s) {
  if (s.phase !== 'push' || !s.assaults.length || s.t > s.assaults[0]) return;
  s.assaults.shift();
  if (!extracting(world)) startAssault(world, assaultSize(s.wave), joined(ENDLESS.assault.mix, world.time));
}

/** New machine types join, first as a small group of their own. */
function updateUnlocks(world, s) {
  for (const type in ENDLESS.unlock) {
    if (s.ph.mix[type] || world.time < ENDLESS.unlock[type]) continue;
    s.ph.mix[type] = ENDLESS.weights[type];
    if (ENDLESS.intro[type]) spawnGroup(world, type, ENDLESS.intro[type]);
  }
}

// ---------------------------------------------------------------- clocks

/** An ambush pack: the joined types of its mix, growing with the waves. */
const ambush = (A, world, s) => [joined(A.mix, world.time), Math.min(A.max, Math.round(A.size + A.perWave * s.wave))];

/** What happens at world.endless.next[id]; returns the seconds until the next time. */
const CLOCKS = {
  flank(world, s) {
    flankPack(world, ...ambush(ENDLESS.flank, world, s));
    return world.rng.range(...ENDLESS.flank.every);
  },
  burrow(world, s) {
    queueBurrow(world, ...ambush(ENDLESS.burrow, world, s));
    return world.rng.range(...ENDLESS.burrow.every);
  },
  side(world) {
    const active = world.sides.filter((x) => x.state === 'active').map((x) => x.kind);
    if (active.length < ENDLESS.sides.maxActive) startSide(world, world.rng.pick(ENDLESS.sides.kinds.filter((k) => !active.includes(k))));
    return ENDLESS.sides.every;
  },
  /** A walking hive or a colossus (never two bosses at once); hives come in growing numbers. */
  big(world, s) {
    const { order, broodPer, every } = ENDLESS.big, round = Math.floor(s.bigN / order.length);
    let type = order[s.bigN++ % order.length];
    if (ENEMIES[type].boss && bossAround(world)) type = 'brood';
    spawnGroup(world, type, 1 + (ENEMIES[type].boss ? 0 : Math.floor(round * broodPer)));
    return every;
  },
  mortars(world) {
    const M = ENDLESS.mortars, alive = world.enemies.reduce((n, e) => n + (e.type === 'mortar' && !e.post && !e.dead ? 1 : 0), 0);
    if (alive < M.maxAlive) spawnGroup(world, 'mortar', Math.min(M.count, M.maxAlive - alive));
    return M.every;
  },
  reinforce(world) {
    gainReinforcement(world);
    return ENDLESS.reinforceEvery;
  },
};
const AMBUSHES = ['flank', 'burrow']; // they leave a breather alone
const PEACEFUL = ['side', 'reinforce'];

export function updateEndless(world, dt) {
  const s = world.endless;
  updateUnlocks(world, s);
  s.t = Math.max(0, s.t - dt);
  if (s.t === 0 && !(s.phase === 'push' && world.horde && !isSpent(world))) (s.phase === 'push' ? startBreather : startPush)(world, s);
  swell(world, s);
  updateAssaults(world, s);
  if (world.horde && !isHorde(s) && isSpent(world)) world.horde = null;
  for (const id in CLOCKS) {
    if (world.time < s.next[id] || (s.phase !== 'push' && AMBUSHES.includes(id)) || (world.horde && !PEACEFUL.includes(id))) continue;
    s.next[id] = world.time + CLOCKS[id](world, s);
  }
}
