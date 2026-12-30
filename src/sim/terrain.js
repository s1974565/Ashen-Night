// Battlefield ground and obstacles, one import for the rest of the game: height and surface grids, collision and sight,
// destruction, and the finishing pass of a generated map. The parts are in terrain/.
export { deckOf, deckOver, makeDeck } from './terrain/decks.js';
export { feetAt, groundAt, heightAt, landAt, navCostAt, sampleGrid, stepMaterial, surfaceAt, terrainSpeed, unevenness, waterAt } from './terrain/ground.js';
export { changesSince, nearList, obstacleById } from './terrain/obstacles.js';
export { footing, lineOfSight, obstaclesNear, onBrow, openGround, overlapsObstacle, resolveObstacles, shotBlocked, vitalUnder, walledOff } from './terrain/collision.js';
export { coverOn, landsAt } from './terrain/cover.js';
export { wallBetween, wallsAround } from './terrain/walls.js';
export { crushObstacles, damageObstacle, damageObstacles, goesOff, raiseCamp, smashes, stowCamps } from './terrain/destruction.js';
export { carveBreach, laySlabs } from './terrain/breach.js';
export { breachAt, isBroken, onSlabs } from './terrain/slabs.js';
export { finalizeMap, finalizeMapSteps, rasterize, rasterizeRegion, reachable } from './terrain/walkable.js';
