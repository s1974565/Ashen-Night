import type * as Three from 'three';
import type { RenderContext } from '../types.ts';
import type { CloudAir } from './clouddeck.ts';
// Clouds too far off to be told apart: a sheet of them from where the drop's puffs end (cloudpuffs.ts) to the horizon. The more slantwise one sees it, the less it shows its single clouds, which would be
// flat streaks: it passes into one soft bank with the heads of clouds seen from the side, and that into the haze.
import { RENDER } from '../../config/index.ts';
import { HAZE, f4, hazeGLSL } from './haze.ts';
import { SKY_NOISE } from './noise.ts';

const sheet = RENDER.sky.deck.sheet;

export function createCloudSheet({ THREE }: RenderContext) {
  const uniforms = {
    ...HAZE, middle: { value: new THREE.Vector3() }, eye: { value: new THREE.Vector3() },
    light: { value: new THREE.Vector3() }, fogCol: { value: new THREE.Color() },
    lit: { value: new THREE.Color() }, dark: { value: new THREE.Color() }, cover: { value: 0 },
    drift: { value: new THREE.Vector2() }
  };
  const material = new THREE.ShaderMaterial({
    defines: { OCT: 4 }, uniforms, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor, // so that it blends among the sky's parts too, which three.js draws as solid ones
    vertexShader: `uniform vec3 middle, eye; varying vec2 vAt; varying vec3 vRay;
      void main() {
        vec3 world = middle + vec3(position.x, 0.0, position.y);
        vAt = position.xy; vRay = world - eye;
        gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
        gl_Position.z = min(gl_Position.z, gl_Position.w * 0.99999); // it goes on beyond the far plane
      }`,
    fragmentShader: `uniform vec3 light, fogCol, lit, dark; uniform vec2 drift; uniform float cover; varying vec2 vAt; varying vec3 vRay;
      ${hazeGLSL()}
      ${SKY_NOISE}
      void main() {
        vec2 at = vAt - drift;
        float s = length(vRay), slant = abs(vRay.y) / s, bank = 1.0 - smoothstep(${sheet.bank.slant.map(f4).join(', ')}, slant), some = 0.62 - cover * 0.34, n = 0.0, light0 = 0.0;
        vec3 d = vRay / s;
        if (bank < 1.0) { n = skyFbm(at / ${f4(sheet.size)}); light0 = (n - skyFbm((at + light.xz * ${f4(sheet.size * 0.12)}) / ${f4(sheet.size)})) * 3.0; }
        // round about the eye, higher up is farther out: no seam, and as high as wide
        if (bank > 0.0) { float heads = skyFbm(normalize(d.xz) * ${f4(sheet.bank.heads)} * (1.0 + slant * ${f4(sheet.bank.tall)}) + 40.0); n = mix(n, 0.47 + (heads - 0.47) * ${f4(sheet.bank.uneven)}, bank); light0 = mix(light0, (heads - 0.47) * 0.6, bank); }
        float a = smoothstep(some - bank * ${f4(sheet.bank.soft)}, some + 0.16 + bank * ${f4(sheet.bank.soft)}, n) * smoothstep(${f4(sheet.from)}, ${f4(sheet.from + sheet.soft)}, length(vAt)) * smoothstep(${sheet.bank.gone.map(f4).join(', ')}, slant);
        if (a < 0.004) discard;
        vec3 c = mix(dark, lit, clamp(0.45 + light0, 0.1, 0.9));
        gl_FragColor = vec4(mix(c, ashHaze(d, fogCol), 1.0 - exp(-s / ${f4(sheet.far)})), a);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.RingGeometry(sheet.from, sheet.reach, 64, 6), material);
  mesh.name = 'cloud-sheet';
  mesh.frustumCulled = false;
  const group = new THREE.Group();
  group.add(mesh);
  return {
    group,
    /** Whether it lies behind the capital, among the sky's own parts, or over everything. */
    layer(behind: boolean) {
      material.transparent = !behind;
      group.renderOrder = behind ? -10 : 0;
      mesh.renderOrder = behind ? -7.95 : 8.05;
    },
    /** middle: of the clouds, cover: share of the sky they take (0: there are none), way, gone: the unit way of the wind and how far it has blown. */
    update(middle: Three.Vector3, eye: Three.Vector3, cover: number, way: readonly number[], gone: number, { fog, lit, dark, keyDir }: CloudAir) {
      mesh.visible = cover > 0;
      uniforms.middle.value.copy(middle);
      uniforms.eye.value.copy(eye);
      uniforms.light.value.copy(keyDir);
      uniforms.fogCol.value.copy(fog);
      uniforms.lit.value.copy(lit);
      uniforms.dark.value.copy(dark);
      uniforms.cover.value = cover;
      uniforms.drift.value.set(way[0], way[1]).multiplyScalar(gone);
    },
    dispose() { mesh.geometry.dispose(); material.dispose(); },
  };
}
