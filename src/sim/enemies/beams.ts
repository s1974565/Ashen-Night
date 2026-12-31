import type { Triple, Position, Target, TargetKind, Enemy, Sentry, Hazard, World, AttackSource, AttackShape, BeamVictim } from '../types.ts';
import type { Obstacle } from '../terrain.ts';
import type { Structure } from '../director.ts';
import type { Point } from '../../core/math.ts';
// The beams of the giants (hazards of kind 'line' with `active`): one straight ray from the mouth to its foot, which ends at the first thing in its way, the ground, a wall or a dome. Nothing burns but what lies under
// the foot, and that moves: along the line that was marked from one end to the other, or after the player.
// A beam h, past what hazards.ts gives it: runs (its foot goes along the line; else after the player, `follow` units/s), once (who has no hull is struck once as its foot goes over them, whatever has one burns from then on and
// has lost all of its share when the beam is over; without it both only while the foot is on them, and what stops it on its way takes nothing: a sweep), till {x, y, z}: as far along its line as it gets,
// spot {x, y, z}: where its foot would be with nothing in its way, stop {x, y, z, dome?} | null: what is, rests: its foot lies on what it was aimed at, from: its mouth.
// Its own: burnt (s it has burnt), since (s since it last took anything of what it lies on), met (whom it has struck), lit [{t, kind, all, over, left}] (what burns, kindle), mark {x, y} (its last scorch).
import { ENEMIES, ENEMY_AI as AI } from '../../config/index.ts';
import { clamp, dist2, lerp } from '../../core/math.ts';
import { damageStructure, hitObstacle } from '../combat.ts';
import { domeOnPath, dealtBy, wearDome } from '../domes.ts';
import { damageSentry, footOf, reachable } from '../sentries.ts';
import { coverOn, heightAt } from '../terrain.ts';
import { blast, gatesUnder, gunsUnder, strike } from './attacks.ts';

const HULLS = new Set(['site', 'sentry', 'wall']);

/** Is it for a thing with a hull (`at`)? Its line ends there, and its foot stays on it. */
const isForHull = ({ once, at }: Hazard) => !!once && HULLS.has(at!);

/** Does the beam of h only sweep by, so that what stands in its way takes nothing? */
const isSweep = (hazard: Hazard) => hazard.runs && !hazard.once;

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
  const { stop, w: width, owner, purse, top, from } = hazard;
  if (stop && (stop.dome || isSweep(hazard))) return null;
  const { x: worldX, y: worldY } = stop && !hazard.rests ? stop : hazard.spot;
  return { kind: 'circle', x: worldX, y: worldY, r: width / 2, owner, purse, top, from, ox: owner!.x, oy: owner!.y };
}

/** A gate loses `amount` of its hull whatever its guard says. Event gateStruck {name, x, y, share: of its hull that is gone with it, source}. */
function breakGate(world: World, structure: Structure, amount: number, source: string) {
  damageStructure(world, structure, amount, true);
  world.events.emit('gateStruck', { name: structure.name, x: structure.x, y: structure.y, share: amount / structure.maxHp, source });
}

/** The same for every gate that `shape` touches. */
export function batter(world: World, shape: AttackShape, amount: number, source = shape.source) {
  for (const structure of gatesUnder(world, shape)) breakGate(world, structure, amount, source!);
}

/** What one that burns on loses to h, by what it is: `gate` and `gun` the share for those (batter, maul), `wall` the obstacle it was aimed at, anything else what the fire does to a body like its own. */
const HARM = {
  gate: (world: World, hazard: Hazard, structure: Structure, amount: number) => { if (structure.hp > 0) breakGate(world, structure, amount, hazard.source); },
  gun: (world: World, hazard: Hazard, sentry: Sentry, amount: number) => damageSentry(world, sentry, amount, false, hazard.owner),
  wall: (world: World, hazard: Hazard, obstacle: Obstacle, amount: number) => { if (!obstacle.dead) hitObstacle(world, obstacle, amount, hazard.source, obstacle.x, obstacle.y, 'raw'); },
  site: (world: World, hazard: Hazard, structure: Structure, amount: number, fire: AttackShape) => strike(world, structure, 'site', amount, fire, 0),
  sentry: (world: World, hazard: Hazard, sentry: Sentry, amount: number, fire: AttackShape) => strike(world, sentry, 'sentry', amount, fire, 0),
};

/** From now on t burns: it loses `all` over the `over` s that the beam has left. */
function kindle(hazard: Hazard, target: Target, kind: BeamVictim, all: number, over: number) {
  if (all > 0 && !hazard.lit.some((victim) => victim.t === target && victim.kind === kind)) hazard.lit.push({ t: target, kind, all, over, left: all });
}

/** Does a turret stand so high over the giant that its beam does not get at it, though its foot lies beside it on a wall? */
const isTooHigh = (world: World, hazard: Hazard, sentry: Sentry) => !reachable(world, sentry, hazard.x, hazard.y) && footOf(world, sentry) >= hazard.top;

/** Its foot goes over whoever stands there, `left` s before it is over. */
function runOver(world: World, hazard: Hazard, fire: AttackShape, left: number, dt: number) {
  const { batter: gate, maul: gun, dps, lasts } = hazard;
  blast(world, fire, dps * dt, 0, (target, kind) => {
    if (kind === 'sentry' && isTooHigh(world, hazard, target as Sentry)) return;
    if (HARM[kind as BeamVictim]) return kindle(hazard, target, kind as BeamVictim, dps * lasts * (kind === 'site' ? AI.siteFrac : 1), left);
    if (hazard.met.includes(target)) return;
    hazard.met.push(target);
    strike(world, target, kind, dps * AI.beamPass, fire, 0);
  });
  if (gate) for (const structure of gatesUnder(world, fire)) kindle(hazard, structure, 'gate', gate, left);
  if (gun) for (const sentry of gunsUnder(world, fire)) kindle(hazard, sentry, 'gun', gun, left);
  if (gun && hazard.wall && hazard.rests) kindle(hazard, hazard.wall, 'wall', gun, left);
}

/** What lies under its foot (`fire`) or burns since that has gone over it, or the dome that takes it, loses its share. */
function burn(world: World, hazard: Hazard, fire: AttackShape | null) {
  const { stop, dps, lasts, since } = hazard, tick = AI.beamTick;
  hazard.tick = tick;
  hazard.since = 0;
  if (stop?.dome) return wearDome(world, stop.dome, dps * tick, stop.x, stop.y, stop.z, dealtBy(hazard));
  if (fire && !hazard.once) {
    blast(world, fire, dps * tick, 0);
    if (hazard.batter) batter(world, fire, (hazard.batter * tick) / lasts, hazard.source);
    if (hazard.maul) for (const sentry of gunsUnder(world, fire)) HARM.gun(world, hazard, sentry, (hazard.maul * tick) / lasts);
  }
  for (const victim of hazard.lit) {
    const amount = Math.min(victim.left, (victim.all * since) / victim.over);
    victim.left -= amount;
    if (amount > 0) (HARM[victim.kind] as (world: World, hazard: Hazard, target: Target, damage: number, fire: AttackSource) => void)(
      world, hazard, victim.t, amount, { ...hazard.spot, owner: hazard.owner, from: hazard.from }
    );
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
  if (!hazard.lit) Object.assign(hazard, { firing: true, burnt: 0, since: 0, met: [], lit: [], mark: null });
  const left = hazard.active;
  hazard.active -= dt;
  hazard.tick -= dt;
  hazard.burnt += dt;
  hazard.since += dt;
  moveFoot(world, hazard, dt);
  hazard.stop = stopOf(world, hazard, hazard.spot);
  hazard.rests = isThere(hazard);
  const fire = burning(hazard);
  if (fire && !hazard.stop) scorch(world, hazard, fire);
  if (fire && hazard.once) runOver(world, hazard, fire, left, dt);
  if (hazard.tick <= 0 || hazard.active <= 0) burn(world, hazard, fire);
  return hazard.active > 0;
}
