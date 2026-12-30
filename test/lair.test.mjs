// Of what is far off nobody speaks before the player can see it (sim/sight.ts), and the giant of the dam's night lies where every line sees it (sim/worldgen/lair.ts).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ENEMIES, GIANT, PLAYER, SIGHT } from '../src/config/index.ts';
import { besideGate } from '../src/core/world/gate.ts';
import { inView, shownFrom } from '../src/sim/sight.ts';
import { heightAt, overlapsObstacle } from '../src/sim/terrain.ts';
import { createWorld } from '../src/sim/world.ts';
import { watch } from './lib/battle.mjs';

const { height: TALL, radius: WIDE } = ENEMIES[GIANT.enemy], NOBODY = [{ t: 0, rate: 0, mix: { mite: 1 } }];

test('what stands behind a rise shows as much of itself as is over the line from the eye across its top', () => {
  const body = { x: 2000, y: 0, foot: 0, tall: 1000, wide: 100 }, eye = [0, 0, 0], ridge = (h) => (x) => (Math.abs(x - 1000) < 60 ? h : 0);
  assert.equal(shownFrom(eye, body, () => 0), 1);
  const half = shownFrom(eye, body, ridge(250));
  assert.ok(half > 0.45 && half < 0.6, `${half}`);
  assert.equal(shownFrom(eye, body, ridge(600)), 0);
  assert.equal(shownFrom(eye, body, () => 0, (x) => (x > 200 && x < 240 ? 200 : 0)), 0, 'a house near the eye hides it as well');
});

test('from every line of the dam and from its core the giant is in view once it is up, whatever the seed', () => {
  for (const seed of [1, 2, 3, 4, 5]) {
    const w = createWorld(4, { seed }), { map, giant: { asleep } } = w;
    assert.equal(asleep.state, 'lie');
    assert.ok(!w.enemies.includes(asleep), 'nothing aims at it, and it takes part in nothing');
    const sees = ([x, y]) => shownFrom([x, y, heightAt(map, x, y) + PLAYER.eye.mech], { x: asleep.x, y: asleep.y, foot: heightAt(map, asleep.x, asleep.y), tall: TALL, wide: WIDE }, (qx, qy) => heightAt(map, qx, qy)) > SIGHT.share;
    w.defence.stands.forEach(({ sites }, k) => {
      const posts = sites.flatMap((s) => (s.door ? GIANT.lair.behind.map((v) => besideGate(s, 0, v)) : Array.from({ length: 8 }, (_, i) => [s.x + Math.cos(i * Math.PI / 4) * GIANT.lair.round, s.y + Math.sin(i * Math.PI / 4) * GIANT.lair.round])));
      assert.ok(posts.some(sees), `seed ${seed}, line ${k}`);
    });
  }
});

test('the giant is told of when the player sees it, and not before: behind a wall of rock the word waits', () => {
  for (const hidden of [false, true]) {
    const w = createWorld(4, { seed: 2 }), told = [], see = (ev) => { if (ev.type === 'titanWarn' || (ev.type === 'bossArrive' && ev.enemy === GIANT.enemy)) told.push(ev); };
    w.mission.phases = NOBODY;
    w.mission.events.length = 0;
    w.mission.colossi = null;
    w.allies.length = 0;
    w.giant.t = 0;
    const { x, y } = w.giant.asleep, shows = (px, py) => inView({ map: w.map, player: { x: px, y: py, mode: 'mech' } }, x, y, hidden ? TALL : TALL * GIANT.lair.shows, WIDE);
    let at = null; // on open ground
    for (let px = 300; !at && px < w.arena.w - 300; px += 100) for (let py = 1800; !at && py < 5200; py += 100) if (shows(px, py) !== hidden && !overlapsObstacle(w.map, px, py, 60)) at = [px, py];
    const stay = () => Object.assign(w.player, { x: at[0], y: at[1], vx: 0, vy: 0, iframes: 9 }) && false;
    stay();
    watch(w, 7, (ev) => { see(ev); stay(); });
    assert.equal(w.giant.state, 'coming');
    assert.deepEqual(told.map((ev) => ev.type), hidden ? [] : ['titanWarn']);
  }
});
