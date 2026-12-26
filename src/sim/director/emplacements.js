// The guns of the settlements (map.emplacements, config/emplacements.js) go into service when the night begins.
import { EMPLACEMENTS } from '../../config/index.js';
import { addSentry } from '../sentries.js';

export function manEmplacements(world) {
  for (const { x, y, aim, place } of world.map.emplacements ?? []) addSentry(world, EMPLACEMENTS.gun, x, y, { aim, town: true, place });
}
