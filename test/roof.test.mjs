// The swarm's roof over the pit: the pieces it breaks into (render/roof/pieces.ts), the pillars that hold it up (sim/worldgen/pillars.ts) and its panels, each on the furnaces of a gate (sim/roof.ts).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BREACH, OBSTACLE_RULES, OBSTACLE_TUNING, RENDER } from '../src/config/index.ts';
import { createRng } from '../src/core/rng.ts';
import { panelAt, roofPanels, roofSections } from '../src/core/world/roof.ts';
import { cutUp, outlines } from '../src/render/roof/pieces.ts';
import { launchStrike } from '../src/sim/calls.ts';
import { killEnemy } from '../src/sim/combat.ts';
import { spawnEnemy } from '../src/sim/enemies.ts';
import { endOf } from '../src/sim/reach.ts';
import { standing, underRoof } from '../src/sim/roof.ts';
import { judge } from '../src/sim/ward.ts';
import { createWorld, emptyInput, stepWorld } from '../src/sim/world.ts';

test('the roof breaks into pieces of many sizes that leave no gap between them', () => {
  const nx = 60, ny = 30, pieces = [], steps = cutUp(createRng(5), nx, ny, (j, i) => [i * 46, -j * 46], RENDER.roof.slab);
  for (let s = steps.next(); ; s = steps.next()) if (s.done) { pieces.push(...s.value); break; }
  const all = pieces.flatMap((p) => p.triangles), sizes = pieces.map((p) => p.triangles.length).sort((a, b) => a - b);
  assert.equal(all.length, nx * ny * 2, 'every triangle belongs to exactly one');
  assert.equal(outlines(all).length, 1, 'together they are one sheet without a hole');
  assert.ok(sizes.at(-1) > 5 * sizes[sizes.length >> 1], 'a few large ones among many small ones');
  for (const p of pieces) assert.ok(p.loops.length && p.loops.every((l) => l.length > 2), 'each has an outline all around');
});

test('pillars stand under every section, off the ways to the gates and bases, and what is large breaks them', () => {
  for (const seed of [1, 2, 3]) {
    const { map } = createWorld(6, { seed }), pillars = map.obstacles.filter((o) => o.kind === 'pillar'), inside = pillars.filter((o) => o.x > 0 && o.x < BREACH.arena[0]);
    for (const { from, to } of roofSections) assert.ok(inside.filter((o) => o.y < from && o.y > to).length >= 4, `seed ${seed}: a few under each section`);
    for (const { y, gates } of BREACH.lines) for (const g of gates) assert.ok(!inside.some((o) => Math.abs(o.x - g.x) < 90 + o.r && o.y > y - BREACH.headStart && o.y < y), `seed ${seed}: none in the way through a gate`);
  }
  assert.ok(OBSTACLE_TUNING.pillar.crush <= OBSTACLE_RULES.crushTier.massif && OBSTACLE_TUNING.pillar.crush <= OBSTACLE_RULES.crushTier.colossus);
});

const { lines } = BREACH, over = (i) => { const { from, to, x0, x1 } = roofPanels[i]; return [(Math.max(0, x0) + Math.min(BREACH.arena[0], x1)) / 2, (from + Math.max(0, to)) / 2]; };

/** Opens a gate and gives back the panels that fell with it. */
function open(w, line, gate) {
  const fell = [];
  for (const f of w.breach.lines[line].gates[gate].furnaces) killEnemy(w, f, 'player');
  for (let i = 0; i < (BREACH.roof.fall.cracks + 0.5) * 60; i++) {
    stepWorld(w, emptyInput(), 1 / 60);
    for (const ev of w.events.drain()) if (ev.type === 'roofFall') fell.push(ev.panel);
  }
  return fell;
}

test('every gate holds up a panel of its own: with it falls what lies behind it, and nothing else', () => {
  const w = createWorld('breach', { seed: 7 }), inside = [[1410, 5000], [600, 4600], [2100, 3000], [3600, 1000]];
  assert.equal(standing(w).length, lines.reduce((n, l) => n + l.gates.length, 0));
  for (const [x, y] of inside) assert.ok(underRoof(w, x, y), `${x}, ${y}`);
  assert.deepEqual(open(w, 0, 0), [0]);
  const [west, middle] = [over(0), over(1)];
  assert.ok(!underRoof(w, ...west) && underRoof(w, ...middle) && underRoof(w, ...over(2)));
  assert.equal(w.breach.index, 1, 'one gate is enough to go on');
  assert.equal(judge(w, 'barrage', { x: middle[0], y: middle[1] }, 0, -1).why, 'roof');
  assert.ok(!judge(w, 'barrage', { x: west[0], y: west[1] }, 0, -1).barred, 'the sky is open there');
  assert.deepEqual(open(w, 0, 2), [2], 'the others are worth it still');
  assert.ok(!underRoof(w, ...over(2)) && underRoof(w, ...middle));
});

test('wherever a panel has fallen some place of the ship reaches the middle of its ground, though its neighbours stand', () => {
  roofPanels.forEach((_, i) => {
    const w = createWorld('breach', { seed: 7 }), at = over(i);
    w.roof.up[i] = false;
    for (const kind of ['shell', 'beam', 'canister', 'pod']) assert.ok(w.ship.places.some((p) => !endOf(w, p, kind, ...at).stopped), `${i} ${kind}`);
  });
});

test('nothing is set down through the roof: supplies are refused under it, a mech comes down beside it', () => {
  const w = createWorld('breach', { seed: 7 }), [x, y] = over(1), pods = [];
  open(w, 0, 0);
  for (const id of ['sentry', 'resupply', 'squad']) assert.equal(judge(w, id, { x, y }, 0, -1).why, 'roof', id);
  assert.ok(!judge(w, 'mechdrop', { x, y }, 0, -1).barred);
  launchStrike(w, 'mechdrop', x, y, 0, -1);
  for (let i = 0; i < 900 && !pods.length; i++) {
    stepWorld(w, emptyInput(), 1 / 60);
    for (const ev of w.events.drain()) if (ev.type === 'pod' && ev.id === 'mechdrop') pods.push(ev);
  }
  assert.ok(pods.length && !underRoof(w, pods[0].x, pods[0].y) && pods[0].y > w.frontier, JSON.stringify(pods[0]));
});

test('the giant is too tall for it: what still stands where it walks comes down', () => {
  const w = createWorld('breach', { seed: 7 }), [x, y] = over(1), fell = [];
  spawnEnemy(w, 'colossus', x, y);
  spawnEnemy(w, 'massif', x, y);
  for (let i = 0; i < (BREACH.roof.fall.cracks + 0.5) * 60; i++) {
    stepWorld(w, emptyInput(), 1 / 60);
    for (const ev of w.events.drain()) if (ev.type === 'roofFall') fell.push(ev.panel);
  }
  assert.ok(fell.includes(panelAt(x, y)), `${fell}`);
  assert.equal(standing(w).length, roofPanels.length - fell.length);
});
