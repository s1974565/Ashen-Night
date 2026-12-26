import * as THREE from 'three';
import { FX } from '../../config/index.js';
import { TAU } from '../../core/math.js';
import { createChunkGeometry } from '../models.js';
import { rand } from './util.js';
import { liveInstances, prefixUploader } from '../geometry.js';

/**
 * Instanced debris with bounce, friction and settle. Each chunk has a colour, a shape (FX.debris.shapes: chunks, planks,
 * slabs, shards), its own life and bounce, and a trail mode (0 none, 1 smoke and embers, 2 burning). Settled chunks lie
 * still and sink into the ground over their last moments.
 */
export function createDebris(scene, max, castShadow) {
  const D = FX.debris;
  const geo = createChunkGeometry();
  const mat = new THREE.MeshStandardMaterial({ flatShading: true, roughness: D.roughness, metalness: D.metalness });
  const mesh = liveInstances(THREE, geo, mat, max);
  mesh.castShadow = castShadow;
  scene.add(mesh);
  const upload = prefixUploader([mesh.instanceMatrix, mesh.instanceColor]);
  const matrices = mesh.instanceMatrix.array, colors = mesh.instanceColor.array;
  const shapes = Object.values(D.shapes);
  // struct of arrays: position, velocity, rotation, spin, colour, shape scale; size, life, ground, bounce, trail timer, mode
  const P = new Float32Array(max * 3), V = new Float32Array(max * 3), R = new Float32Array(max * 3), W = new Float32Array(max * 3);
  const COL = new Float32Array(max * 3), SH = new Float32Array(max * 3);
  const size = new Float32Array(max), life = new Float32Array(max), ground = new Float32Array(max), bounce = new Float32Array(max);
  const trail = new Float32Array(max), mode = new Uint8Array(max), rest = new Uint8Array(max);
  const still = new Uint8Array(max), pose = new Float32Array(max * 16); // a settled chunk's matrix, composed once
  let head = 0;
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3();

  /** Chunk at three (x,y,z) over ground gy with velocity v, size sz, colour c; trail 0/1/2; shape index; life s; bounce. */
  function launch(x, y, z, gy, vx, vy, vz, sz, c, trailMode = 0, shape = 0, lifeS = D.life, bnc = D.bounce) {
    if (!Number.isFinite(x + y + z + gy + vx + vy + vz + sz + lifeS + bnc) || !(sz > 0)) return;
    const i = head;
    head = (head + 1) % max;
    const j = i * 3, sh = shapes[shape] || shapes[0];
    P[j] = x; P[j + 1] = y; P[j + 2] = z;
    V[j] = vx; V[j + 1] = vy; V[j + 2] = vz;
    for (let k = 0; k < 3; k++) { R[j + k] = rand(0, TAU); W[j + k] = rand(-1, 1) * D.spin; COL[j + k] = c[k]; SH[j + k] = sh[k]; }
    size[i] = sz; life[i] = lifeS * rand(0.8, 1.2); ground[i] = gy; bounce[i] = bnc;
    mode[i] = trailMode; trail[i] = trailMode ? 0 : -1; rest[i] = still[i] = 0;
  }

  return {
    launch,
    /**
     * Chunk thrown upward and outward from (x,y,z) at about speed, on top of the push (px, pz) it gets; trail makes it smoke and shed embers
     * while airborne.
     */
    spawn(x, y, z, gy, speed, sz, c, hasTrail = false, px = 0, pz = 0) {
      const a = Math.random() * TAU;
      launch(x, y, z, gy, px + Math.cos(a) * speed * rand(0.2, 0.6), speed * rand(0.5, 1.1), pz + Math.sin(a) * speed * rand(0.2, 0.6),
        sz, c, hasTrail ? 1 : 0);
    },
    /**
     * Integrate; chunks flying past the camera (at `eye`) shrink instead of filling the view. onTrail(x, y, z, mode) for trailing chunks in
     * the air, onLand(x, y, z, size, mode) when a trailing chunk lands.
     */
    update(dt, eye, onTrail, onLand) {
      let n = 0;
      for (let i = 0; i < max; i++) {
        if (life[i] <= 0) continue;
        life[i] -= dt;
        const j = i * 3;
        const sz = size[i];
        let sink = 0;
        if (rest[i]) sink = sz * (1 - Math.min(1, life[i] / D.sink));
        else {
          V[j + 1] -= D.gravity * dt;
          for (let k = 0; k < 3; k++) { P[j + k] += V[j + k] * dt; R[j + k] += W[j + k] * dt; }
          const floor = ground[i] + sz * SH[j + 1] * 0.5;
          if (P[j + 1] < floor) {
            P[j + 1] = floor;
            V[j + 1] = Math.abs(V[j + 1]) * bounce[i];
            V[j] *= D.friction; V[j + 2] *= D.friction;
            for (let k = 0; k < 3; k++) W[j + k] *= D.friction;
            if (mode[i]) { onLand(P[j], floor, P[j + 2], sz, mode[i]); mode[i] = 0; trail[i] = -1; }
            if (V[j] * V[j] + V[j + 1] * V[j + 1] + V[j + 2] * V[j + 2] < D.settle * D.settle) { // lie flat and stay
              rest[i] = 1;
              R[j] = Math.round(R[j] / Math.PI) * Math.PI;
              R[j + 2] = Math.round(R[j + 2] / Math.PI) * Math.PI;
              life[i] = Math.max(life[i], D.sink);
            }
          } else if (trail[i] >= 0 && (trail[i] -= dt) < 0) {
            trail[i] = D.trailEvery;
            onTrail(P[j], P[j + 1], P[j + 2], mode[i]);
          }
        }
        const y = P[j + 1] - sink, o = n * 16;
        if (still[i]) {
          for (let k = 0; k < 16; k++) matrices[o + k] = pose[i * 16 + k];
          matrices[o + 13] = y;
        } else {
          const sc = rest[i] ? sz : sz * Math.min(1, life[i] * 2, Math.hypot(P[j] - eye.x, y - eye.y, P[j + 2] - eye.z) / (D.near * sz));
          m.compose(p.set(P[j], y, P[j + 2]), q.setFromEuler(e.set(R[j], R[j + 1], R[j + 2])), s.set(sc * SH[j], sc * SH[j + 1], sc * SH[j + 2]));
          m.toArray(matrices, o);
          if (rest[i]) { m.toArray(pose, i * 16); still[i] = 1; }
        }
        colors[n * 3] = COL[j]; colors[n * 3 + 1] = COL[j + 1]; colors[n * 3 + 2] = COL[j + 2];
        n++;
      }
      mesh.count = n;
      upload(n);
    },
    dispose() { scene.remove(mesh); mesh.dispose(); geo.dispose(); mat.dispose(); },
  };
}
