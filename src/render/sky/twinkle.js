// Points that twinkle in the shader: stars and water glints.
import { RENDER } from '../../config/index.js';
import { lerp } from '../../core/math.js';
import { hash2 } from '../../core/noise.js';

/** Points that twinkle (stars, water glints), drawn with a twinkleMaterial. */
export function twinklePoints(THREE, positions, sizes, phases, material) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('size', new THREE.BufferAttribute(sizes, 1));
  geo.setAttribute('phase', new THREE.BufferAttribute(phases, 1));
  const pts = new THREE.Points(geo, material);
  pts.frustumCulled = false;
  return pts;
}

/**
 * Point material that twinkles in the shader. attenuate: size shrinks with distance and fog applies.
 * sharp: exponent of the twinkle (higher = brief sparkles). uniforms.gain scales brightness.
 */
export function twinkleMaterial(THREE, { color, map, attenuate, sharp, speed }) {
  const mat = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      time: { value: 0 },
      pixelRatio: { value: 1 },
      gain: { value: 1 },
      color: { value: new THREE.Color(color) },
      map: { value: null },
    }]),
    defines: attenuate ? { ATTENUATE: '' } : {},
    vertexShader: `
      attribute float size; attribute float phase;
      uniform float time; uniform float pixelRatio;
      varying float vBright;
      #include <fog_pars_vertex>
      void main() {
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        float tw = 0.5 + 0.5 * sin(time * ${speed.toFixed(3)} + phase);
        vBright = pow(max(tw, 0.0), ${sharp.toFixed(1)});
        gl_PointSize = size * pixelRatio * (0.55 + 0.45 * vBright);
        #ifdef ATTENUATE
          gl_PointSize *= 300.0 / max(-mvPosition.z, 1.0);
        #endif
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      uniform vec3 color; uniform sampler2D map; uniform float gain;
      varying float vBright;
      #include <fog_pars_fragment>
      void main() {
        float a = texture2D(map, gl_PointCoord).a * vBright * gain;
        gl_FragColor = vec4(color * a * 2.5, a);
        #include <fog_fragment>
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: !!attenuate,
  });
  mat.uniforms.map.value = map;
  return mat;
}

/** The stars of the upper hemisphere. */
export function starField(THREE, materials) {
  const { stars: st, radius } = RENDER.sky;
  const pos = new Float32Array(st.count * 3), size = new Float32Array(st.count), phase = new Float32Array(st.count);
  for (let i = 0; i < st.count; i++) {
    const u = hash2(i, 0, 21), v = hash2(i, 1, 21);
    const y = 0.04 + Math.pow(v, 0.8) * 0.96, a = u * Math.PI * 2, r = Math.sqrt(1 - y * y);
    pos.set([Math.cos(a) * r * radius * 0.988, y * radius * 0.988, Math.sin(a) * r * radius * 0.988], i * 3);
    size[i] = lerp(st.minSize, st.maxSize, Math.pow(hash2(i, 2, 21), 3));
    phase[i] = hash2(i, 3, 21) * 100;
  }
  const pts = twinklePoints(THREE, pos, size, phase,
    twinkleMaterial(THREE, { color: st.color, map: materials.textures.softDot, attenuate: false, sharp: 1.5, speed: st.twinkle }));
  pts.material.transparent = false; // drawn with the sky, so that ridges and the capital hide them
  pts.renderOrder = -9;
  return pts;
}
