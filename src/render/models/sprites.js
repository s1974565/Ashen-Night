// Small shared shapes for the effects: debris chunk, ambient bird and the soft glow sprite.
import * as THREE from 'three';

/** A rough slag chunk for debris (radius ≈ 1). */
export function createChunkGeometry() {
  const g = new THREE.IcosahedronGeometry(1, 0);
  g.scale(1, 0.6, 0.8);
  return g;
}

/** Tongues of the muzzle flame: [angle (turns), length 0..1, sharpness]; uneven, so that every rotation looks different. */
const TONGUES = [[0.02, 1, 90], [0.2, 0.62, 60], [0.37, 0.9, 110], [0.55, 0.55, 50], [0.69, 0.8, 80], [0.86, 0.66, 70]];

/** Sprite texture of a muzzle flame seen from behind the gun: a white core, uneven tongues and a soft glow around them. */
export function createFlameTexture(size = 64) {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const px = (x + 0.5) / (size / 2) - 1, py = (y + 0.5) / (size / 2) - 1, d = Math.hypot(px, py), at = Math.atan2(py, px);
      let a = Math.max(0, 1 - d) ** 3 * 0.55 + Math.max(0, 1 - d / 0.3) ** 0.7;
      for (const [turn, length, sharp] of TONGUES) {
        const along = Math.cos(at - turn * 2 * Math.PI);
        if (along > 0) a += along ** (sharp * (0.4 + d)) * Math.max(0, 1 - d / length) ** 0.8;
      }
      data.set([255, 255, 255, Math.min(1, a) * 255], (y * size + x) * 4);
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
  const v = [];
  const tri = (a, b, c) => v.push(...a, ...b, ...c);
  const nose = [0.5, 0.02, 0], tail = [-0.42, 0, 0], top = [0, 0.07, 0], belly = [0, -0.05, 0];
  tri(nose, top, tail); tri(nose, tail, belly);
  tri([-0.3, 0, 0], [-0.52, 0, 0.13], [-0.52, 0, -0.13]); // tail fan
  for (const s of [1, -1]) {
    tri([0.14, 0, 0], [-0.04, 0, 0.42 * s], [-0.16, 0, 0]); // inner wing
    tri([-0.04, 0, 0.42 * s], [-0.2, 0, 0.82 * s], [-0.16, 0, 0.36 * s]); // swept outer wing
  }
  const g = new THREE.BufferGeometry();
  const pos = new Float32Array(v);
  const wing = new Float32Array(pos.length / 3);
  for (let i = 0; i < wing.length; i++) wing[i] = Math.min(1, Math.abs(pos[i * 3 + 2]) / 0.82);
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aWing', new THREE.BufferAttribute(wing, 1));
  g.computeVertexNormals();
  return g;
}
