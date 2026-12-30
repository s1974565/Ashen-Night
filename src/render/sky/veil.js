// The dust, snow or ash that engines have whirled up around the eye (ctx.env.stir, effects/stir.js): a torn wall of it close by that dims all beyond and lets lights through.
import { FX } from '../../config/index.js';
import { f4 } from './haze.js';
import { SKY_NOISE } from './noise.js';

const S = FX.stir, W = S.wall;

/** A wall close around the eye, torn into darker and paler shreds that boil up past it; flames and lamps shine through it. */
function wallMaterial(THREE) {
  return new THREE.ShaderMaterial({
    defines: { OCT: 4 }, side: THREE.BackSide, transparent: true, depthWrite: false,
    uniforms: { air: { value: new THREE.Color() }, height: { value: 0 }, share: { value: 0 }, time: { value: 0 } },
    vertexShader: `varying vec3 vDir;
      void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position * ${f4(W.r)}, 1.0); }`,
    fragmentShader: `uniform vec3 air; uniform float height, share, time; varying vec3 vDir;
      ${SKY_NOISE}
      // the shreds as they lie in the air, at two distances: around the eye, and by the height they hang at
      float shreds(vec3 d, float far) {
        vec3 p = d * far + vec3(0.0, height, 0.0);
        return skyFbm(vec2(p.x + p.z * 0.6, p.y * ${f4(W.flat)} + p.z * 0.35) / ${f4(W.scale)} + time * 0.05);
      }
      void main() {
        vec3 d = normalize(vDir);
        float n = shreds(d, ${f4(W.r)}) * 0.6 + shreds(d, ${f4(W.r * 3.2)}) * 0.4;
        gl_FragColor = vec4(air * mix(mix(${f4(W.tone[0])}, ${f4(W.tone[1])}, smoothstep(0.28, 0.68, n)), 1.0, ${f4(S.even)}) * (0.8 + 0.3 * d.y), smoothstep(0.0, 1.0, share * 1.6 - (1.0 - n) * 0.6));
        if (gl_FragColor.a < 0.03) discard;
        #include <colorspace_fragment>
      }`,
  });
}

/** { mesh, update(camera, time, fog, within) after the fog of the frame is set: thickens it as well }. */
export function createVeil({ THREE, env }) {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 18), wallMaterial(THREE)), u = mesh.material.uniforms;
  mesh.frustumCulled = false;
  mesh.renderOrder = -1.3;
  mesh.name = 'veil';
  return {
    mesh,
    /** within: the air is full of ash already (map.pall), and what is whirled up has the colour of that. */
    update(camera, time, fog, within) {
      const { share, color } = env.stir;
      mesh.visible = share > 0;
      if (!share) return;
      const bright = (fog.color.r * 0.3 + fog.color.g * 0.5 + fog.color.b * 0.2) * S.bright;
      mesh.position.copy(camera.position);
      u.share.value = share * S.veil;
      u.height.value = camera.position.y - time * W.scale * 0.8; // it boils up past the eye
      u.time.value = time * 6;
      if (within) u.air.value.copy(fog.color).multiplyScalar(S.within);
      else u.air.value.setRGB(color[0] * bright, color[1] * bright, color[2] * bright);
      fog.density += share * S.fog;
    },
    dispose() { mesh.geometry.dispose(); mesh.material.dispose(); },
  };
}
