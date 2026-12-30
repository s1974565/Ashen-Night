// The wave of a giant's stamp (render/effects/combat/groundwave.js): it stands where the ring strikes, and shows nothing where that does not get.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { ENEMIES } from '../src/config/index.js';
import { createGroundWaves } from '../src/render/effects/combat/groundwave.js';

const { width, reach } = ENEMIES.massif.quake.ring, slope = (x, z) => x * 0.05 + z * 0.02;

/** Its toolkit, as far as it needs one: open ground on a slope, and a wall that shuts off all that lies east of x = 300. */
function toolkit() {
  const none = () => {}, light = () => ({ color: new THREE.Color(1, 1, 1), intensity: 1 }), cracks = [];
  return {
    cracks, scene: new THREE.Scene(), env: { lights: { key: light(), hemi: light() } }, U: {}, em: 0, now: 0, dt: 1 / 60, camPos: new THREE.Vector3(), ground: slope, waterY: slope,
    isWalled: (x0, z0, x) => x > 300, surface: () => 'snow', surfaceDust: () => [1, 1, 1], blastDust: none, smokePuff: none, dustRing: none,
    debris: { spawn: none }, decals: { add: (x, z, r) => cracks.push([x, z, r]) },
  };
}

test('the foot of the wave runs where the ring strikes, on the ground, and ends at a wall', () => {
  const fx = toolkit(), waves = createGroundWaves(fx), [mesh] = fx.scene.children, { position, aAt, aLook } = mesh.geometry.attributes, r = 500;
  waves.ring({ x: 0, y: 0, r, ring: { width, reach } });
  waves.draw();
  let open = 0, shut = 0;
  for (let v = 0; v < position.count; v++) {
    const [x, y, z] = [position.getX(v), position.getY(v), position.getZ(v)], far = Math.hypot(x, z);
    if (!far) continue; // of a wave that is not there
    if (aLook.getW(v) > 0) open++; else shut++;
    if (aLook.getW(v) > 0 && far > r + width / 2) assert.ok(far < r + width, `${far}`);
    if (aAt.getZ(v) === 0) assert.ok(Math.abs(y - slope(x, z)) < 5, `${y} on ${slope(x, z)}`);
    if (x > 310) assert.equal(aLook.getW(v), 0);
  }
  assert.ok(mesh.visible && open > 0 && shut > 0);
  waves.draw();
  assert.ok(!mesh.visible, 'gone with its ring');
  waves.dispose();
  assert.equal(fx.scene.children.length, 0);
});

test('a stamp that strikes its circle at once sends one out to the rim and leaves cracks inside it', () => {
  const fx = toolkit(), waves = createGroundWaves(fx), [mesh] = fx.scene.children, { position } = mesh.geometry.attributes, r = 200;
  waves.strike({ x: 0, y: 0, r });
  let far = 0;
  for (; fx.now < 2; fx.now += 1 / 30) {
    waves.draw();
    if (mesh.visible) for (let v = 0; v < position.count; v++) far = Math.max(far, Math.hypot(position.getX(v), position.getZ(v)));
  }
  assert.ok(far > r * 0.85 && far < r * 1.15, `${far}`);
  assert.ok(!mesh.visible && fx.cracks.length > 5 && fx.cracks.every(([x, z, wide]) => Math.hypot(x, z) + wide < r * 1.05));
});
