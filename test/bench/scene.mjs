// Building the ground (splat bake, chunk meshes, roads, water, clutter) and the props of generated maps; WebGL is stubbed.
import * as THREE from 'three';
import { buildMissionMap } from '../../src/sim/world.ts';
import { heightAt } from '../../src/sim/terrain.ts';
import { buildTerrain } from '../../src/render/terrain3d.ts';
import { buildProps } from '../../src/render/props/index.ts';
import { resolveLook } from '../../src/render/look.ts';
import { RENDER } from '../../src/config/index.ts';
import { groundEnv, stubMaterials } from '../fixtures/ground-stubs.js';
import { bestBuild, buildReport } from '../lib/timing.mjs';

const QUALITY = 'high', SEED = 5;
const MAPS = [['metro', 'city', 'large'], ['farmland', 'village', 'medium'], ['frost', 'town', 'small']];

/** Meshes and triangles of a group, and the most expensive names in it. */
function count(group) {
  let meshes = 0, triangles = 0;
  const names = {};
  group.traverse((o) => {
    if (!o.isMesh || !o.geometry.index) return;
    const n = (o.geometry.index.count / 3) * (o.isInstancedMesh ? o.count : 1), name = o.name.replace(/\d+$/, '') || 'unnamed';
    meshes++;
    triangles += n;
    names[name] = (names[name] || 0) + n;
  });
  const top = Object.entries(names).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([name, n]) => `${name} ${k(n)}`);
  return { text: `${meshes} meshes, ${k(triangles)} triangles`, top: top.join(', ') };
}
const k = (n) => `${(n / 1000).toFixed(0)}k`;

export default function run() {
  for (const [biome, settlement, size] of MAPS) {
    const made = bestBuild(() => buildMissionMap('skirmish', { skirmish: { biome, settlement, size, weather: 'rain', time: 'night' }, seed: SEED }), 2), map = made.result, { w, h } = map.arena;
    const camera = new THREE.PerspectiveCamera(70, 16 / 9, 2, 16000);
    camera.position.set(w / 2, 60, h / 2);
    const ctx = { THREE, camera, scene: new THREE.Scene(), materials: stubMaterials(THREE), quality: { name: QUALITY, ...RENDER.quality[QUALITY] },
      heightAt: (x, y) => heightAt(map, x, y), renderer: { getPixelRatio: () => 1, domElement: { height: 720 } } };
    const terrain = bestBuild(() => buildTerrain(ctx, map, { w, h }, resolveLook(map), groundEnv(THREE)));
    const props = bestBuild(() => buildProps(ctx, { map, structures: [], trucks: [], trains: [], convoy: null, wreck: null }));
    terrain.result.update(0, camera.position);
    props.result.update({ map, structures: [], trucks: [], trains: [] }, 0, 0);
    console.log(`${biome}/${settlement}/${size} ${w}x${h}, quality ${QUALITY}\n  map: ${buildReport(made)}`);
    for (const [name, built] of Object.entries({ terrain, props })) {
      const { text, top } = count(built.result.group);
      console.log(`  ${name}: ${buildReport(built)}; ${text}\n    ${top}`);
      built.result.dispose();
    }
  }
}
