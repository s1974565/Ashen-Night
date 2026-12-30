// Nights of a finished story to play again: each with the mech and the facts of the story that it was last begun with, or, where none
// are remembered, with the strikes the story has given by then and the first answer to all it asks. The parts to spend are the free modes' (withFreeParts).
import { GAME } from '../config/index.js';
import { RECORDS } from '../config/ui.js';
import { newCampaign, unlockStrike, withFreeParts } from '../core/campaign.js';
import { load, store } from '../core/storage.js';
import { wasChosen } from '../core/unlocks.js';
import { factsOf } from '../story/consequences.js';
import { createResults } from '../story/results.js';
import { createStory } from '../story/story.js';
import { skipTo } from './shortcuts.js';

const KEY = GAME.saveKey + RECORDS.replayKey;

/** Remember how a night is begun: the campaign without the place in the story, and how the story stands (factsOf), or null where it is not the story that begins it: then what it stood like is kept. */
export function keepNight(night, campaign, facts = null) {
  const kept = load(KEY);
  store(KEY, { ...kept, [night]: { campaign: { ...campaign, storyState: null, pendingMission: null }, facts: facts ?? kept?.[night]?.facts ?? null } });
}

/** {campaign, results (createResults)} to play a night with again. storyJson: the compiled story, read up to that night for what is not remembered. by: as in createResults. */
export function nightAgain(night, storyJson, by) {
  const kept = load(KEY)?.[night], fresh = newCampaign('normal'), story = createStory(storyJson);
  if (!kept?.facts) skipTo(story, night, (id) => unlockStrike(fresh, id));
  return { campaign: withFreeParts(kept?.campaign ?? fresh), results: createResults(night, kept?.facts ?? factsOf(story), !!kept?.facts, wasChosen, by) };
}
