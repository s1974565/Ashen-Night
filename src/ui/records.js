// What a mode beside the story remembers: its best runs by place, and the setup of the last one.
import { GAME } from '../config/index.js';
import { load, store } from '../core/storage.js';

/** keys: {bestKey, lastKey} of config/ui.js RECORDS. Entries hold at least {score}. */
export function createRecords({ bestKey, lastKey }) {
  const BEST = GAME.saveKey + bestKey, LAST = GAME.saveKey + lastKey;
  return {
    /** Last setup, or null. */
    lastSetup: () => load(LAST),
    saveSetup: (setup) => store(LAST, setup),
    /** Best entry of a place, or null. */
    best: (place) => load(BEST)?.[place] || null,
    /** Store a run's entry if it is the best of its place; returns {best (after this run), previous, isNew}. */
    record(place, entry) {
      const all = load(BEST) || {}, previous = all[place] || null, isNew = !previous || entry.score > previous.score;
      if (isNew) store(BEST, { ...all, [place]: entry });
      return { best: isNew ? entry : previous, previous, isNew };
    },
  };
}
