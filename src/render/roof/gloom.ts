import type * as Three from 'three';
import type { HeightAt } from '../types.ts';
// The gloom under the swarm's roof: sheets of shade across the pit, one behind the other, that make it darker the farther in one looks. One draws them all.
import * as THREE from 'three';
import { BREACH, RENDER } from '../../config/index.ts';
import { lerp } from '../../core/math.ts';
import { roofUnder, strays } from '../../core/world/roof.ts';

type Panel = { from: number; to: number; x0: number; x1: number };

const gloom = RENDER.roof.gloom, { beyond: BEYOND } = BREACH.roof, [halfWidth] = BREACH.arena;

function sheets({ from, to, x0, x1 }: Panel, ground: HeightAt) {
  const out = BEYOND + 120, left = Math.max(-out, x0), right = Math.min(halfWidth + out, x1), count = Math.ceil((right - left) / 200), pos = [], idx = [], alpha = [];
  for (let offset = gloom.sheets - 1; offset >= 0; offset--) { // from the back: the eye is always south of them
    const deep = lerp(from - gloom.first, to + 60, offset / gloom.sheets), first = pos.length / 3;
    for (let index = 0; index <= count; index++) {
      const posX = lerp(left, right, index / count), posY = deep + strays(posX), torn = (index === 0 && x0 > -out) || (index === count && x1 < halfWidth + out) ? gloom.torn : 1; // thinner where the next panel may be gone
      pos.push(posX, roofUnder(posX, posY) + 40, posY, posX, ground(posX, posY) - 60, posY); // its upper edge inside the crust
      alpha.push(torn, gloom.low * torn);
      if (index) idx.push(first + index * 2 - 2, first + index * 2 - 1, first + index * 2, first + index * 2, first + index * 2 - 1, first + index * 2 + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geometry.setAttribute('aAlpha', new THREE.Float32BufferAttribute(alpha, 1));
  geometry.setIndex(idx);
  return geometry;
}

/** The gloom under a panel as a mesh; strength {value: 0..1}. */
export function buildGloom(panel: Panel, ground: HeightAt, strength: Three.IUniform<number>) {
  const mesh = new THREE.Mesh(sheets(panel, ground), new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(gloom.color) }, uAlpha: strength }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: 'attribute float aAlpha; varying float vA; void main() { vA = aAlpha; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 uColor; uniform float uAlpha; varying float vA; void main() { gl_FragColor = vec4(uColor, vA * uAlpha * ${gloom.alpha.toFixed(3)}); }`,
  }));
  mesh.renderOrder = -2; // before all other light and smoke, which hang in front of it
  mesh.frustumCulled = false;
  return mesh;
}
