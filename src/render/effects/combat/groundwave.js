// The wave that a giant's stamp sends out over the ground: a low front of thrown earth or snow with a bright foot and crest, as far out as it strikes at that moment and following the ground, down
// behind walls it does not get over. The foot is its foremost edge: whoever is off the ground as that passes is clear of it (ENEMIES.massif.quake.ring).
// A ring of the simulation (world.hazards) is drawn where it is; a stamp that strikes all of its circle at once shows a quick one, out to the rim, and what it leaves.
import * as THREE from 'three';
import { FX } from '../../../config/index.js';
import { TAU, clamp } from '../../../core/math.js';
import { DECAL } from '../decals.js';
import { FOG_PREMUL, PREMUL, withFog } from '../glsl.js';
import { hash, rand, rgb } from '../util.js';

const W = FX.groundWave, f3 = (v) => v.toFixed(3);
const COLS = W.columns + 1, ROWS = W.profile.length, PER = COLS * ROWS;

const VERT = `
attribute vec3 aAt; attribute vec4 aLook; attribute vec3 aSoil;
varying vec3 vAt; varying vec4 vLook; varying vec3 vSoil;
#include <fog_pars_vertex>
void main() {
  vAt = aAt; vLook = aLook; vSoil = aSoil;
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
// vAt: way round (units), row (0 at the foot, 1 at the back), height (0..1); vLook: colour of its edge, strength
const FRAG = `
uniform sampler2D uNoise; uniform float uTime; uniform vec3 keyCol, skyCol;
varying vec3 vAt; varying vec4 vLook; varying vec3 vSoil;
#include <fog_pars_fragment>
void main() {
  float n = texture2D(uNoise, vec2(vAt.x / 160.0, vAt.y * 0.35 + uTime * 0.5)).r * 0.55 + texture2D(uNoise, vec2(vAt.x / 40.0, vAt.y * 0.8 + uTime * 1.1)).a * 0.45;
  float ragged = vAt.z + (n - 0.5) * 1.5, torn = 1.0 - smoothstep(0.3, 0.85, ragged); // clods and spray at the top
  float body = smoothstep(0.0, 0.1, vAt.y) * (1.0 - smoothstep(0.55, 1.0, vAt.y + (n - 0.5) * 0.5)) * (0.12 + 0.88 * torn);
  float foot = smoothstep(0.0, 0.04, vAt.y) * (1.0 - smoothstep(0.08, 0.2, vAt.y + (n - 0.5) * 0.12));
  float crest = smoothstep(0.2, 0.55, ragged) * torn * (1.0 - smoothstep(0.5, 0.7, vAt.y));
  float a = clamp(body, 0.0, 1.0) * ${f3(W.opacity)} * vLook.a;
  vec3 c = vSoil * (skyCol + keyCol) * (0.55 + 0.9 * n) * (0.6 + 0.6 * vAt.z);
  gl_FragColor = vec4(c * a + vLook.rgb * (foot * ${f3(W.foot)} + crest * ${f3(W.crest)}) * vLook.a, a);
  ${FOG_PREMUL}
}`;

function waveGeometry() {
  const geometry = new THREE.BufferGeometry(), index = [];
  for (const [name, size] of [['position', 3], ['aAt', 3], ['aLook', 4], ['aSoil', 3]]) {
    geometry.setAttribute(name, new THREE.BufferAttribute(new Float32Array(W.most * PER * size), size).setUsage(THREE.DynamicDrawUsage));
  }
  for (let w = 0; w < W.most; w++) for (let i = 0; i < W.columns; i++) for (let k = 0; k < ROWS - 1; k++) {
    const v = w * PER + i * ROWS + k;
    index.push(v, v + 1, v + ROWS, v + 1, v + ROWS + 1, v + ROWS);
  }
  geometry.setIndex(index);
  return geometry;
}

/** Returns {ring(hazard), strike(event), draw(), dispose()}. */
export function createGroundWaves(fx) {
  const { scene, env, ground, isWalled, em } = fx, glow = rgb(W.color), geometry = waveGeometry(), quick = []; // {x, z, r, t0, cracked}
  const own = { ...fx.U, keyCol: { value: new THREE.Color(0) }, skyCol: { value: new THREE.Color(W.lit, W.lit, W.lit) } };
  const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({ uniforms: withFog(own), vertexShader: VERT, fragmentShader: FRAG, fog: true, side: THREE.DoubleSide, ...PREMUL }));
  mesh.frustumCulled = false;
  mesh.renderOrder = W.order;
  mesh.visible = false;
  scene.add(mesh);
  const { position, aAt, aLook, aSoil } = geometry.attributes;
  const floor = new Float32Array(COLS), open = new Float32Array(COLS); // under the foot of one, by column: the ground, and how much of it gets that far
  let laid = 0;

  /** One wave whose foot is `r` from (x, z), `wide` from front to back, `k` of its strength. */
  function lay(x, z, r, wide, k) {
    if (laid >= W.most || !(k > 0)) return;
    const base = laid++ * PER, high = W.height * Math.min(1, r / W.grows), throws = W.clods * em * fx.dt * k, tiles = Math.max(1, Math.round((TAU * r) / W.tile)), step = (TAU * r) / W.columns;
    for (let i = 0; i < COLS; i++) {
      const a = (i / W.columns) * TAU, x1 = x + Math.cos(a) * r, z1 = z + Math.sin(a) * r;
      floor[i] = fx.waterY(x1, z1);
      open[i] = isWalled(x, z, x1, z1) ? 0 : k;
    }
    for (let i = 0; i < COLS; i++) {
      const at = i % W.columns, a = (at / W.columns) * TAU, c = Math.cos(a), s = Math.sin(a), px = x + c * r, pz = z + s * r, soil = fx.surfaceDust(fx.surface(px, pz));
      const breaks = Math.max(Math.abs(floor[at] - floor[(at + 1) % W.columns]), Math.abs(floor[at] - floor[(at + W.columns - 1) % W.columns])) > Math.max(W.cliff[0], step * W.cliff[1]), up = breaks ? 0 : open[at];
      const [least, more] = W.ragged, tall = high * (least + more * hash(at * 1.7 + Math.floor(r / W.boils) * 3.1)); // never the same for long: it boils
      for (let j = 0; j < ROWS; j++) {
        const [back, rise, row] = W.profile[j], d = Math.max(0, r - back * wide), v = base + i * ROWS + j, qx = x + c * d, qz = z + s * d;
        position.setXYZ(v, qx, fx.waterY(qx, qz) + W.lift + rise * tall, qz);
        aAt.setXYZ(v, (i / W.columns) * tiles * W.tile, row, rise);
        aLook.setXYZW(v, ...glow, up);
        aSoil.setXYZ(v, ...soil);
      }
      if (up && Math.random() < throws && Math.hypot(px - fx.camPos.x, pz - fx.camPos.z) < W.within) throwUp(px, pz, c, s, wide, soil, k);
    }
  }

  /** What flies up where it runs: clods, and a cloud that stays behind. */
  function throwUp(x, z, c, s, wide, soil, k) {
    const y = ground(x, z), S = W.cloud;
    fx.smokePuff(x - c * wide * 0.5, y + wide * 0.3, z - s * wide * 0.5, c * S.speed, rand(...S.up), s * S.speed, soil, wide * S.size[0], wide * S.size[1], rand(...S.life), S.rise, 1.2, 0, y, 0, null, S.opacity * k);
    fx.debris.spawn(x, y + 6, z, y, rand(...W.clod.speed), rand(...W.clod.size), soil);
  }

  /** Ground broken all over the circle: one patch in the middle and others in rings round it, each small enough to lie on uneven ground. */
  function crack(x, z, r) {
    for (const [n, out, size] of W.cracks) for (let i = 0, turn = Math.random() * TAU; i < n; i++) {
      const a = turn + ((i + rand(-0.2, 0.2)) / n) * TAU;
      fx.decals.add(x + Math.cos(a) * r * out, z + Math.sin(a) * r * out, r * size * rand(0.8, 1.15), DECAL.CRACK, fx.now);
    }
  }

  return {
    /** The ring of a stamp on its way out (ENEMIES.massif.quake.ring). */
    ring(h) {
      const { width, reach } = h.ring;
      lay(h.x, h.y, h.r + width / 2, width * W.wide, clamp((1 - h.r / reach) / W.fade, 0, 1));
    },
    /** A stamp strikes its circle: {x, y, r}. */
    strike({ x, y, r }) {
      quick.push({ x, z: y, r, t0: fx.now, cracked: false });
      fx.dustRing(x, y, ground(x, y), r * W.dust[0], Math.ceil(W.dust[1] * em), fx.blastDust(fx.surface(x, y)));
    },
    /** Once a frame, after the rings. */
    draw() {
      for (let i = quick.length - 1; i >= 0; i--) {
        const q = quick[i], { x, z, r, t0 } = q, u = (fx.now - t0) / W.quick;
        if (!q.cracked) crack(x, z, r); // over the soot of the same blow, which comes with the frame
        q.cracked = true;
        if (u >= 1) quick.splice(i, 1);
        else lay(x, z, r * u, W.thick, clamp((1 - u) / W.fade, 0, 1));
      }
      mesh.visible = laid > 0;
      geometry.setDrawRange(0, laid * W.columns * (ROWS - 1) * 6);
      if (laid) {
        const { key, hemi } = env.lights ?? {}; // none in a scene without a look
        if (key) own.keyCol.value.copy(key.color).multiplyScalar(key.intensity * W.lit);
        if (hemi) own.skyCol.value.copy(hemi.color).multiplyScalar(hemi.intensity * W.lit);
        for (const attribute of [position, aAt, aLook, aSoil]) attribute.needsUpdate = true;
      }
      laid = 0;
    },
    dispose() { scene.remove(mesh); geometry.dispose(); mesh.material.dispose(); },
  };
}
