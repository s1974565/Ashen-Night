// The shape of the source (docs/ARCHITECTURE.md "Layers"): imports point downward and never in a circle, a folder of the simulation is entered
// by its front door, and constants come from config/index.js where the contract says so.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const SRC = path.resolve(import.meta.dirname, '../src');
const LEVELS = [['text'], ['config'], ['core'], ['models'], ['sim', 'story'], ['render', 'audio'], ['ui'], ['app']]; // from the bottom up
/** Static imports and re-exports of other modules here; types named in comments do not count. */
const IMPORT = /^(?:import|export)\b(?:[^'"]*?\bfrom)?\s*'(\.[^']+\.js)'/gm;

const files = fs.readdirSync(SRC, { recursive: true }).filter((f) => f.endsWith('.js')).map((f) => f.split(path.sep).join('/')).sort();
/** File -> the files it imports, as paths within src/. */
const imports = new Map(files.map((file) => {
  const text = fs.readFileSync(path.join(SRC, file), 'utf8');
  return [file, [...text.matchAll(IMPORT)].map(([, to]) => path.posix.join(path.posix.dirname(file), to))];
}));
const pairs = [...imports].flatMap(([from, all]) => all.map((to) => ({ from, to })));

const inside = (file, folder) => file.startsWith(`${folder}/`);
const layerOf = (file) => file.split('/')[0];
const levelOf = (file) => LEVELS.findIndex((level) => level.includes(layerOf(file)));

/** Fails with one line per import that breaks a rule. */
function none(broken, rule) {
  assert.deepEqual(broken.map(({ from, to }) => `${from} -> ${to}`), [], rule);
}

test('every import of the source is understood', () => {
  assert.ok(files.length > 200 && pairs.length > 800, `${files.length} files, ${pairs.length} imports`);
  assert.deepEqual(files.filter((f) => levelOf(f) < 0), [], 'every folder has its layer');
  none(pairs.filter(({ to }) => !imports.has(to)), 'imports lead to files');
});

test('layers import only downward', () => {
  none(pairs.filter(({ from, to }) => layerOf(from) !== layerOf(to) && levelOf(to) >= levelOf(from)), LEVELS.map((l) => l.join(', ')).join(' < '));
});

test('no import cycles', () => {
  const state = new Map(), cycles = []; // state: undefined, 'open' (on the way here) or 'done'
  const visit = (file, way) => {
    if (state.get(file) === 'open') cycles.push([...way.slice(way.indexOf(file)), file].join(' -> '));
    if (state.has(file)) return;
    state.set(file, 'open');
    for (const to of imports.get(file) ?? []) visit(to, [...way, file]);
    state.set(file, 'done');
  };
  files.forEach((file) => visit(file, []));
  assert.deepEqual(cycles, []);
});

test('a folder of the simulation is entered only by its front door: x.js beside x/, or x/index.js', () => {
  const folders = new Set(files.filter((f) => inside(f, 'sim')).map((f) => path.posix.dirname(f)).filter((d) => d !== 'sim'));
  const doorOf = (folder) => [`${folder}.js`, `${folder}/index.js`].find((f) => imports.has(f)); // none: sim/squad, worldgen/settlements
  const doors = [...folders].map((folder) => ({ folder, door: doorOf(folder) })).filter(({ door }) => door);
  assert.ok(doors.length >= 5, 'the front doors are found');
  const sneaks = ({ from, to }) => doors.some(({ folder, door }) => inside(to, folder) && to !== door && from !== door && !inside(from, folder));
  none(pairs.filter(sneaks), 'past a front door');
});

test('the simulation (but for worldgen) and the renderer take constants from config/index.js', () => {
  const bound = (file) => (inside(file, 'sim') && !inside(file, 'sim/worldgen')) || inside(file, 'render');
  none(pairs.filter(({ from, to }) => bound(from) && inside(to, 'config') && to !== 'config/index.js'), 'a single config file');
  none(pairs.filter(({ from, to }) => inside(from, 'config') && from !== 'config/index.js' && to === 'config/index.js'), 'config files import each other directly');
});
