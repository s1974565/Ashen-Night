// The stains on the ground: each lies flat on it, tilted as the slope under it is. Where the ground bends or breaks off it is as much smaller as it takes to lie on it, or there is none; none hangs over an
// edge, and where the ground gives way (map.regraded) they go with it.
import * as THREE from 'three';
import { FX } from '../../config/index.js';
import { TAU } from '../../core/math.js';
import { GROUND_QUAD, withFog } from './glsl.js';
import { createSlotQuads } from './quads.js';

export const DECAL = { SCORCH: 0, EMBER: 1, OIL: 2, ACID: 3, DUST: 4, CRACK: 5 };
const DECAL_VERT = `
attribute vec4 aD0; attribute vec4 aD1; attribute vec2 aD2;
varying vec2 vUv, vWorld; varying vec4 vD1;
#include <fog_pars_vertex>
void main() {
  float c = cos(aD1.w), s = sin(aD1.w);
  vec2 l = position.xz * aD0.w;
  vec2 o = vec2(l.x * c - l.y * s, l.x * s + l.y * c);
  vec3 p = vec3(aD0.x + o.x, aD0.y + dot(o, aD2), aD0.z + o.y);
  vUv = position.xz; vD1 = aD1; vWorld = p.xz;
  vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const D = FX.decal;
const DECAL_FRAG = `
uniform float uTime; uniform sampler2D uNoise; uniform vec3 uScorch; uniform vec3 uOil; uniform vec3 uEmber; uniform vec3 uAcid; uniform vec3 uDust;
uniform float uEmberLife; uniform float uEmberGain; uniform float uAlpha; uniform float uDustAlpha; uniform vec2 uFade;
varying vec2 vUv, vWorld; varying vec4 vD1;
#include <fog_pars_fragment>
vec2 spot(vec2 c) { vec2 q = fract(c * vec2(0.1031, 0.1137)); q += dot(q, q.yx + 19.19); return fract(vec2(q.x * q.y * 95.43, (q.x + q.y) * q.y * 47.77)); }
/** How far from the nearest border between two cells of an irregular net (one cell is about 1 across). */
float seam(vec2 at) {
  vec2 c = floor(at), f = at - c, near = vec2(0.0); float best = 8.0, edge = 8.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 o = vec2(float(x), float(y)), d = o + spot(c + o) - f; float l = dot(d, d); if (l < best) { best = l; near = d; } }
  for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) { vec2 o = vec2(float(x), float(y)), d = o + spot(c + o) - f, w = d - near; float l = dot(w, w); if (l > 1e-4) edge = min(edge, dot((near + d) * 0.5, w) * inversesqrt(l)); }
  return edge;
}
void main() {
  vec4 n = texture2D(uNoise, vUv * 0.42 + vD1.x);
  int kind = int(vD1.z + 0.5);
  bool oil = kind == 2, dust = kind == 4;
  float r = length(vUv) + (n.r - 0.5) * (oil ? 0.9 : 0.55);
  float a = (oil ? 1.0 - smoothstep(0.5, 0.72, r) : 1.0 - smoothstep(0.4, 1.0, r)) * (dust ? uDustAlpha * (0.5 + n.a) : uAlpha);
  float age = uTime - vD1.y;
  a *= mix(1.0, uFade.y, clamp(age / uFade.x, 0.0, 1.0));
  float glows = 0.0;
  if (kind == 5) { // cracks: one net over the whole ground, of which each shows its own patch
    float edge = seam(vWorld / ${D.cell.toFixed(1)} + (n.rg - 0.5) * 0.5), rim = 1.0 - smoothstep(0.55, 1.0, length(vUv) + (n.a - 0.5) * 0.7);
    a = (1.0 - smoothstep(0.02, 0.07 + 0.05 * n.r, edge)) * rim * mix(1.0, uFade.y, clamp(age / uFade.x, 0.0, 1.0)) * 0.9;
    glows = a * a * clamp(1.0 - age / uEmberLife, 0.0, 1.0) * smoothstep(0.35, 0.75, n.a); // at first there is fire in them
  }
  if (a < 0.01) discard;
  float hot = (kind == 1 || kind == 3 ? 1.0 : 0.0) * clamp(1.0 - age / uEmberLife, 0.0, 1.0)
    * smoothstep(0.5, 0.85, n.a) * (1.0 - smoothstep(0.25, 0.9, r));
  vec3 base = oil ? uOil * (0.7 + 0.6 * n.a) : dust ? uDust * (0.75 + 0.5 * n.r) : uScorch;
  gl_FragColor = vec4(base + (kind == 3 ? uAcid : uEmber) * (hot + glows) * uEmberGain, a);
  #include <fog_fragment>
}`;

const AROUND = Array.from({ length: 8 }, (_, i) => [Math.cos((i * TAU) / 8), Math.sin((i * TAU) / 8)]);

/**
 * How a disc of radius r lies on the ground around (x, z): [height of its middle, slope east, slope south, r], r smaller where the ground bends more than it bears (FX.decal.bend); null where it finds no hold.
 * heightAt(x, z): the ground.
 */
export function layOn(heightAt, x, z, r) {
  const mid = heightAt(x, z);
  for (let R = r; R >= Math.min(r, D.bend.least); R *= D.bend.shrink) {
    const sx = (heightAt(x + R, z) - heightAt(x - R, z)) / (2 * R), sz = (heightAt(x, z + R) - heightAt(x, z - R)) / (2 * R);
    let over = 0, under = 0;
    for (const [c, s] of AROUND) for (const d of [R / 2, R]) {
      const off = heightAt(x + c * d, z + s * d) - mid - (sx * c + sz * s) * d;
      over = Math.max(over, off);
      under = Math.min(under, off);
    }
    if (over - under <= D.bend.base + D.bend.share * R) return [mid + over, sx, sz, R];
  }
  return null;
}

/** Lasting ground stains; the oldest gives way when all `max` are used. heightAt(x, z): the ground they lie on. */
export function createDecals(scene, max, uniforms, heightAt) {
  const mat = new THREE.ShaderMaterial({
    uniforms: withFog({
      ...uniforms, uScorch: { value: new THREE.Color(D.scorch) }, uOil: { value: new THREE.Color(D.oil) },
      uEmber: { value: new THREE.Color(D.ember) }, uAcid: { value: new THREE.Color(D.acid) },
      uDust: { value: new THREE.Color(D.dust) }, uDustAlpha: { value: D.dustAlpha },
      uEmberLife: { value: D.emberLife }, uEmberGain: { value: D.emberGain }, uAlpha: { value: D.alpha }, uFade: { value: new THREE.Vector2(D.fade.over, D.fade.to) },
    }),
    vertexShader: DECAL_VERT, fragmentShader: DECAL_FRAG, fog: true, transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2,
  });
  const { geometry, data, stride, next, renew, flush, dispose } = createSlotQuads(scene, max, { aD0: 4, aD1: 4, aD2: 2 }, mat, GROUND_QUAD, 0);
  return {
    /** Decal of radius r and DECAL kind on the ground at three (x, z). */
    add(x, z, r, kind, now) {
      const lies = Number.isFinite(x + z + r) && r > 0 ? layOn(heightAt, x, z, r) : null;
      if (!lies) return;
      const [y, sx, sz, R] = lies;
      let j = next();
      data[j++] = x; data[j++] = y + D.lift; data[j++] = z; data[j++] = R;
      data[j++] = Math.random(); data[j++] = now; data[j++] = kind; data[j++] = Math.random() * TAU;
      data[j++] = sx; data[j++] = sz;
      geometry.instanceCount = Math.min(max, geometry.instanceCount + 1);
    },
    /** The ground in this box has changed: what lay where it did is gone. */
    regrade({ x0, y0, x1, y1 }) {
      for (let j = 0; j < geometry.instanceCount * stride; j += stride) {
        const x = data[j], z = data[j + 2], r = data[j + 3];
        if (!r || x + r < x0 || x - r > x1 || z + r < y0 || z - r > y1) continue;
        const lies = layOn(heightAt, x, z, r);
        if (!lies || lies[3] < r || Math.abs(lies[0] + D.lift - data[j + 1]) > D.lift) data[j + 3] = 0;
      }
      renew();
    },
    /** Upload new decals (once per frame). */
    update: flush,
    dispose,
  };
}
