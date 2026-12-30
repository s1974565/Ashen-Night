// The turrets that the player calls: how far they reach, whom they leave alone, which ones a call brings, and where they come down.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GAME, HORIZON, STRIKE_LEVELS, STRIKE_RULES, TURRETS } from '../src/config/index.js';
import { STRIKE_GROWTH } from '../src/config/strikes.js';
import { spawnEnemy } from '../src/sim/enemies.js';
import { addSentry } from '../src/sim/sentries.js';
import { launchStrike } from '../src/sim/calls.js';
import { lineOfSight, overlapsObstacle, unevenness } from '../src/sim/terrain.js';
import { createWorld, emptyInput, stepWorld } from '../src/sim/world.js';
import { T } from '../src/text/index.js';

const TOP = STRIKE_LEVELS.costs.length;

function alone(levels = {}) {
  const w = createWorld('defence', { seed: 3, strikeLevels: levels });
  w.enemies.length = w.allies.length = w.sentries.length = 0;
  return w;
}

/** Which of `list` it aims at within a second, once they stand there; whoever else the night sends is taken away again. */
function aimedAt(w, s, list) {
  const at = new Set();
  for (let n = 0; n < 60; n++) {
    if (n < 3) Object.assign(s, { target: null, look: 1 });
    if (n === 3) s.look = 0;
    w.enemies = list.slice();
    for (const e of list) Object.assign(e, { stun: 1, hp: e.maxHp });
    w.player.hp = w.player.maxHp;
    stepWorld(w, emptyInput(), GAME.fixedDt);
    if (list.includes(s.target)) at.add(s.target);
  }
  return at;
}

test('a called turret reaches as far as one sees, takes the nearest there is, and wakes nobody', () => {
  for (const id in TURRETS) {
    assert.equal(TURRETS[id].range, HORIZON);
    const w = alone(), p = w.player, s = addSentry(w, TURRETS[id], p.x, p.y, { up: 60 }), there = (type, x, more) => spawnEnemy(w, type, p.x + x, p.y, more);
    const far = there('beetle', 1900), asleep = there('beetle', 300, { post: { alarm: false } });
    assert.deepEqual([...aimedAt(w, s, [asleep])].map((e) => e.id), [], id);
    assert.deepEqual([...aimedAt(w, s, [far, asleep])].map((e) => e.id), [far].map((e) => e.id), `${id}: at ${Math.round(Math.hypot(far.x - s.x, far.y - s.y))}`);
    const near = there('beetle', 800);
    assert.equal([...aimedAt(w, s, [far, asleep, near])][0].id, near.id, id);
  }
});

/** Calls the strike at (x, y), thrown north, and lets it come down; returns the turrets it brought. */
function call(w, x, y) {
  const before = new Set(w.sentries);
  launchStrike(w, 'sentry', x, y, 0, -1);
  for (let t = 0; t < 5; t += GAME.fixedDt) {
    w.player.hp = w.player.maxHp;
    w.enemies.length = 0;
    stepWorld(w, emptyInput(), GAME.fixedDt);
  }
  return w.sentries.filter((s) => !s.town && !s.given && !before.has(s));
}

test('a call brings a gatling, and each upgrade one more: a rocket turret, a gatling, a rocket turret; eight stand at once', () => {
  const { step, trait } = STRIKE_GROWTH.sentry, kinds = ['gun', 'rocket', 'gun', 'rocket'];
  assert.deepEqual(step, kinds.slice(1));
  assert.equal(new Set(step.map((_, level) => T.growth[trait](step, level))).size, 2, 'the card says which');
  for (let level = 0; level <= TOP; level++) {
    const w = alone({ sentry: level }), p = w.player, called = call(w, p.x, p.y - 200);
    assert.deepEqual(called.map((s) => s.kind), kinds.slice(0, level + 1), `level ${level}`);
    assert.ok(called.every((s) => s.maxHp === 1500 && s.hp === s.maxHp && s.def.damage === TURRETS[s.kind].damage), 'whole, and no stronger than the first');
  }
  const w = alone({ sentry: TOP }), p = w.player, [first] = [0, 1, 2].map((i) => call(w, p.x - 300 + 300 * i, p.y - 200));
  const left = w.sentries.filter((s) => !s.town);
  assert.ok(left.length === STRIKE_RULES.sentry.maxCalled && !left.some((s) => first.includes(s)), 'the oldest make room');
});

test('one of them fires for about a minute, and stays as long as it has rounds', () => {
  for (const { ammo, rate } of Object.values(TURRETS)) assert.ok(Math.abs(ammo / rate - 60) < 1);
  const w = alone(), [s] = call(w, w.player.x, w.player.y - 200);
  w.time += 600;
  stepWorld(w, emptyInput(), GAME.fixedDt);
  assert.ok(w.sentries.includes(s));
  s.ammo = 0;
  stepWorld(w, emptyInput(), GAME.fixedDt);
  assert.ok(!w.sentries.includes(s));
});

test('they come down apart from each other, on open and even ground, out of each other\'s line of fire, and see where the swarm comes from', () => {
  const { sites: { apart, reach, level, wide, heads }, over } = STRIKE_RULES.sentry;
  for (const [id, seed] of [[2, 3], [2, 5], [3, 2], [3, 5], [3, 11], [6, 5], ['defence', 3]]) {
    const w = createWorld(id, { seed, strikeLevels: { sentry: TOP } }), p = w.player;
    stepWorld(w, emptyInput(), GAME.fixedDt); // the canyon names the places the swarm comes from (world.heads) in its first step
    const [x, y] = [p.x, p.y - 150], { front } = w;
    const ways = (w.heads ?? []).slice().sort((a, b) => Math.hypot(a[0] - x, a[1] - y) - Math.hypot(b[0] - x, b[1] - y)), called = call(w, x, y);
    assert.equal(called.length, TOP + 1);
    let clear = 0;
    for (const s of called) {
      const what = `night ${id}, seed ${seed}: ${s.x | 0}, ${s.y | 0}`, others = called.filter((o) => o !== s);
      assert.ok(others.every((o) => Math.hypot(o.x - s.x, o.y - s.y) >= apart), `${what} stands by itself`);
      assert.ok(!overlapsObstacle(w.map, s.x, s.y, s.radius) && unevenness(w.map, s.x, s.y, s.radius) < level && Math.hypot(s.x - x, s.y - y) < reach + 1, `${what} on open ground`);
      const to = ways.length ? ways.slice(0, heads).map(([hx, hy]) => Math.atan2(hy - y, hx - x)) : [front ?? -Math.PI / 2];
      if (to.some((a) => {
        const ux = Math.cos(a), uy = Math.sin(a);
        return others.every((o) => (o.x - s.x) * ux + (o.y - s.y) * uy < 0 || Math.abs((o.y - s.y) * ux - (o.x - s.x) * uy) > wide) && lineOfSight(w.map, s.x, s.y, s.x + ux * 250, s.y + uy * 250, over);
      })) clear++;
    }
    assert.equal(clear, TOP + 1, `night ${id}, seed ${seed}: ${clear} of ${TOP + 1} can fire that way`);
  }
});
