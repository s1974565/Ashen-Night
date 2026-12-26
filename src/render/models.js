// Procedural models: a merged body geometry (lit, smooth-shaded PBR with per-vertex roughness, metalness, wet clearcoat and
// weak-point weight) plus a merged glow geometry (unlit, blooms). Model space: +X forward, +Y up, ground at y = 0.
//
// The build… functions are step generators (core/tasks.js): a builder first lists its parts (cheap), then the kit makes,
// places and merges them one by one, yielding in between, so even the largest model never holds the page up.
export { bodiesOf, buildEnemyModel } from './models/swarm.js';
export { buildBaseModel, BASE_PARTS } from './models/base.js';
export { buildAllyModel } from './models/robots.js';
export {
  buildSentryBase, buildSentryHead, buildSentryBarrels, buildTownGunBase, buildTownGunHead,
  buildPodModel, buildStationModel, buildBomberModel, buildJetModel,
} from './models/hardware.js';
export { buildWingModel } from './models/wing.js';
export { buildCarrierModel } from './models/carrier.js';
export { buildMechArmsModel, buildPistolModel } from './models/viewmodel.js';
export { buildMechHullModel, buildMechLegsModel } from './models/hull.js';
export { buildMechGunModel } from './models/guns.js';
export { createChunkGeometry, createFlameTexture, createBirdGeometry } from './models/sprites.js';
export { buildShipModel, shipLights } from './models/ship.js';
