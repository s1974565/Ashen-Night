// Which ways to play are open: the modes beside the story once it has been finished, and for a night from the menu what the player has once chosen in the story.
// Both are kept apart from the campaign: a new one takes nothing away.
import { GAME, TRIAL } from '../config/index.js';
import { RECORDS } from '../config/ui.js';
import { load, store } from './storage.js';

const FINISHED = GAME.saveKey + RECORDS.finishedKey, CHOSEN = GAME.saveKey + RECORDS.chosenKey;

// in this visit, for a page that may not store anything
let finished = false;
const chosen = new Set();

/** Remember for good that the story has been finished. */
export function markFinished() {
  finished = true;
  store(FINISHED, true);
}

export const storyFinished = () => finished || !!load(FINISHED);

/** Open after a finished story, by the switch in the settings, and always on the trial page. */
export const modesOpen = ({ allModes }) => !!TRIAL || allModes || storyFinished();

const allChosen = () => new Set([...chosen, ...(load(CHOSEN) ?? [])]);

/** Remember for good what the story says that the player decided: the place defended on the second night. */
export function noteChoices({ defended }) {
  if (defended) chosen.add(defended);
  store(CHOSEN, [...allChosen()]);
}

/** Has the player ever chosen this in the story? On the trial page all is open. */
export const wasChosen = (choice) => !!TRIAL || allChosen().has(choice);
