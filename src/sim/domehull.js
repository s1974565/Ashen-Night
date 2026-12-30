// The strength of an energy dome, one rule for the player's (sim/domes.js) and the swarm's (sim/shields.js): what hits it wears it, and as soon as the fire on it lets up for DOME_HULL.rest s
// it slowly comes back, unless it is one that never does. One that is spent is gone for good.
// A dome: {x, y, r, h, ground (core/dome.js), hp, maxHp, most (what it can come back to), hitAt (when it was last hit), mends}.
import { DOME_HULL as D } from '../config/index.js';
import { heightAt } from './terrain.js';

export const makeDome = (world, { x, y, r, h, hp, mends = true }) => ({ x, y, r, h, ground: heightAt(world.map, x, y), hp, maxHp: hp, most: hp, hitAt: -Infinity, mends });

/** Share of its strength that is left. */
export const domeLeft = ({ hp, maxHp }) => hp / maxHp;

/** `amount` off it. Returns whether that was the last of it. */
export function wearHull(world, dome, amount) {
  dome.hp = Math.max(0, dome.hp - amount);
  dome.hitAt = world.time;
  return dome.hp <= 0;
}

/** One step of all domes that stand. */
export function mendDomes(world, dt) {
  const mend = (dome) => {
    if (dome?.mends && dome.hp < dome.most && world.time - dome.hitAt >= D.rest) dome.hp = Math.min(dome.most, dome.hp + dome.maxHp * D.mend * dt);
  };
  world.domes.forEach(mend);
  for (const { shield } of world.shielded) mend(shield);
}
