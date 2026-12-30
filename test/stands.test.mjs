// On the last night nobody goes with the player: the machines come down in the village, walk to places along the line and stay there (sim/director/stands.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ALLIES, ALLY_AI, FINALE, RAMPART, RINGS, STRIKES } from '../src/config/index.js';
import { isAllowed } from '../src/core/campaign.js';
import { spawnAlly } from '../src/sim/allies.js';
import { spawnEnemy } from '../src/sim/enemies.js';
import { createWorld } from '../src/sim/world.js';
import { watch } from './lib/battle.mjs';

const S = FINALE.stands, RETURNED = { tank: 4, walker: 14, launcher: 18, trooper: 64 };
const last = (more) => createWorld(7, { seed: 3, mods: { returned: RETURNED, escort: 6 }, ...more });
const ours = (w) => w.allies.filter((a) => !a.dead && !a.crew);
const middle = ({ arena }) => [RINGS.middle[0] * arena.w, RINGS.middle[1] * arena.h];
const outOf = (w, { x, y }) => { const [mx, my] = middle(w); return Math.hypot(x - mx, y - my); };
const isThere = (a) => Math.hypot(a.x - a.ai.postX, a.y - a.ai.postY) < 60;

test('they come down in the village, behind the last ring, and everybody stands at a place of the outer ring before the swarm is there', () => {
  const w = last(), down = [];
  watch(w, 75, (ev) => { if (ev.type === 'allySpawn') { const a = w.allies.find((o) => o.id === ev.id); if (a.returned) down.push(outOf(w, a)); } });
  assert.equal(down.length, Object.values(RETURNED).reduce((a, b) => a + b));
  assert.ok(Math.max(...down) < RINGS.rows.at(-1).r, `${Math.max(...down)} from the middle`);
  const all = ours(w), away = all.filter((a) => !isThere(a));
  assert.ok(away.length <= all.length * 0.05, away.map((a) => `${a.type} ${a.x.toFixed()},${a.y.toFixed()}`).join(' '));
  assert.ok(all.filter((a) => a.type === 'tank' && !isThere(a)).length <= 1, 'one of the tanks may still be held up in the crowd');
  assert.equal(new Set(all.map((a) => a.ai.stand)).size, all.length, 'each has a place of its own');
  const sides = all.map((a) => a.ai.stand.t), third = S.span / 3;
  for (const [from, to] of [[-3, -1], [-1, 1], [1, 3]]) assert.ok(sides.filter((t) => t > from * third && t < to * third).length > all.length * 0.2, 'spread along the ring');
});

test('the openings and the ground before the great guns in the yard stay free, and a gun at every place clears what is before it', () => {
  const w = last();
  watch(w, 1);
  const { spots } = w.stands.plan;
  assert.ok(spots.length > 100, `${spots.length} places`);
  for (const s of spots) {
    assert.ok(s.sees.length);
    for (const way of S.ways) assert.ok(Math.abs(s.t - way) * outOf(w, s) >= S.lane - 1);
  }
  const { cradle } = RAMPART.patched, [mx] = middle(w);
  const before = spots.filter((s) => { const along = Math.sign(s.x - mx) * cradle.at, r = outOf(w, s); return r > cradle.r && Math.abs(s.t - along) * r < S.muzzle.beside - 20; });
  assert.equal(before.length, 0);
});

test('nobody goes with a player who runs ahead, whoever comes later either', () => {
  const w = last();
  watch(w, 60, () => { Object.assign(w.player, { x: 2700, y: 2600 }); });
  spawnAlly(w, 'trooper', w.player.x, w.player.y, { mode: 'follow' });
  watch(w, 5, () => { Object.assign(w.player, { x: 2700, y: 2600 }); });
  assert.ok(ours(w).every((a) => a.mode === 'stand' && outOf(w, a.ai.stand) < RAMPART.outer.r + 10));
  assert.ok(ours(w).filter((a) => isThere(a)).every((a) => Math.hypot(a.x - w.player.x, a.y - w.player.y) > 1000));
});

test('they fight on the line until they fall: somebody whom the swarm is on top of gives ground a little, no farther than the leash, and comes back', () => {
  const w = last();
  watch(w, 45);
  const a = ours(w).find((o) => o.type === 'trooper' && isThere(o)), { stand } = a.ai;
  let far = 0;
  a.hp = a.maxHp = 1e9;
  for (let i = 0; i < 6; i++) spawnEnemy(w, 'mite', a.x + 60, a.y - 60 + i * 20);
  watch(w, 12, () => { far = Math.max(far, Math.hypot(a.x - a.ai.postX, a.y - a.ai.postY)); });
  assert.ok(a.ai.stand === stand && far < ALLY_AI.leash + 80, `${far}`);
});

test('no strike of that night brings machines', () => {
  assert.deepEqual(Object.keys(STRIKES).filter((id) => STRIKES[id].kind === 'squad' && isAllowed(7, id)), []);
});
