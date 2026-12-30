// The ribbons of smoke behind engines and rockets (effects/trails.js): one unbroken line per engine, and nothing drawn once it is gone.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { FX } from '../src/config/index.ts';
import { createTrails, newTrail } from '../src/render/effects/trails.ts';

const LOOK = { width: [2, 10], life: 1 }, WHITE = [1, 1, 1];

/** A pool and `pieces()`: [begin x y z t, end x y z t, direction and way there, both, colour and life, widths and shares] of all that would be drawn. */
function setUp(max) {
  const scene = new THREE.Scene(), trails = createTrails(scene, max, {}), { geometry } = scene.children[0], { array, stride } = geometry.attributes.iA.data;
  return { trails, pieces: () => Array.from({ length: geometry.instanceCount }, (_, i) => [...array.slice(i * stride, (i + 1) * stride)]) };
}

/** An engine that flies a curve for `s` seconds from t0 on, a frame of `dt` each. */
function fly({ trails }, trail, t0, s, dt) {
  for (let i = 0; i * dt <= s; i++) {
    const t = t0 + i * dt;
    trails.begin(t);
    trails.lay(trail, 900 * t, 200 + 80 * Math.sin(t * 3), 300 * Math.cos(t), LOOK, WHITE, 0.5);
    trails.end();
  }
}

test('the pieces of a trail join without a seam: same place, time, direction and way', () => {
  const pool = setUp(64);
  fly(pool, newTrail(), 5, 0.6, 1 / 60);
  const all = pool.pieces();
  assert.ok(all.length > 10 && all.flat().every(Number.isFinite));
  for (let i = 1; i < all.length; i++) {
    assert.deepEqual(all[i].slice(0, 4), all[i - 1].slice(4, 8));
    assert.deepEqual(all[i].slice(8, 12), all[i - 1].slice(12, 16));
  }
});

test('however fast the frames come, a trail takes no more pieces than its step allows', () => {
  const pool = setUp(256);
  fly(pool, newTrail(), 0, 0.9, 1 / 240);
  assert.ok(pool.pieces().length <= 0.9 / FX.trail.step + 1);
});

test('a trail that has begun anew is not joined to where it was', () => {
  const pool = setUp(64), trail = newTrail();
  fly(pool, trail, 0, 0.3, 1 / 30);
  const before = pool.pieces().length;
  trail.on = false;
  pool.trails.begin(0.5);
  pool.trails.lay(trail, -5000, 0, 0, LOOK, WHITE, 1);
  pool.trails.end();
  assert.equal(pool.pieces().length, before);
});

test('nothing is drawn once the last smoke is gone, also after the pool has come round', () => {
  const pool = setUp(8);
  fly(pool, newTrail(), 0, 0.6, 1 / 30);
  assert.equal(pool.pieces().length, 8);
  pool.trails.begin(0.6 + LOOK.life + 0.1);
  pool.trails.end();
  assert.equal(pool.pieces().length, 0);
});
