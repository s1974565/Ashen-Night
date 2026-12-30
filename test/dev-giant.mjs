// The giant by the numbers. `strikes`: what each strike and weapon takes off it on open ground. `night [mission] [seeds]`: when it shows,
// comes in, falls or walks off while a bot fights on and the given strikes land on it whenever they are ready and it is in reach.
// usage: node test/dev-giant.mjs strikes [ids,ids] | night [4] [seeds: 2] [ids,ids; none: the night without it]
import { createBot } from './bot.mjs';
import { tune } from './lib/tune.mjs';
import * as config from '../src/config/index.js';
import { launchStrike } from '../src/sim/calls.js';
import { spawnEnemy } from '../src/sim/enemies.js';
import { createWorld, emptyInput, stepWorld } from '../src/sim/world.js';

tune(config);
const { ENEMIES, GAME, GIANT, STRIKES } = config, DT = GAME.fixedDt, HP = ENEMIES[GIANT.enemy].hp;
const [what = 'strikes', ...args] = process.argv.slice(2), REACH = 900;
const big = (w) => w.enemies.find((e) => e.type === GIANT.enemy && !e.dead);

function strikes(only) {
  for (const id of only?.split(',') ?? Object.keys(STRIKES).filter((k) => !STRIKES[k].special)) {
    const row = [0, GIANT.slabs.at.length].map((slabs) => {
      const w = createWorld(1, { seed: 9, loadout: [], giant: false });
      w.allies.length = 0;
      w.time = 0;
      const p = w.player, e = spawnEnemy(w, GIANT.enemy, p.x + 500, p.y);
      Object.assign(e, { hp: 1e7, maxHp: 1e7, slabs, cds: { slam: 999, beam: 999, summon: 999 } });
      launchStrike(w, id, e.x - 150, e.y, 1, 0);
      let lost = 0;
      for (let t = 0; t < Math.min(60, STRIKES[id].cooldown); t += DT) {
        p.hp = p.maxHp;
        const { hp } = e;
        stepWorld(w, { ...emptyInput(), tx: e.x, ty: e.y, ax: e.x, ay: e.y }, DT);
        lost += hp - e.hp;
        w.events.drain();
      }
      return lost;
    });
    console.log(id.padEnd(13), row.map((n) => `${String(Math.round(n)).padStart(6)} ${(100 * n / HP).toFixed(1).padStart(5)}%`).join('   all its slabs gone: '));
  }
}

const TOLD = ['titanWarn', 'bossArrive', 'giantHurt', 'dawn', 'missionWon', 'missionLost', 'eject', 'reinforce', 'structureDown'];

function night(mission, seed, heavy) {
  const w = createWorld(Number(mission) || mission, { seed, loadout: ['strafe', 'cluster', 'sentry'], giant: heavy[0] !== 'none' }), bot = createBot(), ready = {}, log = [];
  let hurt = 0, thrown = 0;
  while (w.time < 640 && w.status !== 'won' && w.status !== 'lost') {
    const e = big(w), p = w.player;
    if (e && !e.abroad && p.mode !== 'dropping' && Math.hypot(e.x - p.x, e.y - p.y) < REACH) {
      const id = heavy.find((k) => !(ready[k] > w.time));
      if (id && !(ready.any > w.time)) {
        ready[id] = w.time + STRIKES[id].cooldown;
        ready.any = w.time + 4; // a code, a throw and a look around
        const d = Math.hypot(e.x - p.x, e.y - p.y), dx = (e.x - p.x) / d, dy = (e.y - p.y) / d;
        launchStrike(w, id, e.x - dx * 150, e.y - dy * 150, dx, dy);
        thrown++;
      }
    }
    stepWorld(w, bot(w), DT);
    for (const ev of w.events.drain()) {
      const at = Math.round(w.time);
      if (TOLD.includes(ev.type)) log.push(`${at} ${ev.type}${ev.slabs ?? ''}`);
      if (ev.type === 'kill' && ev.enemy === GIANT.enemy) log.push(`${at} FELL to ${thrown}`);
      if (ev.type === 'hurt') hurt += ev.amount;
    }
  }
  const e = big(w);
  console.log(`${mission} seed ${seed}: ${w.status} at ${Math.round(w.time)}, hurt ${Math.round(hurt)}, ${thrown} strikes, giant ${e ? `${Math.round(100 * e.hp / e.maxHp)}%` : 'gone'}\n  ${log.join(', ')}`);
}

if (what === 'strikes') strikes(args[0]);
else for (let s = 1; s <= Number(args[1] ?? 2); s++) night(args[0] ?? '4', s * 101, args[2]?.split(',') ?? ['airstrike', 'railgun', 'barrage', 'sunlance']);
