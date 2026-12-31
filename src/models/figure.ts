import type * as THREE from 'three';
import type { TriangleTree } from '../core/mesh.ts';
import type { Model } from './kit.ts';

type FigureDef = typeof ENEMIES[string];
interface Joint { mode: number; phase: number; jointScale: number; pivot: number[] }
interface UnbuiltPart extends Joint { corners: number[]; weights: number[]; tags: number[] }
export interface Part extends Joint { tree: TriangleTree; weak: Uint8Array; weights?: Float32Array; room?: Float32Array }
export interface FigurePose { phase: number; amp: number; rear: number; stamp: number; open: number; atk: number }
export interface Figure {
  height: number; parts: Part[]; far: number; feet: ReturnType<typeof footOf>[]; under: number;
  samples: number[];
}
export type Legs = Map<Part, { time: number; tree: TriangleTree }>;

// The shape of a large machine of the swarm for whoever shoots at it: the very triangles it is drawn with, sorted into trees, each marked as shell or weak, and moved by the same joints as in the unit shader
// (render/units/shader.ts `unitAnim`). What only breathes, spins or swings open stays as it stands at rest.
import { ENEMIES, VISUALS } from '../config/index.ts';
import { firstMet, plantTree, refit, throughBox } from '../core/mesh.ts';
import { runNow } from '../core/tasks.ts';
import { BELT, MODE, lengthOf, weakness } from './kit.ts';
import { bodiesOf, buildEnemyModel } from './swarm.ts';

export const SHELL = 0, WEAK = 1; // and BELT: weak as high as the belt reaches now
const SOLE = 0.3; // up to here a leg is foot, model units
const TESS = 1; // the smoother model, as it is drawn near the camera
const PI = Math.PI, MOVES = new Set([MODE.leg, MODE.head, MODE.throat, MODE.gape]);

const mean = (
  attribute: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, get: 'getX' | 'getY' | 'getZ' | 'getW',
  vertex: number
) => (attribute[get](vertex) + attribute[get](vertex + 1) + attribute[get](vertex + 2)) / 3; // over the three vertices of the triangle
/** What every triangle of a layer of the model is. */
function tagsOf({ body }: Model, layer: string, geo: THREE.BufferGeometry, height: number, { weak }: FigureDef, belt: readonly number[] | undefined) {
  const { position: positions, aLeg: leg, aMat: mat } = geo.attributes, count = positions.count / 3, tags = new Uint8Array(count), reach = lengthOf(body);
  if (!weak) return tags;
  for (let triangle = 0; triangle < count; triangle++) {
    const at = triangle * 3;
    if (weak.lit) tags[triangle] = layer === 'glow' ? WEAK : SHELL;
    else if (belt) tags[triangle] = layer === 'body' ? mat.getW(at) : leg.getZ(at) === MODE.leg ? SHELL : BELT;
    else if (mat) tags[triangle] = mean(mat, 'getW', at) >= 0.5 ? WEAK : SHELL;
    else tags[triangle] = weakness(weak, mean(positions, 'getY', at) / height, mean(positions, 'getX', at) / reach) >= 0.5 ? WEAK : SHELL;
  }
  return tags;
}

/** The parts of a model by the joint they hang on: 'still', or one a head, a throat, a jaw, a leg. */
function sortParts(model: Model, def: FigureDef, belt: readonly number[] | undefined) {
  const parts = new Map<string, UnbuiltPart>();
  let part: UnbuiltPart | undefined, still: UnbuiltPart | undefined;
  for (const layer of ['body', 'glow'] as const) {
    const geo = model[layer];
    if (!geo) continue;
    const { position: { array: positions }, aLeg: { array: leg }, aPivot: { array: pivot } } = geo.attributes, tags = tagsOf(model, layer, geo, model.height, def, belt);
    for (let triangle = 0; triangle < tags.length; triangle++) {
      const offset = triangle * 9, joint = triangle * 12;
      const phase = leg[joint], mode = leg[joint + 2], jointScale = leg[joint + 3];
      const px = pivot[offset], py = pivot[offset + 1], pz = pivot[offset + 2];
      const moves = MOVES.has(mode);
      // Adjacent triangles normally share a joint. Keep the rounded key for seams between pieces.
      if (!moves) part = still;
      else if (part?.mode !== mode || part.phase !== phase || part.jointScale !== jointScale ||
               part.pivot[0] !== px || part.pivot[1] !== py || part.pivot[2] !== pz) {
        const key = [mode, phase, jointScale, px, py, pz].map((value) => value.toFixed(3)).join();
        part = parts.get(key);
        if (!part) {
          part = { mode, phase, jointScale, pivot: [px, py, pz], corners: [], weights: [], tags: [] };
          parts.set(key, part);
        }
      }
      if (!part) {
        part = still = { mode: MODE.body, phase, jointScale, pivot: [px, py, pz], corners: [], weights: [], tags: [] };
        parts.set('still', part);
      }
      for (let axis = 0; axis < 9; axis++) part.corners.push(positions[offset + axis]);
      if (mode === MODE.leg) part.weights.push(leg[joint + 1], leg[joint + 5], leg[joint + 9]);
      part.tags.push(tags[triangle]);
    }
  }
  return [...parts.values()];
}

/** The box around a leg wherever its gait and a rearing giant take it. */
function legRoom({ boxes }: TriangleTree, jointScale: number, stride: number) {
  const room = boxes.slice(0, 6), up = Math.max(0, Math.abs(jointScale));
  room[0] -= stride;
  room[3] += stride + 0.5 * up;
  room[4] += 1.25 * stride + up;
  return room;
}

function plantPart({ mode, phase, jointScale, pivot, corners, weights, tags }: UnbuiltPart, stride: number) {
  const tree = plantTree(Float32Array.from(corners), Uint8Array.from(tags)), weak = new Uint8Array(tree.next.length);
  // A blast can skip whole branches that hold only shell, even after a leg moves.
  for (let node = tree.next.length - 1; node >= 0; node--) {
    if (tree.next[node]) weak[node] = weak[node + 1] | weak[tree.next[node]];
    else for (let i = tree.from[node], end = i + tree.count[node]; i < end; i++) weak[node] |= tree.tags[i];
  }
  const part = { mode, phase, jointScale, pivot, tree, weak };
  if (mode !== MODE.leg) return part;
  const sortedWeights = new Float32Array(weights.length);
  tree.order.forEach((was, index) => { for (let corner = 0; corner < 3; corner++) sortedWeights[index * 3 + corner] = weights[was * 3 + corner]; });
  return Object.assign(part, { weights: sortedWeights, room: legRoom(tree, jointScale, stride) });
}

/** The foot of a leg: {ahead, right (of the middle of the body, as it stands), r, phase}. Its toes are thin and count for little: r is how far off its corners lie on average. */
function footOf({ phase, tree: { corners } }: Part) {
  const on: [number, number][] = [];
  for (let index = 0; index < corners.length; index += 3) if (corners[index + 1] < SOLE) on.push([corners[index], corners[index + 2]]);
  const [ahead, right] = [0, 1].map((axis) => (Math.min(...on.map((corner) => corner[axis])) + Math.max(...on.map((corner) => corner[axis]))) / 2);
  return { ahead, right, phase, r: on.reduce((sum, [x, z]) => sum + Math.hypot(x - ahead, z - right), 0) / on.length };
}

/** How high over the ground the lowest of what hangs between the legs is. */
const bellyOf = (parts: Part[]) => parts.reduce(
  (low, { mode, tree: { corners } }) => (mode === MODE.leg ? low : corners.reduce((min, value, index) => (index % 3 === 1 ? Math.min(min, value) : min), low)),
  Infinity
);

/** Is a machine of this kind (its row in ENEMIES) met by the shape it is drawn with? Every one that is large (`hull`), but the charger, which comes in crowds and has its plates. */
export const isShaped = ({ hull, plate }: Pick<FigureDef, "hull" | "plate">) => !!hull && !plate;

const figures = new Map<string, Figure[]>();

/** A small spread across weak faces in spatial tree order for bursts with many layers of cover. */
function weakSamples(parts: Part[]) {
  const faces: number[] = [];
  for (let j = 0; j < parts.length; j++) {
    const { tags } = parts[j].tree;
    for (let i = 0; i < tags.length; i++) if (tags[i]) faces.push(i * parts.length + j);
  }
  const n = Math.min(faces.length, 12);
  return Array.from({ length: n }, (_, i) => faces[Math.floor((i + 0.5) * faces.length / n)]);
}

/** Step generator: the figure of a type, in model units: {height, parts, far (how far from its middle it reaches), feet (footOf), under (how high what walks under it can be)}; body: one of bodiesOf(type). Made once. */
function* buildFigure(type: string, body: number) {
  let bodies = figures.get(type);
  if (!bodies) figures.set(type, (bodies = []));
  const cached = bodies[body];
  if (cached) return cached;
  const model = yield* buildEnemyModel(type, TESS, body), parts: Part[] = [];
  for (const part of sortParts(model, ENEMIES[type], VISUALS.giants[type]?.belt)) {
    yield;
    parts.push(plantPart(part, VISUALS.enemies[type].legAmp));
  }
  let far = 0;
  for (const { tree: { corners } } of parts) for (let index = 0; index < corners.length; index += 3) far = Math.max(far, Math.hypot(corners[index], corners[index + 2]));
  const figure = { height: model.height, parts, far, samples: weakSamples(parts), feet: ENEMIES[type].strides ? parts.filter((positions) => positions.mode === MODE.leg).map(footOf) : [], under: bellyOf(parts) };
  bodies[body] = figure;
  return figure;
}

/** The figure of a type (buildFigure), made at once where it is not there yet. */
export const figureOf = (type: string, body = 0) => figures.get(type)?.[body] ?? runNow(buildFigure(type, body));

/** Step generator: every figure a battle can need. */
export function* buildFigures() {
  for (const type in ENEMIES) if (isShaped(ENEMIES[type])) for (let body = 0; body < bodiesOf(type); body++) yield* buildFigure(type, body);
}

/** Which body a machine has: its id picks one, so a crowd is mixed and each keeps its own. */
export const bodyOf = ({ type, id }: { type: string; id: number }) => id % bodiesOf(type);

/** Where a foot of phase `ph` is in the gait: [along, up], as gaitFoot in the shader. */
export function gaitFoot(ph: number) {
  const cycle = ph / (2 * PI) - Math.floor(ph / (2 * PI));
  if (cycle < 0.5) return [1 - 4 * cycle, 0];
  const swing = cycle * 2 - 1;
  return [-1 + 2 * swing * swing * (3 - 2 * swing), Math.sin(swing * PI)];
}

/** A leg in the pose {phase, amp, rear, stamp}: its tree with every corner moved. */
function moveLeg({ phase, jointScale, tree, weights }: Part, pose: FigurePose, moved: TriangleTree) {
  const { corners: from } = tree, { corners: to } = moved, [along, up] = gaitFoot(pose.phase + phase), raised = pose.rear * Math.max(jointScale, 0) + pose.stamp * Math.abs(jointScale);
  for (let vertex = 0; vertex < weights!.length; vertex++) {
    const weight = weights![vertex], bend = Math.sin(Math.min(1, Math.max(0, weight)) * PI), offset = vertex * 3;
    to[offset] = from[offset] + along * weight * pose.amp + raised * (0.45 * weight + 0.4 * bend);
    to[offset + 1] = from[offset + 1] + up * pose.amp * (0.35 * weight + 0.9 * bend) + raised * weight;
    to[offset + 2] = from[offset + 2];
  }
  refit(moved);
  return moved;
}

const LOCAL_ORIGIN = [0, 0, 0], LOCAL_DIRECTION = [0, 0, 0], HIT = { at: Infinity, tag: SHELL, up: 0, joint: 0, triangle: 0 }; // reused

export const jointAngle = (part: Part, pose: FigurePose) => (part.mode === MODE.gape ? pose.open : pose.atk) * part.jointScale;
export const jointSize = (part: Part, pose: FigurePose) => part.mode === MODE.throat ? 0.2 + 0.8 * Math.min(1, Math.max(0, pose.atk)) : 1;

/** Bending a leg changes its triangles. All other joints turn the ray instead. */
export function posedTree(part: Part, pose: FigurePose, legs: Legs, time: number) {
  const { tree } = part;
  if (part.mode !== MODE.leg || !(pose.amp || pose.rear || pose.stamp)) return tree;
  let kept = legs.get(part);
  if (!kept) legs.set(part, (kept = { time: NaN, tree: { ...tree, corners: new Float32Array(tree.corners.length), boxes: new Float32Array(tree.boxes.length) } }));
  if (kept.time !== time) moveLeg(part, pose, kept.tree);
  kept.time = time;
  return kept.tree;
}

/** The ray as a part turned by `angle` about its pivot sees it, `scale` of its size. */
function turnedTo([px, py, pz]: number[], angle: number, scale: number, origin: number[], direction: number[]) {
  const cosine = Math.cos(angle), sine = Math.sin(angle), x = origin[0] - px, y = origin[1] - py;
  LOCAL_ORIGIN[0] = px + (x * cosine + y * sine) / scale;
  LOCAL_ORIGIN[1] = py + (y * cosine - x * sine) / scale;
  LOCAL_ORIGIN[2] = pz + (origin[2] - pz) / scale;
  LOCAL_DIRECTION[0] = (direction[0] * cosine + direction[1] * sine) / scale;
  LOCAL_DIRECTION[1] = (direction[1] * cosine - direction[0] * sine) / scale;
  LOCAL_DIRECTION[2] = direction[2] / scale;
}

/**
 * Trace a ray in model units up to `max`. The returned hit is reused. pose: {phase, amp, atk (how far its head is up, -1..1), open (its mouth, 0..1), rear, stamp (a giant's forelegs, 0..1)};
 * legs: a Map that keeps the legs of this one machine as they stand at `time`.
 */
export function meetFigure({ parts }: Figure, pose: FigurePose, origin: number[], direction: number[], max: number, legs: Legs, time: number) {
  let best = max;
  HIT.at = Infinity;
  for (let joint = 0; joint < parts.length; joint++) {
    const part = parts[joint], { tree } = part;
    let met;
    if (part.mode === MODE.body) met = firstMet(tree, origin, direction, best);
    else if (part.mode === MODE.leg) {
      if (!throughBox(part.room!, 0, origin, direction, best)) continue;
      met = firstMet(posedTree(part, pose, legs, time), origin, direction, best);
    } else {
      turnedTo(part.pivot, jointAngle(part, pose), jointSize(part, pose), origin, direction);
      met = firstMet(tree, LOCAL_ORIGIN, LOCAL_DIRECTION, best);
    }
    if (!met) continue;
    best = HIT.at = met.at;
    HIT.tag = met.tag;
    HIT.joint = joint;
    HIT.triangle = met.triangle;
  }
  if (HIT.at === Infinity) return null;
  HIT.up = origin[1] + direction[1] * HIT.at;
  return HIT;
}
