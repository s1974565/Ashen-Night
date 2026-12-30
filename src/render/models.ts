// Procedural models: a merged body geometry (lit, smooth-shaded PBR with per-vertex roughness, metalness, wet clearcoat and
// weak-point weight) plus a merged glow geometry (unlit, blooms). Model space: +X forward, +Y up, ground at y = 0.
//
// The build… functions are step generators (core/tasks.ts): a builder first lists its parts (cheap), then the kit makes,
// places and merges them one by one, yielding in between, so even the largest model never holds the page up.
export { bodiesOf, buildEnemyModel, buildScuteModel } from '../models/swarm.ts';
export { buildBaseModel, BASE_PARTS } from './models/base.ts';
export { buildAllyModel } from './models/robots.ts';
export {
  buildSentryBase, buildSentryHead, buildSentryBarrels, buildCannonBarrel, buildCannonBase, buildCannonTurret, buildTownGunBase, buildTownGunHead,
  buildPodModel, buildStationModel,
} from './models/hardware.ts';
export { buildAmmo, buildBreech, buildCannonPatch, buildGunPlate, buildLoader, buildScrapPlate, buildShell, buildTornPlate } from './models/mounts.ts';
export { buildWingModel } from './models/wing.ts';
export { buildCarrierModel, buildCableModel, buildHookModel } from './models/carrier.ts';
export { buildHoldshipModel, buildRampModel } from './models/holdship.ts';
export { buildPlatformModel, buildPlatformClampsModel } from './models/platform.ts';
export { buildMechArmsModel, buildPistolModel } from './models/viewmodel.ts';
export { buildMechHullModel, buildMechLegsModel } from './models/hull.ts';
export { buildMechGunModel } from './models/guns.ts';
export { buildEchoModel } from './models/echo.ts';
export { createChunkGeometry, createFlameTexture, createBirdGeometry } from './models/sprites.ts';
export { buildGunshipModel } from './models/gunship.ts';
export { buildBomberModel, buildFighterModel } from './models/strikeplanes.ts';
export { buildShipModel, shipLights } from './models/ship.ts';
