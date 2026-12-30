// Picking a stored story up again. The state of a save fits only the very text it was made with (its `print`). When a line has been mended
// since, that state is not loaded: what was decided is copied, and the reading goes on after the night that was read last.
import { NIGHT_ORDER } from '../config/index.ts';
import { unlockStrike, nightAfter, nthOf } from '../core/campaign/progress.ts';
import type { Campaign } from '../core/campaign/progress.ts';
import type { StoryReader, Variable } from './story.ts';

/** A number that is another one for any other text of the story. */
export function printOf(stories: object) {
  let print = 0;
  for (const character of JSON.stringify(stories)) print = (Math.imul(print, 31) + character.charCodeAt(0)) | 0;
  return print;
}

/** The night whose line an ink save has read last, about to begin or won since; 0 before the first. */
const nightIn = (storyState: string) => +(/\^mission:(\d)/.exec(storyState)?.[1] ?? 0);

/** The night a stored campaign goes on with; one past the last when all are won. */
export function nightAhead({ pendingMission, storyState }: Campaign) {
  const last = storyState ? nightIn(storyState) : 0;
  return pendingMission ?? (last ? nightAfter(last) : NIGHT_ORDER[0]) ?? NIGHT_ORDER.length + 1;
}

/** Puts a new `story`, whose text has this `print`, where the stored campaign left it. A night that is about to begin is played before the reading goes on. */
export function resumeStory(story: StoryReader, campaign: Campaign, print: number) {
  const { storyState } = campaign;
  if (!storyState) throw new Error('Saved campaign has no story state');
  if (campaign.print === print) return story.load(storyState);
  const last = nightIn(storyState), { variablesState = {} }: { variablesState?: Record<string, Variable> } = JSON.parse(storyState);
  for (const [name, value] of Object.entries(variablesState)) if (story.has(name)) story.set(name, typeof value === 'string' ? value.replace(/^\^/, '') : value); // ink marks strings with a ^
  if (last && nthOf(last) >= nthOf(4)) unlockStrike(campaign, 'sunlance'); // the day that hands it out is not read again
  story.goTo(!last ? 'prologue' : nightAfter(last) ? `after${last}` : 'ending');
}
