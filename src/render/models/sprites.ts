// Small shared shapes for the effects: debris chunk, ambient bird and the soft glow sprite.
import * as THREE from 'three';

/** A rough slag chunk for debris (radius ≈ 1). */
export function createChunkGeometry() {
  const geometry = new THREE.IcosahedronGeometry(1, 0);
  geometry.scale(1, 0.6, 0.8);
  return geometry;
}

/** Tongues of the muzzle flame: [angle (turns), length 0..1, sharpness]; uneven, so that every rotation looks different. */
const TONGUES = [[0.02, 1, 90], [0.2, 0.62, 60], [0.37, 0.9, 110], [0.55, 0.55, 50], [0.69, 0.8, 80], [0.86, 0.66, 70]];

/** Sprite texture of a muzzle flame seen from behind the gun: a white core, uneven tongues and a soft glow around them. */
export function createFlameTexture(size = 64) {
  const data = new Uint8Array(size * size * 4);
  for (let posY = 0; posY < size; posY++) {
    for (let posX = 0; posX < size; posX++) {
      const px = (posX + 0.5) / (size / 2) - 1, py = (posY + 0.5) / (size / 2) - 1, distance = Math.hypot(px, py), at = Math.atan2(py, px);
      let alpha = Math.max(0, 1 - distance) ** 3 * 0.55 + Math.max(0, 1 - distance / 0.3) ** 0.7;
      for (const [turn, length, sharp] of TONGUES) {
        const along = Math.cos(at - turn * 2 * Math.PI);
        if (along > 0) alpha += along ** (sharp * (0.4 + distance)) * Math.max(0, 1 - distance / length) ** 0.8;
      }
      data.set([255, 255, 255, Math.min(1, alpha) * 255], (posY * size + posX) * 4);
    }
  }
  const tex = new THREE.DataTexture(data, size, size);
  tex.magFilter = tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/**
 * A bird silhouette (length 1, +X forward, wings along ±Z) for the ambient flocks. `aWing` is 0 on the body and grows
 * to 1 at the wing tips: the flock shader flaps wings by it.
 */
export function createBirdGeometry() {
  const across: number[] = [];
  const tri = (cornerA: readonly number[], cornerB: readonly number[], cornerC: readonly number[]) => across.push(...cornerA, ...cornerB, ...cornerC);
  const nose = [0.5, 0.02, 0], tail = [-0.42, 0, 0], top = [0, 0.07, 0], belly = [0, -0.05, 0];
  tri(nose, top, tail); tri(nose, tail, belly);
  tri([-0.3, 0, 0], [-0.52, 0, 0.13], [-0.52, 0, -0.13]); // tail fan
  for (const side of [1, -1]) {
    tri([0.14, 0, 0], [-0.04, 0, 0.42 * side], [-0.16, 0, 0]); // inner wing
    tri([-0.04, 0, 0.42 * side], [-0.2, 0, 0.82 * side], [-0.16, 0, 0.36 * side]); // swept outer wing
  }
  const geometry = new THREE.BufferGeometry();
  const pos = new Float32Array(across);
  const wing = new Float32Array(pos.length / 3);
  for (let index = 0; index < wing.length; index++) wing[index] = Math.min(1, Math.abs(pos[index * 3 + 2]) / 0.82);
  geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geometry.setAttribute('aWing', new THREE.BufferAttribute(wing, 1));
  geometry.computeVertexNormals();
  return geometry;
}
