// Battlefield ground and obstacles, one import for the rest of the game: height and surface grids, collision and sight,
// destruction, and the finishing pass of a generated map. The parts are in terrain/.
export { deckOf, deckOver, gateEntry, makeDeck } from './terrain/decks.ts';
export { feetAt, groundAt, heightAt, landAt, navCostAt, sampleGrid, stepMaterial, surfaceAt, terrainSpeed, unevenness, waterAt } from './terrain/ground.ts';
export { changesSince, nearList, obstacleById, obstaclesNear } from './terrain/obstacles.ts';
export { clearApproach, clearSurface, footing, lineOfSight, onBrow, openGround, overlapsObstacle, resolveObstacles, shotBlocked, underFeet, vitalUnder, walledOff } from './terrain/collision.ts';
export { coverOn, landsAt } from './terrain/cover.ts';
export { wallBetween, wallsAround } from './terrain/walls.ts';
export { crushObstacles, damageObstacle, damageObstacles, goesOff, raiseCamp, smashes, stowCamps } from './terrain/destruction.ts';
export { carveBreach, laySlabs } from './terrain/breach.ts';
export { breachAt, isBroken, onSlabs } from './terrain/slabs.ts';
export { finalizeMap, finalizeMapSteps, rasterize, rasterizeRegion, reachable } from './terrain/walkable.ts';
export type {
  GameMap, GeneratedMap, Obstacle, Placed, Anchors, Grid, Layout, Deck, Zone, Cache, Pair, Box, Prop, Decor, Aim,
  WallPiece, Mount, Gun, Position, Job, Circle, WorksPlan, Pass, Plateau, Capital, Creep, Weather, Bridge, Water,
  Breach, Crown, Footprint
} from './terrain/types.ts';
