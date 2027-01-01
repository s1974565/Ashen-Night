import type { Triple, Position, Target, TargetKind, Enemy, Hazard, World, AttackShape } from '../types.ts';
import type { Structure } from '../director.ts';
import type { Point } from '../../core/math.ts';
// Only the foot of the beam burns. It stops at the first dome, wall or ground on the ray from the mouth.
import { ENEMIES, ENEMY_AI as AI } from '../../config/index.ts';
import { clamp, dist2, lerp } from '../../core/math.ts';
import { damageStructure, hitObstacle } from '../combat.ts';
import { domeOnPath, wearDome } from '../domes.ts';
import { coverOn, heightAt } from '../terrain.ts';
import { applyStrike, blast, gatesUnder, sheltered } from './attacks.ts';

const HULLS = new Set(['site', 'sentry', 'wall']);

/** Is it for a thing with a hull (`at`)? Its line ends there, and its foot stays on it. */
const isForHull = ({ source, at }: Hazard) => source === 'beam' && HULLS.has(at!);

/** Does the beam of h only sweep by, so that what stands in its way takes nothing? */
const isSweep = (hazard: Hazard) => hazard.source === 'sweep';

/** The line of a beam out of the mouth of `e` (at `mouth` of its height) at a thing of the kind `at` at (x, y): from where it comes down to the height of a machine to that thing, if it has a hull, or else `past` farther along the ground. */
export function beamLine(enemy: Enemy, worldX: number, worldY: number, at: TargetKind, past: number, mouth: number) {
  const dx = worldX - enemy.x, dy = worldY - enemy.y, distance = Math.max(1, Math.hypot(dx, dy)), from = 1 - Math.min(1, AI.beamBurns / (ENEMIES[enemy.type].height * mouth)), on = HULLS.has(at!) ? 0 : past / distance;
  return { kind: 'line' as const, x: enemy.x + dx * from, y: enemy.y + dy * from, x2: worldX + dx * on, y2: worldY + dy * on, at };
}

/** How long the foot of such a beam lies on what it was aimed at, s, where nothing stops it. */
export const restOf = ({ lasts }: Hazard) => lasts * (1 - AI.beamRun);

/** The mouth it comes from: [x, y, z]. */
function mouthOf({ map }: World, { owner }: Hazard): Triple {
  const { x: worldX, y: worldY, type } = owner!;
  const { beam, height } = ENEMIES[type];
  return [worldX, worldY, heightAt(map, worldX, worldY) + height * beam!.mouth];
}

/** The place k of the way along its line, on the ground, and at its end as high as what it is for. */
function along({ map }: World, hazard: Hazard, factor: number) {
  const worldX = lerp(hazard.x, hazard.x2, factor), worldY = lerp(hazard.y, hazard.y2, factor);
  return { x: worldX, y: worldY, z: heightAt(map, worldX, worldY) + (isForHull(hazard) ? hazard.up * factor : 0) };
}

/** What stops a straight ray from the mouth of h before `end`: {x, y, z, dome?} or null. */
function stopOf(world: World, hazard: Hazard, end: Position) {
  const from = mouthOf(world, hazard), to: Triple = [end.x, end.y, end.z], met = world.domes.length ? domeOnPath(world, from, to) : null;
  const progress = coverOn(world.map, from, to, { spare: isSweep(hazard) ? hazard.w / 2 : 0 });
  hazard.from = from;
  return progress < 1 && !(met && met.u < progress) ? { x: lerp(from[0], to[0], progress), y: lerp(from[1], to[1], progress), z: lerp(from[2], to[2], progress) } : met;
}

/** Its foot goes on: after the player, slower than they walk, or along the line, on which it is at the end after the share AI.beamRun of its time where it rests there. */
function moveFoot(world: World, hazard: Hazard, dt: number) {
  if (!hazard.follow) {
    hazard.spot = along(world, hazard, clamp(hazard.burnt / (hazard.lasts * (isForHull(hazard) ? AI.beamRun : 1)), 0, 1));
    return;
  }
  const { player } = world;
  if (player.mode !== 'dropping') Object.assign(hazard, { x2: player.x, y2: player.y });
  const distance = Math.hypot(hazard.x2 - hazard.x, hazard.y2 - hazard.y), factor = distance > 0 ? Math.min(1, (hazard.follow * dt) / distance) : 1;
  hazard.spot = along(world, hazard, factor);
  Object.assign(hazard, { x: hazard.spot.x, y: hazard.spot.y, till: along(world, hazard, 1) });
}

/** Its foot has come to what it was aimed at, and nothing stops it but what stands so near to that that it belongs to it. */
const isThere = (hazard: Hazard) => isForHull(hazard) && hazard.burnt >= hazard.lasts * AI.beamRun && (!hazard.stop || (!hazard.stop.dome && dist2(hazard.stop.x, hazard.stop.y, hazard.spot.x, hazard.spot.y) < (hazard.w / 2 + AI.cover.wall) ** 2));

/** What burns under its foot: a circle, or null where a dome takes it or a sweep does not get down. */
function burning(hazard: Hazard) {
  const { stop, w: width, owner, top, from } = hazard;
  if (stop && (stop.dome || isSweep(hazard))) return null;
  const { x: worldX, y: worldY } = stop && !hazard.rests ? stop : hazard.spot;
  return { kind: 'circle', x: worldX, y: worldY, r: width / 2, owner, top, from, ox: owner!.x, oy: owner!.y };
}

function breakGate(world: World, structure: Structure, damage: number, source: string, pulse = true) {
  const amount = damage * world.diff.enemyDmg.allies;
  damageStructure(world, structure, amount);
  if (pulse) world.events.emit('gateStruck', { name: structure.name, x: structure.x, y: structure.y, share: amount / structure.maxHp, source });
}

/** The same for every gate that `shape` touches. */
export function batter(world: World, shape: AttackShape, amount: number, source = shape.source) {
  for (const structure of gatesUnder(world, shape)) breakGate(world, structure, amount, source!);
}

function firstTouch({ met }: Hazard, target: Target) {
  if (met.includes(target)) return false;
  met.push(target);
  return true;
}

function burn(world: World, hazard: Hazard, fire: AttackShape, dt: number) {
  const damage = hazard.dps * dt, { wall } = hazard, { impact } = ENEMIES[hazard.owner!.type].beam!;
  const pulse = hazard.tick <= 0;
  if (pulse) hazard.tick = AI.beamTick;
  blast(world, fire, damage, 0, (target, kind) => {
    if (sheltered(world, target, kind, fire)) return;
    const first = firstTouch(hazard, target);
    const structure = kind === 'site' && world.structures.includes(target as Structure);
    const fixed = structure || (kind === 'sentry' && target.kind === 'siege');
    const amount = (damage + (first ? impact : 0)) * (fixed ? AI.beamStructure : 1);
    if (structure && target.half) breakGate(world, target as Structure, amount, hazard.source, pulse || first);
    else applyStrike(world, target, kind, amount, fire, 0, false, pulse || first ? 'pulse' : 'silent');
  });
  if (wall && !wall.dead && hazard.rests) {
    const amount = (damage + (firstTouch(hazard, wall) ? impact : 0)) * AI.beamStructure * world.diff.enemyDmg.allies;
    hitObstacle(world, wall, amount, hazard.source, wall.x, wall.y, 'raw');
  }
}

/** Its foot leaves a trail that glows. */
function scorch(world: World, hazard: Hazard, { x: worldX, y: worldY, r: radius }: Point & { r: number }) {
  if (hazard.mark && dist2(hazard.mark.x, hazard.mark.y, worldX, worldY) < (radius * AI.beamTrail) ** 2) return;
  hazard.mark = { x: worldX, y: worldY };
  world.decals.push({ x: worldX, y: worldY, r: radius });
}

/** A beam that is only told yet shows no farther along its line than it will get. */
export function lookAlong(world: World, hazard: Hazard, dt: number) {
  hazard.look = (hazard.look ?? 0) - dt;
  if (hazard.look > 0) return;
  hazard.look = AI.cover.look;
  const end = along(world, hazard, 1);
  hazard.till = isSweep(hazard) ? end : stopOf(world, hazard, end) ?? end;
}

/** One step of a beam that burns; true while it does. */
export function fireBeam(world: World, hazard: Hazard, dt: number) {
  if (!(hazard.active > 0)) return false;
  if (!hazard.firing) Object.assign(hazard, { firing: true, burnt: 0, met: [], mark: null });
  dt = Math.min(dt, hazard.active);
  hazard.active -= dt;
  hazard.tick -= dt;
  hazard.burnt += dt;
  moveFoot(world, hazard, dt);
  hazard.stop = stopOf(world, hazard, hazard.spot);
  hazard.rests = isThere(hazard);
  const fire = burning(hazard), stop = hazard.stop;
  if (stop?.dome) wearDome(world, stop.dome, hazard.dps * dt, stop.x, stop.y, stop.z);
  if (fire) {
    if (!stop) scorch(world, hazard, fire);
    burn(world, hazard, fire, dt);
  }
  return hazard.active > 1e-9;
}
