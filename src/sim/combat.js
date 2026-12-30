// The front door of the damage rules shared by every system (./combat/*).
export { armorOf, canHurt, hitFactor, penetration } from './combat/armor.js';
export { getsThrough, markOn, meetAt, partAimedAt, spotFrom } from './combat/meet.js';
export { buildShapes } from './combat/aims.js';
export { spawnBullet, updateBullets } from './combat/bullets.js';
export { blowShell, breakable, damageAlly, damageEnemy, damageSentry, damageStructure, endSentry, fellEnemy, hurtPlayer, killEnemy } from './combat/damage.js';
export { damageTrains, onTheLine } from './combat/trains.js';
export { blastObstacles, explode, hitObstacle, updateEmbers, updatePendingBlasts, wreckObstacle } from './combat/explosions.js';
export { burnOurs, createOwnFire, sitesOf, tellOwnFire } from './combat/ownfire.js';
export { hullOf, mendPlates, platesFor } from './combat/plates.js';
export { heavyOne, placeOf, sweepTide, take, thickest, tideAt } from './combat/tidal.js';
export { growScutes, scuteAngle, scuteToward, scutesLeft } from './combat/scutes.js';
export { eachFoot, roomUnder } from './combat/shapes.js';
