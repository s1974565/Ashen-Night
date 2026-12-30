import type * as Three from 'three';
import type { RenderContext } from '../types.ts';
import type { GameMap } from '../../sim/terrain.ts';
import type { CloudAir } from './clouddeck.ts';
// Haze on the low land, seen from high above it: a thin even veil, the same over the field and all around it, that hides more the farther one looks through it, so that fields, roads, lights and the river all fade alike.
import { CAPITAL, RENDER } from '../../config/index.ts';
import { capitalAt } from '../../core/world/capital.ts';
import { smoothstep } from '../../core/math.ts';
import { HAZE, f4, hazeGLSL } from './haze.ts';
import { SKY_NOISE } from './noise.ts';

const mist = RENDER.sky.deck.mist, FLAT = 0.012; // no lower than this does one look at it

/** A disc a third of the way down to the land, whose shader follows every line of sight on to that: the machine, its platform and the ship are in front of it, all of the land is behind. */
export function createGroundMist({ THREE }: RenderContext) {
  const uniforms = {
    ...HAZE, eye: { value: new THREE.Vector3() }, time: { value: 0 }, low: { value: 0 }, pool: { value: 0 },
    city: { value: new THREE.Vector4() }, fogCol: { value: new THREE.Color() },
    lit: { value: new THREE.Color() }, dark: { value: new THREE.Color() }
  };
  const material = new THREE.ShaderMaterial({
    defines: { OCT: 3 }, uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
    vertexShader: `uniform vec3 eye; uniform float low; varying vec3 vDir;
      void main() {
        float drop = max(1.0, (eye.y - low) * 0.3);
        vDir = vec3(position.x * drop * ${f4(1 / FLAT)}, -drop, position.y * drop * ${f4(1 / FLAT)});
        gl_Position = projectionMatrix * viewMatrix * vec4(eye + vDir, 1.0);
        gl_Position.z = min(gl_Position.z, gl_Position.w * 0.99999);
      }`,
    // low: how high the land is, pool: 0..1 of the haze, city: the middle of the capital (x, z) and the radius of its wall: over the edge of it one looks at its front, not at the land behind it
    fragmentShader: `uniform vec3 fogCol, lit, dark, eye; uniform vec4 city; uniform float time, low, pool; varying vec3 vDir;
      ${hazeGLSL()}
      ${SKY_NOISE}
      void main() {
        vec3 d = normalize(vDir);
        if (d.y > -${f4(FLAT)}) discard;
        float s = (eye.y - low) / -d.y, n = 1.0 + (skyFbm((eye.xz + d.xz * s) / ${f4(mist.size)} - time * 0.003) - 0.45) * ${f4(mist.uneven * 4)};
        float a = 1.0 - exp(-s / ${f4(mist.thick)} * n), far = 1.0 - exp(-s / ${f4(mist.haze)});
        vec2 to = city.xy - eye.xz, way = normalize(d.xz);
        float along = dot(to, way), chord = city.z * city.z - dot(to, to) + along * along;
        if (along > 0.0 && chord > 0.0) { // it ends at the front of the city, and is thinner up there than on the ground
          float front = max(along - sqrt(chord), 0.0) / length(d.xz), whole = smoothstep(0.0, ${f4(mist.city[0])} * city.z * city.z, chord);
          if (front < s) {
            a = mix(a, (1.0 - exp(-front / ${f4(mist.thick)} * n)) * exp((eye.y + d.y * front - low) / ${f4(-mist.city[1])}), whole);
            far = mix(far, 1.0 - exp(-front / ${f4(mist.haze)}), whole);
          }
        }
        vec3 c = mix(mix(dark, lit, ${f4(mist.pale)}), ashHaze(d, fogCol), far);
        gl_FragColor = vec4(c, a * pool);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.CircleGeometry(1, 48), material);
  mesh.renderOrder = 8; // over the light and smoke of the field, which lie under it
  mesh.frustumCulled = false;
  mesh.name = 'ground-mist';
  return {
    mesh,
    /** up: how high the eye is over the land, `low`; map: the battlefield, for the capital behind it. */
    update(eye: Three.Vector3, up: number, low: number, time: number, { fog, lit, dark }: CloudAir, map: GameMap) {
      uniforms.pool.value = smoothstep(...mist.from, up);
      mesh.visible = uniforms.pool.value > 0;
      if (!mesh.visible) return;
      uniforms.eye.value.copy(eye);
      const at = capitalAt(map);
      uniforms.city.value.set(at?.[0] ?? 0, at?.[1] ?? 0, at ? CAPITAL.radius * 10 : 0, 0);
      uniforms.low.value = low;
      uniforms.time.value = time;
      uniforms.fogCol.value.copy(fog);
      uniforms.lit.value.copy(lit);
      uniforms.dark.value.copy(dark);
    },
    dispose() { mesh.geometry.dispose(); material.dispose(); },
  };
}
