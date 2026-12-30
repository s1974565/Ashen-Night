// The swarm's walls on the panel (ui/hud/walls.ts): all of them from the first moment, how many gates and nests each has left, which one is fought over.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { killEnemy } from '../src/sim/combat.ts';
import { createWorld } from '../src/sim/world.ts';
import { mainGoal, sideGoals } from '../src/ui/hud/goals.ts';
import { wallLines } from '../src/ui/hud/walls.ts';
import { BREACH } from '../src/config/index.ts';
import { firstSeenLine } from '../src/story/radio.ts';
import { TABLES } from '../src/text/index.ts';
import { watch } from './lib/battle.mjs';

const numbers = (w) => wallLines(w).map(({ state, gates, nests }) => [state, ...(gates ? [gates.join('/'), nests.join('/')] : [])].join(' '));

test('each wall has its line with what is left of its gates and nests; one open gate moves the fight on, the others go on counting', () => {
  for (const id of [6, 'breach']) {
    const w = createWorld(id, { seed: 1 }), { lines, base } = w.breach;
    assert.deepEqual(numbers(w), ['now 3/3 2/2', 'next 2/2 2/2', 'next 1/1 2/2', 'next']);
    assert.ok(mainGoal(w).text.includes(BREACH.lines[0].name) && !sideGoals(w).some((g) => g.id === 'bases' && g.of), 'the nests are counted once');
    killEnemy(w, lines[0].bases[0].core, 'player');
    for (const f of lines[0].gates[1].furnaces) killEnemy(w, f, 'player');
    watch(w, 0.2);
    assert.deepEqual(numbers(w), ['past 2/3 1/2', 'now 2/2 2/2', 'next 1/1 2/2', 'next']);
    for (const f of lines[0].gates[0].furnaces) killEnemy(w, f, 'player');
    watch(w, 0.2);
    assert.equal(numbers(w)[0], 'past 1/3 1/2');
    for (const { gates } of lines.slice(1)) for (const f of gates[0].furnaces) killEnemy(w, f, 'player');
    watch(w, BREACH.lull * 2 + 2);
    assert.deepEqual(numbers(w).map((line) => line.split(' ')[0]), ['past', 'past', 'past', 'now']);
    killEnemy(w, base.core, 'player');
    watch(w, 0.2);
    assert.equal(numbers(w).at(-1), 'past');
  }
});

test('walls, gates and nests have one name each in every language: a wall by how far in it lies, a gate by its side', () => {
  for (const { breach: { lines, sizes }, hud } of Object.values(TABLES)) {
    for (const { name, short } of lines) assert.ok(name.startsWith(short), name);
    assert.deepEqual(lines[1].gates.map((g) => g.name), [lines[0].gates[0].name, lines[0].gates[2].name], 'left and right on both');
    assert.ok(sizes.small.label !== sizes.medium.label && hud.walls.rule);
  }
  assert.ok(!firstSeenLine(6, 'mine') && !firstSeenLine('breach', 'mine') && firstSeenLine(3, 'mine'), 'mines at the gates go without saying');
  const w = createWorld('breach', { seed: 1 });
  assert.ok(w.breach.lines[0].bases.every((b) => b.name.endsWith(BREACH.sizes.small.label) || b.name.includes(' nest')), w.breach.lines[0].bases[0].name);
});
