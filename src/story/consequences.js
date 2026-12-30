// The bridge between story and combat: story variables shape missions, mission results feed the story.
import { FINALE, MISSIONS, STORY_EFFECTS as E, TOWN_SENTRY } from '../config/index.js';
import { scaled } from '../core/heads.js';
import { nthOf } from '../core/nights.js';
import { isShort, reserveFor } from '../core/reserve.js';
import { T } from '../text/index.js';

const heldBuilding = (st, id) => st.get('defended') === id && st.get('n2_held');

/** Machines the people of the lower village got running again: nobody you saved fights. */
const salvaged = (st) => Math.max(0, st.get('saved') | 0) * E.salvagedPerTruck;

/** Who of the player's side came back from the sixth night, big ones first: [[type, the variable that says how many]]. */
const BACK = FINALE.returned.order.map((type) => [type, `${type}s_left`]);

/** World mods by night, from the story state. Nights that nothing before them changes are left out. From the third on `cityDark` is added: half of the city has no light. */
const MODS = {
  2: (st) => ({ defendTarget: st.get('defended') || 'clinic' }),
  5: (st) => ({
    trucks: heldBuilding(st, 'clinic') ? MISSIONS[5].trucks : E.stationLost.trucks,
    ...(st.get('gates_held') >= E.frontGate.held && { frontGate: true, spawnMult: E.frontGate.spawnMult }),
  }),
  6: (st) => ({ escort: salvaged(st) }),
  7: (st) => ({
    returned: Object.fromEntries(BACK.map(([type, name]) => [type, st.get(name)])), // they fight again (sim/director/returned.js)
    ...(heldBuilding(st, 'generator') && { townSentries: true, ...E.powerHeld }),
    gunsLost: st.get('guns_lost').split(' ').filter(Boolean), // by post; what was lost on the first night has been patched up (sim/director/mounts.js)
    echo: true, // Crane has it aboard, and it sings (sim/director/lullaby.js)
  }),
};

/** What the mods of all nights are made of: the variables of the story they read. */
const FACTS = ['defended', 'n2_held', 'gates_held', 'saved', 'guns_lost', ...BACK.map(([, name]) => name)];

/** How the story stands, as plain data that can be stored. */
export const factsOf = (st) => Object.fromEntries(FACTS.map((name) => [name, st.get(name)]));

/** Mission modifiers for night `id` from the current story state. */
export const missionModsFromStory = (id, st) => ({ ...MODS[id]?.(st), ...(nthOf(id) > 2 && !heldBuilding(st, 'generator') && { cityDark: true }) });

/** What a night's result leaves in the story, besides whether it was won. */
const RESULTS = {
  1: (r) => ({ guns_lost: (r.gunsLost ?? []).join(' ') }),
  2: (r) => ({ n2_held: !!r.structureAlive, people_lost: r.peopleLost > 0, people_struck: r.peopleStruck > 0 }),
  4: (r) => ({ gates_held: r.linesHeld | 0, giant_down: !!r.parts?.some(({ id }) => id === 'giant') }),
  5: (r) => ({ saved: r.trucksSaved | 0, trucks_total: r.trucksTotal | 0 }),
  6: ({ machinesLeft: left = {} }) => ({ ...Object.fromEntries(BACK.map(([type, name]) => [name, left[type] ?? 0])), came_back: BACK.reduce((sum, [type]) => sum + (left[type] ?? 0), 0), reserve_sent: isShort(left) }),
};

/** Write a mission's outcome into story variables. */
export function applyMissionResult(id, st, result) {
  st.set('won', !!result.won);
  for (const [name, value] of Object.entries(RESULTS[id]?.(result) ?? {})) st.set(name, value);
}

/** [[id, the deed, all that came of it for this mission]], also with nothing, and what the ship adds where few came back. by: the player's setting of the numbers. */
function deedsOf(mods, { deeds, gains, returned }, by) {
  const machines = (force) => BACK.map(([type]) => force?.[type] > 0 && returned(T.allies[type].name, scaled(force[type], by)));
  return [
    ['survivors', deeds.survivors, machines(mods.returned)],
    ['reserve', deeds.reserve, machines(mods.returned && reserveFor(mods.returned))],
    ['gates', deeds.frontGate, [mods.frontGate && gains.frontGate]],
    ['trucks', deeds.trucks(mods.escort / E.salvagedPerTruck), [mods.escort > 0 && gains.escort(scaled(mods.escort, by))]],
    ['power', deeds.power, [mods.walkers && gains.walkers(scaled(mods.walkers, by)), mods.townSentries && gains.townSentries(TOWN_SENTRY.offsets.length)]],
  ].map(([id, deed, all]) => [id, deed, all.filter(Boolean)]);
}

/** What the player's deeds on the nights before bring for this mission, as [the deed, what came of it], a line each (T.screens.mods): what helps, and only as far as the goals do not say it for themselves. */
export const describeMods = (mods, words = T.screens.mods, by = 1) => deedsOf(mods, words, by).filter(([, , gains]) => gains.length).map(([, deed, gains]) => [deed, gains.join(', ')]);

/** What one row of the results that can be picked (story/results.js) brings, in words, '' for nothing: also what the ship adds where few came back, what the story itself keeps for the night, and what its goals say. */
export function gainOf(row, mods, by = 1, words = T.screens.mods) {
  const all = deedsOf(mods, words, by), gains = all.find(([id]) => id === row)?.[2] ?? [], [, ship, reserve] = all.find(([id]) => id === 'reserve');
  if (row === 'station') gains.push(words.gains.trucks(mods.trucks));
  return [gains.join(', '), row === 'survivors' && reserve.length && `${ship}: ${reserve.join(', ')}`].filter(Boolean).join(' · ');
}
