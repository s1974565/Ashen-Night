// Dev page: the texture library on a grid of lit tiles (test/dev-textures.mjs). Query: q (quality), mode=albedo|lit|normal|orm, names=a,b,…
import * as THREE from 'three';
import { runSliced } from '../../src/core/tasks.js';
import { createGpu } from '../../src/render/gpu.js';
import { createTextureLibrary } from '../../src/render/textures.js';
import { query, list } from '../lib/scene.js';

const COLUMNS = 7, TILE = 1.7, STEP = 1.85;
const quality = query.get('q') || 'medium', mode = query.get('mode') || 'lit';
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas });
renderer.setSize(innerWidth, innerHeight, false);
renderer.toneMapping = THREE.AgXToneMapping;
const t0 = performance.now();
const lib = createTextureLibrary(THREE, renderer, quality, createGpu(renderer));
const names = query.has('names') ? list('names') : lib.names;
await runSliced(lib.load(names));
const loadMs = performance.now() - t0;
const entries = names.map((n) => [n, lib.get(n)]);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x202428);
const cam = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.1, 100);
cam.position.set(0, 0, 13);
const sun = new THREE.DirectionalLight(0xffffff, 3);
sun.position.set(-3, 4, 5);
scene.add(sun, new THREE.HemisphereLight(0x9fb4d0, 0x302820, 1));
entries.forEach(([name, e], i) => {
  if (!e) return;
  const m = mode === 'albedo' ? new THREE.MeshBasicMaterial({ map: e.map, transparent: name === 'leaves' })
    : mode === 'normal' ? new THREE.MeshBasicMaterial({ map: e.normalMap })
    : mode === 'orm' ? new THREE.MeshBasicMaterial({ map: e.roughnessMap })
    : new THREE.MeshStandardMaterial({ map: e.map, normalMap: e.normalMap, roughnessMap: e.roughnessMap, aoMap: e.aoMap,
      metalnessMap: e.metalnessMap, metalness: 1, alphaTest: name === 'leaves' ? 0.5 : 0, side: THREE.DoubleSide });
  const geo = new THREE.PlaneGeometry(TILE, TILE);
  geo.setAttribute('uv1', geo.attributes.uv);
  const mesh = new THREE.Mesh(geo, m);
  mesh.position.set(((i % COLUMNS) - (COLUMNS - 1) / 2) * STEP, (1 - Math.floor(i / COLUMNS)) * STEP + 0.5, 0);
  scene.add(mesh);
});
renderer.render(scene, cam);
window.__info = { loadMs, names: entries.filter(([, e]) => e).length, mean: Array.from(lib.ground().mean, (v) => +v.toFixed(3)) };
