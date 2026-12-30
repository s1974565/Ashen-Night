// The test bot plays every night, the three-line defence and free play, and prints how each run ended: kills by what dealt them, the
// crowd alive (mean / most), the damage taken in full armours and the lowest armour; then how many bodies came and with what (packs,
// raids of bases, assaults, the horde, everything else), what was left at dawn, and the salvage by its source.
// `human` bots aim and look like a person.
// usage: node test/dev-balance.mjs [nights|defence|breach|endless|all] [perfect|human]
//   SRC=<other src folder>, SEED=<first>, SEEDS=<n>, NIGHTS=<1,2,..>, ONLY=<difficulty>, LONG=<s of free play>, UP=<level of every upgrade>, LOAD=<strike,strike,..>, CARELESS=1 (throws strikes at what is nearest and looks out only half of the time), WARY=1 (its strikes and rockets keep clear of its own side), TUNE=<see lib/tune.mjs>
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { CARELESS, createBot, HUMAN } from './bot.mjs';
import { tune } from './lib/tune.mjs';

const { env } = process;
const SRC = pathToFileURL(resolve(env.SRC || new URL('../src', import.meta.url).pathname)).href;
const [{ createWorld, stepWorld }, { missionResult }, config] = await Promise.all(['sim/world.js', 'sim/director.js', 'config/index.js'].map((f) => import(`${SRC}/${f}`)));
tune(config);
const { GAME } = config;
const [what = 'all', skill = 'perfect'] = process.argv.slice(2), FIRST = Number(env.SEED) || 3, SEEDS = Number(env.SEEDS) || 1;
const NIGHTS = env.NIGHTS?.split(',').map(Number) ?? [1, 2, 3, 4, 5, 6, 7], LEVELS = env.ONLY ? [env.ONLY] : ['story', 'normal', 'hard'];
const LOADOUT = env.LOAD?.split(',') ?? ['barrage', 'sentry', 'resupply', 'squad'], UP = Number(env.UP) || 0;
const bought = (upgrades) => Object.fromEntries(Object.entries(upgrades).map(([id, { costs }]) => [id, Math.min(UP, costs.length)]));
const KIT = { upgrades: bought(config.UPGRADES), strikeLevels: Object.fromEntries(LOADOUT.map((id) => [id, UP])) };
const SIEGE = 1500; // s, at most, of a night and of a breakthrough
const plays = (part) => what === 'all' || what === part;

/** Bodies by what they came with, from the events that announce a crowd. */
function count(came, ev) {
  if (ev.type === 'spawn') came.all++;
  if (ev.type === 'pack') came.packs += ev.n;
  if (ev.type === 'raid') came.raids += ev.n;
  if (ev.type === 'assault' && ev.phase === 'pour') came[ev.horde ? 'horde' : 'assaults'] += ev.n;
}

function play(id, opts, maxT, botOpts) {
  const w = createWorld(id, { loadout: LOADOUT, ...KIT, ...opts });
  const bot = createBot({ human: skill === 'human' && HUMAN, wary: !!env.WARY, ...(env.CARELESS && CARELESS), ...botOpts });
  const by = {}, came = { all: 0, packs: 0, raids: 0, assaults: 0, horde: 0 };
  const own = { me: 0, allies: 0, turrets: 0, sites: 0 };
  let steps = 0, alive = 0, most = 0, low = 1, left = '-';
  while (w.status === 'running' && w.time < maxT) {
    stepWorld(w, bot(w), GAME.fixedDt);
    for (const ev of w.events.drain()) {
      count(came, ev);
      if (ev.type === 'kill') by[ev.owner] = (by[ev.owner] || 0) + 1;
      if (ev.type === 'dawn') left = ev.left;
      if (ev.type === 'eject' && ev.own) own.me++;
      if (ev.type === 'allyDown' && ev.friendly) own.allies++;
      if (ev.type === 'sentryEnd' && ev.cause === 'own') own.turrets++;
      if ((ev.type === 'structureDown' && ev.own)) own.sites++;
    }
    steps++;
    alive += w.enemies.length;
    most = Math.max(most, w.enemies.length);
    if (w.player.mode === 'mech') low = Math.min(low, w.player.hp / w.player.maxHp);
  }
  const r = missionResult(w), share = Object.entries(by).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${Math.round((n / r.kills) * 100)}%`);
  const { all, ...crowds } = came, other = all - Object.values(crowds).reduce((sum, n) => sum + n, 0);
  return `${w.status.padEnd(7)} t=${String(r.time).padStart(4)} kills=${String(r.kills).padStart(4)} ejects=${r.ejects} reinf=${w.reinforce} wave=${r.wave ?? '-'} lines=${r.linesHeld ?? '-'} `
    + `alive=${String(Math.round(alive / steps)).padStart(3)}/${String(most).padStart(3)} hurt=${(w.stats.damageTaken / w.mechMaxHp).toFixed(1)} low=${low.toFixed(2)} lost=${r.allyLosses}  ${share.join(', ')}\n`
    + `    came=${all} (${Object.entries({ ...crowds, other }).map(([k, n]) => `${k} ${n}`).join(', ')}) left=${left}  own fire: mech ${own.me} allies ${own.allies} turrets ${own.turrets} sites ${own.sites}`
    + `  salvage=${r.salvage} (${r.parts.map((p) => `${p.id} ${p.amount}`).join(', ')})`;
}

for (let seed = FIRST; seed < FIRST + SEEDS; seed++) {
  for (const difficulty of LEVELS) {
    if (plays('nights')) for (const id of NIGHTS) console.log(`night ${id} ${difficulty.padEnd(6)}`, play(id, { difficulty, seed }, SIEGE));
    if (plays('defence')) console.log(`defence ${difficulty.padEnd(6)}`, play('defence', { difficulty, seed }, 700));
    if (plays('breach')) console.log(`breach ${difficulty.padEnd(6)}`, play('breach', { difficulty, seed }, SIEGE));
  }
  if (!plays('endless')) continue;
  for (const biome of ['township', 'metro', 'badlands']) {
    const skirmish = { biome, settlement: 'random', size: 'medium', weather: 'random', time: 'random' };
    console.log(`endless ${biome.padEnd(9)}`, play('skirmish', { skirmish, difficulty: 'normal', seed }, Number(env.LONG) || 900));
    console.log(`extract ${biome.padEnd(9)}`, play('skirmish', { skirmish, difficulty: 'normal', seed }, 900, { extractAt: 5 }));
  }
}
