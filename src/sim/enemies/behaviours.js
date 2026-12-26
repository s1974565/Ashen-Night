// Which behaviour drives each machine: (world, e, def, dt), true if it moved the body itself.
import { bomber, chase, flyer, leaper, mine } from './fodder.js';
import { giant } from './giant.js';
import { mortar, reaver, spitter, thorn } from './gunners.js';
import { boss, charger, spawner } from './heavies.js';

/** It only stands there and burns. */
const stand = () => false;

export const BEHAVIOUR = {
  mite: chase, beetle: chase, leaper, spitter, bomber, charger, flyer, reaver, mortar, thorn, mine, furnace: stand,
  brood: spawner, nest: spawner, colossus: boss, massif: giant,
};
