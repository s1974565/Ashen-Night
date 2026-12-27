// Instanced draws of units: one batch per body and level of detail, filled from poses every frame.
import * as THREE from 'three';
import { ALLIES, ENEMIES, VISUALS } from '../../config/index.js';
import {
  BASE_PARTS, bodiesOf, buildAllyModel, buildBaseModel, buildEnemyModel, buildMechLegsModel, buildPodModel, buildSentryBarrels,
  buildSentryBase, buildSentryHead, buildStationModel, buildTownGunBase, buildTownGunHead, buildWingModel, buildCarrierModel,
} from '../models.js';
import { prefixUploader } from '../geometry.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
const _p = new THREE.Vector3(), _s = new THREE.Vector3();
const WHITE = new THREE.Color(1, 1, 1);

/**
 * Body + glow InstancedMesh pair sharing one matrix buffer and the animation buffers, with room for `cap` instances.
 * aAnim and aPose are laid out as VERT_ANIM_PARS in shader.js says; o.ally: aAnim.w holds the torso's twist, not stun and mark, and aTilt how far the guns are raised.
 * Hidden while empty.
 */
function createBatch(scene, model, mats, cap, { castShadow = false, ally = false } = {}) {
  const body = new THREE.InstancedMesh(model.body, mats.body, 0);
  body.castShadow = castShadow;
  body.customDepthMaterial = mats.depth;
  const glow = mats.glow && model.glow ? new THREE.InstancedMesh(model.glow, mats.glow, 0) : null;
  const meshes = glow ? [body, glow] : [body];
  const layout = { matrix: 16, anim: 4, pose: 4, ...(ally && { tilt: 1 }), ...(glow && { glow: 3 }) };
  let count = 0, capacity = 0, buf = null, upload = null;

  /** Makes the instance buffers with room for n, keeping what they hold; the meshes, materials and programs stay. */
  function reserve(n) {
    for (const m of meshes) { m.dispose(); m.geometry.dispose(); } // frees the old GPU buffers only: three uploads again on the next draw
    const old = buf;
    buf = {};
    for (const name in layout) {
      buf[name] = new THREE.InstancedBufferAttribute(new Float32Array(n * layout[name]), layout[name]).setUsage(THREE.DynamicDrawUsage);
      if (old) buf[name].array.set(old[name].array);
    }
    for (const m of meshes) {
      m.instanceMatrix = buf.matrix;
      m.geometry.setAttribute('aAnim', buf.anim);
      m.geometry.setAttribute('aPose', buf.pose);
      if (ally) m.geometry.setAttribute('aTilt', buf.tilt);
    }
    if (glow) glow.instanceColor = buf.glow;
    upload = prefixUploader(Object.values(buf));
    capacity = n;
  }
  reserve(cap);

  /** Shows the first `count` instances. */
  function show() {
    for (const m of meshes) { m.count = count; m.visible = count > 0; }
  }
  for (const m of meshes) { m.frustumCulled = false; scene.add(m); }
  show();

  return {
    height: model.height,
    begin() { count = 0; },
    /** Appends one instance from a pose. */
    push(p) {
      if (count >= capacity) reserve(capacity * 2);
      const i = count++;
      _e.set(p.roll, p.yaw, p.pitch, 'YZX');
      _m.compose(_p.set(p.x, p.y, p.z), _q.setFromEuler(_e), _s.set(p.sx, p.sy, p.sz));
      _m.toArray(buf.matrix.array, i * 16);
      const a = buf.anim.array, o = buf.pose.array, j = i * 4;
      a[j] = p.phase; a[j + 1] = p.amp; a[j + 2] = p.flash; a[j + 3] = ally ? p.twist : p.stun * 4 + p.mark;
      o[j] = p.atk; o[j + 1] = p.fold; o[j + 2] = p.brk; o[j + 3] = p.char;
      if (ally) buf.tilt.array[i] = p.tilt;
      if (glow) {
        const g = buf.glow.array, k = i * 3;
        const tint = p.tint || WHITE;
        g[k] = p.glow * tint.r; g[k + 1] = p.glow * tint.g; g[k + 2] = p.glow * tint.b;
      }
    },
    /** Shows this frame's instances and uploads only them. */
    end() {
      show();
      upload(count);
    },
    dispose() {
      for (const m of meshes) { scene.remove(m); m.dispose(); m.geometry.dispose(); }
    },
  };
}

/**
 * Step generator: every instanced batch a battle can need. Units have a [far, near] pair: the cheap model and, where the
 * quality has one, the smooth model used near the camera (otherwise the same batch twice). enemies: by type a list of pairs, one per body.
 */
export function* buildBatches(scene, mats, Q) {
  const C = VISUALS.capacity;
  const lods = Q.tess ? [0, Q.tess] : [0];
  const all = [], enemies = {}, allies = {}, sentryHeads = {}, baseParts = {};
  const bodies = Object.keys(ENEMIES).reduce((n, type) => n + bodiesOf(type), 0);
  const total = (bodies + Object.keys(ALLIES).length) * lods.length + BASE_PARTS.length + (Q.selfShadow ? 11 : 10);

  function* batch(model, set, cap, o) {
    const b = createBatch(scene, yield* model, set, cap, { castShadow: Q.shadows, ally: set !== mats.enemy && set !== mats.giant, ...o });
    all.push(b);
    yield all.length / total;
    return b;
  }
  function* pair(build, type, set, cap, body) {
    const [far, near] = lods;
    const cheap = yield* batch(build(type, far, body), set, cap);
    return [cheap, near ? yield* batch(build(type, near, body), set, cap) : cheap];
  }

  for (const type in ENEMIES) {
    const set = VISUALS.giants[type] ? mats.giant : mats.enemy;
    enemies[type] = [];
    for (let i = 0; i < bodiesOf(type); i++) enemies[type].push(yield* pair(buildEnemyModel, type, set, C[type] ?? C.unit, i));
  }
  for (const type in ALLIES) allies[type] = yield* pair(buildAllyModel, type, mats.ally, C.ally);
  for (const part of BASE_PARTS) baseParts[part] = yield* batch(buildBaseModel(part, Q.tess), mats.giant, C.basePart);
  const sentryBase = yield* batch(buildSentryBase(), mats.ally, C.sentry);
  for (const kind of ['gun', 'rocket']) sentryHeads[kind] = yield* batch(buildSentryHead(kind), mats.ally, C.sentry);
  const sentryBarrels = yield* batch(buildSentryBarrels(), mats.ally, C.sentry);
  const townGun = { base: yield* batch(buildTownGunBase(), mats.ally, C.sentry), head: yield* batch(buildTownGunHead(), mats.ally, C.sentry) };
  const pod = yield* batch(buildPodModel(), mats.ally, C.few);
  const station = yield* batch(buildStationModel(), mats.ally, C.few);
  const wing = yield* batch(buildWingModel(), mats.ally, C.few);
  const carrier = yield* batch(buildCarrierModel(), mats.ally, 2);
  const mechLegs = yield* batch(buildMechLegsModel(Q.tess), mats.own, 1, { castShadow: false });
  const selfShadow = Q.selfShadow ? yield* batch(buildAllyModel('walker'), mats.shadow, 1, { castShadow: true }) : null;
  return { all, enemies, allies, baseParts, sentryBase, sentryHeads, sentryBarrels, townGun, pod, station, wing, carrier, mechLegs, selfShadow };
}
