import type { HeightAt } from '../types.ts';
import type { Point } from '../../core/math.ts';
// The ground under a panel of the swarm's roof that is coming down: red stripes on it and a line along its edge, exactly where its pieces will crush whoever stands there (sim/roof.ts). It goes out
// as they come down.
import * as THREE from 'three';
import { BREACH, RENDER } from '../../config/index.ts';
import { STRAY, insets, roofPanels } from '../../core/world/roof.ts';
import { ADD, FOG_FADE, withFog } from '../effects/glsl.ts';

const roofWarning = RENDER.roofWarning, { fall: sceneFall } = BREACH.roof, [halfWidth] = BREACH.arena, format = (count: number) => count.toFixed(4);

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
  float beat = 0.65 + 0.35 * sin(uTime * ${format(roofWarning.pulse * Math.PI * 2)}), off = abs(fract((vAt.x + vAt.y) * ${format(Math.SQRT1_2 / roofWarning.stripe.every)}) - 0.5) * 2.0, px = fwidth(off);
  float stripe = 1.0 - smoothstep(${format(roofWarning.stripe.wide)} - px, ${format(roofWarning.stripe.wide)} + px, off), edge = 1.0 - smoothstep(${format(roofWarning.edge.wide * 0.6)}, ${format(roofWarning.edge.wide)}, vIn);
  gl_FragColor = vec4(uColor * (edge * ${format(roofWarning.edge.gain)} + beat * (${format(roofWarning.base)} + stripe * ${format(roofWarning.stripe.gain)})), 1.0);
  ${FOG_FADE}
}`;

/** A cloth over the ground under panel `i`, each corner with how far inside its edge it lies. */
function cloth(inputIndex: number, ground: HeightAt) {
  const { from, to, x0, x1 } = roofPanels[inputIndex], astray = BREACH.roof.torn.by / 2;
  const left = Math.max(-roofWarning.cell, x0 - astray), top = Math.max(0, to), cols = Math.ceil((Math.min(halfWidth + roofWarning.cell, x1 + astray) - left) / roofWarning.cell), rows = Math.ceil((from + STRAY - top) / roofWarning.cell);
  const pos = [], inside = [], index = [];
  for (let row = 0, across = 0; row <= rows; row++) for (let column = 0; column <= cols; column++, across++) {
    const posX = left + column * roofWarning.cell, posY = top + row * roofWarning.cell;
    pos.push(posX, ground(posX, posY) + roofWarning.lift, posY);
    inside.push(Math.min(...insets(inputIndex, posX, posY)));
    if (row && column && Math.max(
      inside[across], inside[across - 1], inside[across - cols - 1], inside[across - cols - 2]
    ) > 0) index.push(across - cols - 2, across - 1, across - cols - 1, across - cols - 1, across - 1, across);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geometry.setAttribute('aIn', new THREE.Float32BufferAttribute(inside.map((depth) => Math.min(depth, 1e4)), 1));
  geometry.setIndex(index);
  return geometry;
}

/** The marks under panel `i`, hidden until it begins to come down: {mesh, update(fall (of world.falls) or undefined, time), dispose()}. */
export function createFallWarning(index: number, ground: HeightAt) {
  const own = { uColor: { value: new THREE.Color(roofWarning.color) }, uFrom: { value: new THREE.Vector2() }, uFront: { value: 0 }, uTime: { value: 0 } };
  const material = new THREE.ShaderMaterial({
    uniforms: withFog(own), vertexShader: VERT, fragmentShader: FRAG, fog: true, ...ADD, polygonOffset: true,
    polygonOffsetFactor: -2, polygonOffsetUnits: -4
  });
  const mesh = new THREE.Mesh(cloth(index, ground), material);
  mesh.frustumCulled = mesh.visible = false;
  return {
    mesh,
    update(fall: (Point & { t: number }) | undefined, time: number) {
      mesh.visible = !!fall;
      if (!fall) return;
      const { uFrom, uFront, uTime } = material.uniforms;
      uFrom.value.set(fall.x, fall.y);
      uFront.value = Math.max(0, (fall.t - sceneFall.cracks - sceneFall.lands) * sceneFall.speed);
      uTime.value = time;
    },
    dispose() {
      mesh.geometry.dispose();
      material.dispose();
    },
  };
}
