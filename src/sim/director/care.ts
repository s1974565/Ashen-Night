import type { World } from '../types.ts';
import type { Care, Structure, Truck } from './types.ts';

/** Damage warnings apply to all protected objectives. Only sites with a guard limit incoming damage. */
export function takeCare<T extends Structure | Truck>(value: T, care: Care) {
  value.care = care;
  if (care.guard !== undefined) value.guard = value.maxHp * care.guard;
  return value;
}

/** Has the hull of `s` just come down to another of the shares at which one hears of it? s.warned: how many of them it is below. */
export function nowWarned(site: { warned: number }, share: number, warnAt: readonly number[]) {
  const before = site.warned;
  site.warned = warnAt.filter((width) => share <= width).length;
  return site.warned > before;
}

export function tend(world: World, structure: Structure | Truck, deltaTime: number) {
  const { guard, warnAt } = structure.care!;
  if (guard !== undefined) {
    const most = structure.maxHp * guard;
    structure.guard = Math.min(most, structure.guard! + most * deltaTime);
  }
  structure.calm += deltaTime;
  const share = structure.hp / structure.maxHp;
  if (nowWarned(structure, share, warnAt)) world.events.emit('gateWarn', { name: structure.name, share, x: structure.x, y: structure.y });
}
