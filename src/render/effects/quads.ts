// Instanced unit quads with their per-instance values in one interleaved buffer (one upload per batch and frame), written
// either from the start every frame (createFrameQuads) or as a ring of slots that stay until overwritten (createSlotQuads).
import type * as Three from 'three';
import * as THREE from 'three';
import { prefixUploader } from '../geometry.ts';

/** Adds the mesh. layout: { attribute: size } in the order the values are written to `data`, `stride` floats per instance. */
export interface Quad { position: number[]; index: number[] }
type Layout = Record<string, number>;

function createQuads(scene: Three.Scene, max: number, layout: Layout, material: Three.Material, quad: Quad, order: number) {
  const stride = Object.values(layout).reduce((sum, size) => sum + size, 0);
  const buffer = new THREE.InstancedInterleavedBuffer(new Float32Array(max * stride), stride).setUsage(THREE.DynamicDrawUsage);
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(quad.position), 3));
  geometry.setIndex(quad.index);
  let offset = 0;
  for (const [name, size] of Object.entries(layout)) {
    geometry.setAttribute(name, new THREE.InterleavedBufferAttribute(buffer, size, offset));
    offset += size;
  }
  geometry.instanceCount = 0;
  const mesh = new THREE.Mesh(geometry, material);
  mesh.visible = false;
  mesh.frustumCulled = false;
  mesh.renderOrder = order;
  scene.add(mesh);
  return {
    mesh, geometry, buffer, stride, data: buffer.array,
    dispose() { scene.remove(mesh); geometry.dispose(); material.dispose(); },
  };
}

/** Quads rewritten every frame: begin(), one next() per quad, end(). */
export function createFrameQuads(scene: Three.Scene, max: number, layout: Layout, material: Three.Material, quad: Quad, order: number) {
  const { mesh, geometry, buffer, stride, data, dispose } = createQuads(scene, max, layout, material, quad, order);
  const upload = prefixUploader([buffer]);
  let count = 0;
  return {
    data, dispose,
    begin() { count = 0; },
    /** Offset in data of the next quad, or −1 when full. */
    next: () => (count < max ? count++ * stride : -1),
    end() {
      geometry.instanceCount = count;
      mesh.visible = count > 0;
      upload(count);
    },
  };
}

/**
 * Quads that stay until the ring comes round. Only slots written since the last flush are uploaded; the ranges add up
 * until three sends them, so skipped renders lose nothing.
 */
export function createSlotQuads(scene: Three.Scene, max: number, layout: Layout, material: Three.Material, quad: Quad, order: number) {
  const { mesh, geometry, buffer, stride, data, dispose } = createQuads(scene, max, layout, material, quad, order);
  let head = 0, first = 0, fresh = 0;
  // when the last quad of this lap (slots before the head) and of the lap before it (the slots after) is done
  let lapEnd = -Infinity, oldEnd = -Infinity;
  return {
    geometry, stride, data, dispose,
    /** Slot after the newest one; 0 right after the ring came round. */
    get head() { return head; },
    /** Offset in data of the slot to write now; until: when it is done. */
    next(until = Infinity) {
      const slot = head;
      if (!fresh) first = slot;
      fresh = Math.min(max, fresh + 1);
      head = (head + 1) % max;
      lapEnd = Math.max(lapEnd, until);
      if (head === 0) { oldEnd = lapEnd; lapEnd = -Infinity; }
      return slot * stride;
    },
    /** Slots all over have been rewritten. */
    renew() { first = head; fresh = max; },
    /** How many slots from the first on hold all that is not done at `time`. */
    live: (time: number) => (time < oldEnd ? max : time < lapEnd ? head : 0),
    flush() {
      mesh.visible = geometry.instanceCount > 0;
      if (!fresh) return;
      const tail = Math.min(fresh, max - first);
      buffer.addUpdateRange(first * stride, tail * stride);
      if (fresh > tail) buffer.addUpdateRange(0, (fresh - tail) * stride);
      buffer.needsUpdate = true;
      fresh = 0;
    },
  };
}
