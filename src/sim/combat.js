// The front door of the damage rules shared by every system (./combat/*).
export { aimSpot, armorOf, canHurt, contactAt, getsThrough, hitFactor, penetration, reachAt, softSpot } from './combat/armor.js';
export { bodyMiddle, spawnBullet, updateBullets } from './combat/bullets.js';
export { ignite, smoulder } from './combat/burning.js';
export { blowShell, damageAlly, damageEnemy, damageStructure, fellEnemy, hurtPlayer, killEnemy } from './combat/damage.js';
export { blastObstacles, explode, hitObstacle, updatePendingBlasts, wreckObstacle } from './combat/explosions.js';
