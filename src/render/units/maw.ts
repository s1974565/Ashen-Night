// Where the mouth of a boss is this frame, in the pose it is drawn in: its beam and the light of its charging come out there (effects/combat/telegraphs.ts).
import type { Enemy } from '../../sim/types.ts';
import type { Pose } from './pose.ts';
import * as THREE from 'three';

const spots = new WeakMap<Enemy, [number, number, number]>();
const turned = new THREE.Vector3(), euler = new THREE.Euler();

/** Machine `e` is drawn in pose `o`, its head raised by `atk` (0..1). maw: VISUALS.enemies[type].maw. */
export function noteMaw(
  enemy: Enemy, pose: Pose,
  { at: [posX, posY], pivot: [px, py] = [0, 0], turn = 0 }: { at: readonly number[]; pivot?: readonly number[]; turn?: number },
  atk: number
) {
  const angle = atk * turn, cosine = Math.cos(angle), sine = Math.sin(angle), dx = posX - px, dy = posY - py;
  euler.set(pose.roll, pose.yaw, pose.pitch, 'YZX'); // as the batches turn it
  turned.set((px + dx * cosine - dy * sine) * pose.sx, (py + dx * sine + dy * cosine) * pose.sy, 0).applyEuler(euler);
  const spot = spots.get(enemy) ?? [0, 0, 0];
  spot[0] = pose.x + turned.x;
  spot[1] = pose.y + turned.y;
  spot[2] = pose.z + turned.z;
  spots.set(enemy, spot);
}

/** [x, y, z] of it, or undefined for one that has not been drawn yet. */
export const mawOf = (enemy: Enemy) => spots.get(enemy);
