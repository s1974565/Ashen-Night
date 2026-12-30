// The tide (sim/tide.js): bodies on their way in from the horizon that become machines at the door, and the great guns that thin them out (sim/siegeguns.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ENEMY_AI, TIDE, WEAPONS } from '../src/config/index.js';
import { offPlateau } from '../src/core/plateau.js';
import { explode, placeOf, spawnBullet, tideAt, updateBullets } from '../src/sim/combat.js';
import { spawnEnemy } from '../src/sim/enemies.js';
import { createWorld } from '../src/sim/world.js';
import { heightAt } from '../src/sim/terrain.js';
import { sendTide } from '../src/sim/tide.js';
import { watch } from './lib/battle.mjs';

/** The last night with nothing going on but what a test sends. */
function plain() {
  const w = createWorld(7, { seed: 3, giant: false });
  w.finale.over = true;
  w.sentries.length = w.allies.length = 0;
  spawnEnemy(w, 'colossus', 100, 7000).hp = 1e12; // while one stands the night goes on
  return w;
}
const pack = (w, n, r = 5200) => sendTide(w, { n, over: 0.1, r, from: -0.2, to: 0.2, mix: { mite: 1 } });

test('whoever comes to the door goes on from there as a machine, at the same place and pace', () => {
  const w = plain(), { tide } = w;
  pack(w, 200);
  watch(w, 1);
  const n = tide.left, before = w.enemies.length;
  assert.ok(n > 50 && before < 3);
  let last = new Map();
  for (let s = 0; s < 14 * 60 && tide.left; s++) {
    const at = new Map();
    for (let i = 0; i < TIDE.room; i++) if (tide.alive[i]) at.set(i, { ...placeOf(tide, i) });
    const known = new Set(w.enemies);
    watch(w, 1 / 60);
    const gone = [...last.keys()].filter((i) => !tide.alive[i]).map((i) => last.get(i));
    for (const e of w.enemies) {
      if (known.has(e) || !e.walked) continue;
      assert.ok(gone.some((p) => Math.hypot(p.x - e.x, p.y - e.y) < 30), 'where one was a moment ago');
      assert.ok(Math.abs(Math.hypot(e.vx, e.vy) - ENEMY_AI.march.speed) < 25);
      assert.ok(offPlateau(w.map.plateau, e.x, e.y) > TIDE.door - 40);
    }
    last = at;
  }
  assert.equal(tide.left, 0);
  assert.equal(tide.came, n);
});

test('they come only as far as the field has room, and all of them wait for it', () => {
  const w = plain();
  w.swarm = 0.05;
  pack(w, 3000, 4700);
  watch(w, 20);
  assert.ok(w.enemies.length <= ENEMY_AI.maxAlive * 0.05 && w.tide.left > 500);
  assert.ok(w.tide.pace < 0.2);
});

test('a blast out there takes those it would have killed as machines, and they count', () => {
  const w = plain(), { tide } = w;
  pack(w, 2000, 7000);
  watch(w, 1);
  const i = tide.alive.indexOf(1), { x, y } = { ...placeOf(tide, i) }, there = tideAt(w, x, y, 300), all = tide.left;
  assert.ok(there > 5);
  explode(w, x, y, 300, 1, {});
  assert.equal(tide.left, all, 'too weak');
  explode(w, x, y, 300, 500, {});
  assert.equal(tideAt(w, x, y, 299), 0);
  assert.equal(all - tide.left, there);
  assert.equal(w.stats.kills, there);
});

test('the great guns fire by themselves into the thick of them, and never near the player', () => {
  const w = createWorld(7, { seed: 3, giant: false }), p = w.player, hits = [];
  w.finale.over = true;
  w.sentries = w.sentries.filter((s) => s.kind === 'siege');
  assert.ok(w.sentries.length >= 8);
  spawnEnemy(w, 'colossus', 100, 7000).hp = 1e12;
  pack(w, 4000, 7000);
  watch(w, 15, (ev) => { if (ev.type === 'explosion' && ev.source === 'siege') hits.push(ev); });
  assert.ok(hits.length > 12);
  assert.ok(hits.every((h) => Math.hypot(h.x - p.x, h.y - p.y) > 400));
  assert.ok(w.stats.killsBy.sentry > 300, `${w.stats.killsBy.sentry}`);
});

test('whoever is seen on the horizon can be shot: a round kills whom it meets there', () => {
  const w = plain(), { tide } = w, gun = WEAPONS.gatling, r = TIDE.far - 100;
  pack(w, 600, r);
  watch(w, 1);
  const i = tide.alive.indexOf(1), { x, y } = { ...placeOf(tide, i) }, from = { x: w.map.plateau.x, y: w.map.plateau.y, z: 1500 }, before = tide.left; // from high up, where nothing is in the way
  const goal = heightAt(w.map, x, y) + 12, d = Math.hypot(x - from.x, y - from.y, goal - from.z), k = gun.speed / d, late = d / gun.speed; // ahead of it, for it walks on
  const [ax, ay] = [x + tide.ux[i] * ENEMY_AI.march.speed * late, y + tide.uy[i] * ENEMY_AI.march.speed * late];
  spawnBullet(w, { ...from, vx: (ax - from.x) * k, vy: (ay - from.y) * k, vz: (goal - from.z) * k, gun: gun.id, life: gun.range / gun.speed, damage: 100, ap: gun.ap, radius: gun.radius, pierce: 0 });
  assert.ok(w.bullets[0].far?.length, 'it will meet somebody');
  for (let t = 0; t < 5 && w.bullets.length; t += 1 / 60) { tide.clock += 1 / 60; updateBullets(w, 1 / 60); }
  assert.equal(before - tide.left, 1);
  assert.equal(w.stats.killsBy.player, 1);
});
