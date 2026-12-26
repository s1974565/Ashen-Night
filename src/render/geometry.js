// Geometry helpers: growing typed arrays, normals and bounds computed in slices, small shared shapes, and uploads of only the part of a buffer in use.

const SLICE = 4096; // triangles or vertices handled between two yields

/** A typed array that grows as values are pushed. */
export class Grow {
  constructor(Type, size = 1024) {
    this.a = new Type(size);
    this.length = 0;
  }

  /** Make room for n more values. */
  ensure(n) {
    if (this.length + n <= this.a.length) return;
    let size = this.a.length * 2;
    while (size < this.length + n) size *= 2;
    const bigger = new this.a.constructor(size);
    bigger.set(this.a.subarray(0, this.length));
    this.a = bigger;
  }

  push(...values) {
    this.ensure(values.length);
    for (let i = 0; i < values.length; i++) this.a[this.length++] = values[i];
  }

  /** The values pushed so far, as an array of exactly that size. */
  trimmed() { return this.a.slice(0, this.length); }
}

/** Index attribute from a Grow of vertex numbers below `verts`, in the smallest type that holds them. */
export function indexAttribute(THREE, index, verts) {
  const all = index.a.subarray(0, index.length);
  return new THREE.BufferAttribute(verts > 65535 ? Uint32Array.from(all) : Uint16Array.from(all), 1);
}

/** Step generator: smooth normals and bounding sphere of an indexed geometry, bit for bit what BufferGeometry's own compute… give. */
export function* finishGeometry(THREE, geo) {
  yield* smoothNormals(THREE, geo);
  yield* boundingSphere(THREE, geo);
}

function* smoothNormals(THREE, geo) {
  const p = geo.attributes.position.array, idx = geo.index.array, n = new Float32Array(p.length);
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3;
    const ux = p[c] - p[b], uy = p[c + 1] - p[b + 1], uz = p[c + 2] - p[b + 2];
    const vx = p[a] - p[b], vy = p[a + 1] - p[b + 1], vz = p[a + 2] - p[b + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    n[a] += x; n[a + 1] += y; n[a + 2] += z;
    n[b] += x; n[b + 1] += y; n[b + 2] += z;
    n[c] += x; n[c + 1] += y; n[c + 2] += z;
    if (i % (SLICE * 3) === 0) yield;
  }
  for (let i = 0; i < n.length; i += 3) {
    const k = 1 / (Math.sqrt(n[i] * n[i] + n[i + 1] * n[i + 1] + n[i + 2] * n[i + 2]) || 1);
    n[i] *= k; n[i + 1] *= k; n[i + 2] *= k;
    if (i % (SLICE * 3) === 0) yield;
  }
  geo.setAttribute('normal', new THREE.BufferAttribute(n, 3));
}

function* boundingSphere(THREE, geo) {
  const p = geo.attributes.position.array, min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < p.length; i += 3) {
    for (let k = 0; k < 3; k++) {
      if (p[i + k] < min[k]) min[k] = p[i + k];
      if (p[i + k] > max[k]) max[k] = p[i + k];
    }
    if (i % (SLICE * 3) === 0) yield;
  }
  const [x, y, z] = min.map((v, k) => (v + max[k]) * 0.5);
  let far = 0;
  for (let i = 0; i < p.length; i += 3) {
    const dx = x - p[i], dy = y - p[i + 1], dz = z - p[i + 2];
    far = Math.max(far, dx * dx + dy * dy + dz * dz);
    if (i % (SLICE * 3) === 0) yield;
  }
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(x, y, z), Math.sqrt(far));
}

/** One triangle over the whole screen, in clip space: what full-screen passes draw (position only, like three.js's own). */
export function screenTriangle(THREE) {
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
}

/** An instanced unit quad that stands on its foot, x −0.5..0.5 and y 0..1, for billboards that their shader places. */
export function standingQuads(THREE) {
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  return geo;
}

/** An InstancedMesh of up to `max` coloured instances that are written anew every frame; none are drawn yet. */
export function liveInstances(THREE, geometry, material, max) {
  const mesh = new THREE.InstancedMesh(geometry, material, max);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3).setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.count = 0;
  return mesh;
}

/**
 * Returns upload(items) for attributes (or interleaved buffers) rewritten from the start every frame: only the first `items` items go to the GPU,
 * and nothing when there are none (three would send the whole buffer for an empty range). The ranges are reused.
 */
export function prefixUploader(attributes) {
  const jobs = attributes.map((attribute) => ({ attribute, range: { start: 0, count: 0 } }));
  return (items) => {
    if (!items) return;
    for (const { attribute, range } of jobs) {
      range.count = items * (attribute.itemSize ?? attribute.stride);
      attribute.updateRanges.length = 1;
      attribute.updateRanges[0] = range;
      attribute.needsUpdate = true;
    }
  };
}
