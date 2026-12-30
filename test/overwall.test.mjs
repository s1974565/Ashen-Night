// Over the walls of Reedwater (sim/player/overwall.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, emptyInput, stepWorld } from '../src/sim/world.js';
import { wreckObstacle } from '../src/sim/combat.js';
import { damageObstacle, heightAt } from '../src/sim/terrain.js';
import { GAME, QUARTERS, RAMPART as R } from '../src/config/index.js';

const quiet = () => { const w = createWorld(1, { seed: 7 }); w.rampart.flood.length = 0; w.prelude.stage = 'over'; w.abilities.clear(); return w; };
const middle = ({ arena: { w, h } }) => [R.middle[0] * w, R.middle[1] * h];
/** The player goes straight outward (1) or inward (-1) from r, at `a` off the north, for `s` seconds, jumping all the way or not: how far from the middle they get. */
function go(w, a, from, way, { s = 5, jump = false } = {}) {
  const [mx, my] = middle(w), p = w.player, x = Math.sin(a) * way, y = -Math.cos(a) * way;
  Object.assign(p, { x: mx + Math.sin(a) * from, y: my - Math.cos(a) * from, vx: 0, vy: 0, vz: 0, z: 0, air: false });
  for (let i = 0; i < s / GAME.fixedDt; i++) {
    p.hp = p.maxHp;
    stepWorld(w, { ...emptyInput(), mx: x, my: y, jump: jump && i % 40 < 20, ax: p.x + x * 500, ay: p.y + y * 500 }, GAME.fixedDt);
  }
  return Math.hypot(p.x - mx, p.y - my);
}

test('once a piece of the outer wall has fallen one gets over it anywhere, down but not up again', () => {
  const w = quiet(), a = 3 * R.outer.each;
  assert.ok(go(w, a, R.outer.r - 100, 1, { jump: true }) < R.outer.r + 40, 'before that nobody does');
  const { wall } = w.rampart.pieces.find((p) => p.k === -2);
  if (damageObstacle(w.map, wall, 1e9, { source: 'raw', by: 'swarm', dir: 0 })) wreckObstacle(w, wall, 'swarm');
  assert.ok(go(w, a, R.outer.r - 100, 1) > R.outer.r + 300);
  assert.ok(heightAt(w.map, w.player.x, w.player.y) + w.player.z < R.terrace.outer - 100, 'at its foot');
  assert.ok(go(w, a, R.outer.r + 300, -1, { jump: true }) > R.outer.r + 40);
});

test('the inner wall is no barrier for the player: over it into the yard, and back by the boxes that stand before it', () => {
  const w = quiet(), steps = QUARTERS.yard.filter(([kind]) => kind === 'wall');
  assert.ok(steps.length >= 2);
  for (const [, , a] of steps) {
    assert.ok(go(w, a * 0.5, R.inner.r - 120, 1, { s: 2 }) > R.inner.r + 100, 'out');
    assert.ok(go(w, a, R.inner.r + 260, -1, { jump: true }) < R.inner.r - 100, `back at ${a}`);
  }
});
