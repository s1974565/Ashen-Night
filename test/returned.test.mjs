// Who lives through the breakthrough of the sixth night fights again on the last one (sim/director/returned.ts).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Compiler } from 'inkjs/compiler/Compiler';
import { ALLY_AI, CARRIER, FINALE, PICKUP } from '../src/config/index.ts';
import { nightAgain } from '../src/app/replays.ts';
import { carrierAt } from '../src/core/flight/carrier.ts';
import { reserveFor } from '../src/core/campaign/reserve.ts';
import { applyMissionResult, describeMods, missionModsFromStory } from '../src/story/consequences.ts';
import { createStory } from '../src/story/story.ts';
import { spawnAlly } from '../src/sim/allies.ts';
import { sendCarrier } from '../src/sim/carriers.ts';
import { damageAlly } from '../src/sim/combat.ts';
import { missionResult } from '../src/sim/director.ts';
import { strengthOf } from '../src/sim/squad/room.ts';
import { createWorld } from '../src/sim/world.ts';
import { T } from '../src/text/index.ts';
import { watch } from './lib/battle.mjs';

const R = FINALE.returned, json = new Compiler(fs.readFileSync(new URL('../src/text/ko/story.ink', import.meta.url), 'utf8')).Compile().ToJson();
const last = (returned, more) => createWorld(7, { seed: 3, mods: { returned }, ...more });
const back = (w) => w.allies.filter((a) => a.returned && !a.dead);

test('those that stand as the sixth night is won are counted by kind, kept in the story, and the last night begins with them', () => {
  const w = createWorld(6, { seed: 3 });
  w.allies.length = 0;
  for (const type of ['trooper', 'trooper', 'trooper', 'launcher', 'walker', 'tank']) spawnAlly(w, type, w.player.x, w.player.y, { mode: 'push' });
  w.allies[0].dead = true;
  const { machinesLeft } = missionResult(w), story = createStory(json);
  assert.deepEqual(machinesLeft, { tank: 1, walker: 1, launcher: 1, trooper: 2 });
  applyMissionResult(6, story, { won: true, machinesLeft });
  const again = createStory(json);
  again.load(story.save());
  assert.deepEqual(missionModsFromStory(7, again).returned, machinesLeft);
  assert.equal(again.get('came_back'), 5);
  assert.equal(again.get('reserve_sent'), true);
  applyMissionResult(6, again, { won: true, machinesLeft: { tank: 0 } });
  assert.equal(again.get('came_back'), 0);
  applyMissionResult(6, again, { won: true, machinesLeft: { tank: 0, trooper: 44 } });
  assert.equal(again.get('reserve_sent'), false, 'a tank alone is no matter');
});

test('they come down at once, the big ones before the small, find room however many they are, and leave the room of those that are called', () => {
  const force = { tank: 2, walker: 12, launcher: 20, trooper: 70 }, w = last(force), came = [], told = [];
  watch(w, 25, (ev) => {
    if (ev.type === 'allyReturn') told.push([ev.n, ev.reserve, ev.short]);
    if (ev.type === 'allySpawn' && w.allies.find((a) => a.id === ev.id).returned) came.push(ev.allyType);
  });
  assert.deepEqual(told, [[strengthOf(force), 0, false]]);
  assert.deepEqual(came.reduce((n, t) => ({ ...n, [t]: (n[t] ?? 0) + 1 }), {}), force);
  const first = (type) => came.indexOf(type), end = (type) => came.lastIndexOf(type);
  assert.ok(first('walker') < first('launcher') && first('launcher') < first('trooper') && end('walker') < end('launcher') && end('launcher') < end('trooper'));
  assert.ok(back(w).every((a) => a.mode === 'stand'));
  const others = w.allies.filter((a) => !a.returned && !a.crew && !a.dead).length;
  let called = 0;
  while (spawnAlly(w, 'trooper', w.player.x, w.player.y, { mode: 'follow' })) called++;
  assert.equal(called + others, ALLY_AI.maxAlive);
});

test('the tanks come one after the other, never in the same rhythm, each on a place of its own, and stand before the swarm is there', () => {
  const w = last({ tank: 5, walker: 14 }), set = new Map(), down = [], hull = 2 * PICKUP.hull.along[1];
  let nearest = Infinity;
  while (w.time < 34) {
    watch(w, 0.05, (ev) => { if (ev.type === 'carrierDown') down.push(w.time); });
    for (const c of w.carriers) if (!set.has(c)) set.set(c, w.time);
    const at = w.carriers.filter((c) => c.t > 1.5 && c.t < CARRIER.arrive + CARRIER.wait + CARRIER.leave - 1.5).map((c) => carrierAt(c, w.ship, {}));
    for (const [i, a] of at.entries()) for (const b of at.slice(0, i)) nearest = Math.min(nearest, Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z));
  }
  const starts = [...set.values()], gaps = starts.slice(1).map((t, i) => t - starts[i]);
  assert.equal(down.length, 5);
  assert.ok(gaps.every((g) => g > 2), gaps.join(' '));
  assert.ok(gaps.slice(1).every((g, i) => Math.abs(g - gaps[i]) > 0.3), gaps.join(' '));
  assert.ok(nearest > hull, `${nearest} apart between the ship and the ground`);
  assert.ok(down.at(-1) < 30, `the last one at ${down.at(-1)} s`);
});

test('two carriers that are sent to one place at once go one after the other, and to two places', () => {
  const w = createWorld(6, { seed: 3 }), { x, y } = w.player;
  for (let i = 0; i < 2; i++) sendCarrier(w, 'tank', x, y, 0, 'push');
  assert.equal(w.carriers.length, 1);
  watch(w, Math.max(...CARRIER.apart) + 0.1);
  const [a, b] = w.carriers;
  assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= CARRIER.clear);
});

test('the night begins with two squads and a tank at least: the ship adds the kinds that are missing, the big ones first, and nothing to those who are enough', () => {
  const { reserve } = R, all = { tank: 0, walker: 0, launcher: 0, trooper: 0 };
  assert.deepEqual([reserveFor({}), reserveFor(all)], [reserve, reserve]);
  assert.deepEqual(reserveFor({ tank: 2, walker: 1, trooper: 35 }), { walker: 3, launcher: 5 }, '44 in all, however few of them are big');
  assert.deepEqual(reserveFor({ tank: 1, walker: 9, trooper: 2 }), { launcher: 8, trooper: 25 });
  assert.deepEqual(reserveFor({ trooper: 44 }), { tank: 1 }, 'a tank whoever else is there');
  assert.deepEqual(reserveFor({ tank: 1, trooper: 44 }), {});
  for (const [none, told] of [[undefined, [0, 45, true]], [{ tank: 1, launcher: 3 }, [4, 41, true]]]) {
    const w = last(none), heard = [];
    watch(w, 25, (ev) => { if (ev.type === 'allyReturn') heard.push([ev.n, ev.reserve, ev.short]); });
    assert.deepEqual(heard, [told]);
    for (const [type, n] of Object.entries(reserve)) assert.equal(w.allies.filter((a) => a.returned && a.type === type).length, n, type);
  }
});

test('the preparation names them from big to small without those that are none, and the last night by itself has a middle number', () => {
  const [[, line], ...rest] = describeMods({ returned: { trooper: 46, launcher: 0, walker: 4, tank: 1 } }), names = ['tank', 'walker', 'trooper'].map((type) => T.allies[type].name);
  assert.ok(names.every((name, i) => line.includes(name) && (!i || line.indexOf(name) > line.indexOf(names[i - 1]))), line);
  assert.equal(rest.length, 0);
  assert.ok(!line.includes(T.allies.launcher.name) && /\b46/.test(line));
  const [[deed, reserve], ...more] = describeMods({ returned: { tank: 0, trooper: 0 } });
  assert.deepEqual([deed, more], [T.screens.mods.deeds.reserve, []], 'nobody came back: the ship alone');
  assert.ok(Object.entries(R.reserve).every(([type, n]) => reserve.includes(T.screens.mods.returned(T.allies[type].name, n))), reserve);
  assert.deepEqual(describeMods({}), []);
  assert.deepEqual(nightAgain(7, json).results.mods.returned, R.usual);
});
