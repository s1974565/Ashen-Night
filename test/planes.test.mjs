import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STRIKES } from '../src/config/index.ts';
import { planeTop } from '../src/sim/planes.ts';
import { bombEnd } from '../src/sim/reach.ts';
import { createWorld } from '../src/sim/world.ts';

const { airstrike } = STRIKES;

test('bombs that come out from over the roof end on it, those thrown toward it land before it', () => {
  const w = createWorld('breach', { seed: 7 }), y = w.roof.south + 60, end = (dirY) => ({ ...bombEnd(w, airstrike, 0, dirY, planeTop(w, airstrike, { x: 2100, y }, 0, dirY), 2100, y) });
  const south = end(1), north = end(-1);
  assert.ok(!north.stopped && north.y === y);
  assert.ok(south.stopped && south.y < w.roof.south && south.lift > 0, JSON.stringify(south));
});
