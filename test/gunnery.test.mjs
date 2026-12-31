import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GAME, SHIP, STRIKES } from '../src/config/index.ts';
import { offArc } from '../src/core/flight/ship.ts';
import { launchStrike, updateBeacons, updateStrikes } from '../src/sim/calls.ts';
import { updateGunnery } from '../src/sim/gunnery.ts';
import { createWorld } from '../src/sim/world.ts';

const { arc } = SHIP.guns, dt = GAME.fixedDt;
const bears = (ship, x, y) => Math.abs(offArc(ship, ship.swing.q, x, y)) <= arc.half + 1e-6;

test('a second strike resolves without turning the guns away mid-salvo', () => {
  const world = createWorld(5, { seed: 3 }), { w, h } = world.arena;
  world.enemies.length = world.allies.length = 0;
  const out = [[w * 0.05, h * 0.05], [w * 0.95, h * 0.05], [w * 0.05, h * 0.95], [w * 0.95, h * 0.95]];
  out.sort((a, b) => offArc(world.ship, 0, ...a) - offArc(world.ship, 0, ...b));
  const [left, right] = [out[0], out.at(-1)];
  launchStrike(world, 'cluster', ...left);
  launchStrike(world, 'barrage', ...right);
  const [cluster, barrage] = world.beacons;
  const deadline = STRIKES.barrage.delay + SHIP.swing.patience;
  assert.ok(barrage.delay <= deadline);
  let landed = false;
  while (world.time < deadline + dt) {
    world.time += dt;
    updateGunnery(world, dt);
    updateBeacons(world, dt);
    updateStrikes(world, dt);
    if (world.beacons.includes(cluster) && cluster.timer < SHIP.falls.shell.flight) assert.ok(bears(world.ship, ...left));
    if (world.events.drain().some(ev => ev.type === 'explosion' && ev.source === 'barrage')) landed = true;
  }
  assert.ok(landed, 'the second strike never arrived');
});
