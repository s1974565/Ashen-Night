// Squads that the player calls (sim/squad/room.ts): once as many machines of them stand as three of the player's squads hold no further one is flown, on every night; below that a call always brings a whole one.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ALLY_AI, STRIKES } from '../src/config/index.ts';
import { damageAlly } from '../src/sim/combat.ts';
import { strikeCooldown, updateCallInput } from '../src/sim/calls.ts';
import { squadsFull, strengthOf } from '../src/sim/squad/room.ts';
import { judge } from '../src/sim/ward.ts';
import { createWorld, emptyInput } from '../src/sim/world.ts';
import { watch } from './lib/battle.mjs';

const NIGHTS = [1, 2, 3, 4, 5, 6, 'breach', 'defence', 'skirmish'];
const mine = (w) => w.allies.filter((a) => a.called && !a.dead);

/** A night on which nothing can hurt them. */
function calm(id, level) {
  const w = createWorld(id, { seed: 3, loadout: ['squad'], strikeLevels: { squad: level } }), at = { w, told: [] };
  at.hush = (ev) => {
    w.enemies = w.enemies.filter((e) => e.type === 'furnace');
    w.enemyShots.length = w.hazards.length = 0;
    for (const a of w.allies) a.hp = 1e5;
    if (/^(throw|strikeDenied)$/.test(ev?.type)) at.told.push(ev);
  };
  watch(w, 12, at.hush);
  return at;
}

/** The player throws the beacon beside them: what the simulation told of it by the time the squad stands. */
function call(at, wait = 14) {
  const { w } = at, p = w.player;
  at.told.length = 0;
  w.call.ready = 'squad';
  w.call.cooldowns.squad = 0;
  updateCallInput(w, { ...emptyInput(), ax: p.x + 120, ay: p.y, throwPressed: true }, 1 / 60);
  watch(w, wait, at.hush);
  return at.told;
}

test('with one machine less than three of the player’s squads a whole one still comes, and then none until enough have fallen, on every night and however many others are on the field', () => {
  for (const id of NIGHTS) {
    const at = calm(id, 3), { w } = at, size = strengthOf(w.arsenal.squad.force), most = ALLY_AI.called * size;
    assert.ok(size > strengthOf(STRIKES.squad.force));
    while (!squadsFull(w)) assert.equal(call(at)[0].type, 'throw', `${id}`);
    assert.equal(mine(w).length, most, `${id}: three of them`);
    assert.deepEqual([call(at, 1).map((ev) => [ev.type, ev.why]), strikeCooldown(w, 'squad'), mine(w).length], [[['strikeDenied', 'full']], 0, most], `${id}: refused, at no cost`);
    assert.equal(judge(w, 'squad', w.player, 0, -1).why, 'full', 'and the aim knows');
    damageAlly(w, mine(w)[0], 1e6);
    assert.equal(call(at)[0].type, 'throw', `${id}: it opens by itself`);
    assert.equal(mine(w).length, most - 1 + size, `${id}: a whole one`);
  }
});

test('those on their way count as if they stood', () => {
  const at = calm(1, 1), { w } = at;
  call(at);
  call(at);
  assert.ok(!squadsFull(w));
  call(at, 0.1);
  assert.ok(squadsFull(w) && mine(w).length < ALLY_AI.called * strengthOf(w.arsenal.squad.force));
});
