// Ridge rings on the horizon behind the far terrain.
import { RENDER } from '../../config/index.js';
import { clamp } from '../../core/math.js';
import { fbm, ridged } from '../../core/noise.js';
import { HAZE, hazeGLSL } from './haze.js';
import { colorDial } from '../dawn.js';
import { SKY_NOISE } from './noise.js';

const S = RENDER.sky, RIDGE = S.ridge;

/** Ridge profile (0..1) at a ring angle for a relief style: sharp peaks, flat-topped mesas, soft hills or ridges. */
function ridgeProfile(style, cx, cz, seed, rough) {
  if (style === 'mesa') {
    const n = fbm(cx * 2.6 + seed, cz * 2.6 + seed, seed, 3);
    return Math.round(Math.pow(n, 1.4) * 3.2) / 3.2 * 0.85 + fbm(cx * 9, cz * 9, seed + 5, 2) * 0.06;
  }
  if (style === 'peaks') return Math.pow(ridged(cx * 2.4 + seed, cz * 2.4 + seed, seed, 4), 2.2);
  if (style === 'hills') return 0.15 + Math.pow(fbm(cx * 1.6 + seed, cz * 1.6 + seed, seed, 3), 1.3) * 0.6;
  return 0.18 + Math.pow(fbm(cx * 2.2 + seed, cz * 2.2 + seed, seed, 4), 1 / rough) * 0.82;
}

/**
 * A ring of ridges: dark silhouettes at the top melting into the glowing haze at the base (farther rings hazier).
 * { mesh, setLook(look, mapSeed, share) }: setLook reshapes the ridge line and its colours for a map; share(az): how much of its height stands there.
 */
export function mountainRing(THREE, ring, fogColor) {
  const n = RIDGE.segments, index = [];
  const attr = (size) => new THREE.BufferAttribute(new Float32Array((n + 1) * 3 * size), size);
  const pos = attr(3), top = attr(1), peak = attr(1);
  for (let i = 0; i <= n; i++) {
    if (i) for (let k = 0; k < 2; k++) {
      const a0 = (i - 1) * 3 + k, b0 = i * 3 + k;
      index.push(a0, a0 + 1, b0, b0, a0 + 1, b0 + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', pos);
  geo.setAttribute('top', top);
  geo.setAttribute('snow', peak);
  geo.setIndex(index);
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...HAZE, color: { value: new THREE.Color() }, rim: { value: new THREE.Color() }, snowCol: { value: new THREE.Color() },
      fogCol: fogColor, haze: { value: ring.haze } },
    vertexShader: `attribute float top; attribute float snow; varying float vTop; varying float vSnow; varying vec3 vDir;
      void main() { vTop = top; vSnow = snow; vDir = (modelMatrix * vec4(position, 1.0)).xyz - cameraPosition; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform vec3 color, rim, snowCol, fogCol; uniform float haze; varying float vTop; varying float vSnow; varying vec3 vDir;
      ${hazeGLSL()}
      ${SKY_NOISE}
      void main() {
        vec3 d = vDir * inversesqrt(max(dot(vDir, vDir), 1e-8));
        // rock faces and gullies: noise across azimuth and height breaks the flat silhouette into ridges and couloirs
        float az = atan(d.z, d.x);
        vec2 q = vec2(az * ${RIDGE.detail.toFixed(1)}, vTop * 5.0 + d.y * 40.0);
        float rock = skyFbm(q), gully = skyNoise(vec2(az * ${(RIDGE.detail * 2.3).toFixed(1)}, vTop * 2.0));
        vec3 c = mix(color, rim, smoothstep(0.75, 1.0, vTop)) * (0.75 + 0.5 * rock);
        c = mix(c, snowCol * (0.8 + 0.3 * rock), clamp(vSnow * smoothstep(0.25, 0.65, gully + vSnow * 0.4), 0.0, 1.0));
        float k = mix(mix(1.0, haze, smoothstep(0.0, 0.85, vTop)), 1.0, hzMurk.x);
        gl_FragColor = vec4(mix(c, ashHaze(d, fogCol), k), 1.0);
        #include <colorspace_fragment>
      }`,
    defines: { OCT: 3 }, side: THREE.DoubleSide, depthWrite: false, fog: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  return {
    mesh,
    setLook(look, mapSeed, share = () => 1) {
      const R = look.B.relief, amp = R.amp * ring.height, seed = ring.seed + mapSeed;
      for (let i = 0; i <= n; i++) {
        const a = (i / n) * Math.PI * 2, cx = Math.cos(a), cz = Math.sin(a);
        const p = clamp(ridgeProfile(R.style, cx, cz, seed, ring.rough), 0, 1.2);
        const h = amp * (0.08 + p * 0.92) * share(a), y = look.floor;
        pos.array.set([cx * ring.dist, y + RIDGE.base, cz * ring.dist, cx * ring.dist, y + h * 0.7, cz * ring.dist, cx * ring.dist, y + h, cz * ring.dist], i * 9);
        const snow = clamp((h - R.snowline) / Math.max(1, amp * 0.3), 0, 1);
        peak.array.set([0, snow * 0.3, snow], i * 3);
        const bold = Math.min(1, share(a) * 1.4 - 0.2); // where it is let down it melts into the haze
        top.array.set([0, 0.7 * bold, bold], i * 3);
      }
      pos.needsUpdate = peak.needsUpdate = top.needsUpdate = true;
      this.tint(look);
    },
    /** What tint sets (render/dawn.js). */
    dials: [mat.uniforms.rim, mat.uniforms.snowCol].map((c) => colorDial(c.value)),
    /** The colours of a look, without its shapes. */
    tint(look) {
      const u = mat.uniforms, keyColor = new THREE.Color(look.key.color);
      u.color.value.set(ring.color).lerp(new THREE.Color(look.B.fog), RIDGE.fogMix);
      u.rim.value.copy(u.color.value).lerp(keyColor, RIDGE.rim);
      u.snowCol.value.set(RENDER.terrain.far.snow).multiplyScalar(RIDGE.snow * look.key.intensity);
    },
  };
}
