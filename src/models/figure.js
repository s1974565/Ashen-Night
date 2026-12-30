// The shape of a large machine of the swarm for whoever shoots at it: the very triangles it is drawn with, sorted into trees, each marked as shell or weak, and moved by the same joints as in the unit shader
// (render/units/shader.js `unitAnim`). What only breathes, spins or swings open stays as it stands at rest.
import { ENEMIES, VISUALS } from '../config/index.js';
import { firstMet, plantTree, refit, throughBox } from '../core/mesh.js';
import { runNow } from '../core/tasks.js';
import { BELT, MODE, lengthOf, weakness } from './kit.js';
import { bodiesOf, buildEnemyModel } from './swarm.js';

export const SHELL = 0, WEAK = 1; // and BELT: weak as high as the belt reaches now
const SOLE = 0.3; // up to here a leg is foot, model units
const TESS = 1; // the smoother model, as it is drawn near the camera
const PI = Math.PI, MOVES = new Set([MODE.leg, MODE.head, MODE.throat, MODE.gape]);

const mean = (attribute, get, i) => (attribute[get](i) + attribute[get](i + 1) + attribute[get](i + 2)) / 3; // over the triangle that begins at vertex i
/** What every triangle of a layer of the model is. */
function tagsOf({ body }, layer, geo, height, { weak }, belt) {
  const { position: p, aLeg: leg, aMat: mat } = geo.attributes, n = p.count / 3, tags = new Uint8Array(n), reach = lengthOf(body);
  if (!weak) return tags;
  for (let i = 0; i < n; i++) {
    const at = i * 3;
    if (weak.lit) tags[i] = layer === 'glow' ? WEAK : SHELL;
    else if (belt) tags[i] = layer === 'body' ? mat.getW(at) : leg.getZ(at) === MODE.leg ? SHELL : BELT;
    else if (mat) tags[i] = mean(mat, 'getW', at) >= 0.5 ? WEAK : SHELL;
    else tags[i] = weakness(weak, mean(p, 'getY', at) / height, mean(p, 'getX', at) / reach) >= 0.5 ? WEAK : SHELL;
  }
  return tags;
}

/** The parts of a model by the joint they hang on: 'still', or one a head, a throat, a jaw, a leg. */
function sortParts(model, def, belt) {
  const parts = new Map();
  for (const layer of ['body', 'glow']) {
    const geo = model[layer];
    if (!geo) continue;
    const { position: { array: p }, aLeg: { array: leg }, aPivot: { array: pivot } } = geo.attributes, tags = tagsOf(model, layer, geo, model.height, def, belt);
    for (let i = 0; i < tags.length; i++) {
      const v = i * 3, [phase, , mode, k] = leg.subarray(v * 4, v * 4 + 4), joint = pivot.subarray(v * 3, v * 3 + 3);
      const moves = MOVES.has(mode), key = moves ? [mode, phase, k, ...joint].map((n) => n.toFixed(3)).join() : 'still';
      let part = parts.get(key);
      if (!part) parts.set(key, (part = { mode: moves ? mode : MODE.body, phase, k, pivot: [...joint], corners: [], weights: [], tags: [] }));
      part.corners.push(...p.subarray(v * 3, v * 3 + 9));
      part.weights.push(leg[v * 4 + 1], leg[v * 4 + 5], leg[v * 4 + 9]);
      part.tags.push(tags[i]);
    }
  }
  return [...parts.values()];
}

/** The box around a leg wherever its gait and a rearing giant take it. */
function legRoom({ boxes }, k, stride) {
  const room = boxes.slice(0, 6), up = Math.max(0, Math.abs(k));
  room[0] -= stride;
  room[3] += stride + 0.5 * up;
  room[4] += 1.25 * stride + up;
  return room;
}

function plantPart({ mode, phase, k, pivot, corners, weights, tags }, stride) {
  const tree = plantTree(Float32Array.from(corners), Uint8Array.from(tags)), part = { mode, phase, k, pivot, tree };
  if (mode !== MODE.leg) return part;
  const w = new Float32Array(weights.length);
  tree.order.forEach((was, i) => { for (let c = 0; c < 3; c++) w[i * 3 + c] = weights[was * 3 + c]; });
  return Object.assign(part, { weights: w, room: legRoom(tree, k, stride) });
}

/** The foot of a leg: {ahead, right (of the middle of the body, as it stands), r, phase}. Its toes are thin and count for little: r is how far off its corners lie on average. */
function footOf({ phase, tree: { corners } }) {
  const on = [];
  for (let i = 0; i < corners.length; i += 3) if (corners[i + 1] < SOLE) on.push([corners[i], corners[i + 2]]);
  const [ahead, right] = [0, 1].map((k) => (Math.min(...on.map((c) => c[k])) + Math.max(...on.map((c) => c[k]))) / 2);
  return { ahead, right, phase, r: on.reduce((sum, [x, z]) => sum + Math.hypot(x - ahead, z - right), 0) / on.length };
}

/** How high over the ground the lowest of what hangs between the legs is. */
const bellyOf = (parts) => parts.reduce((low, { mode, tree: { corners } }) => (mode === MODE.leg ? low : corners.reduce((min, v, i) => (i % 3 === 1 ? Math.min(min, v) : min), low)), Infinity);

/** Is a machine of this kind (its row in ENEMIES) met by the shape it is drawn with? Every one that is large (`hull`), but the charger, which comes in crowds and has its plates. */
export const isShaped = ({ hull, plate }) => !!hull && !plate;

const figures = new Map();

/** Step generator: the figure of a type, in model units: {height, parts, far (how far from its middle it reaches), feet (footOf), under (how high what walks under it can be)}; body: one of bodiesOf(type). Made once. */
function* buildFigure(type, body) {
  const key = `${type} ${body}`;
  if (figures.has(key)) return figures.get(key);
  const model = yield* buildEnemyModel(type, TESS, body), parts = [];
  for (const part of sortParts(model, ENEMIES[type], VISUALS.giants[type]?.belt)) {
    yield;
    parts.push(plantPart(part, VISUALS.enemies[type].legAmp));
  }
  let far = 0;
  for (const { tree: { corners } } of parts) for (let i = 0; i < corners.length; i += 3) far = Math.max(far, Math.hypot(corners[i], corners[i + 2]));
  const figure = { height: model.height, parts, far, feet: ENEMIES[type].strides ? parts.filter((p) => p.mode === MODE.leg).map(footOf) : [], under: bellyOf(parts) };
  figures.set(key, figure);
  return figure;
}

/** The figure of a type (buildFigure), made at once where it is not there yet. */
export const figureOf = (type, body = 0) => figures.get(`${type} ${body}`) ?? runNow(buildFigure(type, body));

/** Step generator: every figure a battle can need. */
export function* buildFigures() {
  for (const type in ENEMIES) if (isShaped(ENEMIES[type])) for (let body = 0; body < bodiesOf(type); body++) yield* buildFigure(type, body);
}

/** Which body a machine has: its id picks one, so a crowd is mixed and each keeps its own. */
export const bodyOf = ({ type, id }) => id % bodiesOf(type);

/** Where a foot of phase `ph` is in the gait: [along, up], as gaitFoot in the shader. */
export function gaitFoot(ph) {
  const u = ph / (2 * PI) - Math.floor(ph / (2 * PI));
  if (u < 0.5) return [1 - 4 * u, 0];
  const s = u * 2 - 1;
  return [-1 + 2 * s * s * (3 - 2 * s), Math.sin(s * PI)];
}

/** A leg in the pose {phase, amp, rear, stamp}: its tree with every corner moved. */
function moveLeg({ phase, k, tree, weights }, pose, moved) {
  const { corners: from } = tree, { corners: to } = moved, [along, up] = gaitFoot(pose.phase + phase), raised = pose.rear * Math.max(k, 0) + pose.stamp * Math.abs(k);
  for (let v = 0; v < weights.length; v++) {
    const w = weights[v], bend = Math.sin(Math.min(1, Math.max(0, w)) * PI), i = v * 3;
    to[i] = from[i] + along * w * pose.amp + raised * (0.45 * w + 0.4 * bend);
    to[i + 1] = from[i + 1] + up * pose.amp * (0.35 * w + 0.9 * bend) + raised * w;
    to[i + 2] = from[i + 2];
  }
  refit(moved);
  return moved;
}

const O = [0, 0, 0], D = [0, 0, 0], HIT = { at: Infinity, tag: SHELL, up: 0 }; // reused

/** The ray as a part turned by `a` about its pivot sees it, `scale` of its size. */
function turnedTo([px, py, pz], a, scale, o, d) {
  const c = Math.cos(a), s = Math.sin(a), x = o[0] - px, y = o[1] - py;
  O[0] = px + (x * c + y * s) / scale;
  O[1] = py + (y * c - x * s) / scale;
  O[2] = pz + (o[2] - pz) / scale;
  D[0] = (d[0] * c + d[1] * s) / scale;
  D[1] = (d[1] * c - d[0] * s) / scale;
  D[2] = d[2] / scale;
}

/**
 * What a ray from o along d (model units) meets first of a figure before `max` of d: {at (share of d), tag, up (how high, model units)} (reused), or null. pose: {phase, amp, atk (how far its head is up, -1..1), open (its mouth, 0..1), rear, stamp (a giant's forelegs, 0..1)};
 * legs: a Map that keeps the legs of this one machine as they stand at `time`.
 */
export function meetFigure({ parts }, pose, o, d, max, legs, time) {
  let best = max;
  HIT.at = Infinity;
  for (const part of parts) {
    let { tree } = part, met;
    if (part.mode === MODE.body) met = firstMet(tree, o, d, best);
    else if (part.mode === MODE.leg) {
      if (!throughBox(part.room, 0, o, d, best)) continue;
      if (pose.amp || pose.rear || pose.stamp) {
        let kept = legs.get(part);
        if (!kept) legs.set(part, (kept = { time: NaN, tree: { ...tree, corners: new Float32Array(tree.corners.length), boxes: new Float32Array(tree.boxes.length) } }));
        if (kept.time !== time) moveLeg(part, pose, kept.tree);
        kept.time = time;
        ({ tree } = kept);
      }
      met = firstMet(tree, o, d, best);
    } else {
      turnedTo(part.pivot, (part.mode === MODE.gape ? pose.open : pose.atk) * part.k, part.mode === MODE.throat ? 0.2 + 0.8 * Math.min(1, Math.max(0, pose.atk)) : 1, o, d);
      met = firstMet(tree, O, D, best);
    }
    if (!met) continue;
    best = HIT.at = met.at;
    HIT.tag = met.tag;
  }
  if (HIT.at === Infinity) return null;
  HIT.up = o[1] + d[1] * HIT.at;
  return HIT;
}
