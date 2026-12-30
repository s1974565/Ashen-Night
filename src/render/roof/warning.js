// The ground under a panel of the swarm's roof that is coming down: red stripes on it and a line along its edge, exactly where its pieces will crush whoever stands there (sim/roof.js). It goes out
// as they come down.
import * as THREE from 'three';
import { BREACH, RENDER } from '../../config/index.js';
import { STRAY, insets, roofPanels } from '../../core/roof.js';
import { ADD, FOG_FADE, withFog } from '../effects/glsl.js';

const K = RENDER.roofWarning, { fall: F } = BREACH.roof, [W] = BREACH.arena, f = (n) => n.toFixed(4);

const VERT = `
attribute float aIn; varying float vIn; varying vec2 vAt;
#include <fog_pars_vertex>
void main() {
  vIn = aIn; vAt = position.xz;
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
// vIn: units inside the edge; uFrom: where it breaks, uFront: how far from there its pieces lie already
const FRAG = `
uniform vec3 uColor; uniform vec2 uFrom; uniform float uFront, uTime; varying float vIn; varying vec2 vAt;
#include <fog_pars_fragment>
void main() {
  if (vIn < 0.0 || distance(vAt, uFrom) < uFront) discard;
  float beat = 0.65 + 0.35 * sin(uTime * ${f(K.pulse * Math.PI * 2)}), off = abs(fract((vAt.x + vAt.y) * ${f(Math.SQRT1_2 / K.stripe.every)}) - 0.5) * 2.0, px = fwidth(off);
  float stripe = 1.0 - smoothstep(${f(K.stripe.wide)} - px, ${f(K.stripe.wide)} + px, off), edge = 1.0 - smoothstep(${f(K.edge.wide * 0.6)}, ${f(K.edge.wide)}, vIn);
  gl_FragColor = vec4(uColor * (edge * ${f(K.edge.gain)} + beat * (${f(K.base)} + stripe * ${f(K.stripe.gain)})), 1.0);
  ${FOG_FADE}
}`;

/** A cloth over the ground under panel `i`, each corner with how far inside its edge it lies. */
function cloth(i, ground) {
  const { from, to, x0, x1 } = roofPanels[i], astray = BREACH.roof.torn.by / 2;
  const left = Math.max(-K.cell, x0 - astray), top = Math.max(0, to), cols = Math.ceil((Math.min(W + K.cell, x1 + astray) - left) / K.cell), rows = Math.ceil((from + STRAY - top) / K.cell);
  const pos = [], inside = [], index = [];
  for (let r = 0, v = 0; r <= rows; r++) for (let c = 0; c <= cols; c++, v++) {
    const x = left + c * K.cell, y = top + r * K.cell;
    pos.push(x, ground(x, y) + K.lift, y);
    inside.push(Math.min(...insets(i, x, y)));
    if (r && c && Math.max(inside[v], inside[v - 1], inside[v - cols - 1], inside[v - cols - 2]) > 0) index.push(v - cols - 2, v - 1, v - cols - 1, v - cols - 1, v - 1, v);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aIn', new THREE.Float32BufferAttribute(inside.map((d) => Math.min(d, 1e4)), 1));
  g.setIndex(index);
  return g;
}

/** The marks under panel `i`, hidden until it begins to come down: {mesh, update(fall (of world.falls) or undefined, time), dispose()}. */
export function createFallWarning(i, ground) {
  const own = { uColor: { value: new THREE.Color(K.color) }, uFrom: { value: new THREE.Vector2() }, uFront: { value: 0 }, uTime: { value: 0 } };
  const material = new THREE.ShaderMaterial({ uniforms: withFog(own), vertexShader: VERT, fragmentShader: FRAG, fog: true, ...ADD, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  const mesh = new THREE.Mesh(cloth(i, ground), material);
  mesh.frustumCulled = mesh.visible = false;
  return {
    mesh,
    update(fall, time) {
      mesh.visible = !!fall;
      if (!fall) return;
      const { uFrom, uFront, uTime } = material.uniforms;
      uFrom.value.set(fall.x, fall.y);
      uFront.value = Math.max(0, (fall.t - F.cracks - F.lands) * F.speed);
      uTime.value = time;
    },
    dispose() {
      mesh.geometry.dispose();
      material.dispose();
    },
  };
}
