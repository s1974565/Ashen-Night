import type { Input, Mix, World } from '../types.ts';
import type { Endless } from './types.ts';
// Free play: waves without end. A push, a breather, a longer push; new machines join over time, big ones and ambushes come on
// clocks of their own.
import { ENDLESS, ENEMIES, PERKS, PICKS, SIDE_RULES, STRIKE_RULES } from '../../config/index.ts';
import { dist2 } from '../../core/math.ts';
import { explode } from '../combat.ts';
import { shieldOver } from '../shields.ts';
import { findSpot } from '../spawn.ts';
import { applyPerk, gainReinforcement } from '../perks.ts';
import { flankPack, queueBurrow, spawnGroup } from './ambush.ts';
import { startAssault } from './assault.ts';
import { bossAround } from './giant.ts';
import { callHorde, isSpent } from './horde.ts';
import { endlessScore, extractMult } from './result.ts';
import { startSide } from './sides.ts';

export function setupEndless(world: World) {
  world.endless = {
    wave: 0, phase: 'calm', t: ENDLESS.calm, rate: 0, ph: { rate: 0 }, introduced: new Set<string>(), pushT: 0, surged: false, assaults: [], warned: false,
    bigN: 0, // walking hives and colossi so far
    next: { // when the clocks below strike
      big: ENDLESS.big.first, mortars: ENDLESS.mortars.first, reinforce: ENDLESS.reinforceEvery,
      flank: ENDLESS.flank.first, burrow: ENDLESS.burrow.first, side: ENDLESS.sides.first,
    },
  };
}

/** The part of a mix that has joined the waves by time t. */
const unlocks: Mix = ENDLESS.unlock;
const introductions: Mix = ENDLESS.intro;

export const joined = (mix: Mix, time: number) =>
  Object.fromEntries(Object.entries(mix).filter(([type]) => time >= unlocks[type]));

/** Level two joins the regular draw once chargers arrive. */
const formationOf = (world: World): 1 | 'mixed' => world.time < ENDLESS.unlock.charger ? 1 : 'mixed';

/** Points per second and per pack (director/packs.ts). */
export function endlessStream(world: World, { wave, ph }: Endless) {
  const { base, perWave, max, vary } = ENDLESS.pack;
  const size = Math.min(max, base + perWave * Math.max(0, wave - 1));
  return { rate: ph.rate * (extracting(world) ? ENDLESS.extract.rateMult : 1), formation: formationOf(world), size: [size * (1 - vary), size * (1 + vary)] };
}

// ---------------------------------------------------------------- waves

function startBreather(world: World, endless: Endless) {
  endless.phase = 'breather';
  endless.t = ENDLESS.breather;
  endless.warned = false;
  endless.ph.rate = endless.rate * ENDLESS.breatherRate;
  world.events.emit('breather', { n: endless.wave, t: endless.t });
  if (endless.wave >= ENDLESS.picksFrom) offerPicks(world, endless.t);
}

/** Is this wave's push a horde and nothing else? */
const isHorde = (endless: Endless) => endless.phase === 'push' && endless.wave % ENDLESS.horde.every === 0;

/** Each push is longer and denser than the last, with one or two assaults in it; every few waves it is a horde and nothing else. */
function startPush(world: World, endless: Endless) {
  const slot = endless.wave++, PUSH = ENDLESS.push, RATE = ENDLESS.rate, assault = ENDLESS.assault;
  endless.phase = 'push';
  endless.t = endless.pushT = Math.min(PUSH.max, PUSH.base + PUSH.perWave * slot);
  endless.surged = false;
  endless.rate = endless.ph.rate = Math.min(RATE.max, RATE.base + RATE.perWave * slot);
  endless.assaults = assault.at.slice(0, endless.wave >= assault.twoFrom ? 2 : 1).map((factor) => endless.t * (1 - factor));
  world.events.emit('wave', { n: endless.wave, phase: 'push' });
  if (!isHorde(endless) || extracting(world)) return;
  endless.surged = true;
  endless.assaults.length = 0;
  callHorde(world, hordeOf(world, endless.wave));
}

/** The waves build: the last part of each push surges, and the end of a breather is announced. */
function swell(world: World, endless: Endless) {
  const SURGE = ENDLESS.surge;
  if (endless.phase === 'push' && !endless.surged && endless.t < endless.pushT * (1 - SURGE.from)) {
    endless.surged = true;
    endless.ph.rate = endless.rate * SURGE.mult;
    world.events.emit('surge', { n: endless.wave });
  }
  if (endless.phase !== 'push' && !endless.warned && endless.t <= ENDLESS.incoming) {
    endless.warned = true;
    world.events.emit('waveIncoming', { n: endless.wave + 1, t: endless.t });
  }
}

function assaultBudget(wave: number) {
  const { budget, max, perWave } = ENDLESS.assault;
  return Math.min(max, budget + perWave * (wave - 1));
}

function hordeOf(world: World, wave: number) {
  const { budget, step, max, every } = ENDLESS.horde;
  return { budget: Math.min(max, budget + step * (wave / every - 1)), formation: formationOf(world) };
}

/** Assaults at their moments of the push (s.assaults: what its clock reads then). An extraction under way has its own. */
function updateAssaults(world: World, endless: Endless) {
  if (endless.phase !== 'push' || !endless.assaults.length || endless.t > endless.assaults[0]) return;
  endless.assaults.shift();
  if (!extracting(world)) startAssault(world, assaultBudget(endless.wave), formationOf(world));
}

/** New machine types join, first as a small group of their own. */
function updateUnlocks(world: World, endless: Endless) {
  for (const type in introductions) {
    if (endless.introduced.has(type) || world.time < unlocks[type]) continue;
    endless.introduced.add(type);
    spawnGroup(world, type, introductions[type]);
  }
}

// ---------------------------------------------------------------- clocks

/** An ambush pack: the joined types of its mix, growing with the waves. */
const ambush = (ambushDef: typeof ENDLESS.flank | typeof ENDLESS.burrow, world: World, endless: Endless): [Mix, number] => [
  joined(ambushDef.mix, world.time),
  Math.min(ambushDef.max, Math.round(ambushDef.size + ambushDef.perWave * endless.wave))
];

/** What happens at world.endless.next[id]; returns the seconds until the next time. */
const CLOCKS: Record<string, (world: World, endless: Endless) => number> = {
  flank(world: World, endless: Endless) {
    flankPack(world, ...ambush(ENDLESS.flank, world, endless));
    return world.rng.range(...ENDLESS.flank.every);
  },
  burrow(world: World, endless: Endless) {
    queueBurrow(world, ...ambush(ENDLESS.burrow, world, endless));
    return world.rng.range(...ENDLESS.burrow.every);
  },
  side(world: World) {
    const active = world.sides.filter((side) => side.state === 'active').map((side) => side.kind);
    if (active.length < ENDLESS.sides.maxActive) startSide(world, world.rng.pick(ENDLESS.sides.kinds.filter((key) => !active.includes(key))));
    return ENDLESS.sides.every;
  },
  /** A walking hive or a colossus (never two bosses at once); hives come in growing numbers. */
  big(world: World, endless: Endless) {
    const { order, broodPer, every } = ENDLESS.big, round = Math.floor(endless.bigN / order.length);
    let type = order[endless.bigN++ % order.length];
    if (ENEMIES[type].boss && bossAround(world)) type = 'brood';
    spawnGroup(world, type, 1 + (ENEMIES[type].boss ? 0 : Math.floor(round * broodPer)));
    return every;
  },
  mortars(world: World) {
    const MORTARS = ENDLESS.mortars, alive = world.enemies.reduce((count, enemy) => count + (enemy.type === 'mortar' && !enemy.post && !enemy.dead ? 1 : 0), 0);
    if (alive < MORTARS.maxAlive) spawnGroup(world, 'mortar', Math.min(MORTARS.count, MORTARS.maxAlive - alive));
    return MORTARS.every;
  },
  reinforce(world: World) {
    gainReinforcement(world);
    return ENDLESS.reinforceEvery;
  },
};
const AMBUSHES = ['flank', 'burrow']; // they leave a breather alone
const PEACEFUL = ['side', 'reinforce'];

export function updateEndless(world: World, endless: Endless, deltaTime: number) {
  updateUnlocks(world, endless);
  endless.t = Math.max(0, endless.t - deltaTime);
  if (endless.t === 0 && !(endless.phase === 'push' && world.horde && !isSpent(world))) (endless.phase === 'push' ? startBreather : startPush)(world, endless);
  swell(world, endless);
  updateAssaults(world, endless);
  if (world.horde && !isHorde(endless) && isSpent(world)) world.horde = null;
  for (const id in CLOCKS) {
    if (world.time < endless.next[id] || (endless.phase !== 'push' && AMBUSHES.includes(id)) || (world.horde && !PEACEFUL.includes(id))) continue;
    endless.next[id] = world.time + CLOCKS[id](world, endless);
  }
}

/** Offer PICKS.count perks not yet maxed (world.picks); `t` seconds to choose. */
function offerPicks(world: World, time: number) {
  const pool = Object.entries(PERKS).filter(([id, perk]) => (world.perks[id] || 0) < perk.max);
  const options = [];
  while (options.length < PICKS.count && pool.length) {
    const [id, perk] = pool.splice(Math.floor(world.rng.next() * pool.length), 1)[0];
    options.push({ id, name: perk.name, desc: perk.desc, level: (world.perks[id] || 0) + 1 });
  }
  if (!options.length) return;
  world.picks = { options, t: time };
  world.events.emit('picksOffer', { options, t: time });
}

const isPerk = (id: string): id is keyof typeof PERKS => Object.hasOwn(PERKS, id);

/** input.pick (0..2) takes an option; when the time runs out the first one is taken. */
export function updatePicks(world: World, input: Input, deltaTime: number) {
  const picks = world.picks;
  if (!picks) return;
  picks.t -= deltaTime;
  const wanted = picks.options[input?.pick ?? -1];
  if (!wanted && picks.t > 0) return;
  const { id, name } = wanted ?? picks.options[0];
  world.picks = null;
  if (!isPerk(id)) throw new Error(`Unknown perk ${id}`);
  applyPerk(world, id);
  world.events.emit('picked', { id, name, level: world.perks[id] });
}

/** The dropship is on its way or waiting. */
const extracting = ({ extract }: World) => extract?.state === 'inbound' || extract?.state === 'boarding';

/** Call the dropship (input.extract) once the waves allow it; it lands, waits, and boards a player inside its circle. */
export function updateExtract(world: World, endless: Endless, input: Input, deltaTime: number) {
  const EXTRACT = ENDLESS.extract, player = world.player;
  let extract = world.extract;
  if (extract && extract.state === 'failed' && (extract.linger -= deltaTime) <= 0) extract = world.extract = null;
  world.canExtract = world.status === 'running' && endless.wave >= EXTRACT.minWave && (!extract || extract.state === 'failed')
    && world.time >= world.extractRetry && player.mode !== 'dropping';
  if (input?.extract && world.canExtract) extract = callShip(world);
  if (!extract || extract.state === 'failed' || world.status !== 'running') return; // nobody is picked up from a lost battle
  extract.t -= deltaTime;
  if (extract.state === 'inbound') {
    if (extract.t <= 0) land(world, extract);
    return;
  }
  extract.holding = player.mode !== 'dropping' && dist2(player.x, player.y, extract.x, extract.y) < extract.r * extract.r;
  if (extract.holding) extract.board = Math.min(1, extract.board + deltaTime / EXTRACT.board);
  if (extract.board >= 1) {
    extract.state = 'done';
    world.status = 'won';
    world.events.emit('extracted', { score: endlessScore(world), mult: extractMult(world), x: extract.x, y: extract.y });
    world.events.emit('missionWon', { extracted: true });
  } else if (extract.t <= 0) {
    extract.state = 'failed';
    extract.linger = EXTRACT.linger;
    world.extractRetry = world.time + EXTRACT.retry;
    world.events.emit('extractFail', { x: extract.x, y: extract.y, retry: EXTRACT.retry });
  }
}

function callShip(world: World) {
  const EXTRACT = ENDLESS.extract, player = world.player;
  const spot = findSpot(world, player.x, player.y, EXTRACT.dist, EXTRACT.clear, SIDE_RULES.edge, 30), [positionX, positionY] = spot && !shieldOver(world, ...spot) ? spot : [player.x, player.y];
  world.extract = { x: positionX, y: positionY, r: EXTRACT.r, t: EXTRACT.inbound, total: EXTRACT.inbound, state: 'inbound', board: 0, holding: false, linger: 0 };
  world.canExtract = false;
  world.events.emit('extractCall', { x: positionX, y: positionY, t: EXTRACT.inbound, r: EXTRACT.r });
  // A horde already covers the landing. Its sites and remaining count belong to its own muster.
  if (!world.horde || isSpent(world)) startAssault(world, EXTRACT.breach, formationOf(world));
  return world.extract;
}

/** The ship clears its pad as it comes down. */
function land(world: World, circle: NonNullable<World['extract']>) {
  const EXTRACT = ENDLESS.extract;
  circle.state = 'boarding';
  circle.t = circle.total = EXTRACT.window;
  explode(world, circle.x, circle.y, circle.r, EXTRACT.landDamage, { ap: STRIKE_RULES.podAp, knock: EXTRACT.landKnock, source: 'dropship', spareFuel: true });
  world.events.emit('extractArrive', { x: circle.x, y: circle.y, t: circle.t, r: circle.r });
}
