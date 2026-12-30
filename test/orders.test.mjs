// What the loading screen tells of each mission (src/ui/orders.js, src/ui/dropmap.js): that it is short, whole in every language, and gives nothing away.
import assert from 'node:assert/strict';
import test from 'node:test';
import { BREACH, ENDLESS, MAPVIEW, MISSIONS, OBSTACLE_SHAPES, STORY_EFFECTS, STRIKES } from '../src/config/index.js';
import { landOf, ordersOf } from '../src/ui/orders.js';
import { startOpening } from '../src/sim/player.js';
import { fieldOf } from '../src/ui/dropmap.js';
import { describeMods, missionModsFromStory } from '../src/story/consequences.js';
import { LOADOUT_STRIKES } from '../src/core/campaign.js';
import { createWorld } from '../src/sim/world.js';
import { watch } from './lib/battle.mjs';
import { T, TABLES, setLanguage } from '../src/text/index.js';

const MODS = [undefined, { defendTarget: 'clinic' }, { defendTarget: 'generator', trucks: 10 }];
const inEach = (check) => { for (const id of Object.keys(TABLES)) { setLanguage(id); check(id); } setLanguage('ko'); };
const allGoals = () => Object.keys(MISSIONS).flatMap((id) => MODS.map((mods) => [id, ordersOf(id, mods).goals]));

test('every mission has two or three short goals in every language', () => inEach((language) => {
  const most = language === 'ko' ? 20 : 36; // one line even in a small window
  for (const [id, goals] of allGoals()) {
    assert.ok(goals.length >= 2 && goals.length <= 3, `${language} ${id}: ${goals.length}`);
    for (const goal of goals) {
      assert.doesNotMatch(goal, /undefined|NaN|null|\[object/, `${language} ${id}`);
      assert.ok(goal.length <= most, `${language} ${id}: ${goal.length} "${goal}"`);
    }
  }
}));

test('the goals give nothing away: no surprise, no way a night goes wrong, no weapon that one may not have', () => inEach((language) => {
  const said = allGoals().flatMap(([, goals]) => goals), arms = [...Object.values(STRIKES).map(({ name }) => name), T.hud.loads.rockets];
  for (const line of said) {
    assert.doesNotMatch(line, /산괴|거상|함대|뚫리면|물러나|어미|화로|Massif|Coloss|fleet|falls|fall back|Mother|furnace/i, language);
    for (const arm of arms) assert.ok(!line.includes(arm), `${language}: "${line}" names ${arm}`);
  }
}));

test('a limit is told on the nights that have one, short, and no other', () => inEach((language) => {
  const most = language === 'ko' ? 40 : 64;
  for (const id of Object.keys(MISSIONS)) {
    for (const mods of id === '2' ? MODS.slice(1) : [undefined]) {
      const { limits } = ordersOf(id, mods), world = createWorld(+id || id, { seed: 7, mods, loadout: LOADOUT_STRIKES, skirmish: { biome: 'farmland', settlement: 'random', size: 'medium', weather: 'clear', time: 'night' } });
      const binds = [world.ward, world.roof, world.map.pall, world.call.loadout.length < LOADOUT_STRIKES.length].filter(Boolean).length;
      assert.equal(limits.length, binds, `${language} ${id} ${mods?.defendTarget ?? ''}`);
      for (const [what, rule] of limits) assert.ok(what && rule && (what + rule).length <= most, `${language} ${id}: ${rule}`);
    }
  }
}));

test('numbers and places come from the configuration and the story', () => {
  const said = (id, mods) => ordersOf(id, mods).goals.join('\n');
  assert.match(said(5), new RegExp(`장갑차 ${MISSIONS[5].trucks}대`));
  assert.match(said(5, { trucks: 10 }), /장갑차 10대/);
  assert.match(said(6), new RegExp(`방어벽 ${BREACH.lines.length}겹`));
  assert.match(said('skirmish'), new RegExp(`${ENDLESS.extract.minWave}번째`));
  assert.match(said(2, { defendTarget: 'clinic' }), /새터역/);
  assert.match(said(2, { defendTarget: 'generator' }), /발전 단지/);
});

test('a night of the story has its goals and no other description, a mode its rules', () => inEach(() => {
  for (const [id, { brief }] of Object.entries(MISSIONS)) assert.equal(!!brief, !(+id), id);
  assert.deepEqual(describeMods({ defendTarget: 'clinic', trucks: 10 }), []);
}));

test('a deed on an earlier night is told with all that came of it, in one line', () => {
  const told = (id, vars) => describeMods(missionModsFromStory(id, new Map(Object.entries({ guns_lost: '', ...vars })))).map((line) => line.join(': '));
  const last = (vars) => told(7, vars).filter((line) => !line.startsWith(T.screens.mods.deeds.reserve)), power = { defended: 'generator', n2_held: true };
  assert.deepEqual(told(5, { gates_held: 3 }), ['맨 앞 수문 사수: 적 수 감소']);
  assert.deepEqual(told(5, { gates_held: 2 }), []);
  assert.deepEqual(told(6, { saved: 6 }), ['장갑차 6대 호위: 경기갑 24대 합류']);
  assert.deepEqual(told(6, { saved: 0 }), []);
  assert.deepEqual(last(power), ['발전 단지 방어: 중기갑 4대 합류, 갈대목 포탑 2문 추가']);
  assert.deepEqual(last({ defended: 'generator', n2_held: false }), []);
});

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
  for (const [id, hold, prey, name, mods] of [[1, 1, 0, '대피소'], [2, 1, 0, '새터역', { defendTarget: 'clinic' }], [2, 3, 0, '발전 단지', { defendTarget: 'generator' }], [3, 0, 0],
    [4, 1, 0, '유도탑'], [5, 1, 5, '장갑차 편대'], [6, 0, 1, '대규모 기지'], [7, 1, 0, '대피소']]) {
    const { world, field } = shown(id, mods), marks = [...field.hold, ...field.prey];
    assert.deepEqual([field.hold.length, field.prey.length], [hold, prey], `night ${id}`);
    assert.equal(marks.find((mark) => mark.name)?.name, name);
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
