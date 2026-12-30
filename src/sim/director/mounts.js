// The guns on the walls of Reedwater on both of its nights. What the first one cost is remembered (mods.gunsLost, by `post`: map.anchors.guns, map.anchors.turrets) and stands again on the last, put together from
// scrap: with less of a hull and gaps between its plates (RAMPART.patched). Nobody gives up a great gun: where a line falls back it goes on firing until the swarm has it (sentry.alone).
import { DEFENCE, EMPLACEMENTS, RAMPART as R } from '../../config/index.js';
import { addSentry, endSentry } from '../sentries.js';
import { heightAt } from '../terrain.js';

/** On the last night: was the gun at this post lost on the first? */
const wasLost = (world, post) => !!world.map.anchors.refit && (world.mods.gunsLost ?? R.patched.usual).includes(post);

/** How a gun stands at a place on a wall of the fortress: options of addSentry. Those on a parapet (`level`: its height) look over its edge. */
export const standsAt = (world, { x, y, aim, up, stand, level }) => ({ aim, stand, town: true, place: world.map.name, ...(level === undefined ? { up } : { up: level - heightAt(world.map, x, y), brow: true }) });

function mount(world, def, place) {
  const { x, y, post } = place;
  const patched = wasLost(world, post), { hull, gaps } = R.patched;
  const s = addSentry(world, patched ? { ...def, hp: def.hp * hull } : def, x, y, { ...standsAt(world, place), post, patched });
  if (patched) for (const i of gaps) if (s.plates[i]) s.plates[i].hp = 0;
  return s;
}

const man = (world, places, def) => places.filter((p) => !p.wrecked).map((p) => ({ k: p.k, gun: mount(world, def, p) }));

/** The great guns of a wall (0 the outer one, 1 the inner): [{k, gun}]. */
export const manGreat = (world, wall) => man(world, world.map.anchors.guns.filter((p) => p.ring === wall), { ...DEFENCE.turrets.siege, hp: R.gunHp });
/** The small guns along the edge of a wall that are in order: [{k, gun}]. */
export const manTurrets = (world, wall) => man(world, world.map.anchors.turrets.filter((p) => p.ring === wall), EMPLACEMENTS.turret);

/** Their line is given up: the small guns are left behind, the great ones hold on alone. */
export function giveUpGuns(guns) {
  for (const s of guns) {
    if (s.kind === 'siege') s.alone = true;
    else endSentry(s, 'left');
  }
}

/** The posts of what is gone by now of the guns that the last night has a place for. */
export function gunsLost(world) {
  const { guns, turrets } = world.map.anchors, standing = new Set(world.sentries.filter((s) => !s.dead).map((s) => s.post));
  return [...guns, ...turrets.filter((p) => p.ring === 0)].map((p) => p.post).filter((post) => !standing.has(post));
}
