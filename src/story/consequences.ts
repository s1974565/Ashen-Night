// The bridge between story and combat: story variables shape missions, mission results feed the story.
import { FINALE, MISSIONS, STORY_EFFECTS, TOWN_SENTRY } from '../config/index.ts';
import { scaled } from '../core/battle/heads.ts';
import { nthOf } from '../core/campaign/progress.ts';
import { isShort, reserveFor } from '../core/campaign/reserve.ts';
import { T } from '../text/index.ts';
import type { MissionMods as Mods } from '../core/campaign/progress.ts';
import type { StoryReader, Variable } from './story.ts';

export type Facts = Record<string, Variable> & {
  defended: string; n2_held: boolean; gates_held: number; saved: number; guns_lost: string;
};
type ReadFacts = { get(name: string): Variable };
interface Result {
  won: boolean; gunsLost?: string[]; structureAlive?: boolean; peopleLost?: number; peopleStruck?: number;
  linesHeld?: number; parts?: { id: string }[]; trucksSaved?: number; trucksTotal?: number; machinesLeft?: Record<string, number>;
}
type Words = typeof T.screens.mods;

const heldBuilding = (story: ReadFacts, id: string) => story.get('defended') === id && story.get('n2_held');

/** Machines the people of the lower village got running again: nobody you saved fights. */
const salvaged = (story: ReadFacts) => Math.max(0, Number(story.get('saved')) | 0) * STORY_EFFECTS.salvagedPerTruck;

/** Who of the player's side came back from the sixth night, big ones first: [[type, the variable that says how many]]. */
const BACK: [string, string][] = FINALE.returned.order.map((type) => [type, `${type}s_left`]);

/** World mods by night, from the story state. Nights that nothing before them changes are left out. From the third on `cityDark` is added: half of the city has no light. */
const MODS: Record<number, (story: ReadFacts) => Mods> = {
  2: (story) => ({ defendTarget: String(story.get('defended') || 'clinic') }),
  5: (story) => ({
    trucks: heldBuilding(story, 'clinic') ? MISSIONS[5].trucks : STORY_EFFECTS.stationLost.trucks,
    ...(Number(story.get('gates_held')) >= STORY_EFFECTS.frontGate.held && { frontGate: true, spawnMult: STORY_EFFECTS.frontGate.spawnMult }),
  }),
  6: (story) => ({ escort: salvaged(story) }),
  7: (story) => ({
    returned: Object.fromEntries(BACK.map(([type, name]) => [type, Number(story.get(name))])), // they fight again (sim/director/returned.ts)
    ...(heldBuilding(story, 'generator') && { townSentries: true, ...STORY_EFFECTS.powerHeld }),
    gunsLost: String(story.get('guns_lost')).split(' ').filter(Boolean), // by post; what was lost on the first night has been patched up (sim/director/mounts.ts)
    echo: true, // Crane has it aboard, and it sings (sim/director/lullaby.ts)
  }),
};

/** The variables the missions read, in the order they are stored in a replay. */
export function factsOf(story: ReadFacts): Facts {
  const facts: Facts = {
    defended: String(story.get('defended')),
    n2_held: Boolean(story.get('n2_held')),
    gates_held: Number(story.get('gates_held')),
    saved: Number(story.get('saved')),
    guns_lost: String(story.get('guns_lost')),
  };
  for (const [, name] of BACK) facts[name] = story.get(name);
  return facts;
}

/** Mission modifiers for night `id` from the current story state. */
export const missionModsFromStory = (id: number, story: ReadFacts) => ({ ...MODS[id]?.(story), ...(nthOf(id) > 2 && !heldBuilding(story, 'generator') && { cityDark: true }) });

/** What a night's result leaves in the story, besides whether it was won. */
const RESULTS: Record<number, (result: Result) => Record<string, Variable>> = {
  1: (result) => ({ guns_lost: (result.gunsLost ?? []).join(' ') }),
  2: (result) => ({ n2_held: !!result.structureAlive, people_lost: Number(result.peopleLost) > 0, people_struck: Number(result.peopleStruck) > 0 }),
  4: (result) => ({ gates_held: Number(result.linesHeld) | 0, giant_down: !!result.parts?.some(({ id }) => id === 'giant') }),
  5: (result) => ({ saved: Number(result.trucksSaved) | 0, trucks_total: Number(result.trucksTotal) | 0 }),
  6: ({ machinesLeft: left = {} }) => ({
    ...Object.fromEntries(BACK.map(([type, name]) => [name, left[type] ?? 0])),
    came_back: BACK.reduce((sum, [type]) => sum + (left[type] ?? 0), 0), reserve_sent: isShort(left)
  }),
};

/** Write a mission's outcome into story variables. */
export function applyMissionResult(id: number, story: StoryReader, result: Result) {
  story.set('won', !!result.won);
  for (const [name, value] of Object.entries(RESULTS[id]?.(result) ?? {})) story.set(name, value);
}

/** [[id, the deed, all that came of it for this mission]], also with nothing, and what the ship adds where few came back. by: the player's setting of the numbers. */
function deedsOf(mods: Mods, { deeds, gains, returned }: Words, by: number) {
  const allies: Record<string, { name: string }> = T.allies;
  const machines = (force: Record<string, number> | undefined) => BACK.map(([type]) => force && force[type] > 0 && returned(allies[type].name, scaled(force[type], by)));
  const deedsById: [string, string, (string | false | 0 | undefined)[]][] = [
    ['survivors', deeds.survivors, machines(mods.returned)],
    ['reserve', deeds.reserve, machines(mods.returned && reserveFor(mods.returned))],
    ['gates', deeds.frontGate, [mods.frontGate && gains.frontGate]],
    ['trucks', mods.escort === undefined ? '' : deeds.trucks(mods.escort / STORY_EFFECTS.salvagedPerTruck),
      [mods.escort && mods.escort > 0 && gains.escort(scaled(mods.escort, by))]],
    ['power', deeds.power, [mods.walkers && gains.walkers(scaled(mods.walkers, by)), mods.townSentries && gains.townSentries(TOWN_SENTRY.offsets.length)]],
  ];
  return deedsById.map(([id, deed, all]): [string, string, string[]] => [id, deed, all.filter((gain): gain is string => !!gain)]);
}

/** What the player's deeds on the nights before bring for this mission, as [the deed, what came of it], a line each (T.screens.mods): what helps, and only as far as the goals do not say it for themselves. */
export const describeMods = (mods: Mods, words = T.screens.mods, by = 1) => deedsOf(mods, words, by).filter(([, , gains]) => gains.length).map(([, deed, gains]) => [deed, gains.join(', ')]);

/** What one row of the results that can be picked (story/results.ts) brings, in words, '' for nothing: also what the ship adds where few came back, what the story itself keeps for the night, and what its goals say. */
export function gainOf(row: string, mods: Mods, by = 1, words = T.screens.mods) {
  const all = deedsOf(mods, words, by);
  const gains = all.find(([id]) => id === row)?.[2] ?? [];
  if (row === 'station' && mods.trucks !== undefined) gains.push(words.gains.trucks(mods.trucks));
  const reserve = all.find(([id]) => id === 'reserve');
  const extra = row === 'survivors' && reserve?.[2].length && reserve[1] + ': ' + reserve[2].join(', ');
  return [gains.join(', '), extra].filter(Boolean).join(' · ');
}
