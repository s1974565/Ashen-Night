import type { Color, OnTrail, OnLand } from './toolkit.ts';
import type * as Three from 'three';
import * as THREE from 'three';
import { FX } from '../../config/index.ts';
import { TAU } from '../../core/math.ts';
import { createChunkGeometry } from '../models.ts';
import { rand } from './util.ts';
import { liveInstances, prefixUploader } from '../geometry.ts';

/**
 * Instanced debris with bounce, friction and settle. Each chunk has a colour, a shape (FX.debris.shapes: chunks, planks,
 * slabs, shards), its own life and bounce, and a trail mode (0 none, 1 smoke and embers, 2 burning). Settled chunks lie
 * still and sink into the ground over their last moments.
 */
export function createDebris(scene: Three.Scene, max: number, castShadow: boolean) {
  const debrisLook = FX.debris;
  const geo = createChunkGeometry();
  const mat = new THREE.MeshStandardMaterial({ flatShading: true, roughness: debrisLook.roughness, metalness: debrisLook.metalness });
  const mesh = liveInstances(THREE, geo, mat, max);
  mesh.castShadow = castShadow;
  scene.add(mesh);
  const upload = prefixUploader([mesh.instanceMatrix, mesh.instanceColor]);
  const matrices = mesh.instanceMatrix.array, colors = mesh.instanceColor.array;
  const shapes = Object.values(debrisLook.shapes);
  // struct of arrays: position, velocity, rotation, spin, colour, shape scale; size, life, ground, bounce, trail timer, mode
  const positions = new Float32Array(max * 3), velocities = new Float32Array(max * 3), rotations = new Float32Array(max * 3), spins = new Float32Array(max * 3);
  const COL = new Float32Array(max * 3), SH = new Float32Array(max * 3);
  const size = new Float32Array(max), life = new Float32Array(max), ground = new Float32Array(max), bounce = new Float32Array(max);
  const trail = new Float32Array(max), mode = new Uint8Array(max), rest = new Uint8Array(max);
  const still = new Uint8Array(max), pose = new Float32Array(max * 16); // a settled chunk's matrix, composed once
  let head = 0;
  const matrix = new THREE.Matrix4(), orientation = new THREE.Quaternion(), rotation = new THREE.Euler(), vector = new THREE.Vector3(), direction = new THREE.Vector3();

  /** Chunk at three (x,y,z) over ground gy with velocity v, size sz, colour c; trail 0/1/2; shape index; life s; bounce. */
  function launch(
    posX: number, posY: number, posZ: number, gy: number, vx: number, vy: number, vz: number, sz: number,
    color: Color, trailMode = 0, shape = 0, lifeS: number = debrisLook.life, bnc = debrisLook.bounce
  ) {
    if (!Number.isFinite(posX + posY + posZ + gy + vx + vy + vz + sz + lifeS + bnc) || !(sz > 0)) return;
    const index = head;
    head = (head + 1) % max;
    const offset = index * 3, sh = shapes[shape] || shapes[0];
    positions[offset] = posX; positions[offset + 1] = posY; positions[offset + 2] = posZ;
    velocities[offset] = vx; velocities[offset + 1] = vy; velocities[offset + 2] = vz;
    for (let slot = 0; slot < 3; slot++) { rotations[offset + slot] = rand(0, TAU); spins[offset + slot] = rand(-1, 1) * debrisLook.spin; COL[offset + slot] = color[slot]; SH[offset + slot] = sh[slot]; }
    size[index] = sz; life[index] = lifeS * rand(0.8, 1.2); ground[index] = gy; bounce[index] = bnc;
    mode[index] = trailMode; trail[index] = trailMode ? 0 : -1; rest[index] = still[index] = 0;
  }

  return {
    launch,
    /**
     * Chunk thrown upward and outward from (x,y,z) at about speed, on top of the push (px, pz) it gets; trail makes it smoke and shed embers
     * while airborne.
     */
    spawn(posX: number, posY: number, posZ: number, gy: number, speed: number, sz: number, color: Color, hasTrail: boolean = false, px = 0, pz = 0) {
      const angle = Math.random() * TAU;
      launch(posX, posY, posZ, gy, px + Math.cos(angle) * speed * rand(0.2, 0.6), speed * rand(0.5, 1.1), pz + Math.sin(angle) * speed * rand(0.2, 0.6),
        sz, color, hasTrail ? 1 : 0);
    },
    /**
     * Integrate; chunks flying past the camera (at `eye`) shrink instead of filling the view. onTrail(x, y, z, mode) for trailing chunks in
     * the air, onLand(x, y, z, size, mode) when a trailing chunk lands.
     */
    update(dt: number, eye: Three.Vector3, onTrail: OnTrail, onLand: OnLand) {
      let count = 0;
      for (let index = 0; index < max; index++) {
        if (life[index] <= 0) continue;
        life[index] -= dt;
        const offset = index * 3;
        const sz = size[index];
        let sink = 0;
        if (rest[index]) sink = sz * (1 - Math.min(1, life[index] / debrisLook.sink));
        else {
          velocities[offset + 1] -= debrisLook.gravity * dt;
          for (let slot = 0; slot < 3; slot++) { positions[offset + slot] += velocities[offset + slot] * dt; rotations[offset + slot] += spins[offset + slot] * dt; }
          const floor = ground[index] + sz * SH[offset + 1] * 0.5;
          if (positions[offset + 1] < floor) {
            positions[offset + 1] = floor;
            velocities[offset + 1] = Math.abs(velocities[offset + 1]) * bounce[index];
            velocities[offset] *= debrisLook.friction; velocities[offset + 2] *= debrisLook.friction;
            for (let slot = 0; slot < 3; slot++) spins[offset + slot] *= debrisLook.friction;
            if (mode[index]) { onLand(positions[offset], floor, positions[offset + 2], sz, mode[index]); mode[index] = 0; trail[index] = -1; }
            if (velocities[offset] * velocities[offset] + velocities[offset + 1] * velocities[offset + 1] + velocities[offset + 2] * velocities[offset + 2] < debrisLook.settle * debrisLook.settle) { // lie flat and stay
              rest[index] = 1;
              rotations[offset] = Math.round(rotations[offset] / Math.PI) * Math.PI;
              rotations[offset + 2] = Math.round(rotations[offset + 2] / Math.PI) * Math.PI;
              life[index] = Math.max(life[index], debrisLook.sink);
            }
          } else if (trail[index] >= 0 && (trail[index] -= dt) < 0) {
            trail[index] = debrisLook.trailEvery;
            onTrail(positions[offset], positions[offset + 1], positions[offset + 2], mode[index]);
          }
        }
        const posY = positions[offset + 1] - sink, matrixOffset = count * 16;
        if (still[index]) {
          for (let slot = 0; slot < 16; slot++) matrices[matrixOffset + slot] = pose[index * 16 + slot];
          matrices[matrixOffset + 13] = posY;
        } else {
          const sc = rest[index] ? sz : sz * Math.min(1, life[index] * 2, Math.hypot(positions[offset] - eye.x, posY - eye.y, positions[offset + 2] - eye.z) / (debrisLook.near * sz));
          matrix.compose(
            vector.set(positions[offset], posY, positions[offset + 2]),
            orientation.setFromEuler(rotation.set(rotations[offset], rotations[offset + 1], rotations[offset + 2])),
            direction.set(sc * SH[offset], sc * SH[offset + 1], sc * SH[offset + 2])
          );
          matrix.toArray(matrices, matrixOffset);
          if (rest[index]) { matrix.toArray(pose, index * 16); still[index] = 1; }
        }
        colors[count * 3] = COL[offset]; colors[count * 3 + 1] = COL[offset + 1]; colors[count * 3 + 2] = COL[offset + 2];
        count++;
      }
      mesh.count = count;
      upload(count);
    },
    dispose() { scene.remove(mesh); mesh.dispose(); geo.dispose(); mat.dispose(); },
  };
}
