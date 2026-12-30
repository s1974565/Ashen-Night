// The stand-in page that dev-headless.mjs plays the built game on: that it sees what it is there to see, and that the game opens on it.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import * as THREE from 'three';
import { bundleSoundWorker } from '../bundle.mjs';
import { SAMPLES } from '../src/audio/samples.ts';
import { renderSample } from '../src/audio/synth.ts';
import { installDom } from './fixtures/dom.js';
import { AudioStandIn } from './lib/headless/audio.mjs';
import { createGl } from './lib/headless/gl.mjs';
import { readBuild } from './lib/headless/build.mjs';
import { reflect } from './lib/headless/glsl.mjs';
import { TRIAL } from '../trial.mjs';

const THREE_CODE = ['three.core.js', 'three.module.js'].map((name) => fs.readFileSync(path.join(import.meta.dirname, '../node_modules/three/build', name), 'utf8')).join('\n');

/** Draws three machines, with matrices as spoil(mesh) leaves them. */
function draw(spoil = () => {}) {
  installDom();
  const problems = [], canvas = document.createElement('canvas');
  const { gl, counts } = createGl(canvas, { script: THREE_CODE, attributes: {}, checks: true, report: (text) => problems.push(text) });
  const renderer = new THREE.WebGLRenderer({ canvas, context: gl }), scene = new THREE.Scene();
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), 3);
  mesh.frustumCulled = false;
  for (let i = 0; i < 3; i++) mesh.setMatrixAt(i, new THREE.Matrix4());
  spoil(mesh);
  renderer.render(scene.add(mesh), new THREE.PerspectiveCamera());
  return { problems, counts };
}

test('draws are counted, and nothing is said about a sound one', () => {
  const { problems, counts } = draw();
  assert.deepEqual(problems, []);
  assert.deepEqual(counts, { calls: 1, instances: 3, triangles: 36, uploadBytes: 0, linked: ['a program'] });
});

test('partial WebGL uploads count the transferred bytes, including source offsets', () => {
  installDom();
  const { gl, counts } = createGl(document.createElement('canvas'), { script: THREE_CODE, attributes: {}, checks: false });
  const values = new Float32Array(20);
  gl.bufferSubData(gl.ARRAY_BUFFER, 0, values, 3, 5);
  gl.bufferSubData(gl.ARRAY_BUFFER, 4, values, 18);
  assert.equal(counts.uploadBytes, 7 * Float32Array.BYTES_PER_ELEMENT);
});

test('a matrix that is no number and a buffer that is too short are told', () => {
  assert.match(draw((mesh) => { mesh.instanceMatrix.array[20] = NaN; }).problems.join(), /instanceMatrix holds NaN at instance 1 of 3/);
  assert.match(draw((mesh) => { mesh.count = 4; }).problems.join(), /instanceMatrix is too short for 4 instances/);
  assert.match(draw((mesh) => { mesh.material.opacity = NaN; }).problems.join(), /uniform opacity is NaN/);
});

test('a program knows the variables its preprocessed sources use', () => {
  const vertex = '#define BONES 2\nin vec3 position;\nin mat4 instanceMatrix;\n#ifdef USE_TILT\nin float tilt;\n#endif\nuniform mat4 bones[BONES * 2], view;\nuniform float unused;\nvoid main() { gl_Position = view * bones[1] * instanceMatrix * vec4(position, 1.); }';
  const { uniforms, attributes } = reflect(vertex, 'void main() {}', new Map());
  assert.deepEqual(uniforms.map(({ name, size }) => [name, size]), [['bones[0]', 4], ['view', 1]]);
  assert.deepEqual(attributes.map(({ name, slots }) => [name, slots]), [['position', 1], ['instanceMatrix', 4]]);
});

test('sound refuses what a browser refuses', () => {
  const context = new AudioStandIn(), { gain } = context.createGain();
  assert.throws(() => { gain.value = NaN; }, TypeError);
  assert.throws(() => gain.exponentialRampToValueAtTime(0, 1), RangeError);
});

test('the packed sound worker runs without a page and matches the fallback renderer', async () => {
  let output;
  const worker = { onmessage: null, postMessage(sound) { output = sound; } };
  const source = await bundleSoundWorker({ TRIAL_PAGE: 'null' });
  vm.runInNewContext(source, worker);
  const sampleRate = 24000;
  const expected = renderSample(SAMPLES, 'pinkNoise', 0, sampleRate);
  worker.onmessage({ data: { name: 'pinkNoise', i: 0, sr: sampleRate } });
  assert.equal(output.rate, expected.rate);
  assert.equal(output.chs.length, expected.chs.length);
  assert.deepEqual(new Float32Array(output.chs[0]), expected.chs[0]);
});

/** Builds the page that the scenario needs, plays it on that and returns the page. */
function playBuilt(scenario, trial) {
  const page = readBuild(path.dirname(import.meta.dirname), trial), aside = fs.mkdtempSync(path.join(os.tmpdir(), 'ashen-built-')), file = path.join(aside, 'page.html');
  try {
    fs.writeFileSync(file, page);
    const told = execFileSync(process.execPath, [path.join(import.meta.dirname, 'dev-headless.mjs'), scenario], { encoding: 'utf8', env: { ...process.env, PAGE: file } });
    assert.match(told, new RegExp(`^ok +${scenario}`));
  } finally {
    fs.rmSync(aside, { recursive: true, force: true });
  }
  return page.replace(/\\u([0-9A-F]{4})/g, (_, code) => String.fromCharCode(parseInt(code, 16))); // esbuild writes letters that are not Latin by their number
}
const ofTrial = (page) => [TRIAL.stored, ...Object.values(TRIAL.titles)].filter((words) => page.includes(words));

test('the built game goes through its menus, and has nothing of the trial page in it', { timeout: 60000 }, () => {
  assert.deepEqual(ofTrial(playBuilt('menus', false)), []);
});

test('the trial page has every night open, with parts for everything, and stores apart from the game', { timeout: 60000 }, () => {
  assert.equal(ofTrial(playBuilt('trial', true)).length, 3);
});
