// How many of the allies take part in a fight, and what shape they stand in. The bot plays a mission; twice a second every group with an
// enemy near one of its machines is looked at. Printed by role: `firing` (share that shot within its last reload and a bit), `target`
// (share with something to shoot at), `idle` (neither, and standing still); then the shape of the machines on a push: how wide and how deep
// (10th to 90th of 100, along the way they face), the gap to the next one, and how many live, fall and kill.
// usage: node test/dev-allies.mjs [breach|6|3|skirmish|...] [seconds]   SRC=, SEED=, SEEDS=, ONLY=<difficulty>, SQUADS=<n called at the start>, TUNE=<see lib/tune.mjs>
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { createBot, HUMAN } from './bot.mjs';
import { tune } from './lib/tune.mjs';

const { env } = process, SRC = pathToFileURL(resolve(env.SRC || new URL('../src', import.meta.url).pathname)).href;
const [{ createWorld, stepWorld }, { spawnAlly }, config] = await Promise.all(['sim/world.js', 'sim/allies.js', 'config/index.js'].map((f) => import(`${SRC}/${f}`)));
tune(config);
const { ALLIES, GAME } = config, [what = 'breach', secs = '300'] = process.argv.slice(2), id = Number(what) || what;
const FIRST = Number(env.SEED) || 3, SEEDS = Number(env.SEEDS) || 1, EVERY = 0.5, SQUAD = { trooper: 8, launcher: 2 };
const mean = (list) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : NaN);
const share = (list, f) => { const s = [...list].sort((a, b) => a - b); return s[Math.floor((s.length - 1) * f)]; };
const spread = (list) => share(list, 0.9) - share(list, 0.1);

function look(world, rows, shape) {
  const groups = new Map();
  for (const a of world.allies) {
    if (a.dead) continue;
    if (!groups.has(a.ai.group)) groups.set(a.ai.group, []);
    groups.get(a.ai.group).push(a);
  }
  for (const [gid, list] of groups) {
    const g = world.squad.groups.get(gid);
    if (!g.engaged || list.length < 4) continue;
    for (const a of list) {
      const def = ALLIES[a.type], key = `${a.mode} ${a.type}`, r = (rows[key] ??= { n: 0, firing: 0, target: 0, idle: 0 });
      const firing = a.fireT < def.reload[1] + 1.5, target = !!a.ai.target;
      r.n++; r.firing += firing; r.target += target; r.idle += !firing && !target && a.speed < 12;
    }
    const { hx, hy } = g.company ?? world.squad.form, s = (shape[list[0].mode] ??= { wide: [], deep: [], gap: [], n: [] });
    const line = list.filter((a) => a.type !== 'tank');
    if (line.length < 8) continue;
    s.wide.push(spread(line.map((a) => -a.x * hy + a.y * hx)));
    s.deep.push(spread(line.map((a) => a.x * hx + a.y * hy)));
    s.gap.push(mean(line.map((a) => Math.min(...line.map((o) => (o === a ? Infinity : Math.hypot(o.x - a.x, o.y - a.y) - o.radius - a.radius))))));
    s.n.push(line.length);
  }
}

for (let seed = FIRST; seed < FIRST + SEEDS; seed++) {
  const world = createWorld(id, { seed, difficulty: env.ONLY ?? 'normal', loadout: ['barrage', 'sentry', 'resupply', 'squad'] });
  const bot = createBot({ human: HUMAN }), rows = {}, shape = {}, by = {}, marks = [];
  for (let i = 0; i < (Number(env.SQUADS) || 0); i++) {
    for (const [type, n] of Object.entries(SQUAD)) for (let k = 0; k < n; k++) spawnAlly(world, type, world.player.x + (k - n / 2) * 30, world.player.y - 90 - i * 30, { mode: 'follow' });
  }
  let next = 0, alive = 0, looks = 0;
  while (world.status === 'running' && world.time < Number(secs)) {
    stepWorld(world, bot(world), GAME.fixedDt);
    for (const ev of world.events.drain()) {
      if (ev.type === 'kill') by[ev.owner] = (by[ev.owner] ?? 0) + 1;
      if (ev.type === 'lineBreak') marks.push(Math.round(world.time));
    }
    if (world.time < next) continue;
    next = world.time + EVERY;
    alive += world.allies.length; looks++;
    look(world, rows, shape);
  }
  const all = Object.values(by).reduce((a, b) => a + b, 0), pc = (v) => `${Math.round(v * 100)}%`.padStart(4);
  console.log(`${what} seed ${seed}: ${world.status} ${Math.round(world.time)} s, walls at ${marks.join(' ') || '-'}, kills ${all} (${Object.entries(by).map(([k, n]) => `${k} ${pc(n / all).trim()}`).join(', ')}), allies ${Math.round(alive / looks)} alive, ${world.stats.allyLosses} lost`);
  for (const [key, r] of Object.entries(rows).sort()) console.log(`  ${key.padEnd(16)} firing ${pc(r.firing / r.n)}  target ${pc(r.target / r.n)}  idle ${pc(r.idle / r.n)}  (${r.n})`);
  for (const [mode, s] of Object.entries(shape)) if (s.n.length) console.log(`  ${mode.padEnd(16)} ${Math.round(mean(s.n))} together, ${Math.round(mean(s.wide))} wide, ${Math.round(mean(s.deep))} deep, gap ${Math.round(mean(s.gap))}`);
}
