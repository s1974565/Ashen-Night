// The woods on the plain beyond the field (plain.js): clumps of plain trees, one instanced draw. From the plateau one sees over them, so it is their tops in rows that make the land look like land.
import { RENDER } from '../../config/index.js';
import { clamp } from '../../core/math.js';
import { hash2 } from '../../core/noise.js';
import { offRoads, roadsOut } from './farroads.js';
import { gridBounds } from '../../core/valley.js';
import { onPlain, woodAt } from './plain.js';

const F = RENDER.terrain.far, W = F.plain.woods;

/** A clump of W.trees trees in a square of 1 × 1: every one a crown of four sides, firs pointed and the others blunt, darker at the foot. */
function clumpGeometry(THREE) {
  const pos = [], col = [], normal = [], index = [];
  for (let t = 0; t < W.trees; t++) {
    const h = (k) => hash2(t, k, 71), fir = h(1) < W.firs, tall = W.tall[0] + (W.tall[1] - W.tall[0]) * h(2), r = tall * (fir ? 0.17 : 0.24) * (0.8 + 0.4 * h(3)), tone = 0.75 + 0.5 * h(4);
    const x = (h(5) - 0.5) * W.clump, z = (h(6) - 0.5) * W.clump, turn = h(7) * 6, base = pos.length / 3;
    const rings = fir ? [[0.1, 1], [1, 0.02]] : [[0.18, 0.55], [0.55, 1], [1, 0.35]];
    for (const [up, out] of rings) for (let k = 0; k < 4; k++) {
      const a = turn + (k * Math.PI) / 2, light = tone * (0.45 + 0.75 * up);
      pos.push(x + Math.cos(a) * r * out, up * tall, z + Math.sin(a) * r * out);
      normal.push(Math.cos(a) * 0.8, 0.6, Math.sin(a) * 0.8);
      col.push(light, light, light);
    }
    for (let ring = 0; ring < rings.length - 1; ring++) for (let k = 0; k < 4; k++) {
      const a = base + ring * 4 + k, b = base + ring * 4 + ((k + 1) % 4);
      index.push(a, a + 4, b, b, a + 4, b + 4);
    }
    const top = base + (rings.length - 1) * 4;
    if (!fir) index.push(top, top + 2, top + 1, top, top + 3, top + 2);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(index);
  return geo;
}

/** Where the clumps stand: [x, y, units outside the field] each, one in every square of W.clump whose middle is in a wood and in a few on open land, clear of the roads. */
export function woodsOf(map) {
  const { plateau } = map, { x0, y0, x1, y1 } = gridBounds(map.height), places = [], out = W.out, roads = roadsOut(map);
  for (let j = 0, y = y0 - out; y < y1 + out; j++, y += W.clump) for (let i = 0, x = x0 - out; x < x1 + out; i++, x += W.clump) {
    const px = x + hash2(i, j, 73) * W.clump, py = y + hash2(i, j, 74) * W.clump, d = Math.hypot(px - clamp(px, x0, x1), py - clamp(py, y0, y1));
    if (d < W.clump * 0.5 || d > out || offRoads(roads, px, py) < W.clump * 0.7) continue;
    const wood = woodAt(plateau, px, py, d);
    if (wood > 0.5 || (hash2(i, j, 76) < W.lone && onPlain(plateau, px, py))) places.push([px, py, d]);
  }
  return places;
}

/** The mesh of them on the land of height farH(x, y); mat: of the far land, for vertex colours and with `fmix` (farland.js). */
export function buildFarWoods(ctx, map, farH, mat) {
  const { THREE, quality } = ctx, places = woodsOf(map).filter((_, i) => quality.groundTex > 1 || i % 2 === 0), geo = clumpGeometry(THREE);
  const mesh = new THREE.InstancedMesh(geo, mat, places.length), fmix = new Float32Array(places.length * 3), m = new THREE.Matrix4(), size = new THREE.Vector3(), color = new THREE.Color(), base = new THREE.Color(W.color);
  places.forEach(([x, y, d], i) => {
    const wide = 0.9 + 0.35 * hash2(i, 1, 75), tone = 0.8 + 0.5 * hash2(i, 2, 75);
    m.makeRotationY(hash2(i, 3, 75) * Math.PI * 2).scale(size.set(wide, 0.8 + 0.5 * hash2(i, 4, 75), wide)).setPosition(x, farH(x, y) - W.sink, y);
    mesh.setMatrixAt(i, m);
    mesh.setColorAt(i, color.copy(base).multiplyScalar(tone));
    fmix[i * 3 + 2] = d;
  });
  geo.setAttribute('fmix', new THREE.InstancedBufferAttribute(fmix, 3));
  mesh.name = 'far-woods';
  mesh.frustumCulled = false; // it lies all around
  return mesh;
}
