import type { Sentry, SentryDef, World } from '../types.ts';
import type { Gun, Mount } from '../terrain.ts';
// The guns on the walls of Reedwater on both of its nights. What the first one cost is remembered (mods.gunsLost, by `post`: map.anchors.guns, map.anchors.turrets) and stands again on the last, put together from
// scrap: with less of a hull and gaps between its plates (RAMPART.patched). Nobody gives up a great gun: where a line falls back it goes on firing until the swarm has it (sentry.alone).
import { DEFENCE, EMPLACEMENTS, RAMPART } from '../../config/index.ts';
import { addSentry, endSentry } from '../sentries.ts';
import { heightAt } from '../terrain.ts';

/** On the last night: was the gun at this post lost on the first? */
const wasLost = (world: World, post: string) => !!world.map.anchors.refit && (world.mods.gunsLost ?? RAMPART.patched.usual).includes(post);

/** How a gun stands at a place on a wall of the fortress: options of addSentry. Those on a parapet (`level`: its height) look over its edge. */
export const standsAt = (world: World, { x: positionX, y: positionY, aim, up, stand, level }: Gun & {level?: number}) => ({
  aim, stand, town: true, place: world.map.name,
  ...(level === undefined ? { up } : { up: level - heightAt(world.map, positionX, positionY), brow: true })
});

function mount(world: World, def: SentryDef, place: Mount) {
  const { x: positionX, y: positionY, post } = place;
  const patched = wasLost(world, post), { hull, gaps } = RAMPART.patched;
  const sentry = addSentry(world, patched ? { ...def, hp: def.hp! * hull } : def, positionX, positionY, { ...standsAt(world, place), post, patched });
  if (patched) for (const index of gaps) if (sentry.plates[index]) sentry.plates[index].hp = 0;
  return sentry;
}

const man = (world: World, places: Mount[], def: SentryDef) => places.filter((mount) => !mount.wrecked).map((otherMount) => ({ k: otherMount.k, gun: mount(world, def, otherMount) }));

/** The great guns of a wall (0 the outer one, 1 the inner): [{k, gun}]. */
export const manGreat = (world: World, wall: number) => man(world, world.map.anchors.guns!.filter((mount) => mount.ring === wall), { ...DEFENCE.turrets.siege, hp: RAMPART.gunHp });
/** The small guns along the edge of a wall that are in order: [{k, gun}]. */
export const manTurrets = (world: World, wall: number) => man(world, world.map.anchors.turrets!.filter((mount) => mount.ring === wall), EMPLACEMENTS.turret);

/** Their line is given up: the small guns are left behind, the great ones hold on alone. */
export function giveUpGuns(guns: Sentry[]) {
  for (const sentry of guns) {
    if (sentry.kind === 'siege') sentry.alone = true;
    else endSentry(sentry, 'left');
  }
}

/** The posts of what is gone by now of the guns that the last night has a place for. */
export function gunsLost(world: World) {
  const { guns, turrets } = world.map.anchors, standing = new Set(world.sentries.filter((sentry) => !sentry.dead).map((sentry) => sentry.post));
  return [...guns!, ...turrets!.filter((mount) => mount.ring === 0)].map((mount) => mount.post).filter((post) => !standing.has(post));
}
