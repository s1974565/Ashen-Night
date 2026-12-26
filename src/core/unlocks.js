// Which ways to play are open: the modes beside the story once it has been finished.
import { GAME } from '../config/index.js';
import { RECORDS } from '../config/ui.js';
import { load, store } from './storage.js';

const FINISHED = GAME.saveKey + RECORDS.finishedKey;
const MODE_RECORDS = [RECORDS, RECORDS.defence, RECORDS.breach].map(({ bestKey }) => GAME.saveKey + bestKey);

let finished = false; // in this visit, for a page that may not store anything

/** Remember for good that the story has been finished. */
export function markFinished() {
  finished = true;
  store(FINISHED, true);
}

/** Open after a finished story, for whoever has a record in one of the modes from before, and by the switch in the settings. */
export const modesOpen = ({ allModes }) => !!(allModes || finished || load(FINISHED) || load(GAME.saveKey)?.finished || MODE_RECORDS.some(load));
