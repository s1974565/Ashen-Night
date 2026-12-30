// What a mode beside the story remembers: its best runs by place, and the setup of the last one.
import { GAME } from '../config/index.ts';
import { load, store } from '../core/storage.ts';
import type { Campaign } from '../core/campaign/progress.ts';
import type { SkirmishOptions } from '../sim/worldgen/index.ts';

type Score = { score: number; time: number; kills: number; code: string; name?: string; at: number };
type Setup = Campaign & { options: SkirmishOptions };

/** keys: {bestKey, lastKey} of config/presentation/ui.ts RECORDS. Entries hold at least {score}. */
export function createRecords({ bestKey, lastKey }: { bestKey: string; lastKey: string }) {
  const BEST = GAME.saveKey + bestKey, LAST = GAME.saveKey + lastKey;
  return {
    /** Last setup, or null. */
    lastSetup: () => load<Setup>(LAST),
    saveSetup: (setup: Setup) => store(LAST, setup),
    /** Best entry of a place, or null. */
    best: (place: string) => load<Record<string, Score>>(BEST)?.[place] || null,
    /** Store a run's entry if it is the best of its place; returns {best (after this run), previous, isNew}. */
    record(place: string, entry: Score) {
      const all = load<Record<string, Score>>(BEST) || {}, previous = all[place] || null, isNew = !previous || entry.score > previous.score;
      if (isNew) store(BEST, { ...all, [place]: entry });
      return { best: isNew ? entry : previous, previous, isNew };
    },
  };
}
