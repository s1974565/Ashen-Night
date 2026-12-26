// The bridge between story and combat: story variables shape missions, mission results feed the story.
import { MISSIONS, STORY_EFFECTS as E } from '../config/index.js';
import { T } from '../text/index.js';

const heldBuilding = (st, id) => st.get('defended') === id && st.get('n2_held');

/** Machines the people of the lower village got running again: nobody you saved fights. */
const salvaged = (st) => Math.max(0, st.get('saved') | 0) * E.salvagedPerTruck;

/** What helps on every night after the convoy. */
const lateHelp = (st) => ({
  ...(heldBuilding(st, 'clinic') && E.clinicHeld),
  ...(st.get('saved') >= E.mechanics.saved && { cooldownMult: E.mechanics.cooldownMult }),
});

/** World mods by night, from the story state. Nights that nothing before them changes are left out. */
const MODS = {
  2: (st) => ({ defendTarget: st.get('defended') || 'clinic' }),
  5: (st) => ({
    ...(st.get('bridge') === 'early' ? E.earlyBridge : { trucks: MISSIONS[5].trucks }),
    ...(st.get('gates_held') >= E.frontGate.held && { frontGate: true, spawnMult: E.frontGate.spawnMult }),
  }),
  6: (st) => ({ ...lateHelp(st), escort: st.get('escort') === 'taken' ? salvaged(st) : 0 }),
  7: (st) => ({
    ...lateHelp(st),
    ...(heldBuilding(st, 'generator') && { townSentries: true, walkers: 1 }),
    ...{ lullaby: E.lullaby, refuse: E.refuse }[st.get('final')],
    salvaged: st.get('escort') === 'taken' ? 0 : salvaged(st), // none came back from the canyon
    ...(st.get('dara') >= E.proxyFrom && { proxy: true }), // Dara runs one by remote
  }),
};

/** Mission modifiers for night `id` from the current story state. */
export const missionModsFromStory = (id, st) => MODS[id]?.(st) ?? {};

/** What a night's result leaves in the story, besides whether it was won. */
const RESULTS = {
  2: (r) => ({ n2_held: !!r.structureAlive }),
  4: (r) => ({ gates_held: r.linesHeld | 0, giant_down: !!r.parts?.some(({ id }) => id === 'giant') }),
  5: (r) => ({ saved: r.trucksSaved | 0, trucks_total: r.trucksTotal | 0 }),
};

/** Write a mission's outcome into story variables. */
export function applyMissionResult(id, st, result) {
  st.set('won', !!result.won);
  for (const [name, value] of Object.entries(RESULTS[id]?.(result) ?? {})) st.set(name, value);
}

/** Short lines on what the story changed for this mission (shown on the prep screen). */
export function describeMods(mods, words = T.screens.mods) {
  return [
    words[mods.defendTarget],
    mods.trucks && words.trucks(mods.trucks),
    mods.townSentries && words.townSentries,
    mods.pilotMult && words.pilot,
    mods.cooldownMult && words.cooldown,
    mods.bossHpMult && words.boss,
    mods.spawnMult && (mods.frontGate ? words.frontGate : words.earlyBridge),
    mods.escort && words.escort(mods.escort),
    mods.salvaged && words.salvaged(mods.salvaged),
    mods.walkers && words.walkers,
    mods.proxy && words.proxy,
  ].filter(Boolean);
}
