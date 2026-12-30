// What can be picked for a night from the menu: how the nights before it went, as far as this one is another for it. Pure data over the facts of the story
// (story/consequences.ts factsOf); the words are T.orders.results, the screen is ui/results.ts.
import { FINALE, STORY_EFFECTS } from '../config/index.ts';
import { gainOf, missionModsFromStory } from './consequences.ts';
import type { Facts } from './consequences.ts';

interface Row {
  options: Record<string, Partial<Facts>>;
  needs?: Record<string, string>;
  of(facts: Facts): string;
}
export type StoryResults = ReturnType<typeof createResults>;

const COMPLEX = { defended: 'generator', n2_held: true }, STATION = { defended: 'clinic', n2_held: true };
const held = (place: string) => (facts: Facts) => (facts.defended === place && facts.n2_held ? 'held' : 'lost');
const back = (left: Record<string, number>) => Object.fromEntries(FINALE.returned.order.map((type) => [`${type}s_left`, left[type] ?? 0]));

/**
 * The rows of each night, by its id: {id: {options: {name: the facts it stands for}, needs: {name: what the player must once have chosen in the story for it}, of(facts): which option that
 * is, a name of its own for what none of them says}}. The options of a row exclude each other, and rows do not depend on one another. How well a battle went needs nothing.
 */
const ROWS: Record<number, Record<string, Row>> = {
  2: { place: {
    options: { generator: { defended: 'generator' }, clinic: { defended: 'clinic' } },
    needs: { generator: 'generator', clinic: 'clinic' }, of: (facts) => facts.defended || 'clinic'
  } },
  5: {
    station: { options: { held: STATION, lost: COMPLEX }, needs: { held: 'clinic' }, of: held('clinic') },
    gates: { options: { held: { gates_held: STORY_EFFECTS.frontGate.held }, lost: { gates_held: 0 } }, of: (facts) => (facts.gates_held >= STORY_EFFECTS.frontGate.held ? 'held' : 'lost') },
  },
  6: { trucks: { options: Object.fromEntries(STORY_EFFECTS.again.trucks.map((saved) => [saved, { saved }])), of: (facts) => String(facts.saved) } },
  7: {
    survivors: {
      options: Object.fromEntries(Object.entries({ none: {}, usual: FINALE.returned.usual, many: STORY_EFFECTS.again.many }).map(([name, left]) => [name, back(left)])),
      of(facts) { return Object.keys(this.options).find((name) => Object.entries(this.options[name]).every(([fact, count]) => facts[fact] === count)) ?? 'own'; },
    },
    power: { options: { held: COMPLEX, lost: STATION }, needs: { held: 'generator' }, of: held('generator') },
  },
};

/** The facts among `facts` that a row is about. */
const share = ({ options }: Row, facts: Facts) => Object.fromEntries(Object.keys(Object.values(options)[0]).map((name) => [name, facts[name]]));

/**
 * The results a night is played with. facts: those it starts with; recorded: they are the player's own; wasChosen(choice): has the player
 * ever decided so. What a night starts with is open in any case. {mods, rows, recorded, changed, pick(row, option), restore()}:
 * by: the player's setting of the numbers. mods as of missionModsFromStory; rows: [{id, options: [{name, own, on, locked}], gain (in words)}], changed: something else than the record is picked.
 */
export function createResults(night: number, facts: Facts, recorded: boolean, wasChosen: (choice: string) => boolean = () => true, by = 1) {
  const rows = Object.entries(ROWS[night] ?? {});
  let now: Facts = { ...facts };
  return {
    recorded,
    get mods() { return missionModsFromStory(night, { get: (name) => now[name] }); },
    get changed() { return recorded && rows.some(([, row]) => row.of(now) !== row.of(facts)); },
    get rows() {
      return rows.map(([id, row]) => {
        const own = row.of(facts), on = row.of(now), names = Object.keys(row.options);
        if (!names.includes(own)) names.push(own);
        names.sort((first, second) => Number(first) - Number(second) || 0); // numbers in their order, all else as it stands
        return {
          id, gain: gainOf(id, this.mods, by),
          options: names.map((name) => ({ name, own: recorded && name === own, on: name === on, locked: name !== own && !!row.needs?.[name] && !wasChosen(row.needs[name]) }))
        };
      });
    },
    pick(id: string, name: string) {
      const row = ROWS[night][id];
      Object.assign(now, name === row.of(facts) ? share(row, facts) : row.options[name]);
    },
    restore() { now = { ...facts }; },
  };
}
