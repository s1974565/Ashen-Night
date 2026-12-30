import type { DomeHull, World, DomeSpec } from './types.ts';
// The strength of an energy dome, one rule for the player's (sim/domes.ts) and the swarm's (sim/shields.ts): what hits it wears it, and as soon as the fire on it lets up for DOME_HULL.rest s
// it slowly comes back, unless it is one that never does. One that is spent is gone for good.
// A dome: {x, y, r, h, ground (core/battle/dome.ts), hp, maxHp, most (what it can come back to), hitAt (when it was last hit), mends}.
import { DOME_HULL as D } from '../config/index.ts';
import { heightAt } from './terrain.ts';

export const makeDome = (world: World, { x: worldX, y: worldY, r: radius, h: height, hp, mends = true }: DomeSpec): DomeHull => ({
  x: worldX, y: worldY, r: radius, h: height, ground: heightAt(world.map, worldX, worldY), hp, maxHp: hp,
  most: hp, hitAt: -Infinity, mends
});

/** Share of its strength that is left. */
export const domeLeft = ({ hp, maxHp }: DomeHull) => hp / maxHp;

/** `amount` off it. Returns whether that was the last of it. */
export function wearHull(world: World, dome: DomeHull, amount: number) {
  dome.hp = Math.max(0, dome.hp - amount);
  dome.hitAt = world.time;
  return dome.hp <= 0;
}

/** One step of all domes that stand. */
export function mendDomes(world: World, dt: number) {
  const mend = (dome: DomeHull | null) => {
    if (dome?.mends && dome.hp < dome.most && world.time - dome.hitAt >= D.rest) dome.hp = Math.min(dome.most, dome.hp + dome.maxHp * D.mend * dt);
  };
  world.domes.forEach(mend);
  for (const { shield } of world.shielded) mend(shield);
}
