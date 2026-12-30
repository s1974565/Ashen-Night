// What each weapon, strike and ally is worth. Two scenes on open ground: a crowd of one real assault (kills, seconds bought before it
// reaches the player, kills per minute of the strike's cooldown) and a colossus alone (damage). The player cannot die and, unless
// the row is about its guns, does not shoot. usage: node test/dev-firepower.mjs [crowd] [row,row...] (SRC=<other src folder>, TUNE=<see lib/tune.mjs>)
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { createBot } from './bot.mjs';
import { tune } from './lib/tune.mjs';

const SRC = pathToFileURL(resolve(process.env.SRC || new URL('../src', import.meta.url).pathname)).href;
const load = (f) => import(`${SRC}/${f}`);
const [{ createWorld, stepWorld, emptyInput }, { finalizeMap }, { startAssault }, { launchStrike }, { spawnAlly }, { spawnEnemy }, config] = await Promise.all([
  'sim/world.js', 'sim/terrain.js', 'sim/director/assault.js', 'sim/calls.js', 'sim/allies.js', 'sim/enemies.js', 'config/index.js'].map(load));
tune(config);
const { FIRST_WEAPON, GAME, MISSION_ALLIES, STRIKES, WEAPONS } = config;

const CROWD = Number(process.argv[2]) || 300, ONLY = process.argv[3]?.split(','), DT = GAME.fixedDt, SIZE = 3000;
const MIX = { mite: 24, beetle: 2, leaper: 1, spitter: 1 };
const BIG = 5000; // hp of what is worth aiming at by itself
const NEAR = 420, OVERRUN = { count: 20, r: 160 }; // a strike is thrown once the first are this near; the player counts as overrun from here on

/** Open ground with nothing on it and nobody but the player and their main gun. */
function field({ weapon = FIRST_WEAPON }) {
  const cell = 50, x0 = -200, cols = SIZE / cell + 9, grid = (Arr) => ({ x0, y0: x0, cell, cols, rows: cols, data: new Arr(cols * cols) });
  const c = SIZE / 2;
  const map = finalizeMap({
    arena: { w: SIZE, h: SIZE }, obstacles: [], height: grid(Float32Array), surface: grid(Uint8Array),
    water: [], roads: [], bridges: [], zones: [], decor: [], caches: [], anchors: { player: [c, c], allies: [[c + 60, c]], bases: [] },
  }, []);
  const w = createWorld(2, { seed: 9, map, loadout: [], weapon }); // a night that sends nothing down with the player
  w.allies.length = 0;
  w.mission = { ...w.mission, events: [], phases: [{ t: 0, rate: 0, mix: { mite: 1 } }], duration: 999 };
  return w;
}

const away = (w, e) => Math.hypot(e.x - w.player.x, e.y - w.player.y);

/** Step the scene for `seconds`; the row's setup runs first, its at() once something is near. Returns the kills and when the player was overrun. */
function play(w, seconds, { setup, input, at }) {
  const bot = createBot();
  let kills = 0, overrun = null;
  setup?.(w);
  for (let t = 0; t < seconds; t += DT) {
    w.player.hp = w.player.maxHp;
    if (at && w.enemies.some((e) => away(w, e) < NEAR + (e.maxHp > BIG ? 200 : 0))) { at(w); at = null; }
    stepWorld(w, input ? input(w, bot(w)) : emptyInput(), DT);
    for (const ev of w.events.drain()) if (ev.type === 'kill') kills++;
    if (overrun === null && w.enemies.filter((e) => away(w, e) < OVERRUN.r).length >= OVERRUN.count) overrun = t;
  }
  return { kills, overrun: overrun ?? seconds };
}

function crowdScene(row) {
  const w = field(row);
  startAssault(w, CROWD, MIX);
  return { ...play(w, 50, row), lost: w.stats.allyLosses };
}

function colossusScene(row) {
  const w = field(row);
  const e = spawnEnemy(w, 'colossus', w.player.x + 600, w.player.y);
  Object.assign(e, { hp: 1e6, maxHp: 1e6, cds: { slam: 99, beam: 99, barrage: 99, summon: 99 } });
  w.front = 0;
  play(w, 45, row);
  return 1e6 - e.hp;
}

const still = (inp) => { inp.mx = inp.my = 0; inp.dash = false; inp.codes = []; inp.throwPressed = false; return inp; };
const front = (w, d) => [w.player.x + Math.cos(w.front) * d, w.player.y + Math.sin(w.front) * d];
/** Thrown where a player would: turrets, stations and squads beside the mech, the rest into the crowd. */
const REACH = { sentry: 60, resupply: 0, squad: 60, };
const aimed = (w, reach) => { const big = w.enemies.find((e) => e.maxHp > BIG); return big && reach === undefined ? [big.x, big.y] : front(w, reach ?? 380); };
const gun = (weapon) => ({ weapon, input: (w, inp) => { inp.alt = false; return still(inp); } });
const strike = (id) => ({ at: (w) => launchStrike(w, id, ...aimed(w, REACH[STRIKES[id].kind]), -Math.sin(w.front), Math.cos(w.front)), cd: STRIKES[id].cooldown });
const squad = (groups) => ({ setup: (w) => {
  for (const g of groups) for (let i = 0; i < g.count; i++) spawnAlly(w, g.type, w.player.x + 60 + (i % 5) * 25, w.player.y - 60 + Math.floor(i / 5) * 25, { mode: 'follow' });
} });
const ROWS = {
  nothing: {},
  ...Object.fromEntries(Object.keys(WEAPONS).map((id) => [id, gun(id)])),
  'gatling + rockets': { input: (w, inp) => still(inp) },
  ...Object.fromEntries(Object.keys(STRIKES).filter((id) => !STRIKES[id].special).map((id) => [id, strike(id)])),
  ...Object.fromEntries(Object.entries(MISSION_ALLIES).map(([id, groups]) => [`allies ${id}`, squad(groups)])),
};
const base = crowdScene(ROWS.nothing).overrun;
for (const name in ROWS) {
  if (ONLY && !ONLY.includes(name)) continue;
  const row = ROWS[name], c = crowdScene(row), cell = (v, n) => String(v).padStart(n);
  console.log(name.padEnd(17), `kills ${cell(c.kills, 3)}/${CROWD}  bought ${cell((c.overrun - base).toFixed(1), 5)}s  colossus ${cell(Math.round(colossusScene(row)), 6)}  lost ${cell(c.lost, 2)}`,
    row.cd ? ` cooldown ${cell(row.cd, 3)}  kills/min ${cell((c.kills / row.cd * 60).toFixed(0), 4)}` : '');
}
