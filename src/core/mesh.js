// A tree of boxes over triangles, and what a ray meets of them first. The corners may move: refit() lets the boxes follow.
const LEAF = 4; // triangles in the smallest box, at most

/** corners: Float32Array, nine numbers a triangle; it is put into the order of the tree, and `tags` (a byte each) with it. {corners, tags, boxes (six numbers a node), next (its second child, 0: a leaf), from, count}. The first child of a node comes right after it. */
export function plantTree(corners, tags) {
  const n = corners.length / 9, order = Uint32Array.from({ length: n }, (_, i) => i), mid = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) mid[i * 3 + k] = corners[i * 9 + k] + corners[i * 9 + 3 + k] + corners[i * 9 + 6 + k];
  const next = [], from = [], count = [];
  const grow = (lo, hi) => {
    const node = next.push(0) - 1;
    from.push(lo);
    count.push(hi - lo);
    if (hi - lo <= LEAF) return node;
    const least = [Infinity, Infinity, Infinity], most = [-Infinity, -Infinity, -Infinity];
    for (let i = lo; i < hi; i++) for (let k = 0; k < 3; k++) {
      const v = mid[order[i] * 3 + k];
      if (v < least[k]) least[k] = v;
      if (v > most[k]) most[k] = v;
    }
    const size = most.map((v, k) => v - least[k]), axis = size.indexOf(Math.max(...size)), half = (lo + hi) >> 1;
    order.subarray(lo, hi).sort((a, b) => mid[a * 3 + axis] - mid[b * 3 + axis] || a - b);
    grow(lo, half);
    next[node] = grow(half, hi);
    return node;
  };
  if (n) grow(0, n);
  const sorted = new Float32Array(corners.length), marks = new Uint8Array(n);
  order.forEach((was, i) => { sorted.set(corners.subarray(was * 9, was * 9 + 9), i * 9); marks[i] = tags[was]; });
  const tree = { corners: sorted, tags: marks, order, boxes: new Float32Array(next.length * 6), next: Uint32Array.from(next), from: Uint32Array.from(from), count: Uint32Array.from(count) };
  refit(tree);
  return tree;
}

/** The boxes of `tree` around `corners` as they are now. */
export function refit({ next, from, count, corners, boxes }) {
  for (let node = next.length - 1; node >= 0; node--) {
    const b = node * 6;
    if (next[node]) {
      const l = b + 6, r = next[node] * 6;
      for (let k = 0; k < 3; k++) {
        boxes[b + k] = Math.min(boxes[l + k], boxes[r + k]);
        boxes[b + 3 + k] = Math.max(boxes[l + 3 + k], boxes[r + 3 + k]);
      }
      continue;
    }
    for (let k = 0; k < 3; k++) {
      let lo = Infinity, hi = -Infinity;
      for (let i = from[node] * 9 + k, end = (from[node] + count[node]) * 9; i < end; i += 3) {
        const v = corners[i];
        if (v < lo) lo = v;
        if (v > hi) hi = v;
      }
      boxes[b + k] = lo;
      boxes[b + 3 + k] = hi;
    }
  }
}

/** Does the ray from o along d (any length) pass through the box at boxes[b..] before `max` of d? */
export function throughBox(boxes, b, o, d, max) {
  let near = 0, far = max;
  for (let k = 0; k < 3; k++) {
    const lo = boxes[b + k] - o[k], hi = boxes[b + 3 + k] - o[k];
    if (d[k] === 0) {
      if (lo > 0 || hi < 0) return false;
      continue;
    }
    const t0 = lo / d[k], t1 = hi / d[k];
    near = Math.max(near, Math.min(t0, t1));
    far = Math.min(far, Math.max(t0, t1));
  }
  return near <= far;
}

const STACK = new Uint32Array(64), MET = { at: Infinity, tag: 0 };

/** What the ray from o along d meets first of the tree, from either side, before `max` of d: {at (share of d), tag} (reused), or null. */
export function firstMet({ corners, tags, boxes, next, from, count }, o, d, max) {
  let top = 0, best = max, met = -1;
  if (next.length) STACK[top++] = 0;
  while (top) {
    const node = STACK[--top];
    if (!throughBox(boxes, node * 6, o, d, best)) continue;
    if (next[node]) {
      STACK[top++] = next[node];
      STACK[top++] = node + 1;
      continue;
    }
    for (let i = from[node], end = i + count[node]; i < end; i++) {
      const c = i * 9, ax = corners[c], ay = corners[c + 1], az = corners[c + 2];
      const ux = corners[c + 3] - ax, uy = corners[c + 4] - ay, uz = corners[c + 5] - az, vx = corners[c + 6] - ax, vy = corners[c + 7] - ay, vz = corners[c + 8] - az;
      const hx = d[1] * vz - d[2] * vy, hy = d[2] * vx - d[0] * vz, hz = d[0] * vy - d[1] * vx, a = ux * hx + uy * hy + uz * hz;
      if (a === 0) continue;
      const sx = o[0] - ax, sy = o[1] - ay, sz = o[2] - az, p = (sx * hx + sy * hy + sz * hz) / a;
      if (p < 0 || p > 1) continue;
      const qx = sy * uz - sz * uy, qy = sz * ux - sx * uz, qz = sx * uy - sy * ux, q = (d[0] * qx + d[1] * qy + d[2] * qz) / a;
      if (q < 0 || p + q > 1) continue;
      const at = (vx * qx + vy * qy + vz * qz) / a;
      if (at >= 0 && at < best) { best = at; met = i; }
    }
  }
  if (met < 0) return null;
  MET.at = best;
  MET.tag = tags[met];
  return MET;
}
