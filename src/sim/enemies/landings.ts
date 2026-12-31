import type { Target, TargetKind, Hazard, Dome, World, Triple } from '../types.ts';
// How the telegraphed attacks of the swarm (world.hazards) come down once their time is up: a circle with what climbs out of it, what goes on burning and what runs out from it; beams burn as beams.ts has it.
import { ENEMY_AI as AI } from '../../config/index.ts';
import { topAt } from '../../core/battle/dome.ts';
import { TAU, dist2 } from '../../core/math.ts';
import { dealtBy, domeAgainst, domeOnPath, fromOutside, wearDome, wearNear } from '../domes.ts';
import { isLob, lobPoint } from '../hazards.ts';
import { hullTop } from '../hull.ts';
import { heightAt } from '../terrain.ts';
import { blast, impactAt, strike } from './attacks.ts';
import { batter, fireBeam, lookAlong } from './beams.ts';
import { handful, roomLeft, spawnBeside } from './body.ts';

/** The ring of a stamp runs outward: whoever of the player's side it reaches on the ground is thrown, each once; a dome it reaches from outside takes the blow for those in it. True while it runs. */
function runRing(world: World, hazard: Hazard, dt: number) {
  const { speed, width, reach, damage, clear, knock } = hazard.ring!, from = hazard.r, player = world.player;
  hazard.r += speed * dt;
  const met = (target: Target) => { const distance = Math.sqrt(dist2(target.x, target.y, hazard.x, hazard.y)); return distance > from && distance <= hazard.r + width / 2; };
  const hit = (target: Target, kind: TargetKind) => {
    if (hazard.met.includes(target) || !met(target)) return;
    hazard.met.push(target);
    strike(world, target, kind, damage, hazard, knock);
  };
  for (const dome of world.domes) {
    if (hazard.met.includes(dome) || Math.sqrt(dist2(dome.x, dome.y, hazard.x, hazard.y)) > hazard.r + dome.r) continue;
    hazard.met.push(dome);
    if (fromOutside(dome, hazard)) wearNear(world, dome, damage, hazard.x, hazard.y, dealtBy(hazard));
  }
  if (player.mode !== 'dropping' && player.z < clear) hit(player, 'player');
  for (const ally of world.allies) if (!ally.dead) hit(ally, 'ally');
  return hazard.r < reach;
}

/** Its shell held machines: they climb out where it burst. */
function hatch(world: World, { x: worldX, y: worldY, r: radius, brood }: Hazard) {
  for (let index = Math.min(handful(world, brood!.count), roomLeft(world)); index > 0; index--) {
    const angle = world.rng.next() * TAU, distance = world.rng.next() * radius;
    spawnBeside(world, brood!.type, worldX + Math.cos(angle) * distance, worldY + Math.sin(angle) * distance, { emerge: AI.hatch });
  }
}

function burstOn(world: World, hazard: Hazard, dome: Dome, x: number, y: number, z: number) {
  wearDome(world, dome, hazard.damage, x, y, z, dealtBy(hazard));
  world.events.emit('impact', { x, y, r: hazard.r, source: hazard.source, lift: z - heightAt(world.map, x, y) });
}

const arcStart: Triple = [0, 0, 0], arcEnd: Triple = [0, 0, 0];

/** A circle comes down; true unless a dome stopped it. batter: hull that a gate in it loses, whatever its guard says; brood: what climbs out; ring: what runs out from there. */
function land(world: World, hazard: Hazard) {
  const dome = domeAgainst(world, hazard.x, hazard.y, hazard);
  if (dome) {
    burstOn(world, hazard, dome, hazard.x, hazard.y, topAt(dome, Math.hypot(hazard.x - dome.x, hazard.y - dome.y)));
    return false;
  }
  impactAt(world, hazard, hazard.damage, AI.areaKnock, hazard.source, hazard.ox === undefined ? 0 : hullTop(world, hazard.x, hazard.y));
  if (hazard.batter) batter(world, hazard, hazard.batter);
  if (hazard.brood && !world.dawn) hatch(world, hazard);
  return true;
}

/** Ground that burns where something has come down hurts whoever stands in it; true while it does. */
function burnOn(world: World, hazard: Hazard, dt: number) {
  if (!(hazard.active > 0)) return false;
  hazard.firing = true;
  hazard.active -= dt;
  hazard.tick -= dt;
  if (hazard.tick <= 0) {
    hazard.tick = AI.beamTick;
    blast(world, hazard, hazard.dps * AI.beamTick, 0);
  }
  return hazard.active > 0;
}

/** Telegraphed attacks resolve when their timer runs out; an attacker's own telegraph vanishes if it dies. */
export function updateHazards(world: World, dt: number) {
  const list = world.hazards;
  let written = 0;
  for (let index = 0; index < list.length; index++) {
    const hazard = list[index];
    if (hazard.owner && hazard.owner.dead) continue;
    if (world.domes.length && hazard.t > 0 && !hazard.visualOnly && hazard.kind === 'circle' && isLob(hazard)) {
      lobPoint(world, hazard, 1 - hazard.t / hazard.total, arcStart);
      lobPoint(world, hazard, 1 - Math.max(0, hazard.t - dt) / hazard.total, arcEnd);
      const hit = domeOnPath(world, arcStart, arcEnd, hazard);
      if (hit) {
        burstOn(world, hazard, hit.dome, hit.x, hit.y, hit.z);
        continue;
      }
    }
    hazard.t -= dt;
    if (hazard.t > 0) {
      if (hazard.owner && hazard.active && !hazard.visualOnly) lookAlong(world, hazard, dt);
      list[written++] = hazard;
      continue;
    }
    if (hazard.visualOnly) continue;
    if (hazard.kind === 'ring') {
      if (runRing(world, hazard, dt)) list[written++] = hazard;
      continue;
    }
    if (hazard.kind === 'circle' && !hazard.firing && !land(world, hazard)) continue;
    if (hazard.ring) {
      Object.assign(hazard, { kind: 'ring', firing: true, met: [], owner: null });
      list[written++] = hazard;
      continue;
    }
    if (hazard.kind === 'circle' ? burnOn(world, hazard, dt) : fireBeam(world, hazard, dt)) list[written++] = hazard;
  }
  list.length = written;
}
