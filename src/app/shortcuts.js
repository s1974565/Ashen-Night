// Address-bar shortcuts for trying things out: ?night=N, ?skirmish=biome[:weather[:time[:size]]], ?defence[=difficulty] or
// ?breach[=difficulty] (with &seed= and &weapon=).
import { DIFFICULTY, FIRST_LOADOUT, FIRST_WEAPON, MISSIONS, WEAPONS } from '../config/index.js';
import { SKIRMISH_UI, WALLED_SETUP } from '../config/ui.js';
import { ALL_ABILITIES } from '../core/campaign.js';
import { applyMissionResult } from '../story/consequences.js';

/** Salvage in hand after ?night=N, for each night before it. */
export const SHORTCUT_SALVAGE = 250;

const MAX_STEPS = 4000; // more than the story has; a loop in it must not hang the page
const WON = { won: true, structureAlive: true, linesHeld: 3, trucksSaved: 4, trucksTotal: 4, linesBroken: 3, baseDown: true };

/** Which night of the story the address asks for, or 0. */
export function nightOf(params) {
  const night = +params.get('night');
  return MISSIONS[night] ? night : 0;
}

/** Take the first choice everywhere up to `night`; onUnlock(id) for the strikes on the way. False when the story ends before it. */
export function skipTo(story, night, onUnlock) {
  for (let i = 0; i < MAX_STEPS; i++) {
    const { kind, choices, tags } = story.next();
    if (kind === 'end') return false;
    if (kind === 'choices') {
      story.choose(choices[0].index);
      continue;
    }
    if (tags.unlock) onUnlock(tags.unlock);
    if (+tags.mission === night) return true;
    if (tags.mission) applyMissionResult(+tags.mission, story, WON);
  }
  return false;
}

/** What the free modes read from the address: the ground, and the main gun taken along. The mech knows everything and has no upgrades. */
function kitOf(params) {
  const weapon = params.get('weapon');
  return { seed: +params.get('seed') || 1, weapon: WEAPONS[weapon] ? weapon : FIRST_WEAPON, loadout: FIRST_LOADOUT, upgrades: {}, strikeLevels: {},
    abilities: ALL_ABILITIES };
}

/** The free-play setup the address describes, or null. */
export function skirmishOf(params) {
  const spec = params.get('skirmish');
  if (!spec) return null;
  const { settlement, ...defaults } = SKIRMISH_UI.defaults;
  const [biome, weather = defaults.weather, time = defaults.time, size = defaults.size] = spec.split(':');
  return { ...kitOf(params), skirmish: { biome, settlement, size, weather, time }, difficulty: SKIRMISH_UI.difficulty };
}

/** Reads the setup of a walled battle (its mission id is the name in the address), or null. */
const walledOf = (id) => (params) => {
  const difficulty = params.get(id);
  if (difficulty === null) return null;
  return { ...kitOf(params), difficulty: DIFFICULTY[difficulty] ? difficulty : WALLED_SETUP.difficulty };
};
export const defenceOf = walledOf('defence'), breachOf = walledOf('breach');
