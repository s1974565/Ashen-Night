import type { World } from '../types.ts';
// What a battle comes to: the free-play score and the outcome handed back to the story.
import { ENDLESS } from '../../config/index.ts';
import { breachBonus, breachDone } from './breach.ts';
import { defenceBonus, linesHeld } from './defence.ts';
import { exodusHeld, stillWaiting } from './exodus.ts';
import { gunsLost } from './mounts.ts';
import { survivors } from './returned.ts';
import { salvageParts } from '../salvage.ts';

const extracted = (world: World) => world.extract?.state === 'done';

/** Score multiplier for an extraction at the current wave. */
export function extractMult(world: World) {
  const EXTRACT = ENDLESS.extract;
  return Math.min(EXTRACT.maxMult, EXTRACT.scoreMult + EXTRACT.perWave * Math.max(0, world.endless!.wave - EXTRACT.minWave));
}

/** Seconds survived plus kills plus side objectives and bases: the free-play score (× the extraction bonus once extracted). */
export function endlessScore(world: World) {
  const base = Math.round(world.stats.kills * (world.mission.worth ?? 1)) + Math.floor(world.time) + world.stats.sideScore
    + (world.defence ? defenceBonus(world) : 0) + (world.breach ? breachBonus(world, world.breach) : 0);
  return extracted(world) ? Math.round(base * extractMult(world)) : base;
}

/**
 * Mission outcome handed back to the story. `place`: what free play records it under; `parts`: where the salvage came from [{id, label,
 * amount}], adding up to `salvage`.
 */
export function missionResult(world: World) {
  const structure = world.structures[0], { stats } = world, parts = salvageParts(world);
  return {
    won: world.status === 'won' || !!world.after,
    place: { biome: world.map.biome, name: world.map.name },
    time: Math.round(world.after?.at ?? world.time), // looking around does not count
    kills: stats.kills,
    killsBy: { ...stats.killsBy },
    salvage: parts.reduce((sum, point) => sum + point.amount, 0),
    parts,
    structureAlive: structure ? structure.hp > 0 && exodusHeld(world) : true,
    structureHp: structure ? structure.hp / structure.maxHp : 1,
    trucksSaved: world.trucks.filter((truck) => truck.state === 'arrived').length,
    trucksTotal: world.convoy ? world.convoy.total : 0,
    ejects: stats.ejects,
    allyLosses: stats.allyLosses,
    ...(world.exodus && { evacuated: world.exodus.gone, evacuatedTonight: world.exodus.tonight, leftBehind: stillWaiting(world), stationStands: structure.hp > 0 }),
    peopleLost: stats.peopleLost, // of those one can lose (people.ts, residents.ts), and of them by the player's strikes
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
    ...(world.breach && { linesBroken: world.breach.index, baseDown: breachDone(world), machinesLeft: survivors(world) }),
    ...(world.endless && { endless: true, wave: world.endless.wave, extracted: extracted(world),
      scoreMult: extracted(world) ? extractMult(world) : 1, perks: { ...world.perks } }),
  };
}
