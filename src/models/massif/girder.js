// Lattice work of the giant's: its booms, masts, scaffolds and conveyors are made of it.
import * as THREE from 'three';

/** A lattice girder from a to b: four chords `w` apart and a zigzag in between. o goes to every strut. */
export function girder(k, a, b, w, bays, o = {}) {
  const A = new THREE.Vector3(...a), D = new THREE.Vector3(...b).sub(A);
  const side = new THREE.Vector3(-D.z, 0, D.x);
  if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
  side.normalize().multiplyScalar(w / 2);
  const up = side.clone().cross(D).normalize().multiplyScalar(w / 2);
  const corner = (t, s, u) => A.clone().addScaledVector(D, t).addScaledVector(side, s).addScaledVector(up, u).toArray();
  const thin = { m: 'girder', taper: 1, ...o };
  for (const s of [1, -1]) for (const u of [1, -1]) k.strut('body', corner(0, s, u), corner(1, s, u), w * 0.09, thin);
  for (let i = 0; i < bays; i++) {
    const s = i % 2 ? 1 : -1;
    for (const u of [1, -1]) k.strut('body', corner(i / bays, s, u), corner((i + 1) / bays, -s, u), w * 0.06, thin);
    k.strut('body', corner(i / bays, s, 1), corner((i + 1) / bays, s, -1), w * 0.06, thin);
  }
}
