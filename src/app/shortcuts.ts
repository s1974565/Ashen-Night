// Address-bar shortcuts for trying things out: ?night=N, ?skirmish=biome[:weather[:time[:size]]] (with &seed= and &weapon=).
import { FINALE, FIRST_LOADOUT, FIRST_WEAPON, MISSIONS, WEAPONS } from '../config/index.ts';
import { SKIRMISH_UI } from '../config/presentation/ui.ts';
import { ALL_ABILITIES } from '../core/campaign/progress.ts';
import { applyMissionResult } from '../story/consequences.ts';
import type { StoryReader } from '../story/story.ts';

/** Salvage in hand after ?night=N, for each night before it. */
export const SHORTCUT_SALVAGE = 250;

const MAX_STEPS = 4000; // more than the story has; a loop in it must not hang the page
const WON = { won: true, structureAlive: true, linesHeld: 3, trucksSaved: 6, trucksTotal: 6, linesBroken: 3, baseDown: true, machinesLeft: FINALE.returned.usual };

/** Which night of the story the address asks for, or 0. */
export function nightOf(params: URLSearchParams) {
  const night = Number(params.get('night'));
  return MISSIONS[night] ? night : 0;
}

/** Take the first choice everywhere up to `night`; onUnlock(id) for the strikes on the way. False when the story ends before it. */
export function skipTo(story: StoryReader, night: number, onUnlock: (id: string) => void) {
  for (let stepIndex = 0; stepIndex < MAX_STEPS; stepIndex++) {
    const step = story.next();
    const { kind } = step;
    if (kind === 'end') return false;
    if (kind === 'choices') {
      story.choose(step.choices[0].index);
      continue;
    }
    const { tags } = step;
    if (tags.unlock) onUnlock(tags.unlock);
    if (Number(tags.mission) === night) return true;
    if (tags.mission) applyMissionResult(+tags.mission, story, WON);
  }
  return false;
}

/** The free-play setup the address describes, or null: the ground, and the main gun taken along. The mech knows everything and has no upgrades. */
export function skirmishOf(params: URLSearchParams) {
  const spec = params.get('skirmish'), weapon = params.get('weapon');
  if (!spec) return null;
  const { settlement, ...defaults } = SKIRMISH_UI.defaults;
  const [biome, weather = defaults.weather, time = defaults.time, size = defaults.size] = spec.split(':');
  return { seed: Number(params.get('seed')) || 1, weapon: weapon && WEAPONS[weapon] ? weapon : FIRST_WEAPON, loadout: FIRST_LOADOUT, upgrades: {}, strikeLevels: {}, abilities: ALL_ABILITIES,
    skirmish: { biome, settlement, size, weather, time }, difficulty: SKIRMISH_UI.difficulty };
}
