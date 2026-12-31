import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, emptyInput, stepWorld } from '../src/sim/world.ts';
import { overlapsObstacle } from '../src/sim/terrain.ts';
import { GAME, OPENING, RAMPART } from '../src/config/index.ts';

test('the player can reach the first wall from the village', () => {
  const w = createWorld(1, { seed: 5 }), p = w.player;
  assert.ok(!overlapsObstacle(w.map, p.x, p.y, OPENING.site.room - 1));
  assert.ok(RAMPART.middle[1] * w.arena.h - p.y < RAMPART.inner.r, 'within the inner wall');
  const dx = RAMPART.middle[0] * w.arena.w - p.x, dy = RAMPART.middle[1] * w.arena.h - RAMPART.outer.r - p.y;
  const distance = Math.hypot(dx, dy);
  for (let t = 0; t < 12; t += GAME.fixedDt) {
    p.hp = p.maxHp;
    stepWorld(w, { ...emptyInput(), mx: dx / distance, my: dy / distance, ax: p.x, ay: p.y - 500 }, GAME.fixedDt);
    if (w.events.drain().some(event => event.type === 'wallReached')) return;
  }
  assert.fail('the first wall was unreachable');
});
