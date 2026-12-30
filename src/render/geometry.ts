// Geometry helpers: growing typed arrays, normals and bounds computed in slices, small shared shapes, and uploads of only the part of a buffer in use.

import type * as Three from 'three';

type NumericArray = Three.TypedArray;
const SLICE = 4096; // triangles or vertices handled between two yields

/** A typed array that grows as values are pushed. */
export class Grow<ArrayType extends NumericArray = NumericArray> {
  a: ArrayType;
  length: number;
  private readonly Type: new (size: number) => ArrayType;

  constructor(Type: new (size: number) => ArrayType, size = 1024) {
    this.Type = Type;
    this.a = new Type(size);
    this.length = 0;
  }

  /** Make room for n more values. */
  ensure(count: number) {
    if (this.length + count <= this.a.length) return;
    let size = this.a.length * 2;
    while (size < this.length + count) size *= 2;
    const bigger = new this.Type(size);
    bigger.set(this.a.subarray(0, this.length));
    this.a = bigger;
  }

  push(...values: number[]) {
    this.ensure(values.length);
    for (let index = 0; index < values.length; index++) this.a[this.length++] = values[index];
  }

  /** The values pushed so far, as an array of exactly that size. */
  trimmed() { return this.a.slice(0, this.length) as ArrayType; }
}

/** Index attribute from a Grow of vertex numbers below `verts`, in the smallest type that holds them. */
export function indexAttribute(THREE: typeof Three, index: Grow, verts: number) {
  const all = index.a.subarray(0, index.length);
  return new THREE.BufferAttribute(verts > 65535 ? Uint32Array.from(all) : Uint16Array.from(all), 1);
}

/** Step generator: smooth normals and bounding sphere of an indexed geometry, bit for bit what BufferGeometry's own compute… give. */
export function* finishGeometry(THREE: typeof Three, geo: Three.BufferGeometry) {
  yield* smoothNormals(THREE, geo);
  yield* boundingSphere(THREE, geo);
}

function* smoothNormals(THREE: typeof Three, geo: Three.BufferGeometry) {
  if (!geo.index) throw new Error('Smooth normals require indexed geometry');
  const positions = geo.attributes.position.array;
  const idx = geo.index.array;
  const normals = new Float32Array(positions.length);
  for (let index = 0; index < idx.length; index += 3) {
    const first = idx[index] * 3, second = idx[index + 1] * 3, third = idx[index + 2] * 3;
    const ux = positions[third] - positions[second], uy = positions[third + 1] - positions[second + 1], uz = positions[third + 2] - positions[second + 2];
    const vx = positions[first] - positions[second], vy = positions[first + 1] - positions[second + 1], vz = positions[first + 2] - positions[second + 2];
    const posX = uy * vz - uz * vy, posY = uz * vx - ux * vz, posZ = ux * vy - uy * vx;
    normals[first] += posX; normals[first + 1] += posY; normals[first + 2] += posZ;
    normals[second] += posX; normals[second + 1] += posY; normals[second + 2] += posZ;
    normals[third] += posX; normals[third + 1] += posY; normals[third + 2] += posZ;
    if (index % (SLICE * 3) === 0) yield;
  }
  for (let index = 0; index < normals.length; index += 3) {
    const gain = 1 / (Math.sqrt(normals[index] * normals[index] + normals[index + 1] * normals[index + 1] + normals[index + 2] * normals[index + 2]) || 1);
    normals[index] *= gain; normals[index + 1] *= gain; normals[index + 2] *= gain;
    if (index % (SLICE * 3) === 0) yield;
  }
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
}

function* boundingSphere(THREE: typeof Three, geo: Three.BufferGeometry) {
  const positions = geo.attributes.position.array, min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let index = 0; index < positions.length; index += 3) {
    for (let slot = 0; slot < 3; slot++) {
      if (positions[index + slot] < min[slot]) min[slot] = positions[index + slot];
      if (positions[index + slot] > max[slot]) max[slot] = positions[index + slot];
    }
    if (index % (SLICE * 3) === 0) yield;
  }
  const [posX, posY, posZ] = min.map((minimum, axis) => (minimum + max[axis]) * 0.5);
  let far = 0;
  for (let index = 0; index < positions.length; index += 3) {
    const dx = posX - positions[index], dy = posY - positions[index + 1], dz = posZ - positions[index + 2];
    far = Math.max(far, dx * dx + dy * dy + dz * dz);
    if (index % (SLICE * 3) === 0) yield;
  }
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(posX, posY, posZ), Math.sqrt(far));
}

/** One triangle over the whole screen, in clip space: what full-screen passes draw (position only, like three.js's own). */
export function screenTriangle(THREE: typeof Three) {
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
}

/** An instanced unit quad that stands on its foot, x −0.5..0.5 and y 0..1, for billboards that their shader places. */
export function standingQuads(THREE: typeof Three) {
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  return geo;
}

/** An InstancedMesh of up to `max` coloured instances that are written anew every frame; none are drawn yet. */
export function liveInstances(THREE: typeof Three, geometry: Three.BufferGeometry, material: Three.Material, max: number) {
  const mesh = new THREE.InstancedMesh(geometry, material, max);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3).setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.count = 0;
  return Object.assign(mesh, { instanceColor });
}

/**
 * Returns upload(items) for attributes (or interleaved buffers) rewritten from the start every frame: only the first `items` items go to the GPU,
 * and nothing when there are none (three would send the whole buffer for an empty range). The ranges are reused.
 */
export function prefixUploader(attributes: readonly (Three.BufferAttribute | Three.InterleavedBuffer)[]) {
  const jobs = attributes.map((attribute) => ({ attribute, range: { start: 0, count: 0 } }));
  return (items: number) => {
    if (!items) return;
    for (const { attribute, range } of jobs) {
      range.count = items * ('itemSize' in attribute ? attribute.itemSize : attribute.stride);
      attribute.updateRanges.length = 1;
      attribute.updateRanges[0] = range;
      attribute.needsUpdate = true;
    }
  };
}
