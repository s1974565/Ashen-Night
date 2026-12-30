// What an eye sees inside a cloud, as thick as the puffs (cloudpuffs.js) are right where it is and nothing where there are none: an even gray before all else, and shreds of the cloud a few metres off that rush past.
import { RENDER } from '../../config/index.js';
import { smoothstep } from '../../core/math.js';
import { f4 } from './haze.js';
import { SKY_NOISE } from './noise.js';

const W = RENDER.sky.deck.wisps, RADIUS = 200; // around the machine and its platform

function veilMaterial(THREE, shared) {
  return new THREE.ShaderMaterial({
    uniforms: shared, transparent: true, depthWrite: false, side: THREE.BackSide, fog: false,
    vertexShader: 'uniform float veil; varying float vUp; void main() { vUp = normalize(position).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position * step(0.001, veil), 1.0); }',
    fragmentShader: `uniform vec3 lit, dark; uniform float veil; varying float vUp;
      void main() {
        gl_FragColor = vec4(mix(dark, lit, 0.42 + 0.16 * vUp), veil);
        #include <colorspace_fragment>
      }`,
  });
}

function wispMaterial(THREE, shared) {
  const [wide, high] = W.box;
  return new THREE.ShaderMaterial({
    defines: { OCT: 3 }, uniforms: shared, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
    // they hang in the air, in a box that goes along with the eye; none is nearer than `near`
    vertexShader: `uniform vec3 eye; uniform float wisps, fallen; attribute vec4 seed; varying vec2 vUv; varying float vSeed, vGain;
      void main() {
        vec3 at = (seed.xyz - 0.5) * vec3(${f4(wide)}, ${f4(high)}, ${f4(wide)});
        at.y = mod(at.y - fallen + ${f4(high / 2)}, ${f4(high)}) - ${f4(high / 2)};
        float off = length(at.xz), size = mix(${W.size.map(f4).join(', ')}, seed.w);
        at.xz *= max(1.0, ${f4(W.near)} / max(off, 1.0));
        vUv = position.xy; vSeed = seed.w * 40.0 + seed.x * 17.0;
        vGain = wisps * (1.0 - smoothstep(${f4(high * 0.3)}, ${f4(high * 0.5)}, abs(at.y)));
        vec4 mv = viewMatrix * vec4(eye + at, 1.0), up = viewMatrix * vec4(0.0, 1.0, 0.0, 0.0);
        vec2 tall = normalize(up.xy + 1e-4);
        mv.xy += (vec2(tall.y, -tall.x) * position.x + tall * position.y * ${f4(W.tall)}) * size * step(0.001, vGain);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `uniform vec3 lit, dark; varying vec2 vUv; varying float vSeed, vGain;
      ${SKY_NOISE}
      void main() {
        float n = skyFbm(vUv * vec2(1.6, 1.1) + vSeed), r = length(vUv);
        float torn = skyFbm(vUv * vec2(3.4, 1.5) + vSeed * 1.7 + n * 1.5), a = smoothstep(0.3, 0.72, torn) * smoothstep(1.0, 0.0, r + (n - 0.42) * 0.8) * vGain * ${f4(W.gain)};
        if (a < 0.004) discard;
        gl_FragColor = vec4(mix(dark, lit, 0.5 + 0.7 * n), a);
        #include <colorspace_fragment>
      }`,
  });
}

function wispQuads(THREE) {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('seed', new THREE.InstancedBufferAttribute(Float32Array.from({ length: W.count * 4 }, Math.random), 4));
  g.instanceCount = W.count;
  return g;
}

export function createCloudVeil({ THREE }) {
  const u = { lit: { value: new THREE.Color() }, dark: { value: new THREE.Color() }, eye: { value: new THREE.Vector3() }, veil: { value: 0 }, wisps: { value: 0 }, fallen: { value: 0 } };
  const veil = new THREE.Mesh(new THREE.SphereGeometry(RADIUS, 24, 16), veilMaterial(THREE, u)), wisps = new THREE.Mesh(wispQuads(THREE), wispMaterial(THREE, u));
  veil.renderOrder = 8.2;
  wisps.renderOrder = 8.3;
  veil.name = 'cloud-veil';
  wisps.name = 'cloud-wisps';
  veil.frustumCulled = wisps.frustumCulled = false;
  return {
    meshes: [veil, wisps],
    /** thick: how thick the cloud is around the eye (0..1), up: how high the eye is over the ground. */
    update(thick, up, eye, { lit, dark }) {
      veil.position.copy(eye);
      u.eye.value.copy(eye);
      u.lit.value.copy(lit);
      u.dark.value.copy(dark);
      u.fallen.value = up;
      u.veil.value = smoothstep(...W.gray, thick);
      u.wisps.value = smoothstep(0, W.gray[0], thick);
    },
    dispose() { for (const m of [veil, wisps]) { m.geometry.dispose(); m.material.dispose(); } },
  };
}
