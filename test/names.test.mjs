// Everything that the HUD, the results and the shop can speak of has its name, in every language, from the first moment on.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { canvasLog, Element, installDom } from './fixtures/dom.js';
import { ALLIES, BASES, DEFENCE, EMPLACEMENTS, ENEMIES, STRIKES, WEAPONS, TURRETS } from '../src/config/index.js';
import { runNow } from '../src/core/tasks.js';
import { callSentry } from '../src/sim/sentries.js';
import { spawnEnemy } from '../src/sim/enemies.js';
import { createWorld, emptyInput, stepWorld } from '../src/sim/world.js';
import { LANGUAGES, T, TABLES, language, setLanguage } from '../src/text/index.js';
import { createHud } from '../src/ui/hud.js';
import { createTargets } from '../src/ui/hud/targets.js';

installDom();
const NIGHTS = [1, 2, 3, 4, 5, 6, 7, 'skirmish', 'defence', 'breach'], WRONG = /undefined|NaN|\[object|\bnull\b/;

/** Runs `check` in each language, then goes back to the one before. */
function inEach(check) {
  const was = language;
  try {
    for (const id of Object.keys(LANGUAGES)) { setLanguage(id); check(id); }
  } finally { setLanguage(was); }
}

/** The paths of all words of a table; what a list or a function holds is its own business. */
const pathsOf = (node, at = '') => (node && typeof node === 'object' && !Array.isArray(node) ? Object.entries(node).flatMap(([key, value]) => pathsOf(value, `${at}.${key}`)) : [at]);

test('every language has the same words', () => {
  const [first, ...others] = Object.values(TABLES).map((table) => pathsOf({ ...table, worldgen: null }).sort());
  for (const other of others) assert.deepEqual(other, first);
});

test('in Korean the game itself speaks in nouns or in -습니다, never in -요', () => {
  const file = (name) => readFileSync(new URL(`../src/text/ko/${name}.js`, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, '');
  for (const name of ['hud', 'screens', 'orders', 'world']) assert.deepEqual(file(name).match(/[가-힣]+(어|아|여|해|세|예|에|워|와|져|려|쳐|춰|나|써|둬|줘|내|돼)요(?![가-힣])/g), null, name);
});

test('every kind of machine, gun, strike and base has a name', () => inEach((id) => {
  for (const [what, table] of Object.entries({ ENEMIES, ALLIES, STRIKES, WEAPONS, turrets: DEFENCE.turrets, EMPLACEMENTS: { gun: EMPLACEMENTS.gun, turret: EMPLACEMENTS.turret } })) {
    for (const [kind, def] of Object.entries(table)) assert.ok(def.name && !WRONG.test(def.name), `${id}: ${what}.${kind}`);
  }
  for (const [size, { label }] of Object.entries(BASES.sizes)) assert.ok(label, `${id}: base ${size}`);
}));

test('with every kind of machine on the field no label, banner or map says that something is undefined, on any night', () => inEach((id) => {
  for (const night of NIGHTS) {
    const world = createWorld(night, { seed: 5 }), p = world.player, root = new Element('div'), hud = createHud(root), targets = createTargets(world);
    const clean = (text, where) => assert.ok(!WRONG.test(text), `${id}, ${night}, ${where}: ${WRONG.exec(text) && text.slice(Math.max(0, text.search(WRONG) - 40)).slice(0, 80)}`);
    const look = (where) => {
      targets.update();
      for (const t of targets.list) clean(`${t.label} ${t.name}`, `${t.kind} after ${where}`);
      hud.update(world, { yaw: p.aim, pitch: 0, mapHeld: true }, () => ({ x: 400, y: 300, visible: true }));
      clean(root.textContent, where);
      for (const [call, text] of canvasLog.calls) if (call === 'fillText') clean(String(text), `the map after ${where}`);
      canvasLog.calls.length = 0;
    };
    canvasLog.on = true;
    runNow(hud.prepare(world));
    hud.mount(world);
    delete world.opening;
    callSentry(world, TURRETS.gun, p.x + 100, p.y, 0);
    Object.keys(ENEMIES).forEach((type, i) => spawnEnemy(world, type, p.x + 300 + (i % 6) * 160, p.y - 300 - Math.floor(i / 6) * 200));
    stepWorld(world, emptyInput(), 1 / 60);
    for (const ev of world.events.drain()) hud.handleEvent(ev);
    look('the start');
    for (const type of Object.keys(ENEMIES)) {
      const at = { x: p.x + 300, y: p.y, enemy: type };
      if (ENEMIES[type].boss) for (const ev of [{ type: 'bossArrive', ...at, spots: [[at.x, at.y]] }, { type: 'giantHurt', ...at, slabs: 1, left: 1 }]) hud.handleEvent(ev);
      for (const ev of [{ type: 'wave', ...at, spawn: type, count: 2 }, { type: 'scuteOff', ...at, left: 2, of: 3 }, { type: 'kill', ...at, owner: 'player', radius: 10, score: 1, mass: 1 }]) hud.handleEvent(ev);
      look(type);
    }
    for (const s of world.sentries) hud.handleEvent({ type: 'sentryEnd', x: p.x, y: p.y, name: s.def.name, kind: s.kind, town: s.town, place: s.place, cause: 'lost' });
    look('the guns');
    hud.clear();
  }
  canvasLog.on = false;
  canvasLog.calls.length = 0;
}));
