// The front door of the damage rules shared by every system (./combat/*).
export { armorOf, canHurt, hitFactor, penetration } from './combat/armor.ts';
export { weakBlast } from './combat/blast.ts';
export { getsThrough, markOn, meetAt, partAimedAt, spotFrom } from './combat/meet.ts';
export { buildShapes } from './combat/aims.ts';
export { spawnBullet, updateBullets } from './combat/bullets.ts';
export { blowShell, breakable, damageAlly, damageEnemy, damageSentry, damageStructure, endSentry, fellEnemy, hurtPlayer, killEnemy } from './combat/damage.ts';
export { damageTrains, onTheLine } from './combat/trains.ts';
export { blastObstacles, explode, hitObstacle, updateEmbers, updatePendingBlasts, wreckObstacle } from './combat/explosions.ts';
export { burnOurs, createOwnFire, sitesOf, tellOwnFire } from './combat/ownfire.ts';
export { hullOf, mendPlates, platesFor } from './combat/plates.ts';
export { heavyOne, placeOf, sweepTide, take, thickest, tideAt } from './combat/tidal.ts';
export { growScutes, hitScute, scuteAngle, scuteToward, scutesLeft } from './combat/scutes.ts';
export { eachFoot, roomUnder } from './combat/shapes.ts';
