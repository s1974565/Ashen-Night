import test from 'node:test';
import assert from 'node:assert/strict';
import { MISSIONS } from '../src/config/index.ts';
import { behindGate, besideGate } from '../src/core/world/gate.ts';
import { missionResult } from '../src/sim/director.ts';
import { breakDawn } from '../src/sim/director/dawn.ts';
import { pickupSpot } from '../src/sim/director/carrierplaces.ts';
import { fellEnemy } from '../src/sim/combat.ts';
import { createWorld, emptyInput, stepWorld } from '../src/sim/world.ts';

const DT = 1 / 30;
const step = (world) => { stepWorld(world, emptyInput(), DT); return world.events.drain(); };

/** A night whose day breaks now, with everything on the field that stands there from the start. */
function atDawn(id) {
  const world = createWorld(id, { seed: 5 });
  world.time = Math.max(world.time, MISSIONS[id].duration || 60);
  world.player.hp = world.player.maxHp = 1e9;
  if (world.metAt === null) world.metAt = world.time;
  breakDawn(world);
  if (!world.after) { for (const e of [...world.enemies]) fellEnemy(world, e, 'dawn'); step(world); }
  for (let i = 0; i < 4000 && !world.lift; i++) step(world);
  return world;
}

test('boarding can be interrupted and resumed, and awards victory once', () => {
  const world = atDawn(2), { lift, player: p } = world, seen = [];
  assert.ok(world.after && lift, 'the night is won and a carrier is on its way');
  assert.ok(missionResult(world).won);
  const until = (done) => { for (let i = 0; i < 4000 && !done(); i++) seen.push(...step(world)); };
  until(() => lift.state === 'waiting');
  assert.equal(lift.state, 'waiting');
  assert.equal(world.status, 'running');
  // under it for a moment, away, and back
  Object.assign(p, { x: lift.x + 20, y: lift.y });
  until(() => lift.board > 0.5);
  p.x += lift.r * 2;
  until(() => lift.board === 0);
  assert.equal(lift.from, null);
  p.x = lift.x + 20;
  until(() => world.status !== 'running');
  assert.equal(world.status, 'won');
  assert.equal(seen.filter((ev) => ev.type === 'missionWon').length, 1);
  assert.equal(missionResult(world).time, Math.round(world.after.at), 'looking around is not counted');
});

test('at the dam the carrier comes down on the player’s side of a door that is shut', () => {
  const seed = 3;
  const world = createWorld(4, { seed }), [gate] = world.structures, back = (s) => behindGate(gate, s.x, s.y);
  for (const along of [-0.6, 0, 0.6]) {
    const [x, y] = besideGate(gate, along * gate.half, 40);
    Object.assign(world.player, { x, y });
    const [u, v] = pickupSpot(world);
    assert.ok(back({ x: u, y: v }) > 0, `seed ${seed}: ${Math.round(back({ x: u, y: v }))}`);
  }
});
