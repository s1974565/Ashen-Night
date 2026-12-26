// Battlefield ground and obstacles, one import for the rest of the game: height and surface grids, collision and sight,
// destruction, and the finishing pass of a generated map. The parts are in terrain/.
export { heightAt, navCostAt, sampleGrid, stepMaterial, surfaceAt, terrainSpeed } from './terrain/ground.js';
export { changesSince, obstacleById } from './terrain/obstacles.js';
export { footing, lineOfSight, obstaclesNear, openGround, overlapsObstacle, resolveObstacles, shotBlocked } from './terrain/collision.js';
export { crushObstacles, damageObstacle, damageObstacles, raiseCamp, stowCamps } from './terrain/destruction.js';
export { finalizeMap, finalizeMapSteps, rasterize, rasterizeRegion, reachable } from './terrain/walkable.js';
