// Type dependencies must respect the same layers as values. Only runtime cycles can affect initialization.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

const SRC = path.resolve(import.meta.dirname, '../src');
const LEVELS = [['text', 'theme'], ['config'], ['core'], ['models'], ['sim', 'story'], ['render', 'audio'], ['ui'], ['app']];

function dependencies(file) {
  const source = ts.createSourceFile(file, fs.readFileSync(path.join(SRC, file), 'utf8'), ts.ScriptTarget.Latest);
  const paths = [];
  function add(specifier, typeOnly = false) {
    if (!specifier || !ts.isStringLiteralLike(specifier) || !specifier.text.startsWith('.')) return;
    paths.push({ from: file, to: path.posix.join(path.posix.dirname(file), specifier.text), typeOnly });
  }
  function visit(node) {
    if (ts.isImportDeclaration(node)) add(node.moduleSpecifier, node.importClause?.isTypeOnly);
    else if (ts.isExportDeclaration(node)) add(node.moduleSpecifier, node.isTypeOnly);
    else if (ts.isImportTypeNode(node)) add(node.argument.literal, true);
    else if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) add(node.arguments[0]);
    ts.forEachChild(node, visit);
  }
  visit(source);
  return paths;
}

const files = fs.readdirSync(SRC, { recursive: true }).filter((f) => f.endsWith('.ts')).map((f) => f.split(path.sep).join('/')).sort();
const edges = files.flatMap(dependencies);
const pairs = edges.filter(({ typeOnly }) => !typeOnly);
const imports = new Map(files.map((file) => [file, []]));
for (const { from, to } of pairs) imports.get(from).push(to);

const inside = (file, folder) => file.startsWith(`${folder}/`);
const layerOf = (file) => file.split('/')[0];
const levelOf = (file) => LEVELS.findIndex((level) => level.includes(layerOf(file)));

/** Fails with one line per import that breaks a rule. */
function none(broken, rule) {
  assert.deepEqual(broken.map(({ from, to }) => `${from} -> ${to}`), [], rule);
}

test('every import of the source is understood', () => {
  assert.ok(pairs.length, 'found imports to inspect');
  assert.deepEqual(files.filter((f) => levelOf(f) < 0), [], 'every folder has its layer');
  none(edges.filter(({ to }) => !imports.has(to)), 'imports lead to files');
});

test('layers use values and types from lower layers only', () => {
  none(edges.filter(({ from, to }) => layerOf(from) !== layerOf(to) && levelOf(to) >= levelOf(from)), LEVELS.map((level) => level.join(', ')).join(' < '));
});

test('core primitives stay independent and domain helpers do not import sibling domains', () => {
  const crossDomain = edges.filter(({ from, to }) =>
    inside(from, 'core') && inside(to, 'core') && path.posix.dirname(to) !== 'core'
    && path.posix.dirname(from) !== path.posix.dirname(to));
  none(crossDomain, 'core domains may use their own helpers and the common primitives');
});

test('configuration dependencies flow from shared rules to specific recipes', () => {
  const shared = ['config'];
  const domains = {
    config: [],
    'config/combat': shared,
    'config/missions': shared,
    'config/world': [...shared, 'config/missions'],
    'config/fleet': [...shared, 'config/missions'],
    'config/presentation': [...shared, 'config/combat', 'config/missions'],
  };
  const violations = edges.filter(({ from, to }) => {
    if (!inside(from, 'config') || !inside(to, 'config') || from === 'config/index.ts') return false;
    const origin = path.posix.dirname(from), target = path.posix.dirname(to);
    return to === 'config/index.ts' || (origin !== target && !domains[origin]?.includes(target));
  });
  none(violations, 'config/index.ts is only the public entry point');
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

test('a folder of the simulation is entered only by its front door: x.ts beside x/, or x/index.ts', () => {
  const folders = new Set(files.filter((f) => inside(f, 'sim')).map((f) => path.posix.dirname(f)).filter((d) => d !== 'sim'));
  const doorOf = (folder) => [`${folder}.ts`, `${folder}/index.ts`].find((f) => imports.has(f)); // none: sim/squad, worldgen/settlements
  const doors = [...folders].map((folder) => ({ folder, door: doorOf(folder) })).filter(({ door }) => door);
  assert.ok(doors.length, 'the front doors are found');
  const sneaks = ({ from, to }) => doors.some(({ folder, door }) => inside(to, folder) && to !== door && from !== door && !inside(from, folder));
  none(pairs.filter(sneaks), 'past a front door');
});

test('the simulation (but for worldgen) and the renderer take constants from config/index.ts', () => {
  const bound = (file) => (inside(file, 'sim') && !inside(file, 'sim/worldgen')) || inside(file, 'render');
  none(edges.filter(({ from, to, typeOnly }) =>
    bound(from) && inside(to, 'config') && to !== 'config/index.ts' && !(typeOnly && to === 'config/records.ts')), 'a single config file');
});
