// A burst sees the same triangles as a shot. Search by closest possible distance, in axes
// that turn with the figure but keep world lengths. All scratch is shared, like meetFigure's.
import { Plane, Triangle, Vector3 } from 'three';
import { MinHeap } from '../core/heap.ts';
import type { Figure, FigurePose, Legs, Part } from './figure.ts';
import { WEAK, jointAngle, jointSize, meetFigure, posedTree } from './figure.ts';
import { BELT, MODE } from './kit.ts';

const queue = new MinHeap(), origin = new Vector3(), closest = new Vector3(), point = new Vector3(), direction = [0, 0, 0];
const triangle = new Triangle(), blocker = new Triangle(), plane = new Plane();
const EPS = 1e-6, MAX_CUTS = 8; // world units at a seam, successive shadows to resolve on a single face
const MAX_BOXES = 192, MAX_RAYS = 24; // after this many, sample across the remaining shape instead of combing a hidden patch

/** Transform a joint's corners to offsets from the burst. A leg's corners have already bent. */
class Frame {
  c = 1; s = 0; size = 1;
  x = 0; y = 0; z = 0;

  set(part: Part, pose: FigurePose, from: number[]) {
    const turned = part.mode !== MODE.leg && part.mode !== MODE.body;
    const angle = turned ? jointAngle(part, pose) : 0, [x, y, z] = part.pivot;
    this.size = jointSize(part, pose);
    this.c = this.size * Math.cos(angle);
    this.s = this.size * Math.sin(angle);
    this.x = x - from[0] - this.c * x + this.s * y;
    this.y = y - from[1] - this.s * x - this.c * y;
    this.z = z - from[2] - this.size * z;
  }

  corner(out: Vector3, corners: Float32Array, i: number, sx: number, sy: number) {
    const x = corners[i], y = corners[i + 1];
    out.set((this.x + this.c * x - this.s * y) * sx, (this.y + this.s * x + this.c * y) * sy, (this.z + this.size * corners[i + 2]) * sx);
  }

  /** Lower bound on squared distance to a transformed box, clipped to the open belt where applicable. */
  bound(box: Float32Array, i: number, sx: number, sy: number, low: number, high: number) {
    const x = (box[i] + box[i + 3]) / 2, y = (box[i + 1] + box[i + 4]) / 2;
    const w = x - box[i], h = y - box[i + 1], c = Math.abs(this.c), s = Math.abs(this.s);
    const up = this.y + this.s * x + this.c * y, extent = s * w + c * h;
    if (up + extent < low || up - extent > high) return Infinity;
    const dx = Math.max(0, Math.abs(this.x + this.c * x - this.s * y) - c * w - s * h);
    const dy = Math.max(0, Math.abs(up) - extent, low, -high);
    const dz = Math.max(0, this.z + this.size * box[i + 2], -this.z - this.size * box[i + 5]);
    return (dx * dx + dz * dz) * sx * sx + dy * dy * sy * sy;
  }
}

const frames: Frame[] = [];

// A convex visible patch starts as a triangle. Each clipping plane adds at most one vertex.
const polygon = () => Array.from({ length: 5 + 4 * MAX_CUTS }, () => new Vector3());
const patches = Array.from({ length: 1 + 4 * MAX_CUTS }, polygon);
const sizes = new Uint8Array(patches.length);
let spare = polygon();

/** Keep the positive half of a polygon. Reversing the sign keeps the other half. */
function clip(src: Vector3[], count: number, out: Vector3[], sign = 1) {
  let n = 0, a = src[count - 1], da = plane.distanceToPoint(a) * sign;
  for (let i = 0; i < count; i++) {
    const b = src[i], db = plane.distanceToPoint(b) * sign;
    if (da * db < 0) out[n++].lerpVectors(a, b, da / (da - db));
    if (db >= 0) out[n++].copy(b);
    a = b; da = db;
  }
  return n;
}

/** Remove the shadow of the first blocker. It starts at its face and fans out through its three edges. */
function uncover(top: number, count: number) {
  let { a, b, c } = blocker;
  let inside = patches[top];
  for (let side = 0; side < 4; side++) {
    if (!side) {
      plane.setFromCoplanarPoints(a, b, c);
      if (plane.constant < 0) plane.negate();
    } else {
      plane.setFromCoplanarPoints(origin, a, b);
      if (plane.distanceToPoint(c) > 0) plane.negate();
      const next = a;
      a = b; b = c; c = next;
    }
    plane.constant -= EPS;
    const outside = patches[top + 1], n = clip(inside, count, outside);
    if (n < 3) continue;
    count = clip(inside, count, spare, -1);
    patches[top] = outside;
    sizes[top++] = n;
    patches[top] = spare;
    spare = inside;
    inside = patches[top];
    if (count < 3) break;
  }
  return top;
}

/** Closest point on a convex patch to the burst. */
function distanceSquared(vertices: Vector3[], count: number) {
  let best = Infinity;
  for (let i = 2; i < count; i++) {
    triangle.set(vertices[0], vertices[i - 1], vertices[i]);
    triangle.closestPointToPoint(origin, point);
    const distance = point.lengthSq();
    if (distance < best) { best = distance; closest.copy(point); }
  }
  return best;
}

type Visible = (x: number, y: number, z: number) => boolean;

/** At the edge of a plate the closest point may be covered but part of this same patch still visible. */
function aroundCover(visible: Visible, vertices: Vector3[], count: number) {
  let best = Infinity;
  for (let i = 0; i < count; i++) {
    const v = vertices[i];
    if (v.lengthSq() >= best || !visible(v.x, v.y, v.z)) continue;
    point.copy(v);
    best = v.lengthSq();
  }
  if (best === Infinity) return Infinity;
  let lo = 0, hi = 1;
  for (let i = 0; i < 8; i++) {
    const mid = (lo + hi) / 2;
    const probe = triangle.a.lerpVectors(closest, point, mid);
    if (visible(probe.x, probe.y, probe.z)) hi = mid;
    else lo = mid;
  }
  closest.lerpVectors(closest, point, hi);
  return visible(closest.x, closest.y, closest.z) ? closest.lengthSq() : Infinity;
}

/** A triangle can cross either edge of the belt between two corners. */
function inBelt(low: number, high: number) {
  plane.setComponents(0, 1, 0, -low);
  const count = clip(patches[0], 3, spare);
  if (count < 3) return 0;
  plane.setComponents(0, -1, 0, high);
  return clip(spare, count, patches[0]);
}

/** Distance to visible weak triangles within radius. from, low and high in model units. */
export function nearestWeak(
  figure: Figure, pose: FigurePose, legs: Legs, time: number, from: number[], sx: number, sy: number,
  radius: number, low: number, high: number, visible?: Visible
) {
  const { parts } = figure, joints = parts.length;
  let best = radius * radius, found = false, boxes = 0, rays = 0, sample = 0;
  low -= from[1]; high -= from[1];
  queue.clear();
  for (let j = 0; j < joints; j++) {
    const frame = frames[j] ??= new Frame(), part = parts[j];
    frame.set(part, pose, from);
    if (!part.weak[0]) continue;
    const distance = frame.bound(part.room ?? part.tree.boxes, 0, sx, sy, low, high);
    if (distance <= best) queue.push(distance, j);
  }
  // A queue key packs the joint with its box index. A preselected sample uses the
  // same encoding with a face index instead. Both paths must pass the same cover test.
  search: while ((queue.size && queue.min <= best) || sample > 0) {
    const sampling = ++boxes > MAX_BOXES || rays >= MAX_RAYS;
    if (sampling && sample === figure.samples.length) break;
    const key = sampling ? figure.samples[sample++] : queue.pop(), j = key % joints, node = (key - j) / joints;
    const frame = frames[j], part = parts[j], tree = posedTree(part, pose, legs, time);
    if (!sampling && tree.next[node]) {
      for (let side = 0; side < 2; side++) {
        const child = side ? tree.next[node] : node + 1;
        if (!part.weak[child]) continue;
        const distance = frame.bound(tree.boxes, child * 6, sx, sy, low, high);
        if (distance <= best) queue.push(distance, child * joints + j);
      }
      continue;
    }
    for (let i = sampling ? node : tree.from[node], end = i + (sampling ? 1 : tree.count[node]); i < end; i++) {
      if (!tree.tags[i]) continue;
      for (let k = 0; k < 3; k++) frame.corner(patches[0][k], tree.corners, i * 9 + k * 3, sx, sy);
      const count = tree.tags[i] === BELT ? inBelt(low * sy, high * sy) : 3;
      if (count < 3) continue;
      sizes[0] = count;
      let top = 1, cuts = 0;
      while (top) {
        const vertices = patches[--top], size = sizes[top];
        let distance = distanceSquared(vertices, size);
        if (distance > best || distance === Infinity) continue;
        if (!sampling && rays++ >= MAX_RAYS) continue search;
        if (visible && !visible(closest.x, closest.y, closest.z)) {
          distance = aroundCover(visible, vertices, size);
          if (distance > best || distance === Infinity) continue;
        }
        direction[0] = closest.x / sx;
        direction[1] = closest.y / sy;
        direction[2] = closest.z / sx;
        // Stop just short of the candidate. Only an earlier surface can hide it.
        const hit = meetFigure(figure, pose, from, direction, 1 - 1e-8, legs, time);
        if (!hit) {
          best = distance;
          found = true;
        } else if ((hit.tag === WEAK || (hit.tag === BELT && hit.up - from[1] >= low && hit.up - from[1] <= high)) &&
                   (!visible || visible(closest.x * hit.at, closest.y * hit.at, closest.z * hit.at))) {
          best = distance * hit.at * hit.at;
          found = true;
        } else if (!sampling && cuts++ < MAX_CUTS && hit.at > 0) {
          const cover = posedTree(parts[hit.joint], pose, legs, time).corners, at = hit.triangle * 9;
          const poseOf = frames[hit.joint];
          poseOf.corner(blocker.a, cover, at, sx, sy);
          poseOf.corner(blocker.b, cover, at + 3, sx, sy);
          poseOf.corner(blocker.c, cover, at + 6, sx, sy);
          top = uncover(top, size);
        }
      }
    }
  }
  return found ? Math.sqrt(best) : Infinity;
}
