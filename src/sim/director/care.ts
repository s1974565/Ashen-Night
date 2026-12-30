import type { World } from '../types.ts';
import type { Care, Structure, Truck } from './types.ts';
// The care people take of what they hold, a gate or a building: however many are at it, it loses no more than so much a second, so its
// fall can be seen coming; nobody mends it while the fight goes on; the player hears of one that is going (event gateWarn {name, share, x, y}).

/** What a site may lose within one second. */
const lossLimit = (structure: Structure | Truck) => structure.maxHp * structure.care!.guard;

/** Site s is held from now on. care: {guard, warnAt} (config DEFENCE); `s.guard` is what it may lose right now (damageStructure). */
export function takeCare<T extends Structure | Truck>(value: T, care: Care) {
  value.care = care;
  value.guard = lossLimit(value);
  return value;
}

/** Has the hull of `s` just come down to another of the shares at which one hears of it? s.warned: how many of them it is below. */
export function nowWarned(site: { warned: number }, share: number, warnAt: readonly number[]) {
  const before = site.warned;
  site.warned = warnAt.filter((width) => share <= width).length;
  return site.warned > before;
}

export function tend(world: World, structure: Structure | Truck, deltaTime: number) {
  const most = lossLimit(structure), { warnAt } = structure.care!;
  structure.guard = Math.min(most, structure.guard! + most * deltaTime);
  structure.calm += deltaTime;
  const share = structure.hp / structure.maxHp;
  if (nowWarned(structure, share, warnAt)) world.events.emit('gateWarn', { name: structure.name, share, x: structure.x, y: structure.y });
}
