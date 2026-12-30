// Whom the player has met (src/ui/met.ts) and what the preparation says of their armour: nobody is shown before, and marks mean what the rules of armour do.
import assert from 'node:assert/strict';
import test from 'node:test';
import { ENEMIES, GIANT, MISSIONS, STRIKES, WEAPONS } from '../src/config/index.ts';
import { FOES } from '../src/config/presentation/ui.ts';
import { nthOf } from '../src/core/campaign/progress.ts';
import { markFinished } from '../src/core/campaign/unlocks.ts';
import { penetration } from '../src/sim/combat.ts';
import { createWorld, missionMap } from '../src/sim/world.ts';
import { spawnEnemy } from '../src/sim/enemies.ts';
import { createEncounters } from '../src/ui/hud/encounters.ts';
import { forgetMet, meet, metFoes } from '../src/ui/met.ts';
import { asTold, fromAbove } from '../src/ui/mapview.ts';
import { MOST, levelPips } from '../src/ui/screens/cards.ts';


test('nobody has been met before the first night; a night that is behind has shown its own', () => {
  assert.deepEqual(metFoes(1), []);
  assert.deepEqual(metFoes(), []);
  for (const id of [2, 4]) assert.ok(!metFoes(id).includes('massif'), `night ${id}`);
  for (const id of [3, 5, 6, 7]) assert.ok(metFoes(id).includes('massif'), `night ${id}`);
  assert.ok(!metFoes(3).includes('nest'));
  assert.deepEqual(metFoes(7), Object.keys(FOES));
});

test('who has been met is kept from visit to visit; a store that is broken, holds something else or takes nothing hurts nobody', async () => {
  const before = globalThis.localStorage, visit = async (stored, name) => { // a page that is opened with this in its store
    const kept = { ':met': stored, ':taught': stored }, own = (key) => Object.keys(kept).find((end) => key.endsWith(end));
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (key) => kept[own(key)] ?? null, setItem(key, value) { if (stored === 'full') throw new Error('full'); kept[own(key)] = value; } } });
    const [met, taught] = await Promise.all([import(`../src/ui/met.ts?${name}`), import(`../src/ui/taught.ts?${name}`)]);
    return { ...met, ...taught, kept };
  };
  try {
    for (const [i, stored] of [null, 'full', '{broken', '{}', '7', 'true', '{"mite":1}'].entries()) {
      const { meet: greet, metFoes: known, isTaught, setTaught, kept } = await visit(stored, `store${i}`);
      assert.deepEqual(known(1), [], `${stored}`);
      assert.ok(greet('beetle'));
      assert.deepEqual(known(1), ['beetle']);
      if (stored !== 'full') assert.equal(kept[':met'], '["beetle"]');
      assert.ok(!isTaught('jump'));
      setTaught('jump');
      assert.ok(isTaught('jump'));
    }
    assert.deepEqual((await visit('["colossus","nobody"]', 'again')).metFoes(1), ['colossus'], 'an id that is nobody is passed over');
  } finally {
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: before });
  }
});

test('the map of a night ahead has no mark that the story has not told of', () => {
  const told = (id) => asTold(missionMap(id, { seed: 7 })).anchors;
  for (const id of [1, 2, 4, 3, 5, 7]) assert.deepEqual(told(id).bases, [], `night ${id}`);
  for (const id of [1, 2, 4, 3, 5, 6, 7]) assert.equal(told(id).bossSpawn, undefined, `night ${id}`);
  assert.equal(told(6).bases.length, 1);
  assert.equal(told(3).nests, undefined);
});

test('nobody sees through the ash, not even who plays the night again: no nests, no bases, nothing the swarm has grown', () => {
  const canyon = missionMap(3, { seed: 7 }), again = asTold(canyon, true), grown = ({ obstacles }) => obstacles.filter(({ kind }) => ['eggs', 'spire'].includes(kind)).length;
  assert.deepEqual([again.anchors.nests, again.anchors.bases], [undefined, []]);
  assert.ok(canyon.anchors.nests.length && canyon.anchors.bases.length && grown(canyon) && !grown(fromAbove(canyon)));
  assert.ok(fromAbove(canyon).obstacles.length > canyon.obstacles.length * 0.9, 'the land is all there');
  const other = missionMap(4, { seed: 7 });
  assert.ok(asTold(other, true) === other && fromAbove(other) === other, 'elsewhere all is known by then');
});

test('each of them comes on the night that is said to bring it', () => {
  const told = (part, found = new Set()) => {
    if (typeof part === 'string') found.add(part);
    else if (part && typeof part === 'object') for (const [key, value] of Object.entries(part)) { found.add(key); told(value, found); }
    return found;
  };
  for (const [foe, id] of Object.entries(FOES)) {
    assert.ok(ENEMIES[foe].name, foe);
    const { objective, recipe, ...row } = MISSIONS[id];
    if (['rampart', 'convoy', 'nests'].includes(objective) || foe === GIANT.enemy) continue; // theirs stand in tables of their own
    assert.ok(told(row).has(foe), `${foe}, night ${id}`);
  }
  assert.equal(FOES[GIANT.enemy], GIANT.first);
});

test('who falls has been met, and a large one near by', () => {
  const world = createWorld(GIANT.first, { seed: 7 }), { x, y } = world.player, encounters = createEncounters(world), met = () => metFoes();
  spawnEnemy(world, 'colossus', x + 9000, y);
  encounters.update();
  assert.deepEqual(met(), []);
  spawnEnemy(world, GIANT.enemy, x + 900, y);
  spawnEnemy(world, 'colossus', x + 900, y);
  world.time += 5;
  encounters.update();
  assert.deepEqual(met(), ['colossus', GIANT.enemy]);
  for (const type of ['mite', 'mothernest', 'mine', GIANT.enemy]) encounters.fell(type);
  assert.deepEqual(met(), ['mite', 'nest', 'colossus', GIANT.enemy]);
  assert.equal(meet('mite'), false);
  markFinished();
  assert.deepEqual(metFoes(), Object.keys(FOES));
  forgetMet();
  assert.deepEqual(metFoes(1), [], 'a new story after a finished one begins among strangers');
  assert.ok(!metFoes(2).includes('nest'));
});

test('the gauges show penetration and armour level for level: more marks get through in full, as many in part', () => {
  assert.deepEqual([0, 1, 4, MOST, MOST + 3].map(levelPips), [0, 1, 4, MOST, MOST]);
  for (const foe of Object.keys(FOES)) {
    const { armor } = ENEMIES[foe];
    assert.ok(armor <= MOST, `${foe}: one level is beyond the gauge`);
    for (const { name, ap } of [...Object.values(WEAPONS), ...Object.values(STRIKES)].filter((arm) => arm.ap !== undefined)) {
      const [through, own] = [ap, armor].map(levelPips), share = penetration(ap, armor);
      assert.equal(through > own ? 1 : through < own ? 0 : share, share, `${name} on ${foe}`);
    }
  }
});
