// What the loading screen tells of each mission (src/ui/orders.ts, src/ui/dropmap.ts): that it is short, whole in every language, and gives nothing away.
import assert from 'node:assert/strict';
import test from 'node:test';
import { BREACH, ENDLESS, MAPVIEW, MISSIONS, OBSTACLE_SHAPES, STORY_EFFECTS } from '../src/config/index.ts';
import { landOf, ordersOf } from '../src/ui/orders.ts';
import { startOpening } from '../src/sim/player.ts';
import { fieldOf } from '../src/ui/dropmap.ts';
import { describeMods, missionModsFromStory } from '../src/story/consequences.ts';
import { LOADOUT_STRIKES } from '../src/core/campaign/progress.ts';
import { createWorld } from '../src/sim/world.ts';
import { watch } from './lib/battle.mjs';
import { T, TABLES, language, setLanguage } from '../src/text/index.ts';

const MODS = [undefined, { defendTarget: 'clinic' }, { defendTarget: 'generator', trucks: 10 }];
function inEach(check) {
  const previous = language;
  try {
    for (const id of Object.keys(TABLES)) { setLanguage(id); check(id); }
  } finally { setLanguage(previous); }
}
const allGoals = () => Object.keys(MISSIONS).flatMap((id) => MODS.map((mods) => [id, ordersOf(id, mods).goals]));

test('every mission has readable goals in every language', () => inEach((language) => {
  for (const [id, goals] of allGoals()) {
    assert.ok(goals.length > 0, `${language} ${id}: ${goals.length}`);
    for (const goal of goals) {
      assert.doesNotMatch(goal, /undefined|NaN|null|\[object/, `${language} ${id}`);
      assert.ok(goal.trim(), `${language} ${id}: ${goal.length} "${goal}"`);
    }
  }
}));

test('briefing limits match the restrictions in the world', () => {
  const skirmish = { biome: 'farmland', settlement: 'random', size: 'medium', weather: 'clear', time: 'night' };
  for (const id of Object.keys(MISSIONS)) {
    for (const mods of id === '2' ? MODS.slice(1) : [undefined]) {
      const world = createWorld(+id || id, { seed: 7, mods, loadout: LOADOUT_STRIKES, skirmish });
      const restricted = LOADOUT_STRIKES.length - world.call.loadout.length;
      const expected = [world.ward, world.roof, world.map.pall].filter(Boolean).length + restricted;
      inEach((locale) => {
        const { limits } = ordersOf(id, mods);
        assert.equal(limits.length, expected, `${locale} ${id} ${mods?.defendTarget ?? ''}`);
        for (const [what, rule] of limits) assert.ok(what.trim() && rule.trim(), `${locale} ${id}`);
      });
    }
  }
});

test('goals reflect the configured counts and selected defense target', () => inEach(() => {
  const numbers = (id, mods) => ordersOf(id, mods).goals.join(' ').match(/\d+/g)?.map(Number) ?? [];
  const extra = MISSIONS[5].trucks + 1;
  assert.ok(numbers(5).includes(MISSIONS[5].trucks));
  assert.ok(numbers(5, { trucks: extra }).includes(extra));
  assert.ok(numbers(6).includes(BREACH.lines.length));
  assert.ok(numbers('skirmish').includes(ENDLESS.extract.minWave));
  assert.notDeepEqual(ordersOf(2, { defendTarget: 'clinic' }).goals, ordersOf(2, { defendTarget: 'generator' }).goals);
}));

test('a night of the story has its goals and no other description, a mode its rules', () => inEach(() => {
  for (const [id, { brief }] of Object.entries(MISSIONS)) assert.equal(!!brief, !(+id), id);
  assert.deepEqual(describeMods({ defendTarget: 'clinic', trucks: 10 }), []);
}));

test('briefings show earned story bonuses only', () => inEach(() => {
  const rows = (id, vars) => describeMods(missionModsFromStory(id, new Map(Object.entries({ guns_lost: '', ...vars }))));
  const { deeds, gains } = T.screens.mods;
  const { held } = STORY_EFFECTS.frontGate;
  assert.deepEqual(rows(5, { gates_held: held }), [[deeds.frontGate, gains.frontGate]]);
  assert.deepEqual(rows(5, { gates_held: held - 1 }), []);
  const saved = MISSIONS[5].trucks;
  assert.deepEqual(rows(6, { saved }), [[deeds.trucks(saved), gains.escort(saved * STORY_EFFECTS.salvagedPerTruck)]]);
  assert.deepEqual(rows(6, { saved: 0 }), []);
  const power = (held) => rows(7, { defended: 'generator', n2_held: held }).find(([deed]) => deed === deeds.power);
  assert.ok(power(true)[1].includes(gains.walkers(STORY_EFFECTS.powerHeld.walkers)));
  assert.equal(power(false), undefined);
}));

test('whoever joins on the last night has a place of their own at the wall', () => {
  const w = createWorld(7, { seed: 1, giant: false, mods: { walkers: STORY_EFFECTS.powerHeld.walkers } });
  watch(w, 16);
  const along = w.allies.filter((a) => !a.crew && !a.returned);
  assert.equal(along.length, STORY_EFFECTS.powerHeld.walkers);
  for (const [i, a] of along.entries()) {
    assert.ok(a.mode === 'stand' && Math.hypot(a.x - a.ai.postX, a.y - a.ai.postY) < 60, `${a.type} stands there`);
    for (const b of along.slice(i + 1)) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > a.radius + b.radius, 'none in another');
  }
});

test('the drawing shows the landing, what the night is about and where the swarm comes from; the ash keeps its own', () => {
  const shown = (id, mods) => { const world = createWorld(id, { seed: 7, mods }); return { world, field: fieldOf(world) }; };
  for (const [id, mods] of [[1], [2, { defendTarget: 'clinic' }], [2, { defendTarget: 'generator' }], [3], [4], [5], [6], [7]]) {
    const { world, field } = shown(id, mods), marks = [...field.hold, ...field.prey];
    if (world.map.pall) assert.equal(field.prey.length, 0, 'ash hides the nests');
    else assert.ok(marks.some((mark) => mark.name?.trim()), 'the main objective has a label');
    if (world.convoy) assert.equal(field.prey.length, new Set(world.map.anchors.road.blocks.map(({ block }) => block)).size);
    if (world.breach) assert.ok(field.prey.some(({ x, y }) => x === world.breach.base.x && y === world.breach.base.y));
    if (id === 2) assert.equal(field.hold.length, world.structures.length);
    assert.equal(world.map.name, landOf(id, mods), 'one name of the land, before the map is there and after');
    for (const { x, y } of marks) assert.ok(x >= 0 && x <= world.arena.w && y >= 0 && y <= world.arena.h, `night ${id}`);
    startOpening(world, 0);
    assert.deepEqual(field.land, [world.player.x, world.player.y], `night ${id}`);
  }
  for (const id of [1, 2, 4, 7]) assert.ok(shown(id).field.foes.length, `night ${id}`);
});

test('every kind of obstacle belongs to one group of colours on the drawn map', () => {
  const grouped = Object.values(MAPVIEW.groups).flat();
  assert.deepEqual(grouped.toSorted(), Object.keys(OBSTACLE_SHAPES).toSorted());
});
