// The gloom under the swarm's roof: sheets of shade across the pit, one behind the other, that make it darker the farther in one looks. One draws them all.
import * as THREE from 'three';
import { BREACH, RENDER } from '../../config/index.js';
import { lerp } from '../../core/math.js';
import { roofUnder, strays } from '../../core/roof.js';

const G = RENDER.roof.gloom, { beyond: BEYOND } = BREACH.roof, [W] = BREACH.arena;

function sheets({ from, to, x0, x1 }, ground) {
  const out = BEYOND + 120, left = Math.max(-out, x0), right = Math.min(W + out, x1), n = Math.ceil((right - left) / 200), pos = [], idx = [], alpha = [];
  for (let k = G.sheets - 1; k >= 0; k--) { // from the back: the eye is always south of them
    const deep = lerp(from - G.first, to + 60, k / G.sheets), first = pos.length / 3;
    for (let i = 0; i <= n; i++) {
      const x = lerp(left, right, i / n), y = deep + strays(x), torn = (i === 0 && x0 > -out) || (i === n && x1 < W + out) ? G.torn : 1; // thinner where the next panel may be gone
      pos.push(x, roofUnder(x, y) + 40, y, x, ground(x, y) - 60, y); // its upper edge inside the crust
      alpha.push(torn, G.low * torn);
      if (i) idx.push(first + i * 2 - 2, first + i * 2 - 1, first + i * 2, first + i * 2, first + i * 2 - 1, first + i * 2 + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aAlpha', new THREE.Float32BufferAttribute(alpha, 1));
  g.setIndex(idx);
  return g;
}

/** The gloom under a panel as a mesh; strength {value: 0..1}. */
export function buildGloom(panel, ground, strength) {
  const mesh = new THREE.Mesh(sheets(panel, ground), new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(G.color) }, uAlpha: strength }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: 'attribute float aAlpha; varying float vA; void main() { vA = aAlpha; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 uColor; uniform float uAlpha; varying float vA; void main() { gl_FragColor = vec4(uColor, vA * uAlpha * ${G.alpha.toFixed(3)}); }`,
  }));
  mesh.renderOrder = -2; // before all other light and smoke, which hang in front of it
  mesh.frustumCulled = false;
  return mesh;
}
