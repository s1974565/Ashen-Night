interface Bands {
  seg?: number; arc?: number[]; lap?: number; flare?: number; m?: string[];
  joint?: (index: number) => PartOptions | null;
}
type Horn = Omit<PartOptions, 'sway'> & {
  tip?: number;
  gradient?: { root: string; tip: string };
  sway?: { phase?: number; k: number } | null;
};
import type { Kit, PartOptions } from './kit.ts';
// Shapes for bodies that grew: hides drawn through cross-sections along X, overlapping shell bands and flat blades. Used like the
// primitives of kit.ts: each returns a function that makes its geometry later.
import * as THREE from 'three';
import { ball, distant, level, plate as extrudePlate } from './kit.ts';

const PI = Math.PI;
const mix = (start: number[], end: number[], progress: number) => start.map((value, idx) => value + ((end[idx] ?? value) - value) * progress);

/** A cross-section [x, y, half width, up, down = up], or the point [x, y] that closes an end. */
const full = ([x, y, width = 0, up = 0, down = up]: number[]) => [x, y, width, up, down];

/** The cross-section at share t of the way through `sections`. */
function along(sections: number[][], progress: number) {
  const at = Math.min(Math.max(progress, 0), 1) * (sections.length - 1), idx = Math.min(Math.floor(at), sections.length - 2);
  return mix(full(sections[idx]), full(sections[idx + 1]), at - idx);
}

/** Between b and c on a smooth curve through a, b, c, d. */
const curve = (start: number[], end: number[], third: number[], fourth: number[], progress: number) => end.map((value, idx) => 0.5 * (2 * value + (third[idx] - start[idx]) * progress
  + (2 * start[idx] - 5 * value + 4 * third[idx] - fourth[idx]) * progress ** 2 + (3 * value - start[idx] - 3 * third[idx] + fourth[idx]) * progress ** 3));

/** A list of points or cross-sections with `extra` more on a smooth curve between every two. */
function smoothed(list: number[][], extra: number) {
  if (!extra) return list;
  const out = [];
  for (let idx = 0; idx < list.length - 1; idx++) {
    const [start, end, third, fourth] = [list[idx - 1] ?? list[idx], list[idx], list[idx + 1], list[idx + 2] ?? list[idx + 1]];
    for (let column = 0; column <= extra; column++) out.push(curve(start, end, third, fourth, column / (extra + 1)));
  }
  return [...out, list[list.length - 1]];
}

/**
 * A body drawn through cross-sections from tail to head (rising x), `seg` sides round. arc: [from, to] in radians, 0 at +Z and up over
 * the back, leaves the rest open (a shell); a whole body is closed at both ends.
 */
export function hide(sections: number[][], seg = 7, arc: number[] | null = null) {
  const tess = level(), count = distant() ? Math.min(seg, arc ? 4 : 6) : seg + 2 * tess;
  const rings = smoothed(sections.map(full), tess).map(([x, y, ...size]) => [x, y, ...size.map((value) => Math.max(0, value))]);
  const [from, to] = arc ?? [0, 2 * PI];
  return () => {
    const at: number[] = [], index = [], cols = count + 1;
    for (const [x, y, width, up, down] of rings) {
      for (let column = 0; column <= count; column++) {
        const start = from + ((to - from) * column) / count, scale = Math.sin(start);
        at.push(x, y + scale * (scale > 0 ? up : down), Math.cos(start) * width);
      }
    }
    for (let row = 0; row < rings.length - 1; row++) {
      const [tail, head] = [row, row + 1].map((idx) => rings[idx][2] < 1e-4 && rings[idx][3] < 1e-4); // an end drawn to a point
      for (let column = 0; column < count; column++) {
        const start = row * cols + column, fourth = start + cols;
        if (!tail) index.push(start, fourth, start + 1);
        if (!head) index.push(fourth, fourth + 1, start + 1);
      }
    }
    if (!arc) {
      for (const [row, turned] of [[0, 0], [rings.length - 1, 1]]) {
        const [x, y, width] = rings[row], centre = at.length / 3;
        if (width < 1e-4) continue;
        at.push(x, y, 0);
        for (let column = 0; column < count; column++) index.push(centre, row * cols + column + turned, row * cols + column + 1 - turned);
      }
    }
    const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
    geometry.setIndex(index);
    geometry.computeVertexNormals();
    if (!arc) weld(geometry, rings.length, cols);
    return geometry;
  };
}

/** Gives the first and the last side of each ring the same normal, so that no edge shows where a hide closes. */
function weld(geometry: THREE.BufferGeometry, rings: number, cols: number) {
  const normals = geometry.attributes.normal, start = new THREE.Vector3(), end = new THREE.Vector3();
  for (let row = 0; row < rings; row++) {
    const idx = row * cols, column = idx + cols - 1;
    start.fromBufferAttribute(normals, idx).add(end.fromBufferAttribute(normals, column)).normalize();
    normals.setXYZ(idx, start.x, start.y, start.z);
    normals.setXYZ(column, start.x, start.y, start.z);
  }
}

const OVER = [-0.15, PI + 0.15]; // from flank to flank over the back

/**
 * Covers a body with `n` shell bands that overlap like roof tiles toward the tail; o: seg, arc, lap (share of a band), flare
 * (× at its rear edge), m: materials by turns, and the parts' joints by band.
 */
export function bands(kit: Kit, sections: number[][], count: number, { seg = 7, arc = OVER, lap = 0.35, flare = 1.07, m: materials = ['plate', 'armor'], joint = () => null }: Bands = {}) {
  const wide = ([x, y, width, up, down]: number[], scale: number) => [x, y, width * scale, up * scale, down * scale];
  for (let idx = 0; idx < count; idx++) {
    const t0 = idx / count, t1 = (idx + 1 + lap) / count;
    const cut = [wide(along(sections, t0), flare), along(sections, (t0 + t1) / 2), wide(along(sections, t1), 0.97)];
    kit.body(hide(cut, seg, arc), { m: materials[idx % materials.length], ...joint(idx) });
  }
}

/** Which way round an outline [[x, y], ...] runs: +1 against the clock. */
const winding = (points: number[][]) => Math.sign(points.reduce((sum, [x, y], idx) => {
  const [nextX, value] = points[(idx + 1) % points.length];
  return sum + x * value - nextX * y;
}, 0));

/** An outline [[x, y], ...] with thin edges, `thick` deep in its middle along Z: blades, claws, fins, sails. The middle has to see every corner. */
export const blade = (points: number[][], thick: number) => () => {
  const at: number[] = [], count = points.length, turn = winding(points);
  const mid = [0, 1].map((idx) => points.reduce((sum, point) => sum + point[idx], 0) / count);
  points.forEach((point, idx) => {
    const nextPoint = points[(idx + 1) % count], [start, end] = turn > 0 ? [point, nextPoint] : [nextPoint, point];
    at.push(...mid, thick / 2, ...start, 0, ...end, 0, ...mid, -thick / 2, ...end, 0, ...start, 0);
  });
  const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  geometry.computeVertexNormals();
  return geometry;
};

/** A flat outline made `thick` deep along Z, centred, its rims chamfered where the model is a fine one: shovels, cheeks, hoods. */
export const plate = (points: number[][], thick: number) => extrudePlate(points, thick, level() ? thick * 0.3 : 0);

/**
 * A curved slab: the closed outline [[distance, height], ...], listed against the clock, swung `half` radians to each side of +X about
 * the vertical axis. Shields, visors, lips.
 */
export function slab(outline: number[][], half: number, seg = 6) {
  const count = distant() ? Math.min(seg, 4) : seg + 2 * level();
  return () => {
    const at: number[] = [], index = [];
    const put = ([radius, y]: number[], column: number) => { const angle = half * ((2 * column) / count - 1); at.push(Math.cos(angle) * radius, y, Math.sin(angle) * radius); };
    outline.forEach((point, idx) => { // one smooth strip per side of the outline, with sharp edges between them
      const nextPoint = outline[(idx + 1) % outline.length], base = at.length / 3;
      for (let column = 0; column <= count; column++) { put(point, column); put(nextPoint, column); }
      for (let start = base; start < base + 2 * count; start += 2) index.push(start, start + 1, start + 2, start + 1, start + 3, start + 2);
    });
    for (const column of [0, count]) {
      const base = at.length / 3;
      outline.forEach((point) => put(point, column));
      for (let idx = 1; idx < outline.length - 1; idx++) index.push(base, base + (column ? idx : idx + 1), base + (column ? idx + 1 : idx));
    }
    const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
    geometry.setIndex(index);
    geometry.computeVertexNormals();
    return geometry;
  };
}

/** Rotation that turns +Y toward (x, y, z): for domes and spikes that stand on a round body. */
export const facing = (x: number, y: number, z: number) => new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(x, y, z).normalize());

/** A stretched ball from a to b, w thick: muscle and armour round a limb. */
export function bulge(kit: Kit, start: number[], end: number[], width: number, options: PartOptions & { fine?: number; flat?: number } = {}) {
  const delta = end.map((value, idx) => value - start[idx]);
  kit.body(ball(1, options.fine ?? 0), { at: start.map((value, idx) => value + delta[idx] / 2), quat: facing(delta[0], delta[1], delta[2]), scale: [
    width, Math.hypot(...delta) / 2, width * (options.flat ?? 1)
  ],
    m: 'armor', ...options });
}

/** The side of a tube from ring a to ring b ({at, along, side, r}), n sides round; its normals run on into the next piece. */
interface PipeRing { at: THREE.Vector3; along: THREE.Vector3; side: THREE.Vector3; r: number; color?: THREE.Color }
const pipe = (start: PipeRing, end: PipeRing, count: number) => () => {
  const at: number[] = [], normals: number[] = [], out = new THREE.Vector3(), turn = new THREE.Quaternion();
  const colors: number[] | undefined = start.color && end.color ? [] : undefined;
  const corner = ({ at: center, along: tangent, side, r: radius, color }: PipeRing, column: number) => {
    out.copy(side).applyQuaternion(turn.setFromAxisAngle(tangent, (column / count) * 2 * PI));
    at.push(center.x + out.x * radius, center.y + out.y * radius, center.z + out.z * radius);
    normals.push(out.x, out.y, out.z);
    if (colors && color) colors.push(color.r, color.g, color.b);
  };
  for (let column = 0; column < count; column++) for (const [ring, idx] of [
    [start, column], [start, column + 1], [end, column], [end, column], [start, column + 1], [end, column + 1]
  ] as const) corner(ring, idx);
  const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  if (colors) geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
};

/**
 * A horn, tail or hose bent through `points`: w thick at its root and w × tip at its end, `seg` sides round. sway: {phase, k} swings it
 * sideways in the walk, more toward its end, null keeps it out of the sway around it; any other joint holds the whole of it.
 */
export function horn(kit: Kit, points: number[][], width: number, { tip = 0.1, seg = 5, sway, gradient, ...options }: Horn = {}) {
  const tess = level(), count = distant() ? Math.min(seg, 3) : seg + tess;
  const line = smoothed(points, tess).map((point) => new THREE.Vector3(...point)), last = line.length - 1;
  const rings: PipeRing[] = [];
  const tipColor = gradient && new THREE.Color(gradient.tip);
  let side = null;
  line.forEach((at, idx) => {
    const along = line[Math.min(idx + 1, last)].clone().sub(line[Math.max(idx - 1, 0)]).normalize();
    side ??= new THREE.Vector3(0, 0, 1);
    side = side.clone().addScaledVector(along, -side.dot(along)).normalize(); // points run ahead or up, never along Z alone
    const progress = idx / last;
    const color = gradient && tipColor && new THREE.Color(gradient.root).lerp(tipColor, THREE.MathUtils.smoothstep(progress, 0.48, 0.96));
    rings.push({ at, along, side, color, r: width * (1 + (tip - 1) * progress) });
  });
  for (let idx = 0; idx < last; idx++) {
    const swing = (column: number) => (sway ? sway.k * (column / last) ** 2 : 0);
    const part: PartOptions = { m: 'armor', pivot: sway ? undefined : points[points.length >> 1], ...options }; // a wreck sheds it whole
    if (sway !== undefined) part.sway = sway && { phase: sway.phase, seg: [line[idx].toArray(), line[idx + 1].toArray(), swing(idx), swing(idx + 1)] };
    kit.body(pipe(rings[idx], rings[idx + 1], count), part);
  }
}
