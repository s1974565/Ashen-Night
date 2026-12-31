// Instanced draws of units: one batch per body and level of detail, filled from poses every frame.
import type { Steps } from '../../core/tasks.ts';
import type { Model, ModelDetail } from '../../models/kit.ts';
import type { Pose } from './pose.ts';
import type { UnitMaterials } from './materials.ts';
import type { UnitQuality } from '../units.ts';
import type * as Three from 'three';
import * as THREE from 'three';
import { ALLIES, ENEMIES, FERRY, VISUALS } from '../../config/index.ts';
import { isShaped } from '../../models/figure.ts';
import {
  BASE_PARTS, bodiesOf, buildScuteModel, buildAllyModel, buildBaseModel, buildEnemyModel, buildMechLegsModel, buildPodModel, buildSentryBarrels,
  buildSentryBase, buildSentryHead, buildStationModel, buildHoldshipModel, buildRampModel, buildAmmo, buildBreech, buildCannonPatch, buildGunPlate, buildLoader, buildScrapPlate, buildShell, buildTornPlate, buildCannonBarrel, buildCannonBase, buildCannonTurret, buildTownGunBase, buildTownGunHead, buildWingModel, buildCarrierModel, buildCableModel, buildHookModel, buildPlatformModel, buildPlatformClampsModel,
} from '../models.ts';
import { prefixUploader } from '../geometry.ts';
import { OPEN_STEPS } from './belt.ts';
import { RAPT_STEPS } from './shader.ts';

export type BatchPair = [Batch, Batch];
export type Batches = ReturnType<typeof buildBatches> extends Generator<unknown, infer Result> ? Result : never;
type BatchMaterials = UnitMaterials['ally'] | NonNullable<UnitMaterials['shadow']>;
type ModelBuilder = (type: string, tess: ModelDetail, body?: number) => Steps<Model>;

export type Batch = ReturnType<typeof createBatch>;

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
const _p = new THREE.Vector3(), _s = new THREE.Vector3();
const WHITE = new THREE.Color(1, 1, 1);

/**
 * Body + glow InstancedMesh pair sharing one matrix buffer and the animation buffers, with room for `cap` instances.
 * aAnim and aPose are laid out as VERT_ANIM_PARS in shader.ts says; o.ally: aAnim.w holds the torso's twist, not stun and bare, and aTilt how far the guns are raised.
 * Hidden while empty.
 */
function createBatch(scene: Three.Scene, model: Model, mats: BatchMaterials, cap: number, { castShadow = false, ally = false } = {}) {
  const body = new THREE.InstancedMesh(model.body, mats.body, 0);
  body.castShadow = castShadow;
  if (mats.depth) body.customDepthMaterial = mats.depth;
  const glow = mats.glow && model.glow ? new THREE.InstancedMesh(model.glow, mats.glow, 0) : null;
  const meshes = glow ? [body, glow] : [body];
  const layout: Record<string, number> = { matrix: 16, anim: 4, pose: 4, ...(ally && { tilt: 1 }), ...(glow && { glow: 3 }) };
  let count = 0, capacity = 0, buf: Record<string, THREE.InstancedBufferAttribute>, upload: (count: number) => void;

  /** Makes the instance buffers with room for n, keeping what they hold; the meshes, materials and programs stay. */
  function reserve(amount: number) {
    if (capacity) for (const mesh of meshes) { mesh.dispose(); mesh.geometry.dispose(); } // frees the old GPU buffers only: three uploads again on the next draw
    const old = buf;
    buf = {};
    for (const name in layout) {
      buf[name] = new THREE.InstancedBufferAttribute(new Float32Array(amount * layout[name]), layout[name]).setUsage(THREE.DynamicDrawUsage);
      if (old) buf[name].array.set(old[name].array);
    }
    for (const mesh of meshes) {
      mesh.instanceMatrix = buf.matrix;
      mesh.geometry.setAttribute('aAnim', buf.anim);
      mesh.geometry.setAttribute('aPose', buf.pose);
      if (ally) mesh.geometry.setAttribute('aTilt', buf.tilt);
    }
    if (glow) glow.instanceColor = buf.glow;
    upload = prefixUploader(Object.values(buf));
    capacity = amount;
  }
  reserve(cap);

  /** Shows the first `count` instances. */
  function show() {
    for (const mesh of meshes) { mesh.count = count; mesh.visible = count > 0; }
  }
  for (const mesh of meshes) { mesh.frustumCulled = false; scene.add(mesh); }
  show();

  return {
    height: model.height,
    begin() { count = 0; },
    /** Appends one instance from a pose. */
    push(pose: Pose) {
      if (count >= capacity) reserve(capacity * 2);
      const index = count++;
      _e.set(pose.roll, pose.yaw, pose.pitch, 'YZX');
      _m.compose(_p.set(pose.x, pose.y, pose.z), _q.setFromEuler(_e), _s.set(pose.sx, pose.sy, pose.sz));
      _m.toArray(buf.matrix.array, index * 16);
      const animation = buf.anim.array, poses = buf.pose.array, offset = index * 4;
      animation[offset] = pose.phase;
      animation[offset + 1] = pose.amp;
      animation[offset + 2] = pose.flash + (ally ? 0 : 2 * Math.round(pose.rapt * RAPT_STEPS));
      animation[offset + 3] = ally ? pose.twist : pose.stun * 4 + pose.bare + 8 * Math.round(pose.open * OPEN_STEPS);
      poses[offset] = pose.atk; poses[offset + 1] = pose.fold; poses[offset + 2] = pose.brk; poses[offset + 3] = pose.char;
      if (ally) buf.tilt.array[index] = pose.tilt;
      if (glow) {
        const tints = buf.glow.array, colorOffset = index * 3;
        const tint = pose.tint || WHITE;
        tints[colorOffset] = pose.glow * tint.r; tints[colorOffset + 1] = pose.glow * tint.g; tints[colorOffset + 2] = pose.glow * tint.b;
      }
    },
    /** Shows this frame's instances and uploads only them. */
    end() {
      show();
      upload(count);
    },
    dispose() {
      for (const mesh of meshes) { scene.remove(mesh); mesh.dispose(); mesh.geometry.dispose(); }
    },
  };
}

/**
 * Step generator: every instanced batch a battle can need. Units have a [far, near] pair: the cheap model and, where the
 * quality has one, the smooth model used near the camera (otherwise the same batch twice). enemies: by type a list of pairs, one per body.
 */
export function* buildBatches(scene: Three.Scene, mats: UnitMaterials, quality: UnitQuality) {
  const capacityLook: Readonly<Record<string, number>> = VISUALS.capacity;
  const levels = quality.tess ? 2 : 1;
  const all: Batch[] = [], enemies: Record<string, BatchPair[]> = {}, allies: Record<string, BatchPair> = {}, sentryHeads: Record<string, Batch> = {}, baseParts: Record<string, Batch> = {};
  const bodies = Object.keys(ENEMIES).reduce((count, type) => count + bodiesOf(type), 0);
  const total = (bodies + Object.keys(ALLIES).length) * levels + BASE_PARTS.length + (mats.shadow ? 29 : 28);

  function* batch(model: Steps<Model>, set: BatchMaterials, cap: number, options?: { castShadow?: boolean }) {
    const built = createBatch(scene, yield* model, set, cap, { castShadow: quality.shadows, ally: set !== mats.enemy && set !== mats.giant, ...options });
    all.push(built);
    yield all.length / total;
    return built;
  }
  function* pair(build: ModelBuilder, type: string, set: BatchMaterials, cap: number, body?: number): Steps<BatchPair> {
    // Keep the original meshes for machines whose triangles a shot can hit. Low uses
    // one batch at both distances, so it is filled, uploaded and disposed once.
    const enemy = build === buildEnemyModel ? ENEMIES[type] : null;
    const shaped = enemy && isShaped(enemy);
    // A plated machine needs the full curve of its shield and hood even up close on low.
    const far = shaped ? 0 : enemy?.plate || quality.tess === 2 ? 'compact' : 'distant';
    // Each distant batch shares one shadow draw. Keep the largest silhouettes on medium.
    const castShadow = quality.shadows && (quality.farShadows || set === mats.giant || levels === 1);
    const cheap = yield* batch(build(type, far, body), set, cap, { castShadow });
    if (levels === 1) return [cheap, cheap];
    const near = !shaped && quality.tess === 1 ? 'balanced' : quality.tess;
    return [cheap, yield* batch(build(type, near, body), set, cap)];
  }

  for (const type in ENEMIES) {
    const set = VISUALS.giants[type] || VISUALS.enemies[type].coarse ? mats.giant : mats.enemy;
    enemies[type] = [];
    const capacity = capacityLook[type] ?? capacityLook.unit;
    for (let index = 0; index < bodiesOf(type); index++) enemies[type].push(yield* pair(buildEnemyModel, type, set, capacity, index));
  }
  for (const type in ALLIES) allies[type] = yield* pair(buildAllyModel, type, mats.ally, capacityLook.ally);
  for (const part of BASE_PARTS) baseParts[part] = yield* batch(buildBaseModel(part, quality.tess), mats.giant, capacityLook.basePart);
  const scute = yield* batch(buildScuteModel(quality.tess), mats.enemy, capacityLook.scute);
  const sentryBase = yield* batch(buildSentryBase(), mats.ally, capacityLook.sentry);
  for (const kind of ['gun', 'rocket']) sentryHeads[kind] = yield* batch(buildSentryHead(kind), mats.ally, capacityLook.sentry);
  const sentryBarrels = yield* batch(buildSentryBarrels(), mats.ally, capacityLook.sentry);
  const townGun = { base: yield* batch(buildTownGunBase(), mats.ally, capacityLook.sentry), head: yield* batch(buildTownGunHead(), mats.ally, capacityLook.sentry) };
  const cannon = {
    base: yield* batch(buildCannonBase(), mats.gun, capacityLook.sentry), head: yield* batch(buildCannonTurret(), mats.gun, capacityLook.sentry), barrels: yield* batch(buildCannonBarrel(), mats.gun, 2 * capacityLook.sentry),
  };
  const mount = {
    plate: yield* batch(buildGunPlate(), mats.gun, capacityLook.plate), torn: yield* batch(buildTornPlate(), mats.gun, capacityLook.plate), scrap: yield* batch(buildScrapPlate(), mats.gun, capacityLook.sentry),
    patch: yield* batch(buildCannonPatch(), mats.gun, capacityLook.few), breech: yield* batch(buildBreech(), mats.gun, capacityLook.sentry), loader: yield* batch(buildLoader(), mats.gun, capacityLook.sentry), shell: yield* batch(buildShell(), mats.gun, capacityLook.sentry),
    ammo: yield* batch(buildAmmo(), mats.gun, capacityLook.sentry),
  };
  const pod = yield* batch(buildPodModel(), mats.ally, capacityLook.few);
  const station = yield* batch(buildStationModel(), mats.ally, capacityLook.few);
  const wing = yield* batch(buildWingModel(), mats.ally, capacityLook.few);
  const carrier = yield* batch(buildCarrierModel(), mats.ally, 1 + FERRY.most), holdship = yield* batch(buildHoldshipModel(), mats.ally, FERRY.most), ramp = yield* batch(buildRampModel(), mats.ally, FERRY.most);
  const cable = yield* batch(buildCableModel(), mats.ally, 4), hook = yield* batch(buildHookModel(), mats.ally, 4);
  const platform = yield* batch(buildPlatformModel(), mats.ally, 6), clamps = yield* batch(buildPlatformClampsModel(), mats.ally, 6);
  const mechLegs = yield* batch(buildMechLegsModel(quality.tess), mats.own, 1, { castShadow: false });
  const selfShadow = mats.shadow ? yield* batch(buildAllyModel('walker'), mats.shadow, 1, { castShadow: true }) : null;
  return {
    all, enemies, allies, baseParts, scute, sentryBase, sentryHeads, sentryBarrels, townGun, cannon, mount, pod,
    station, wing, carrier, holdship, ramp, cable, hook, platform, clamps, mechLegs, selfShadow
  };
}
