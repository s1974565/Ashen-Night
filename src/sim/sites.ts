import type { Enemy, World, SiteSpec } from './types.ts';
import type { Gate, Structure, Truck } from './director.ts';
import type { Point } from '../core/math.ts';
// The things the swarm is after (world.structures, and the carriers of world.trucks): what kind each is, where it can be touched, and which of them it may go for.
// Most are round. A gate (`half` set) is a wall, `radius` thick (core/world/gate.ts).
import { DEFENCE, ENEMIES } from '../config/index.ts';
import { alongGate, behindGate } from '../core/world/gate.ts';
import { deckOf } from './terrain.ts';

const { lip: LIP, rail: RAIL } = DEFENCE.barrage;

/**
 * Put a site on the map. hp is before the wall upgrade. A sealed one cannot be hurt and nobody goes for it. line: which of the player's lines a gate belongs to.
 */
export function addSite(world: World, { kind, name, x: worldX, y: worldY, radius, hp, half = 0, rot = 0, sealed = false, line = 0 }: SiteSpec) {
  const site = { kind, name, x: worldX, y: worldY, radius, half, rot, line, hp, maxHp: hp, flash: 0, sealed, calm: 0, warned: 0 };
  world.structures.push(site);
  return site;
}

/** Can the swarm go for it? */
export const standing = (structure: Structure) => structure.hp > 0 && !structure.sealed;

/** Is a carrier of the convoy (world.trucks) under way, and whole? */
export const underWay = (truck: Truck) => truck.state === 'driving' && truck.hp > 0;

/** While no gate of a wall of the swarm's has lost its shield (world.frontier), nobody on the player's side gets past it, through the air neither: push body `b` (radius r) back in front of it. */
export function heldAtFrontier(world: World, end: Point, radius: number) {
  if (world.frontier !== null) end.y = Math.max(end.y, world.frontier + radius);
}

/** Does the swarm still hold this gate, in a wall that was broken through at another one? */
export const stillHeld = (world: World, gate: Gate) => !gate.dead && gate.line < world.breach!.index;
/** Is there a way through this wall of the swarm's: a gate without its shield? */
export const hasWay = ({ gates }: { gates: Gate[] }) => gates.some((gate) => !gate.shield);
/** The gates that a shield closes in walls that have a way through elsewhere. */
export const shutGates = (world: World) => world.breach!.lines.filter(hasWay).flatMap(({ gates }) => gates.filter((gate) => gate.shield));

/** Push body `b` (radius r) out of gate `s`, back to the side it is on; true if it was in there. */
function pushOut(structure: Structure, end: Point, radius: number) {
  const behind = behindGate(structure, end.x, end.y), reach = structure.radius + radius;
  if (Math.abs(behind) >= reach || Math.abs(alongGate(structure, end.x, end.y)) >= structure.half + radius) return false;
  const back = (behind < 0 ? -reach : reach) - behind;
  end.x -= Math.sin(structure.rot) * back;
  end.y += Math.cos(structure.rot) * back;
  return true;
}

/** Is that place, or the player, outside the doors that are shut now? Nobody comes for anyone there. */
export function shutOut({ defence, player }: World, point: Point = player) {
  if (defence?.phase !== 'hold') return false;
  const { sites } = defence.stands[defence.index], structure = sites.reduce((otherStructure, nearbySite) => (Math.abs(nearbySite.x - point.x) < Math.abs(otherStructure.x - point.x) ? nearbySite : otherStructure));
  return !!structure.door && behindGate(structure, point.x, point.y) < 0;
}

/** A flood door that is down stops everybody on the player's side (world.structures that are a `door`) whose feet, `feet` high as the ground is, are not over the rail of its bridge: they stay on it or before its foot. */
export function heldAtDoor(world: World, end: Point, radius: number, feet = -Infinity) {
  for (const structure of world.structures) {
    if (!structure.door || structure.open || structure.hp <= 0 || feet >= deckOf(world.map, structure)!.top + RAIL) continue;
    const behind = behindGate(structure, end.x, end.y);
    if (behind >= LIP || behind <= -(structure.radius + radius) || Math.abs(alongGate(structure, end.x, end.y)) >= structure.half + radius) continue;
    const back = (behind < -4 ? -(structure.radius + radius) : LIP) - behind;
    end.x -= Math.sin(structure.rot) * back;
    end.y += Math.cos(structure.rot) * back;
  }
}

/** Does machine e slip under door `s`, which hangs half way (sim/director/defence.ts run), while there is room for one more (`leak`)? Once it is under there nothing holds it. */
function slips(structure: Structure, enemy: Enemy) {
  if (enemy.under === structure) return true;
  if (!(structure.leak! >= 1) || ENEMIES[enemy.type].height > DEFENCE.fallBack.under || Math.abs(behindGate(structure, enemy.x, enemy.y)) >= structure.radius + ENEMIES[enemy.type].radius || Math.abs(alongGate(structure, enemy.x, enemy.y)) >= structure.half) return false;
  structure.leak!--;
  enemy.under = structure;
  return true;
}

/** A gate lets the player's side through but no machine on the ground: push machine `e` (radius r) back out; returns the gate it ran into, or null. */
export function heldAtGate(world: World, enemy: Enemy, radius: number) {
  for (const structure of world.structures) {
    if (structure.half && structure.hp > 0 && !slips(structure, enemy) && pushOut(structure, enemy, radius)) return structure;
  }
  return null;
}
