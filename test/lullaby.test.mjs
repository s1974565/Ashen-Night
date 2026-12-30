// The song on the last night (sim/director/lullaby.ts) and how the swarm listens to it (sim/enemies/trance.ts).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RADIO_RATE } from '../src/config/presentation/ui.ts';
import { ENEMIES, ENEMY_AI, FINALE, LULLABY, MISSIONS, RINGS, TRANCE } from '../src/config/index.ts';
import { hurtPlayer } from '../src/sim/combat.ts';
import { entrance, spawnEnemy, stillness } from '../src/sim/enemies.ts';
import { callFleet } from '../src/sim/fleet.ts';
import { createWorld } from '../src/sim/world.ts';
import { angleDiff } from '../src/core/math.ts';
import { TABLES } from '../src/text/index.ts';
import { missionModsFromStory } from '../src/story/consequences.ts';
import { dt, watch } from './lib/battle.mjs';

const [W, H] = MISSIONS[7].arena, QUIET = LULLABY.hush + LULLABY.song + LULLABY.dazed; // s from when the sound sets out until the first of them comes to
const ALL = TRANCE.stir + TRANCE.wake; // s from the end of the sound until everybody walks again
const WHOLE = LULLABY.plea + LULLABY.lead + QUIET + ALL + LULLABY.beaten + 1; // s from the first word of it until the line counts as lost
const REST = 240; // s after that in which all the rest is lost at the latest once nothing of the player's side stands any more
const SONG = ['plea', 'lullaby', 'lullabyCharge', 'lullabyEnd', 'stillComing'], END = ['lastStand', 'fleetCall'];
/** The flood of the last night, so far on that the line may be lost; nobody else comes. */
function assault(mods) {
  const w = createWorld(7, { seed: 3, mods, giant: false });
  Object.assign(w.finale, { index: 2, stage: { ...FINALE.stages[2], events: [] }, events: [], sent: FINALE.press.walk.map(() => 1e9), t: FINALE.line.steps.song.from });
  return w;
}
/** Most of what the player's side had is gone. */
function lose(w) {
  w.returning = null;
  watch(w, 0.05);
  for (const s of w.sentries) s.dead = true;
  for (const a of w.allies) a.dead = true;
}
/** Which of the events of the song, the rings and the fleet come within `seconds`, in their order. */
function heard(w, seconds, until) {
  const names = [];
  watch(w, seconds, (ev) => {
    if (![...SONG, ...END].includes(ev.type)) return false;
    names.push(ev.type);
    return ev.type === until;
  });
  return names;
}
const speed = (e) => Math.hypot(e.vx, e.vy);
/** An empty field on which nothing new comes. */
function field() {
  const w = createWorld(7, { seed: 3, giant: false });
  w.finale.over = true;
  return w;
}

test('Echo sings on the last night of the story, from aboard the ship', () => {
  const { echo } = missionModsFromStory(7, new Map([['guns_lost', '']])), w = assault({ echo });
  lose(w);
  let from = null;
  watch(w, WHOLE, (ev) => ev.type === 'lullaby' && (from = [ev.x, ev.y]));
  assert.deepEqual(from, [w.ship.x, w.ship.z]);
});

test('as the line is lost the radio despairs and Echo sings, once; they come on all the same, there is nowhere to go, and then the fleet is called', () => {
  const w = assault({ echo: true });
  assert.deepEqual(heard(w, 5), [], 'not while the line holds');
  lose(w);
  assert.deepEqual(heard(w, WHOLE + REST, 'fleetCall'), [...SONG, ...END]);
  assert.deepEqual(heard(w, 40), [], 'never again');
});

test('it does not matter why the line is lost: giants that have come through it bring the song on', () => {
  const w = assault({ echo: true }), { giants, steps: { song: { through } } } = FINALE.line;
  assert.deepEqual(heard(w, 0.2), []);
  for (let i = 0; i < giants; i++) spawnEnemy(w, 'colossus', RINGS.middle[0] * W + i * 300, RINGS.middle[1] * H - RINGS.rows[0].r + through + 80);
  assert.deepEqual(heard(w, 0.2), ['plea']);
});

test('the fleet comes also if the player falls or the last giant dies while it is sung', () => {
  const w = assault({ echo: true });
  lose(w);
  Object.assign(w, { lifeline: true });
  watch(w, LULLABY.plea + LULLABY.lead + 3);
  for (const e of w.bigEnemies) e.dead = true;
  Object.assign(w.player, { mode: 'pilot', iframes: 0 });
  hurtPlayer(w, 1e4);
  assert.deepEqual(heard(w, WHOLE + REST, 'fleetCall'), [...SONG.slice(2), ...END]);
});

test('when the last mech of the reserve is gone Echo still sings before the fleet is called', () => {
  const w = assault({ echo: true });
  Object.assign(w, { lifeline: true, reinforce: 0 });
  w.finale.t = 0;
  assert.deepEqual(heard(w, WHOLE + FINALE.line.steps.fleet.spent + 1, 'fleetCall'), [...SONG, ...END]);
});

test('as the radio calls for everything, every strike is ready', () => {
  const w = assault({ echo: true });
  lose(w);
  w.call.cooldowns.barrage = 500;
  assert.ok(heard(w, WHOLE, 'lullabyCharge').includes('lullabyCharge'));
  assert.equal(w.call.cooldowns.barrage, 0);
});

test('what the radio says before the song fits into the time there is for it, in both languages', () => {
  const { least, letter } = RADIO_RATE.read;
  for (const { radio } of Object.values(TABLES)) {
    const read = radio.eventsAtLast.plea.reduce((t, [, words]) => t + least + letter * (words.length + (words.match(/[가-힣]/g)?.length ?? 0)), 0);
    assert.ok(read < LULLABY.plea + 1, `${read.toFixed(1)} s`);
  }
});

test('nobody says that they wake before most of those near the player walk again', () => {
  const w = assault({ echo: true }), near = [];
  lose(w);
  heard(w, WHOLE, 'lullabyCharge');
  for (let i = 0; i < 60; i++) near.push(Object.assign(spawnEnemy(w, 'beetle', w.player.x - 300 + i * 10, w.player.y - 700), { hp: 1e9 }));
  assert.deepEqual(heard(w, QUIET + ALL, 'lullabyEnd').slice(-1), ['lullabyEnd']);
  assert.ok(near.filter((e) => e.rapt < LULLABY.awake.rapt).length > near.length / 2 && near.filter((e) => e.rapt > 0.5).length < near.length * 0.2);
});

test('nobody sings on a night without Echo, or once the fleet is on its way', () => {
  const silent = assault({}), w = assault({ echo: true });
  lose(silent);
  assert.deepEqual(heard(silent, REST, 'fleetCall'), END);
  lose(w);
  callFleet(w);
  assert.deepEqual(heard(w, 30), ['fleetCall']);
});

test('the night waits for the song: its stage gets no older and nobody on the horizon comes nearer', () => {
  const w = assault({ echo: true });
  lose(w);
  watch(w, LULLABY.plea + 0.1);
  const { t } = w.finale;
  watch(w, LULLABY.lead + TRANCE.over + TRANCE.slow[1] + 2);
  const { clock } = w.tide;
  watch(w, 3);
  assert.equal(w.finale.t, t);
  assert.ok(w.tide.clock - clock < 0.05);
  watch(w, QUIET + ALL);
  assert.ok(w.finale.t > t && w.tide.clock > clock + 1);
});

test('the whole swarm slows down until it hardly moves, the nearest first, turns to nobody, does nothing for some seconds and then comes to one by one', () => {
  const w = field(), from = { x: W / 2, y: 6000 }, swarm = [];
  w.sentries.length = 0; // the great guns go on firing at whoever stands before them
  for (let i = 0; i < 60; i++) swarm.push(spawnEnemy(w, 'mite', W / 2 - 900 + i * 30, 2600 + (i % 6) * 60));
  const giant = spawnEnemy(w, 'colossus', W / 2, 2400);
  watch(w, 1.5);
  assert.ok(swarm.every((e) => speed(e) > 40));
  entrance(w, from, 8);
  watch(w, 1.5);
  assert.ok(stillness(w, from.x, from.y) > 0.5 && stillness(w, from.x, from.y - w.trance.speed * 1.6) === 0, 'it runs outward');
  watch(w, 0.8);
  assert.ok(swarm.some((e) => speed(e) > 20), 'none of them stops dead');
  const { facing } = giant;
  watch(w, 3.2);
  const places = swarm.map((e) => [e.x, e.y]);
  const strikes = [];
  watch(w, 2.4, (ev) => { if (ev.type === 'enemyShot' || (ev.type === 'telegraph' && ev.enemy)) strikes.push(ev); });
  assert.ok(swarm.every((e, i) => e.dead || Math.hypot(e.x - places[i][0], e.y - places[i][1]) < 30), 'they hardly move');
  assert.ok(speed(giant) < 5 && giant.state === 'move');
  assert.deepEqual(strikes, []);
  assert.ok(Math.abs(angleDiff(giant.facing, facing)) < 0.1, 'it does not turn');
  watch(w, 2.4);
  const awake = swarm.filter((e) => !e.dead && e.rapt < 0.9).length, left = swarm.filter((e) => !e.dead).length;
  assert.ok(awake > 0 && awake < left, `${awake} of ${left} have stirred`);
  watch(w, ALL);
  assert.equal(w.trance, null);
  assert.ok(swarm.every((e) => e.dead || e.rapt === 0) && !giant.rapt);
  let fastest = 0;
  watch(w, 8, () => { fastest = Math.max(fastest, speed(giant)); });
  assert.ok(fastest > ENEMIES.colossus.speed * 0.3, 'it walks on, between its blows at the wall');
});

test('a beam that burns dies down softly, and what was only announced does not come', () => {
  const w = field(), e = spawnEnemy(w, 'colossus', W / 2, 2400), row = (more) => ({ kind: 'line', x: e.x, y: e.y, x2: e.x, y2: e.y + 400, w: 40, owner: e, source: 'beam', t: 0, total: 1, tick: 0, lasts: 3, dps: 1, ...more });
  e.state = 'beam';
  e.st = 9;
  w.hazards.push(row({ active: 3, firing: true }), row({ t: 2, active: 3 }));
  entrance(w, { x: e.x, y: e.y }, 8);
  watch(w, 0.6);
  assert.equal(w.hazards.length, 1);
  assert.ok(w.hazards[0].active <= TRANCE.beam);
  watch(w, TRANCE.beam);
  assert.equal(w.hazards.length, 0);
});

test('what comes from far away is over the whole field as soon as what is heard close by', () => {
  const w = field(), from = { x: -3700, y: -8800, z: 11000 };
  entrance(w, from, 8);
  assert.equal(stillness(w, W / 2, H), 0);
  watch(w, TRANCE.over + TRANCE.slow[1] + TRANCE.ragged + 0.5);
  for (const [x, y] of [[0, 0], [W, 0], [W / 2, H * 0.9]]) assert.ok(stillness(w, x, y) > 0.99, `${x}, ${y}`);
});

test('a machine that something else slows down more stays that slow', () => {
  const w = field(), e = spawnEnemy(w, 'mite', W / 2, 2000);
  Object.assign(w.player, { x: e.x, y: e.y + ENEMY_AI.far / 2 }); // near enough for it to think in every step
  entrance(w, { x: e.x, y: e.y }, 1);
  for (let t = 0; t < 1 + ALL && !e.dead; t += dt) {
    e.slow = 0.2;
    watch(w, dt / 2);
    assert.ok(e.slow <= 0.2 + ENEMY_AI.slowRecover * dt + 1e-9);
  }
});
