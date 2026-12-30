// Where the mouth of a boss is this frame, in the pose it is drawn in: its beam and the light of its charging come out there (effects/combat/telegraphs.js).
import * as THREE from 'three';

const spots = new WeakMap();
const turned = new THREE.Vector3(), euler = new THREE.Euler();

/** Machine `e` is drawn in pose `o`, its head raised by `atk` (0..1). maw: VISUALS.enemies[type].maw. */
export function noteMaw(e, o, { at: [x, y], pivot: [px, py] = [0, 0], turn = 0 }, atk) {
  const a = atk * turn, c = Math.cos(a), s = Math.sin(a), dx = x - px, dy = y - py;
  euler.set(o.roll, o.yaw, o.pitch, 'YZX'); // as the batches turn it
  turned.set((px + dx * c - dy * s) * o.sx, (py + dx * s + dy * c) * o.sy, 0).applyEuler(euler);
  const spot = spots.get(e) ?? [0, 0, 0];
  spot[0] = o.x + turned.x;
  spot[1] = o.y + turned.y;
  spot[2] = o.z + turned.z;
  spots.set(e, spot);
}

/** [x, y, z] of it, or undefined for one that has not been drawn yet. */
export const mawOf = (e) => spots.get(e);
