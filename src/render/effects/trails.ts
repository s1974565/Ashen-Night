// The smoke that engines and rockets draw behind them: soft ribbons that face the viewer. Each piece is laid once, from where its engine was to where it is; the vertex
// shader widens it, lets it waver and thins it out with its age. Neighbours share place, direction and age at their joint, so that a trail has no seams.
import type { Color, Uniforms } from './toolkit.ts';
import type * as Three from 'three';
import * as THREE from 'three';
import { FX } from '../../config/index.ts';
import { GLSL_DEAD, STRIP, withFog } from './glsl.ts';
import { createSlotQuads } from './quads.ts';

const trailLook = FX.trail;
const LAYOUT = { iA: 4, iB: 4, iTA: 4, iTB: 4, iC: 4, iL: 4 };

// iA, iB: where the piece begins and ends, and when each was laid; iTA, iTB: direction there, and how far along the trail; iC: colour, life; iL: width at first and at
// last, share of its thickness at either end
const VERT = `
uniform float uTime; uniform float uFocal; uniform float uMinPx; uniform vec4 uWaver;
attribute vec4 iA; attribute vec4 iB; attribute vec4 iTA; attribute vec4 iTB; attribute vec4 iC; attribute vec4 iL;
varying vec3 vCol; varying float vK; varying vec3 vAt; varying float vThick; varying vec3 vSide;
#include <fog_pars_vertex>
void main() {
  bool head = position.x > 0.5;
  if (uTime - iB.w >= iC.w || uTime < iA.w) { ${GLSL_DEAD} }
  vec4 P = head ? iB : iA, D = head ? iTB : iTA;
  float age = max(uTime - P.w, 0.0), k = min(age / max(iC.w, 1e-3), 1.0);
  float size = mix(iL.x, iL.y, 1.0 - (1.0 - k) * (1.0 - k));
  vec3 p = P.xyz + vec3(sin(D.w * uWaver.x), sin(D.w * uWaver.y + 2.0), cos(D.w * uWaver.x * 1.3)) * uWaver.z * iL.y * k + vec3(0.0, uWaver.w * age, 0.0);
  vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
  vec3 side = cross(mat3(modelViewMatrix) * D.xyz, mvPosition.xyz);
  float across = length(side) / max(length(mvPosition.xyz), 1e-3); // 0: seen along its length
  side /= max(length(side), 1e-3);
  float least = uMinPx * max(-mvPosition.z, 0.0) / max(uFocal, 1.0), wide = max(size, least);
  mvPosition.xyz += side * wide * position.y;
  gl_Position = projectionMatrix * mvPosition;
  vCol = iC.rgb; vK = k; vSide = side;
  vAt = vec3(D.w, position.y, size);
  vThick = (head ? iL.w : iL.z) * smoothstep(0.02, 0.25, across) * size / max(wide, 1e-3);
  #include <fog_vertex>
}`;

const FRAG = `
uniform sampler2D uNoise; uniform vec3 uLight; uniform vec3 uLightCol; uniform vec3 uSky; uniform vec3 uGround; uniform vec3 uUp; uniform vec3 uCurl;
varying vec3 vCol; varying float vK; varying vec3 vAt; varying float vThick; varying vec3 vSide;
#include <fog_pars_fragment>
void main() {
  float v = clamp(vAt.y, -1.0, 1.0);
  float n = texture2D(uNoise, vec2(vAt.x * uCurl.x, v * uCurl.y + vK * 0.1)).r;
  float body = 1.0 - v * v;
  body *= body * mix(1.0, 0.35 + 1.3 * n, uCurl.z * smoothstep(0.0, 0.4, vK));
  float a = body * vThick * smoothstep(0.0, 0.05, vK) * (1.0 - smoothstep(0.25, 1.0, vK));
  if (a < 0.002) discard;
  vec3 N = vSide * v * 0.8 + vec3(0.0, 0.0, 0.6);
  N *= inversesqrt(max(dot(N, N), 1e-4));
  vec3 light = mix(uGround, uSky, dot(N, uUp) * 0.5 + 0.5) + uLightCol * clamp((dot(N, uLight) + 0.5) / 1.5, 0.0, 1.0);
  gl_FragColor = vec4(vCol * light, min(a, 1.0));
  #include <fog_fragment>
}`;

/** What lay() keeps of one engine between two frames; on: it goes on from (x, y, z), false begins a new trail. */
export const newTrail = () => ({ on: false, x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: 0, t: 0, far: 0, share: 0 });

/** Pool of `max` pieces; uniforms: the shared ones and the smoke's light (createSmokeLight). */
export function createTrails(scene: Three.Scene, max: number, uniforms: Uniforms) {
  const material = new THREE.ShaderMaterial({
    uniforms: withFog({ ...uniforms, uWaver: { value: new THREE.Vector4(...trailLook.waver) }, uCurl: { value: new THREE.Vector3(...trailLook.curl) } }),
    vertexShader: VERT, fragmentShader: FRAG, fog: true, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  });
  const quads = createSlotQuads(scene, max, LAYOUT, material, STRIP, 2), { data, geometry } = quads;
  let now = 0;
  return {
    /** The engine of `trail` (newTrail) is at (x, y, z) now. look: {width: [at first, at last], life}; c: colour; share: how thick the smoke is here, 0..1. */
    lay(trail: ReturnType<typeof newTrail>, posX: number, posY: number, posZ: number, { width, life }: { width: readonly number[]; life: number }, color: Color, share: number) {
      if (!Number.isFinite(posX + posY + posZ + share)) return;
      const lx = posX - trail.x, ly = posY - trail.y, lz = posZ - trail.z, length = Math.hypot(lx, ly, lz);
      if (trail.on && (now - trail.t < trailLook.step || length < 1)) return;
      if (!trail.on) { Object.assign(trail, { on: true, x: posX, y: posY, z: posZ, t: now, far: Math.random() * trailLook.apart, share, dx: 0, dy: 0, dz: 0 }); return; }
      const dx = lx / length, dy = ly / length, dz = lz / length, first = !(trail.dx || trail.dy || trail.dz), far = trail.far + length;
      let offset = quads.next(now + life);
      data[offset++] = trail.x; data[offset++] = trail.y; data[offset++] = trail.z; data[offset++] = trail.t;
      data[offset++] = posX; data[offset++] = posY; data[offset++] = posZ; data[offset++] = now;
      data[offset++] = first ? dx : trail.dx; data[offset++] = first ? dy : trail.dy; data[offset++] = first ? dz : trail.dz; data[offset++] = trail.far;
      data[offset++] = dx; data[offset++] = dy; data[offset++] = dz; data[offset++] = far;
      data[offset++] = color[0]; data[offset++] = color[1]; data[offset++] = color[2]; data[offset++] = life;
      data[offset++] = width[0]; data[offset++] = width[1]; data[offset++] = trail.share; data[offset++] = share;
      Object.assign(trail, { x: posX, y: posY, z: posZ, dx, dy, dz, t: now, far, share });
    },
    begin(time: number) { now = time; },
    end() {
      geometry.instanceCount = quads.live(now);
      quads.flush();
    },
    dispose: quads.dispose,
  };
}
