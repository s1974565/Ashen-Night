// What the radio says over whole nights: the test bot plays them one after the other, as one campaign, before the real HUD, and every line that
// the player would read is counted by the key it stands under in T.radio (text/*/radio.js).
// usage: node test/dev-radio.mjs [night...]   (2 is the station, 2c the power complex; all in the order of the story when none is named)
//   SRC=<other src folder>, SEED=<n>, GAME_LANGUAGE=<ko|en>, LEVEL=<difficulty>, LINES=1 prints each line with its time, FRESH=1 forgets between nights what was taught
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { createBot, HUMAN } from './bot.mjs';
import { Element, installDom } from './fixtures/dom.js';

const { env } = process, kept = new Map();
installDom();
globalThis.localStorage = { getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => { kept.set(key, value); }, removeItem: (key) => { kept.delete(key); } };
const SRC = pathToFileURL(resolve(env.SRC || new URL('../src', import.meta.url).pathname)).href;
const load = (files) => Promise.all(files.map((file) => import(`${SRC}/${file}`)));
const [{ createWorld, stepWorld }, { createHud }, { T, ...text }, { runNow }, { GAME }] = await load(['sim/world.js', 'ui/hud.js', 'text/index.js', 'core/tasks.js', 'config/index.js']);
if (env.GAME_LANGUAGE) (text.setLanguage ?? text.use)(env.GAME_LANGUAGE);

const forgetTaught = await load(['ui/taught.js']).then(([{ teachAgain }]) => teachAgain, () => null); // a source from before it has none

const nights = process.argv.length > 2 ? process.argv.slice(2) : ['1', '2', '2c', '4', '3', '5', '6', '7'];
const LOADOUTS = { 1: ['strafe', 'barrage', 'sentry', 'squad'], rest: ['barrage', 'sentry', 'resupply', 'squad'] };
const LONGEST = 1500, LOOK = 6; // s of a night; steps between two looks at the HUD

/** [pattern of the words, key] of every line there is. */
const patterns = [];
(function collect(node, path) {
  if (Array.isArray(node) && node.length === 2 && typeof node[1] === 'string' && (node[0] === null || node[0] in T.speakers)) {
    patterns.push([new RegExp(`^${node[1].replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{\w+\}/g, '.*')}$`), path.filter((p) => !/^\d+$/.test(p) || path[0] === 'timed').join('.')]);
  } else if (node && typeof node === 'object') for (const [key, value] of Object.entries(node)) collect(value, [...path, key]);
})(T.radio, []);
const keyOf = (words) => patterns.find(([pattern]) => pattern.test(words))?.[1] ?? '?';

function play(name) {
  const id = parseInt(name, 10), mods = id === 2 ? { defendTarget: name === '2c' ? 'generator' : 'clinic' } : id === 7 ? { echo: true } : {};
  const world = createWorld(id, { seed: +(env.SEED ?? 3), loadout: LOADOUTS[id] ?? LOADOUTS.rest, difficulty: env.LEVEL ?? 'normal', mods });
  const root = new Element('div'), hud = createHud(root), bot = createBot({ human: HUMAN }), lines = [], known = new Set();
  runNow(hud.prepare(world));
  hud.mount(world);
  for (let n = 0; world.status === 'running' && world.time < LONGEST; n++) {
    stepWorld(world, bot(world), GAME.fixedDt);
    for (const ev of world.events.drain()) hud.handleEvent(ev);
    if (n % LOOK) continue;
    hud.update(world, { yaw: world.player.aim, pitch: 0 }, null);
    for (const el of root.querySelectorAll('.hud-radio .msg')) {
      if (known.has(el)) continue;
      known.add(el);
      const who = el.querySelector('b').textContent, words = el.textContent.slice(who.length);
      lines.push({ t: world.time, who, words, key: keyOf(words) });
    }
  }
  return { world, lines };
}

for (const name of nights) {
  if (env.FRESH) forgetTaught?.();
  const { world, lines } = play(name), byKey = {}, words = new Map(), kinds = {};
  for (const { key, words: said } of lines) {
    byKey[key] = (byKey[key] ?? 0) + 1;
    kinds[key.split('.')[0]] = (kinds[key.split('.')[0]] ?? 0) + 1;
    words.set(said, (words.get(said) ?? 0) + 1);
  }
  const again = lines.length - words.size, gaps = lines.slice(1).map((line, i) => line.t - lines[i].t);
  console.log(`night ${name.padEnd(2)} ${world.status} after ${world.time.toFixed(0)} s: ${lines.length} lines, ${(lines.length / (world.time / 60)).toFixed(1)} a minute, ${again} word for word again; under 6 s apart ${gaps.filter((g) => g < 6).length}`);
  console.log(`   ${Object.entries(kinds).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(', ')}`);
  console.log(`   ${Object.entries(byKey).filter(([, n]) => n > 1).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(', ')}`);
  if (env.LINES) for (const { t, who, words: said, key } of lines) console.log(`     ${t.toFixed(0).padStart(4)}  ${who}: ${said}   [${key}]`);
}
