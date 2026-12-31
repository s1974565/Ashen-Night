export interface TriangleTree {
  corners: Float32Array; tags: Uint8Array; order: Uint32Array; boxes: Float32Array;
  next: Uint32Array; from: Uint32Array; count: Uint32Array;
}

// A tree of boxes over triangles, and what a ray meets of them first. The corners may move: refit() lets the boxes follow.
const LEAF = 4; // triangles in the smallest box, at most

/** corners: Float32Array, nine numbers a triangle; it is put into the order of the tree, and `tags` (a byte each) with it. {corners, tags, boxes (six numbers a node), next (its second child, 0: a leaf), from, count}. The first child of a node comes right after it. */
export function plantTree(corners: Float32Array, tags: Uint8Array): TriangleTree {
  const triangleCount = corners.length / 9, order = Uint32Array.from({ length: triangleCount }, (_, triangle) => triangle), mid = new Float32Array(triangleCount * 3);
  for (let triangle = 0; triangle < triangleCount; triangle++) for (let axisIndex = 0; axisIndex < 3; axisIndex++) mid[triangle * 3 + axisIndex] = corners[triangle * 9 + axisIndex] + corners[triangle * 9 + 3 + axisIndex] + corners[triangle * 9 + 6 + axisIndex];
  const next: number[] = [], from: number[] = [], count: number[] = [];
  const grow = (lo: number, hi: number): number => {
    const node = next.push(0) - 1;
    from.push(lo);
    count.push(hi - lo);
    if (hi - lo <= LEAF) return node;
    const least = [Infinity, Infinity, Infinity], most = [-Infinity, -Infinity, -Infinity];
    for (let triangle = lo; triangle < hi; triangle++) for (let axisIndex = 0; axisIndex < 3; axisIndex++) {
      const value = mid[order[triangle] * 3 + axisIndex];
      if (value < least[axisIndex]) least[axisIndex] = value;
      if (value > most[axisIndex]) most[axisIndex] = value;
    }
    const size = most.map((value, axisIndex) => value - least[axisIndex]), axis = size.indexOf(Math.max(...size)), half = (lo + hi) >> 1;
    order.subarray(lo, hi).sort((left, right) => mid[left * 3 + axis] - mid[right * 3 + axis] || left - right);
    grow(lo, half);
    next[node] = grow(half, hi);
    return node;
  };
  if (triangleCount) grow(0, triangleCount);
  const sorted = new Float32Array(corners.length), marks = new Uint8Array(triangleCount);
  order.forEach((was, triangle) => {
    const from = was * 9, to = triangle * 9;
    for (let offset = 0; offset < 9; offset++) sorted[to + offset] = corners[from + offset];
    marks[triangle] = tags[was];
  });
  const tree = { corners: sorted, tags: marks, order, boxes: new Float32Array(next.length * 6), next: Uint32Array.from(next), from: Uint32Array.from(from), count: Uint32Array.from(count) };
  refit(tree);
  return tree;
}

/** The boxes of `tree` around `corners` as they are now. */
export function refit({ next, from, count, corners, boxes }: TriangleTree) {
  for (let node = next.length - 1; node >= 0; node--) {
    const box = node * 6;
    if (next[node]) {
      const left = box + 6, right = next[node] * 6;
      for (let axisIndex = 0; axisIndex < 3; axisIndex++) {
        boxes[box + axisIndex] = Math.min(boxes[left + axisIndex], boxes[right + axisIndex]);
        boxes[box + 3 + axisIndex] = Math.max(boxes[left + 3 + axisIndex], boxes[right + 3 + axisIndex]);
      }
      continue;
    }
    for (let axisIndex = 0; axisIndex < 3; axisIndex++) {
      let lo = Infinity, hi = -Infinity;
      for (let coordinate = from[node] * 9 + axisIndex, end = (from[node] + count[node]) * 9; coordinate < end; coordinate += 3) {
        const value = corners[coordinate];
        if (value < lo) lo = value;
        if (value > hi) hi = value;
      }
      boxes[box + axisIndex] = lo;
      boxes[box + 3 + axisIndex] = hi;
    }
  }
}

/** Does the ray from o along d (any length) pass through the box at boxes[b..] before `max` of d? */
export function throughBox(boxes: Float32Array, offset: number, origin: ArrayLike<number>, direction: ArrayLike<number>, max: number) {
  let near = 0, far = max;
  for (let axisIndex = 0; axisIndex < 3; axisIndex++) {
    const lo = boxes[offset + axisIndex] - origin[axisIndex], hi = boxes[offset + 3 + axisIndex] - origin[axisIndex];
    if (direction[axisIndex] === 0) {
      if (lo > 0 || hi < 0) return false;
      continue;
    }
    const t0 = lo / direction[axisIndex], t1 = hi / direction[axisIndex];
    near = Math.max(near, Math.min(t0, t1));
    far = Math.min(far, Math.max(t0, t1));
    if (near > far) return false;
  }
  return near <= far;
}

const STACK = new Uint32Array(64), MET = { at: Infinity, tag: 0, triangle: 0 };

/** What the ray from o along d meets first of the tree, from either side, before `max` of d: {at (share of d), tag, triangle (in tree order)} (reused), or null. */
export function firstMet({ corners, tags, boxes, next, from, count }: TriangleTree, origin: ArrayLike<number>, direction: ArrayLike<number>, max: number) {
  let top = 0, best = max, met = -1;
  if (next.length) STACK[top++] = 0;
  while (top) {
    const node = STACK[--top];
    if (!throughBox(boxes, node * 6, origin, direction, best)) continue;
    if (next[node]) {
      STACK[top++] = next[node];
      STACK[top++] = node + 1;
      continue;
    }
    for (let triangle = from[node], end = triangle + count[node]; triangle < end; triangle++) {
      const corner = triangle * 9, ax = corners[corner], ay = corners[corner + 1], az = corners[corner + 2];
      const ux = corners[corner + 3] - ax, uy = corners[corner + 4] - ay, uz = corners[corner + 5] - az, vx = corners[corner + 6] - ax, vy = corners[corner + 7] - ay, vz = corners[corner + 8] - az;
      const hx = direction[1] * vz - direction[2] * vy, hy = direction[2] * vx - direction[0] * vz, hz = direction[0] * vy - direction[1] * vx, determinant = ux * hx + uy * hy + uz * hz;
      if (determinant === 0) continue;
      const sx = origin[0] - ax, sy = origin[1] - ay, sz = origin[2] - az, firstWeight = (sx * hx + sy * hy + sz * hz) / determinant;
      if (firstWeight < 0 || firstWeight > 1) continue;
      const qx = sy * uz - sz * uy, qy = sz * ux - sx * uz, qz = sx * uy - sy * ux, secondWeight = (direction[0] * qx + direction[1] * qy + direction[2] * qz) / determinant;
      if (secondWeight < 0 || firstWeight + secondWeight > 1) continue;
      const at = (vx * qx + vy * qy + vz * qz) / determinant;
      if (at >= 0 && at < best) { best = at; met = triangle; }
    }
  }
  if (met < 0) return null;
  MET.at = best;
  MET.tag = tags[met];
  MET.triangle = met;
  return MET;
}
