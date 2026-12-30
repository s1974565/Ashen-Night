// Procedural models: a merged body geometry (lit, smooth-shaded PBR with per-vertex roughness, metalness, wet clearcoat and
// weak-point weight) plus a merged glow geometry (unlit, blooms). Model space: +X forward, +Y up, ground at y = 0.
//
// The build… functions are step generators (core/tasks.js): a builder first lists its parts (cheap), then the kit makes,
// places and merges them one by one, yielding in between, so even the largest model never holds the page up.
export { bodiesOf, buildEnemyModel, buildScuteModel } from '../models/swarm.js';
export { buildBaseModel, BASE_PARTS } from './models/base.js';
export { buildAllyModel } from './models/robots.js';
export {
  buildSentryBase, buildSentryHead, buildSentryBarrels, buildCannonBarrel, buildCannonBase, buildCannonTurret, buildTownGunBase, buildTownGunHead,
  buildPodModel, buildStationModel,
} from './models/hardware.js';
export { buildAmmo, buildBreech, buildCannonPatch, buildGunPlate, buildLoader, buildScrapPlate, buildShell, buildTornPlate } from './models/mounts.js';
export { buildWingModel } from './models/wing.js';
export { buildCarrierModel, buildCableModel, buildHookModel } from './models/carrier.js';
export { buildHoldshipModel, buildRampModel } from './models/holdship.js';
export { buildPlatformModel, buildPlatformClampsModel } from './models/platform.js';
export { buildMechArmsModel, buildPistolModel } from './models/viewmodel.js';
export { buildMechHullModel, buildMechLegsModel } from './models/hull.js';
export { buildMechGunModel } from './models/guns.js';
export { buildEchoModel } from './models/echo.js';
export { createChunkGeometry, createFlameTexture, createBirdGeometry } from './models/sprites.js';
export { buildGunshipModel } from './models/gunship.js';
export { buildBomberModel, buildFighterModel } from './models/strikeplanes.js';
export { buildShipModel, shipLights } from './models/ship.js';
