// What a battle comes to: the free-play score and the outcome handed back to the story.
import { ENDLESS } from '../../config/index.js';
import { breachBonus, breachDone, linesBroken } from './breach.js';
import { defenceBonus, linesHeld } from './defence.js';
import { exodusHeld, stillWaiting } from './exodus.js';
import { gunsLost } from './mounts.js';
import { survivors } from './returned.js';
import { salvageParts } from '../salvage.js';

const extracted = (world) => world.extract?.state === 'done';

/** Score multiplier for an extraction at the current wave. */
export function extractMult(world) {
  const X = ENDLESS.extract;
  return Math.min(X.maxMult, X.scoreMult + X.perWave * Math.max(0, world.endless.wave - X.minWave));
}

/** Seconds survived plus kills plus side objectives and bases: the free-play score (× the extraction bonus once extracted). */
export function endlessScore(world) {
  const base = Math.round(world.stats.kills * (world.mission.worth ?? 1)) + Math.floor(world.time) + world.stats.sideScore
    + (world.defence ? defenceBonus(world) : 0) + (world.breach ? breachBonus(world) : 0);
  return extracted(world) ? Math.round(base * extractMult(world)) : base;
}

/**
 * Mission outcome handed back to the story. `place`: what free play records it under; `parts`: where the salvage came from [{id, label,
 * amount}], adding up to `salvage`.
 */
export function missionResult(world) {
  const s = world.structures[0], { stats } = world, parts = salvageParts(world);
  return {
    won: world.status === 'won' || !!world.after,
    place: { biome: world.map.biome, name: world.map.name },
    time: Math.round(world.after?.at ?? world.time), // looking around does not count
    kills: stats.kills,
    killsBy: { ...stats.killsBy },
    salvage: parts.reduce((sum, p) => sum + p.amount, 0),
    parts,
    structureAlive: s ? s.hp > 0 && exodusHeld(world) : true,
    structureHp: s ? s.hp / s.maxHp : 1,
    trucksSaved: world.trucks.filter((t) => t.state === 'arrived').length,
    trucksTotal: world.convoy ? world.convoy.total : 0,
    ejects: stats.ejects,
    allyLosses: stats.allyLosses,
    ...(world.exodus && { evacuated: world.exodus.gone, evacuatedTonight: world.exodus.tonight, leftBehind: stillWaiting(world), stationStands: s.hp > 0 }),
    peopleLost: stats.peopleLost, // of those one can lose (people.js, residents.js), and of them by the player's strikes
    peopleStruck: stats.peopleStruck,
    lost: world.lost,
    ownFault: world.status !== 'lost' ? null : world.lostBy === 'own' ? 'own' : world.lostBy === null && world.ownFire.site ? 'ownSite' : null, // the night was lost to the player's own fire: the pilot, or what was to be held
    strikes: stats.strikesCalled,
    wrecked: stats.wrecked,
    caches: stats.caches,
    score: endlessScore(world),
    sides: stats.sides,
    bases: stats.bases,
    ...(world.defence && { linesHeld: linesHeld(world) }),
    ...(world.rampart && { gunsLost: gunsLost(world) }),
    ...(world.breach && { linesBroken: linesBroken(world), baseDown: breachDone(world), machinesLeft: survivors(world) }),
    ...(world.endless && { endless: true, wave: world.endless.wave, extracted: extracted(world),
      scoreMult: extracted(world) ? extractMult(world) : 1, perks: { ...world.perks } }),
  };
}
