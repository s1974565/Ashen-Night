// Which kinds of the swarm the player has met, in whatever battle: nothing on the screens speaks of one before. Kept beside the saves, for as long as one story
// runs: a new one begins among strangers.
import { GAME } from '../config/index.js';
import { FOES, FOE_KIN, RECORDS } from '../config/ui.js';
import { nthOf } from '../core/nights.js';
import { forget, loadList, store } from '../core/storage.js';
import { storyFinished } from '../core/unlocks.js';

const KEY = GAME.saveKey + RECORDS.metKey;
let known = null; // read once

const all = () => (known ??= new Set(loadList(KEY)));

/** A machine of this type has been met; false when that is nothing new. */
export function meet(type) {
  const foe = FOE_KIN[type] ?? type;
  if (!FOES[foe] || all().has(foe)) return false;
  all().add(foe);
  store(KEY, [...all()]);
  return true;
}

/** A new story begins. */
export function forgetMet() {
  known = new Set();
  forget(KEY);
}

/**
 * The ids of FOES that the player knows: those met, and those of the nights that lie behind. night: the one of the running story that is ahead; without it, for a free mode
 * or a night played again, all of them once the story has been finished.
 */
export function metFoes(night = null) {
  const reached = night !== null ? nthOf(night) : storyFinished() ? Infinity : 0;
  return Object.keys(FOES).filter((foe) => all().has(foe) || nthOf(FOES[foe]) < reached);
}
