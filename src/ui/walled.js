// The two walled battles beside the story, for their screens: the remembered setup and the record.
import { BREACH, DEFENCE, DIFFICULTY, MISSIONS } from '../config/index.js';
import { RECORDS } from '../config/ui.js';
import { T } from '../text/index.js';
import { createRecords } from './records.js';

const PLACE = 'pass'; // each has one place, so one record

/** By mission id. lines: how many walls; done(result): how many of them count for the player. */
const BATTLES = {
  defence: { lines: DEFENCE.lines.length, done: ({ linesHeld }) => linesHeld },
  breach: { lines: BREACH.lines.length, done: ({ linesBroken }) => linesBroken },
};

/** One of the two: {title, brief, setups {last(), save(setup)}, best(), nameOf(best), record(result, difficulty)}. */
export function walledBattle(id) {
  const { lines, done } = BATTLES[id], { title, brief } = MISSIONS[id], records = createRecords(RECORDS[id]);
  /** "2/3": walls that were held, or broken through. */
  const wallsText = (result) => `${done(result)}/${lines}`;
  return {
    title, brief,
    setups: { last: records.lastSetup, save: records.saveSetup },
    /** Best run {score, time, kills, won, difficulty, walls ("2/3"), at}, or null. */
    best: () => records.best(PLACE),
    /** What a best run was like: its difficulty and walls. One from before 0.14 has a `name` with both in Korean, of which the walls are kept. */
    nameOf: ({ difficulty, walls, name = '' }) => [DIFFICULTY[difficulty]?.label, `${T.screens.walls[id]} ${walls ?? name.split(' ').pop()}`].filter(Boolean).join(' · '),
    /** Store a finished run (missionResult); returns {best (after this run), previous, isNew}. */
    record(result, difficulty) {
      const { score, time, kills, won } = result;
      return records.record(PLACE, { score, time, kills, won, difficulty, walls: wallsText(result), at: Date.now() });
    },
  };
}
