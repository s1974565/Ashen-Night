// Picking a stored story up again. A save of an earlier edition (five nights, before the gates and the breakthrough) knows other
// knots, so its state is not loaded: what it decided is copied, and the reading goes on at the matching place of today's story.

/** The edition of story.ink, stored with a campaign. Goes up when knots a save may stand in are renamed or change their meaning. */
export const STORY_EDITION = 2;

/** A campaign is stored when a night is about to begin and once it is won. Where each night of the first edition leaves its reader today: */
const BEFORE = {
  1: { path: 'after1', pending: 1 },
  2: { path: 'after2', pending: 2 },
  3: { path: 'after3', pending: 3 },
  4: { path: 'after3.night4_brief', pending: null }, // the convoy: the gates come first
  5: { path: 'after5.night6_brief', pending: null }, // the last one: the breakthrough comes first
};
/** Its nights that have another number today, all others keep theirs; 6 stands for "all five are won". */
const RENUMBERED = { 5: 6, 6: 8 };
const WON = { 1: 'after1', 2: 'after2', 3: 'after3', 4: 'after5', 5: 'ending' };

/** The values of an ink save's variables, strings without the mark ink stores them with; lists and the like are left out. */
function variablesIn(state) {
  const plain = (v) => (typeof v === 'string' ? v.replace(/^\^/, '') : v);
  return Object.entries(state.variablesState ?? {}).filter(([, v]) => typeof v !== 'object').map(([name, v]) => [name, plain(v)]);
}

/** The night whose line an ink save has read last, or undefined. */
const nightIn = (stateJson) => /\^mission:(\d)/.exec(stateJson)?.[1];

function placeOf({ storyState, pendingMission }) {
  return BEFORE[pendingMission] ?? { path: WON[nightIn(storyState)] ?? 'prologue', pending: null };
}

/** The night a stored campaign goes on with; one past the last when all are won. */
export function nightAhead({ edition, pendingMission, storyState }) {
  const night = pendingMission ?? +(nightIn(storyState) ?? 0) + 1;
  return edition === STORY_EDITION ? night : RENUMBERED[night] ?? night;
}

/** Puts a new `story` where the restored campaign left it, and the campaign's pending night with it. */
export function resumeStory(story, campaign) {
  const { storyState } = campaign;
  if (campaign.edition === STORY_EDITION) return story.load(storyState);
  for (const [name, value] of variablesIn(JSON.parse(storyState))) if (story.has(name)) story.set(name, value);
  const { path, pending } = placeOf(campaign);
  story.goTo(path);
  campaign.pendingMission = pending;
}
