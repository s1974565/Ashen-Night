import type { Kit, PartOptions } from '../kit.ts';
// Lattice work of the giant's: its booms, masts, scaffolds and conveyors are made of it.
import * as THREE from 'three';

/** Four parallel chords with a zigzag brace between them. */
export function girder(kit: Kit, start: number[], end: number[], width: number, bays: number, options: PartOptions = {}) {
  const base = new THREE.Vector3(...start), direction = new THREE.Vector3(...end).sub(base);
  const lateral = new THREE.Vector3(-direction.z, 0, direction.x);
  if (lateral.lengthSq() < 1e-6) lateral.set(1, 0, 0);
  lateral.normalize().multiplyScalar(width / 2);
  const up = lateral.clone().cross(direction).normalize().multiplyScalar(width / 2);
  const corner = (progress: number, side: number, across: number) => base.clone().addScaledVector(direction, progress).addScaledVector(lateral, side).addScaledVector(up, across).toArray();
  const thin = { m: 'girder', taper: 1, ...options };
  for (const side of [1, -1]) for (const across of [1, -1]) kit.strut('body', corner(0, side, across), corner(1, side, across), width * 0.09, thin);
  for (let index = 0; index < bays; index++) {
    const side = index % 2 ? 1 : -1;
    for (const across of [1, -1]) kit.strut('body', corner(index / bays, side, across), corner((index + 1) / bays, -side, across), width * 0.06, thin);
    kit.strut('body', corner(index / bays, side, 1), corner((index + 1) / bays, side, -1), width * 0.06, thin);
  }
}
