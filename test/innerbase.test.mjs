// The last base of a breakthrough: the furnaces outside its shield that feed it, and the guns of the camps that reach from wall to wall.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld } from '../src/sim/world.ts';
import { spawnAlly } from '../src/sim/allies.ts';
import { killEnemy } from '../src/sim/combat.ts';
import { fieldRoom, spawnEnemy } from '../src/sim/enemies.ts';
import { wearShield } from '../src/sim/shields.ts';
import { surge } from '../src/sim/director/press.ts';
import { BREACH, DEFENCE, DOME_HULL, ENEMIES, MISSIONS } from '../src/config/index.ts';
import { dt, watch } from './lib/battle.mjs';

/** Nothing comes, and nobody of the player's side but the player is there. */
function empty(opts) {
  const w = createWorld('breach', { seed: 1, ...opts });
  const nobody = { rate: 0, mix: { mite: 1 }, size: [1, 1], assault: { every: Infinity, count: 0 }, big: { every: Infinity, groups: [['mite', 1]] } };
  w.mission = { ...w.mission, stages: w.mission.stages.map(() => nobody) };
  Object.assign(w.breach, { assaultT: Infinity, bigT: Infinity, colossusT: Infinity, dropT: Infinity });
  return w;
}

/** The same with every wall down, the giant away and only the furnaces and the core of the large base left of the swarm; guns: those of the camps stay. */
function inner({ guns = false, ...opts } = {}) {
  const w = empty(opts), { base, lines } = w.breach;
  for (const { gates } of lines) {
    for (const f of gates[0].furnaces) killEnemy(w, f, 'player');
    watch(w, BREACH.lull + 0.1);
  }
  w.giant.t = Infinity;
  for (const e of [...w.enemies, ...w.rising]) if (e !== base.core && !base.furnaces.includes(e)) e.dead = true;
  w.barriers.length = w.allies.length = w.musters.length = 0;
  if (!guns) w.sentries.length = 0;
  base.raidT = Infinity;
  base.core.spawnT = Infinity; // it hatches nobody
  Object.assign(w.player, { x: 2100, y: 7300 });
  return w;
}

test('the great furnaces of the last base stand outside its shield, which never mends; each that goes out takes a share of it along, wherever that leaves it', () => {
  const w = inner(), { base } = w.breach, { shield, furnaces, core } = base, { takes } = BREACH.sizes.large, down = [];
  assert.ok(furnaces.length === 3 && furnaces.every((f) => f.type === 'greatfurnace' && !f.sheltered && Math.hypot(f.x - base.x, f.y - base.y) > shield.r + ENEMIES.greatfurnace.radius));
  wearShield(w, base, shield.maxHp / 20, base.x, base.y, 0);
  watch(w, DOME_HULL.rest + 5);
  const left = () => shield.hp / shield.maxHp, was = left();
  assert.ok(was <= 0.95, 'left alone it stays as it is');
  killEnemy(w, furnaces[0], 'player');
  watch(w, dt / 2, (ev) => { if (ev.type === 'furnaceDown') down.push([ev.left, ev.takes]); });
  assert.ok(Math.abs(was - left() - takes) < 1e-3);
  for (const f of furnaces) killEnemy(w, f, 'player');
  watch(w, dt / 2, (ev) => { if (ev.type === 'furnaceDown') down.push([ev.left, ev.takes]); });
  assert.ok(Math.abs(was - left() - 3 * takes) < 1e-3 && !core.screened && core.sheltered);
  assert.deepEqual(down, [[2, takes], [0, takes], [0, takes]]);
});

test('the last base is what the mission says, its likes elsewhere are not', () => {
  const [w, free] = [createWorld(6, { seed: 2 }), createWorld('skirmish', { seed: 5, skirmish: { biome: 'ashplain', size: 'large', settlement: 'outpost' } })];
  const other = free.bases.find((b) => b.size === 'large'), { base } = w.breach, { shield } = BREACH.sizes.large, { enemyHp } = w.diff;
  assert.deepEqual([base.core.maxHp, base.shield.maxHp, ...base.furnaces.map((f) => f.maxHp)], [100000, shield.hp, 40000, 40000, 40000].map((hp) => hp * enemyHp));
  for (const { gates } of w.breach.lines) for (const { furnaces } of gates) assert.deepEqual(furnaces.map((f) => f.maxHp), [BREACH.furnace, BREACH.furnace].map((hp) => hp * enemyHp));
  assert.ok(!other.def.takes && other.shield.mends && other.furnaces.every((f) => f.sheltered || Math.hypot(f.x - other.x, f.y - other.y) < other.shield.r));
  assert.ok(MISSIONS.breach.stages.at(-1).surge === undefined && MISSIONS.breach.stages.slice(0, -1).every((s) => s.surge), 'only there they never stop for breath');
});

test('the guns of a camp in an open gate hit a machine about as far away as the next wall, over whoever stands between; those of the dam do not reach that far', () => {
  for (const kind of ['gun', 'rocket', 'heavy']) assert.ok(BREACH.guns[kind].range >= 1900 && BREACH.guns[kind].range > DEFENCE.turrets[kind].range * 1.9, kind);
  const w = inner({ guns: true }), [gate] = w.breach.lines[2].gates;
  const camp = w.sentries.filter((s) => Math.hypot(s.x - gate.x, s.y - gate.y) < 450);
  assert.equal(camp.length, BREACH.camps[3].turrets.length);
  const from = camp[0], e = spawnEnemy(w, 'brood', from.x + 950, from.y - 1450); // past the base, on open ground
  for (let k = 1; k < 5; k++) spawnAlly(w, 'walker', from.x + k * 95, from.y - k * 145, { mode: 'hold' });
  const { hp } = e;
  let hits = 0;
  for (let t = 0; t < 12; t += dt) {
    Object.assign(e, { stun: 9, hp });
    watch(w, dt / 2, (ev) => { if (ev.type === 'hit' && ev.owner === 'sentry' && ev.enemy === 'brood') hits++; });
  }
  assert.ok(hits > 10, `${hits} hits`);
});

test('a stage without surges never stops for breath, however full the field; a swarm that wears out keeps less of it full', () => {
  const w = empty(), clocks = { ebbT: 9 }, afield = (n) => { w.enemies = Array.from({ length: n }, () => ({ type: 'mite', dead: false })); };
  w.swarm = 0.05;
  const room = fieldRoom(w), wave = { high: room, low: 0, rest: 5 };
  afield(room);
  assert.ok(surge(w, clocks, {}, dt) && clocks.ebbT === 0);
  assert.ok(!surge(w, clocks, {}, dt, 0.7) && clocks.ebbT > 0);
  afield(Math.floor(room * 0.7) - 1);
  assert.ok(surge(w, clocks, {}, dt, 0.7) && clocks.ebbT === 0);
  afield(room - 1);
  assert.ok(surge(w, clocks, { surge: wave }, dt), 'one with surges goes on until so many have come');
  afield(room);
  assert.ok(!surge(w, clocks, { surge: wave }, dt) && clocks.ebbT === wave.rest);
});
