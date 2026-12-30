import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { VISUALS } from '../src/config/index.ts';
import { runNow } from '../src/core/tasks.ts';
import { BELT, MODE, mergeParts } from '../src/models/kit.ts';
import { buildEnemyModel } from '../src/models/swarm.ts';
import { buildTide } from '../src/render/tide.ts';
import { buildBatches } from '../src/render/units/batches.ts';
import { OPEN_STEPS } from '../src/render/units/belt.ts';
import { createUnitMaterials } from '../src/render/units/materials.ts';
import { newPose } from '../src/render/units/pose.ts';

test('mixed indexed and flat parts keep the same face order, normals and seams', () => {
  const parts = [new THREE.BoxGeometry(), new THREE.OctahedronGeometry(), new THREE.CylinderGeometry()];
  const merged = runNow(mergeParts(parts));
  const flat = runNow(mergeParts(parts.map(part => part.index ? part.toNonIndexed() : part)));
  assert.ok(merged.attributes.position.count < flat.attributes.position.count);
  assert.deepEqual(merged.toNonIndexed().attributes, flat.attributes);
});

const triangles = geometry => (geometry.index?.count ?? geometry.attributes.position.count) / 3;

function checkChargerTusks(geometry) {
  const { color, position } = geometry.attributes;
  const tip = new THREE.Color(VISUALS.enemies.charger.palette.tusk);
  const vertexColor = new THREE.Color(), sides = new Set();
  for (let vertex = 0; vertex < color.count; vertex++) {
    vertexColor.fromBufferAttribute(color, vertex);
    if (vertexColor.getHex() !== tip.getHex()) continue;
    assert.ok(position.getX(vertex) > 1.5, 'red is confined to the ends of the front horns');
    sides.add(Math.sign(position.getZ(vertex)));
  }
  assert.deepEqual(sides, new Set([-1, 1]));
}

function shell(geometry) {
  const { position, normal, aLeg } = geometry.attributes;
  const faces = [];
  for (let corner = 0; corner < triangles(geometry) * 3; corner++) {
    const vertex = geometry.index?.getX(corner) ?? corner;
    if (aLeg.getZ(vertex) === MODE.leg) continue;
    faces.push(position.getX(vertex), position.getY(vertex), position.getZ(vertex),
      normal.getX(vertex), normal.getY(vertex), normal.getZ(vertex));
  }
  return faces;
}

for (const [name, quality] of Object.entries(VISUALS.quality)) {
  test(`${name} keeps the swarm rig, paired lights and shadow pose at both distances`, () => {
    const scene = new THREE.Scene(), materials = createUnitMaterials({}, quality);
    const batches = runNow(buildBatches(scene, materials, quality));
    assert.equal(new Set(batches.all).size, batches.all.length);
    assert.equal(!!materials.shadow, quality.selfShadow);
    if (materials.shadow) assert.equal(materials.shadow.depth, materials.ally.depth);
    const pose = newPose();
    pose.open = 0.5;
    function draw(batch) {
      batch.begin();
      batch.push(pose);
      batch.end();
      const meshes = scene.children.filter(mesh => mesh.visible);
      assert.equal(meshes.length, 2);
      const [body, glow] = meshes;
      assert.equal(body.instanceMatrix, glow.instanceMatrix);
      assert.equal(body.castShadow, quality.shadows);
      assert.equal(!!body.customDepthMaterial, quality.shadows);
      assert.equal(glow.castShadow, false);
      const { aAnim, aPose } = body.geometry.attributes;
      assert.equal(aAnim, glow.geometry.attributes.aAnim);
      assert.equal(aPose, glow.geometry.attributes.aPose);
      assert.equal(aAnim.getW(0), 8 * Math.round(0.5 * OPEN_STEPS));
      batch.begin();
      batch.end();
      return [body.geometry, glow.geometry];
    }

    for (const [variant, pair] of batches.enemies.mite.entries()) {
      assert.equal(pair[0] === pair[1], name === 'low');
      for (const [distance, batch] of pair.entries()) {
        const [body, glow] = draw(batch);
        const reference = runNow(buildEnemyModel('mite', distance * quality.tess, variant));
        const original = triangles(reference.body) + triangles(reference.glow);
        const { aMat, aLeg } = body.attributes;
        assert.ok(aLeg.array.some((value, index) => index % 4 === 2 && value === MODE.leg));
        assert.ok(aMat.array.some((value, index) => index % 4 === 3 && value > 0.5));
        if (name === 'high' && distance === 1) {
          assert.deepEqual(body.attributes.position.array, reference.body.attributes.position.array);
          assert.deepEqual(glow.attributes.position.array, reference.glow.attributes.position.array);
        } else {
          assert.ok(body.index);
          assert.ok(triangles(body) + triangles(glow) < original);
        }
      }
    }
    for (const type of ['charger', 'beetle']) {
      const [body] = draw(batches.enemies[type][0][0]);
      const reference = runNow(buildEnemyModel(type, 0));
      assert.deepEqual(shell(body), shell(reference.body));
    }
    for (const batch of new Set(batches.enemies.charger[0])) checkChargerTusks(draw(batch)[0]);
    const [massif] = draw(batches.enemies.massif[0][1]);
    assert.ok(massif.attributes.aMat.array.some((value, index) => index % 4 === 3 && value === BELT));
    const [, lights] = draw(batches.enemies.colossus[0][1]);
    const colossus = runNow(buildEnemyModel('colossus', quality.tess));
    assert.deepEqual(lights.attributes.position.array, colossus.glow.attributes.position.array);
    for (const batch of batches.all) batch.dispose();
    assert.equal(scene.children.length, 0);
  });
}

test('the low tide hull keeps the crest and both eyes with fewer faces', () => {
  const world = { tide: {}, map: { plateau: { x: 0, y: 0 } } };
  const look = { key: { color: 0xffffff, intensity: 1, dir: [0, 1, 0] } };
  for (const name of ['low', 'medium', 'high']) {
    const draw = runNow(buildTide({ THREE, quality: { name }, env: { look }, heightAt: () => 0 }, world));
    const { geometry } = draw.group;
    assert.equal(triangles(geometry), name === 'low' ? 14 : 20);
    assert.equal(geometry.attributes.glow.array.reduce((sum, eye) => sum + eye, 0), 6);
    geometry.computeBoundingBox();
    assert.equal(geometry.boundingBox.max.y, Math.fround(1.08));
    draw.dispose();
  }
});
