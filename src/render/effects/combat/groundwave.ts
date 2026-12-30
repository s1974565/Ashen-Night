// The wave that a giant's stamp sends out over the ground: a low front of thrown earth or snow with a bright foot and crest, as far out as it strikes at that moment and following the ground, down
// behind walls it does not get over. The foot is its foremost edge: whoever is off the ground as that passes is clear of it (ENEMIES.massif.quake.ring).
// A ring of the simulation (world.hazards) is drawn where it is; a stamp that strikes all of its circle at once shows a quick one, out to the rim, and what it leaves.
import type { Hazard } from '../../../sim/types.ts';
import type { Toolkit, Color } from '../toolkit.ts';
import type { Disc } from '../../types.ts';
import * as THREE from 'three';
import { FX } from '../../../config/index.ts';
import { TAU, clamp } from '../../../core/math.ts';
import { DECAL } from '../decals.ts';
import { FOG_PREMUL, PREMUL, withFog } from '../glsl.ts';
import { hash, rand, rgb } from '../util.ts';

export type Waves = ReturnType<typeof createGroundWaves>;

const groundWaveLook = FX.groundWave, f3 = (value: number) => value.toFixed(3);
const COLS = groundWaveLook.columns + 1, ROWS = groundWaveLook.profile.length, PER = COLS * ROWS;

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
  float a = clamp(body, 0.0, 1.0) * ${f3(groundWaveLook.opacity)} * vLook.a;
  vec3 c = vSoil * (skyCol + keyCol) * (0.55 + 0.9 * n) * (0.6 + 0.6 * vAt.z);
  gl_FragColor = vec4(c * a + vLook.rgb * (foot * ${f3(groundWaveLook.foot)} + crest * ${f3(groundWaveLook.crest)}) * vLook.a, a);
  ${FOG_PREMUL}
}`;

function waveGeometry() {
  const geometry = new THREE.BufferGeometry(), index = [];
  for (const [name, size] of [['position', 3], ['aAt', 3], ['aLook', 4], ['aSoil', 3]] as const) {
    geometry.setAttribute(name, new THREE.BufferAttribute(new Float32Array(groundWaveLook.most * PER * size), size).setUsage(THREE.DynamicDrawUsage));
  }
  for (let wave = 0; wave < groundWaveLook.most; wave++) for (let slot = 0; slot < groundWaveLook.columns; slot++) for (let itemIndex = 0; itemIndex < ROWS - 1; itemIndex++) {
    const vertex = wave * PER + slot * ROWS + itemIndex;
    index.push(vertex, vertex + 1, vertex + ROWS, vertex + 1, vertex + ROWS + 1, vertex + ROWS);
  }
  geometry.setIndex(index);
  return geometry;
}

/** Returns {ring(hazard), strike(event), draw(), dispose()}. */
export function createGroundWaves(fx: Toolkit) {
  const { scene, env, ground, isWalled, em } = fx, glow = rgb(groundWaveLook.color), geometry = waveGeometry(), quick: {
    x: number; z: number; r: number; t0: number; cracked: boolean
  }[] = []; // {x, z, r, t0, cracked}
  const own = { ...fx.U, keyCol: { value: new THREE.Color(0) }, skyCol: { value: new THREE.Color(groundWaveLook.lit, groundWaveLook.lit, groundWaveLook.lit) } };
  const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({ uniforms: withFog(own), vertexShader: VERT, fragmentShader: FRAG, fog: true, side: THREE.DoubleSide, ...PREMUL }));
  mesh.frustumCulled = false;
  mesh.renderOrder = groundWaveLook.order;
  mesh.visible = false;
  scene.add(mesh);
  const { position, aAt, aLook, aSoil } = geometry.attributes;
  const floor = new Float32Array(COLS), open = new Float32Array(COLS); // under the foot of one, by column: the ground, and how much of it gets that far
  let laid = 0;

  /** One wave whose foot is `r` from (x, z), `wide` from front to back, `k` of its strength. */
  function lay(posX: number, posZ: number, radius: number, wide: number, gain: number) {
    if (laid >= groundWaveLook.most || !(gain > 0)) return;
    const base = laid++ * PER, high = groundWaveLook.height * Math.min(1, radius / groundWaveLook.grows), throws = groundWaveLook.clods * em * fx.dt * gain, tiles = Math.max(1, Math.round((TAU * radius) / groundWaveLook.tile)), step = (TAU * radius) / groundWaveLook.columns;
    for (let index = 0; index < COLS; index++) {
      const angle = (index / groundWaveLook.columns) * TAU, x1 = posX + Math.cos(angle) * radius, z1 = posZ + Math.sin(angle) * radius;
      floor[index] = fx.waterY(x1, z1);
      open[index] = isWalled(posX, posZ, x1, z1) ? 0 : gain;
    }
    for (let index = 0; index < COLS; index++) {
      const at = index % groundWaveLook.columns, angle = (at / groundWaveLook.columns) * TAU, cosine = Math.cos(angle), sine = Math.sin(angle), px = posX + cosine * radius, pz = posZ + sine * radius, soil = fx.surfaceDust(fx.surface(px, pz));
      const breaks = Math.max(
        Math.abs(floor[at] - floor[(at + 1) % groundWaveLook.columns]),
        Math.abs(floor[at] - floor[(at + groundWaveLook.columns - 1) % groundWaveLook.columns])
      ) > Math.max(groundWaveLook.cliff[0], step * groundWaveLook.cliff[1]), up = breaks ? 0 : open[at];
      const [least, more] = groundWaveLook.ragged, tall = high * (least + more * hash(at * 1.7 + Math.floor(radius / groundWaveLook.boils) * 3.1)); // never the same for long: it boils
      for (let stepIndex = 0; stepIndex < ROWS; stepIndex++) {
        const [back, rise, row] = groundWaveLook.profile[stepIndex], distance = Math.max(0, radius - back * wide), vertex = base + index * ROWS + stepIndex, qx = posX + cosine * distance, qz = posZ + sine * distance;
        position.setXYZ(vertex, qx, fx.waterY(qx, qz) + groundWaveLook.lift + rise * tall, qz);
        aAt.setXYZ(vertex, (index / groundWaveLook.columns) * tiles * groundWaveLook.tile, row, rise);
        aLook.setXYZW(vertex, glow[0], glow[1], glow[2], up);
        aSoil.setXYZ(vertex, soil[0], soil[1], soil[2]);
      }
      if (up && Math.random() < throws && Math.hypot(px - fx.camPos.x, pz - fx.camPos.z) < groundWaveLook.within) throwUp(px, pz, cosine, sine, wide, soil, gain);
    }
  }

  /** What flies up where it runs: clods, and a cloud that stays behind. */
  function throwUp(posX: number, posZ: number, cosine: number, sine: number, wide: number, soil: Color, gain: number) {
    const groundY = ground(posX, posZ), cloudLook = groundWaveLook.cloud;
    fx.smokePuff(
      posX - cosine * wide * 0.5, groundY + wide * 0.3, posZ - sine * wide * 0.5, cosine * cloudLook.speed,
      rand(...cloudLook.up), sine * cloudLook.speed, soil, wide * cloudLook.size[0], wide * cloudLook.size[1],
      rand(...cloudLook.life), cloudLook.rise, 1.2, 0, groundY, 0, null, cloudLook.opacity * gain
    );
    fx.debris.spawn(posX, groundY + 6, posZ, groundY, rand(...groundWaveLook.clod.speed), rand(...groundWaveLook.clod.size), soil);
  }

  /** Ground broken all over the circle: one patch in the middle and others in rings round it, each small enough to lie on uneven ground. */
  function crack(posX: number, posZ: number, radius: number) {
    for (const [count, out, size] of groundWaveLook.cracks) for (let index = 0, turn = Math.random() * TAU; index < count; index++) {
      const angle = turn + ((index + rand(-0.2, 0.2)) / count) * TAU;
      fx.decals.add(posX + Math.cos(angle) * radius * out, posZ + Math.sin(angle) * radius * out, radius * size * rand(0.8, 1.15), DECAL.CRACK, fx.now);
    }
  }

  return {
    /** The ring of a stamp on its way out (ENEMIES.massif.quake.ring). */
    ring(hazard: Hazard) {
      const { width, reach } = hazard.ring!;
      lay(hazard.x, hazard.y, hazard.r + width / 2, width * groundWaveLook.wide, clamp((1 - hazard.r / reach) / groundWaveLook.fade, 0, 1));
    },
    /** A stamp strikes its circle: {x, y, r}. */
    strike({ x: posX, y: posY, r: radius }: Disc) {
      quick.push({ x: posX, z: posY, r: radius, t0: fx.now, cracked: false });
      fx.dustRing(posX, posY, ground(posX, posY), radius * groundWaveLook.dust[0], Math.ceil(groundWaveLook.dust[1] * em), fx.blastDust(fx.surface(posX, posY)));
    },
    /** Once a frame, after the rings. */
    draw() {
      for (let index = quick.length - 1; index >= 0; index--) {
        const wave = quick[index], { x: posX, z: posZ, r: radius, t0 } = wave, progress = (fx.now - t0) / groundWaveLook.quick;
        if (!wave.cracked) crack(posX, posZ, radius); // over the soot of the same blow, which comes with the frame
        wave.cracked = true;
        if (progress >= 1) quick.splice(index, 1);
        else lay(posX, posZ, radius * progress, groundWaveLook.thick, clamp((1 - progress) / groundWaveLook.fade, 0, 1));
      }
      mesh.visible = laid > 0;
      geometry.setDrawRange(0, laid * groundWaveLook.columns * (ROWS - 1) * 6);
      if (laid) {
        const { key, hemi } = env.lights ?? {}; // none in a scene without a look
        if (key) own.keyCol.value.copy(key.color).multiplyScalar(key.intensity * groundWaveLook.lit);
        if (hemi) own.skyCol.value.copy(hemi.color).multiplyScalar(hemi.intensity * groundWaveLook.lit);
        for (const attribute of [position, aAt, aLook, aSoil]) attribute.needsUpdate = true;
      }
      laid = 0;
    },
    dispose() { scene.remove(mesh); geometry.dispose(); mesh.material.dispose(); },
  };
}
