// Nights of a finished story to play again: each with the mech and the changes the story made to it when it was last begun, or, where
// none is remembered, with what a player usually has by then.
import { GAME } from '../config/index.js';
import { RECORDS } from '../config/ui.js';
import { newCampaign, restoreCampaign, unlockStrike } from '../core/campaign.js';
import { load, store } from '../core/storage.js';
import { missionModsFromStory } from '../story/consequences.js';
import { createStory } from '../story/story.js';
import { SHORTCUT_SALVAGE, skipTo } from './shortcuts.js';

const KEY = GAME.saveKey + RECORDS.replayKey;

/** Remember how a night is begun: the campaign without the place in the story, and the mission modifiers. */
export function keepNight(night, campaign, mods) {
  store(KEY, { ...load(KEY), [night]: { campaign: { ...campaign, storyState: null, pendingMission: null }, mods } });
}

/** {campaign, mods} to play a night with again. storyJson: the compiled story, read up to that night when nothing is remembered. */
export function nightAgain(night, storyJson) {
  const kept = load(KEY)?.[night];
  if (kept) return { campaign: restoreCampaign(kept.campaign), mods: kept.mods };
  const campaign = newCampaign('normal'), story = createStory(storyJson);
  campaign.salvage = SHORTCUT_SALVAGE * (night - 1);
  skipTo(story, night, (id) => unlockStrike(campaign, id));
  return { campaign, mods: missionModsFromStory(night, story) };
}
