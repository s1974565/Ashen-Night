// Nights of a finished story to play again: each with the mech and the facts of the story that it was last begun with, or, where none
// are remembered, with the strikes the story has given by then and the first answer to all it asks. The parts to spend are the free modes' (withFreeParts).
import { GAME } from '../config/index.ts';
import { RECORDS } from '../config/presentation/ui.ts';
import { newCampaign, unlockStrike, withFreeParts } from '../core/campaign/progress.ts';
import { load, store } from '../core/storage.ts';
import { wasChosen } from '../core/campaign/unlocks.ts';
import { factsOf } from '../story/consequences.ts';
import { createResults } from '../story/results.ts';
import { createStory } from '../story/story.ts';
import { skipTo } from './shortcuts.ts';
import type { Facts } from '../story/consequences.ts';
import type { Campaign } from '../core/campaign/progress.ts';

type Replays = Record<number, { campaign: Campaign; facts: Facts | null }>;

const KEY = GAME.saveKey + RECORDS.replayKey;

/** Remember how a night is begun: the campaign without the place in the story, and how the story stands (factsOf), or null where it is not the story that begins it: then what it stood like is kept. */
export function keepNight(night: number, campaign: Campaign, facts: Facts | null = null) {
  const kept = load<Replays>(KEY);
  store(KEY, { ...kept, [night]: { campaign: { ...campaign, storyState: null, pendingMission: null }, facts: facts ?? kept?.[night]?.facts ?? null } });
}

/** {campaign, results (createResults)} to play a night with again. storyJson: the compiled story, read up to that night for what is not remembered. by: as in createResults. */
export function nightAgain(night: number, storyJson: object, by: number) {
  const kept = load<Replays>(KEY)?.[night], fresh = newCampaign('normal'), story = createStory(storyJson);
  if (!kept?.facts) skipTo(story, night, (id) => unlockStrike(fresh, id));
  return { campaign: withFreeParts(kept?.campaign ?? fresh), results: createResults(night, kept?.facts ?? factsOf(story), !!kept?.facts, wasChosen, by) };
}
