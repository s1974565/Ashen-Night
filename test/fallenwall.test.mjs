// Where a piece of the outer wall of Reedwater fell (sim/terrain/breach.ts, slabs.js, render/props/fallenwall.ts): one walks up over what lies there, and nothing stands in the eyes of who does.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createWorld, emptyInput, stepWorld } from '../src/sim/world.ts';
import { wreckObstacle } from '../src/sim/combat.ts';
import { breachAt, damageObstacle, groundAt, heightAt, isBroken } from '../src/sim/terrain.ts';
import { slabTop } from '../src/sim/terrain/slabs.ts';
import { fallenWall } from '../src/render/props/fallenwall.ts';
import { GAME, PLAYER, RAMPART as R } from '../src/config/index.ts';

const middle = ({ arena: { w, h } }) => [R.middle[0] * w, R.middle[1] * h];
/** The first night, quiet, with these pieces of the outer wall down. */
function broken(...ks) {
  const w = createWorld(1, { seed: 7 });
  w.rampart.flood.length = 0;
  w.prelude.stage = 'over';
  for (const k of ks) {
    const { wall } = w.rampart.pieces.find((p) => p.k === k);
    if (damageObstacle(w.map, wall, 1e9, { source: 'raw', by: 'swarm', dir: 0 })) wreckObstacle(w, wall, 'swarm');
    stepWorld(w, emptyInput(), GAME.fixedDt);
  }
  return w;
}

test('from the field one walks up through a fallen piece anywhere, over the large pieces, without a jump and without a fall', () => {
  const w = broken(-2, 0, 1), [mx, my] = middle(w), p = w.player;
  for (const mode of ['mech', 'pilot']) for (const k of [-2, 0, 1]) for (const off of [-0.4, -0.2, 0, 0.2, 0.4]) {
    const a = (k + off) * R.outer.each, x = Math.sin(a), y = -Math.cos(a), from = R.outer.r + R.breach.ahead + 60, to = R.outer.r - R.breach.back;
    Object.assign(p, { mode, x: mx + x * from, y: my + y * from, vx: 0, vy: 0, vz: 0, z: 0, air: false, hp: p.maxHp, iframes: 1e9 });
    let t = 0, most = 0, was = heightAt(w.map, p.x, p.y);
    for (; Math.hypot(p.x - mx, p.y - my) > to && t < 6; t += GAME.fixedDt) {
      w.enemies.length = 0;
      stepWorld(w, { ...emptyInput(), mx: -x, my: -y, ax: p.x - x * 500, ay: p.y - y * 500 }, GAME.fixedDt);
      const now = heightAt(w.map, p.x, p.y) + p.z;
      most = Math.max(most, Math.abs(now - was));
      was = now;
      assert.ok(!p.air, `${mode} at ${k + off}: on its feet all the way`);
    }
    assert.ok(t < 4, `${mode} at ${k + off} is up after ${t.toFixed(1)} s`);
    assert.ok(most < PLAYER.eye.pilot * 0.5, `${mode} at ${k + off}: no leap of the view (${most.toFixed(1)})`);
  }
});

test('what is drawn there is what one walks on: the large pieces bear, the rest stays below the eyes', () => {
  const w = broken(-2, 0), { map } = w;
  assert.equal(map.breaches.length, 2);
  for (const { k, slabs } of map.breaches) {
    assert.ok(slabs.length >= 5 && slabs.some((s) => s.paved) === (k === 0), 'of a gate the road lies there too');
    for (const s of slabs) for (const [u, v] of [[0, 0], [0.8, 0.8], [-0.8, 0.8], [0.8, -0.8], [-0.8, -0.8]]) {
      const c = Math.cos(s.rot), n = Math.sin(s.rot), x = s.x + c * u * s.hw - n * v * s.hh, y = s.y + n * u * s.hw + c * v * s.hh;
      assert.ok(heightAt(map, x, y) >= slabTop(s, x, y) - 0.01, 'the feet are on it');
      assert.ok(heightAt(map, x, y) - groundAt(map, x, y) < 24, 'it lies on the slope');
    }
  }
  for (const e of map.rubble.filter((o) => ['rampart', 'gatehouse', 'barbette'].includes(o.style))) {
    const breach = breachAt(map.breaches, e.x, e.y), base = heightAt(map, e.x, e.y);
    let frame = new THREE.Matrix4().makeRotationY(-e.rot).setPosition(e.x, base, e.y), seed = 5, n = 0;
    const b = {
      ctx: { heightAt: (x, y) => heightAt(map, x, y) }, U: { box: 1, block: 1 }, rocks: [1], chips: [1], beam() {}, light() {}, smoke() {}, lamp() {},
      rand: () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296,
      sub(x, y, z, ry, fn) { const own = frame; frame = own.clone().multiply(new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z)); fn(); frame = own; },
      box(name, x, y0, z, sx, sy, sz, o) { b.add(name, 1, x, y0 + sy / 2, z, sx, sy, sz, o); },
      add(name, T, x, y, z, sx, sy, sz, { rx = 0, ry = 0, rz = 0 }) {
        const m = frame.clone().multiply(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz)));
        for (const [u, v] of [[0, 0], [0.35, 0.35], [-0.35, 0.35], [0.35, -0.35], [-0.35, -0.35]]) {
          const top = new THREE.Vector3(u, 0.5 - (u ? 0.15 : 0), v).applyMatrix4(m);
          assert.ok(top.y - heightAt(map, top.x, top.z) < PLAYER.eye.pilot, `${name} stands ${(top.y - heightAt(map, top.x, top.z)).toFixed(1)} over the way`);
          n++;
        }
      },
    };
    fallenWall(b, e.hw, e, { ...breach, base });
    assert.ok(n > 50);
  }
});

test('the paving goes with the piece it lay on and nowhere else, and the last night has its holes the same way', () => {
  const w = broken(0), [mx, my] = middle(w), at = (d, a = 0) => [mx + Math.sin(a) * d, my - Math.cos(a) * d], { r, each } = R.outer;
  assert.ok(isBroken(w.map.breaches, ...at(r)) && isBroken(w.map.breaches, ...at(r + 120)));
  for (const [x, y] of [at(r - 300), at(r + 400), at(r, each)]) assert.ok(!isBroken(w.map.breaches, x, y));
  const last = createWorld(7, { seed: 7 }).map;
  assert.deepEqual(last.breaches.map((b) => b.k), [-2, -1, 0, 1, 2]);
  assert.deepEqual(w.map.breaches, broken(0).map.breaches, 'the same every time');
});
