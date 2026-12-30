import type * as Three from 'three';
import type { RenderContext } from '../types.ts';
// The dust, snow or ash that engines have whirled up around the eye (ctx.env.stir, effects/stir.ts): a torn wall of it close by that dims all beyond and lets lights through.
import { FX } from '../../config/index.ts';
import { f4 } from './haze.ts';
import { SKY_NOISE } from './noise.ts';

const stir = FX.stir, wall = stir.wall;

/** A wall close around the eye, torn into darker and paler shreds that boil up past it; flames and lamps shine through it. */
function wallMaterial(THREE: typeof Three) {
  return new THREE.ShaderMaterial({
    defines: { OCT: 4 }, side: THREE.BackSide, transparent: true, depthWrite: false,
    uniforms: { air: { value: new THREE.Color() }, height: { value: 0 }, share: { value: 0 }, time: { value: 0 } },
    vertexShader: `varying vec3 vDir;
      void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position * ${f4(wall.r)}, 1.0); }`,
    fragmentShader: `uniform vec3 air; uniform float height, share, time; varying vec3 vDir;
      ${SKY_NOISE}
      // the shreds as they lie in the air, at two distances: around the eye, and by the height they hang at
      float shreds(vec3 d, float far) {
        vec3 p = d * far + vec3(0.0, height, 0.0);
        return skyFbm(vec2(p.x + p.z * 0.6, p.y * ${f4(wall.flat)} + p.z * 0.35) / ${f4(wall.scale)} + time * 0.05);
      }
      void main() {
        vec3 d = normalize(vDir);
        float n = shreds(d, ${f4(wall.r)}) * 0.6 + shreds(d, ${f4(wall.r * 3.2)}) * 0.4;
        gl_FragColor = vec4(air * mix(mix(${f4(wall.tone[0])}, ${f4(wall.tone[1])}, smoothstep(0.28, 0.68, n)), 1.0, ${f4(stir.even)}) * (0.8 + 0.3 * d.y), smoothstep(0.0, 1.0, share * 1.6 - (1.0 - n) * 0.6));
        if (gl_FragColor.a < 0.03) discard;
        #include <colorspace_fragment>
      }`,
  });
}

/** { mesh, update(camera, time, fog, within) after the fog of the frame is set: thickens it as well }. */
export function createVeil({ THREE, env }: RenderContext) {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 18), wallMaterial(THREE)), uniforms = mesh.material.uniforms;
  mesh.frustumCulled = false;
  mesh.renderOrder = -1.3;
  mesh.name = 'veil';
  return {
    mesh,
    /** within: the air is full of ash already (map.pall), and what is whirled up has the colour of that. */
    update(camera: Three.PerspectiveCamera, time: number, fog: Three.FogExp2, within: boolean) {
      const { share, color } = env.stir;
      mesh.visible = share > 0;
      if (!share) return;
      const bright = (fog.color.r * 0.3 + fog.color.g * 0.5 + fog.color.b * 0.2) * stir.bright;
      mesh.position.copy(camera.position);
      uniforms.share.value = share * stir.veil;
      uniforms.height.value = camera.position.y - time * wall.scale * 0.8; // it boils up past the eye
      uniforms.time.value = time * 6;
      if (within) uniforms.air.value.copy(fog.color).multiplyScalar(stir.within);
      else uniforms.air.value.setRGB(color[0] * bright, color[1] * bright, color[2] * bright);
      fog.density += share * stir.fog;
    },
    dispose() { mesh.geometry.dispose(); mesh.material.dispose(); },
  };
}
