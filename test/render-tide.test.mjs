// The tide keeps simulation slot numbers even when some of the swarm is gone.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { runNow } from '../src/core/tasks.ts';
import { createTide } from '../src/sim/tide.ts';
import { buildTide } from '../src/render/tide.ts';

test('tide uploads only the occupied span, including holes and reused slots', (context) => {
  const tide = createTide(), world = { tide, map: { plateau: { x: 0, y: 0 } } };
  const look = { key: { color: 0xffffff, intensity: 1, dir: [0, 1, 0] } };
  const draw = runNow(buildTide({ THREE, quality: {}, env: { look }, heightAt: () => 0 }, world));
  context.after(() => draw.dispose());
  const { geometry } = draw.group, { way, body, alive } = geometry.attributes;
  assert.equal(geometry.instanceCount, 0);
  function update() {
    for (const attribute of [way, body, alive]) attribute.clearUpdateRanges();
    draw.update(world);
    assert.equal(geometry.instanceCount, tide.limit);
    return [way, body, alive].map((attribute) => attribute.updateRanges.map(({ start, count }) => [start, count]));
  }

  tide.alive[0] = tide.alive[3] = 1;
  tide.setOff = tide.left = 2;
  tide.limit = 4;
  tide.x0[3] = 25;
  assert.deepEqual(update(), [[[0, 16]], [[0, 12]], [[0, 4]]]);
  assert.deepEqual([...alive.array.slice(0, 4)], [1, 0, 0, 1]);
  assert.equal(way.getX(3), 25);
  const seed = body.getZ(3);
  tide.born[3] = 7;
  tide.ran++;
  assert.deepEqual(update(), [[], [[0, 12]], []]);
  assert.equal(body.getX(3), 7);
  assert.deepEqual(update(), [[], [], []]);

  tide.alive[3] = 0;
  tide.lost++;
  tide.limit = tide.left = 1;
  assert.deepEqual(update(), [[], [], [[0, 1]]]);
  tide.alive[3] = 1;
  tide.limit = 4;
  tide.left++;
  tide.setOff++;
  tide.x0[3] = -15;
  update();
  assert.equal(way.getX(3), -15);
  assert.equal(body.getZ(3), seed);
  tide.alive.fill(0);
  tide.lost += 2;
  tide.limit = tide.left = 0;
  assert.deepEqual(update(), [[], [], []]);
  assert.equal(draw.group.visible, false);
});
