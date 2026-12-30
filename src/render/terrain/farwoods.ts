import type * as Three from 'three';
import type { RenderContext, HeightAt } from '../types.ts';
import type { GameMap } from '../../sim/terrain.ts';
// The woods on the plain beyond the field (plain.ts): clumps of plain trees, one instanced draw. From the plateau one sees over them, so it is their tops in rows that make the land look like land.
import { RENDER } from '../../config/index.ts';
import { clamp } from '../../core/math.ts';
import { hash2 } from '../../core/noise.ts';
import { offRoads, roadsOut } from './farroads.ts';
import { gridBounds } from '../../core/world/valley.ts';
import { onPlain, woodAt } from './plain.ts';

const far = RENDER.terrain.far, woods = far.plain.woods;

/** A clump of W.trees trees in a square of 1 × 1: every one a crown of four sides, firs pointed and the others blunt, darker at the foot. */
function clumpGeometry(THREE: typeof Three) {
  const pos = [], col = [], normal = [], index = [];
  for (let progress = 0; progress < woods.trees; progress++) {
    const random = (offset: number) => hash2(progress, offset, 71), fir = random(1) < woods.firs, tall = woods.tall[0] + (woods.tall[1] - woods.tall[0]) * random(2), radius = tall * (fir ? 0.17 : 0.24) * (0.8 + 0.4 * random(3)), tone = 0.75 + 0.5 * random(4);
    const posX = (random(5) - 0.5) * woods.clump, posZ = (random(6) - 0.5) * woods.clump, turn = random(7) * 6, base = pos.length / 3;
    const rings = fir ? [[0.1, 1], [1, 0.02]] : [[0.18, 0.55], [0.55, 1], [1, 0.35]];
    for (const [up, out] of rings) for (let column = 0; column < 4; column++) {
      const angle = turn + (column * Math.PI) / 2, light = tone * (0.45 + 0.75 * up);
      pos.push(posX + Math.cos(angle) * radius * out, up * tall, posZ + Math.sin(angle) * radius * out);
      normal.push(Math.cos(angle) * 0.8, 0.6, Math.sin(angle) * 0.8);
      col.push(light, light, light);
    }
    for (let ring = 0; ring < rings.length - 1; ring++) for (let column = 0; column < 4; column++) {
      const first = base + ring * 4 + column, second = base + ring * 4 + ((column + 1) % 4);
      index.push(first, first + 4, second, second, first + 4, second + 4);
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
export function woodsOf(map: GameMap) {
  const { plateau } = map, { x0, y0, x1, y1 } = gridBounds(map.height), places = [], out = woods.out, roads = roadsOut(map);
  for (let row = 0, posY = y0 - out; posY < y1 + out; row++, posY += woods.clump) for (let index = 0, posX = x0 - out; posX < x1 + out; index++, posX += woods.clump) {
    const px = posX + hash2(index, row, 73) * woods.clump, py = posY + hash2(index, row, 74) * woods.clump, distance = Math.hypot(px - clamp(px, x0, x1), py - clamp(py, y0, y1));
    if (distance < woods.clump * 0.5 || distance > out || offRoads(roads, px, py) < woods.clump * 0.7) continue;
    const wood = woodAt(plateau!, px, py, distance);
    if (wood > 0.5 || (hash2(index, row, 76) < woods.lone && onPlain(plateau!, px, py))) places.push([px, py, distance]);
  }
  return places;
}

/** The mesh of them on the land of height farH(x, y); mat: of the far land, for vertex colours and with `fmix` (farland.ts). */
export function buildFarWoods(ctx: RenderContext, map: GameMap, farH: HeightAt, mat: Three.Material) {
  const { THREE, quality } = ctx, places = woodsOf(map).filter((_, index) => quality.groundTex > 1 || index % 2 === 0), geo = clumpGeometry(THREE);
  const mesh = new THREE.InstancedMesh(geo, mat, places.length), fmix = new Float32Array(places.length * 3), matrix = new THREE.Matrix4(), size = new THREE.Vector3(), color = new THREE.Color(), base = new THREE.Color(woods.color);
  places.forEach(([posX, posY, depth], index) => {
    const wide = 0.9 + 0.35 * hash2(index, 1, 75), tone = 0.8 + 0.5 * hash2(index, 2, 75);
    matrix.makeRotationY(hash2(index, 3, 75) * Math.PI * 2).scale(size.set(wide, 0.8 + 0.5 * hash2(index, 4, 75), wide)).setPosition(posX, farH(posX, posY) - woods.sink, posY);
    mesh.setMatrixAt(index, matrix);
    mesh.setColorAt(index, color.copy(base).multiplyScalar(tone));
    fmix[index * 3 + 2] = depth;
  });
  geo.setAttribute('fmix', new THREE.InstancedBufferAttribute(fmix, 3));
  mesh.name = 'far-woods';
  mesh.frustumCulled = false; // it lies all around
  return mesh;
}
