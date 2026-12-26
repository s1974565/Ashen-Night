// The two walled battles beside the story, for their screens: words of the results, the remembered setup and the record.
import { BREACH, DEFENCE, DIFFICULTY, MISSIONS } from '../config/index.js';
import { RECORDS } from '../config/ui.js';
import { createRecords } from './records.js';

const PLACE = 'pass'; // each has one place, so one record

/**
 * By mission id. lines: how many walls; done(result): how many of them count for the player; walls: what the record calls them;
 * results: {won, lost (headings), count (the figure in the middle), time}.
 */
const BATTLES = {
  defence: {
    lines: DEFENCE.lines.length, done: ({ linesHeld }) => linesHeld, walls: '방어선',
    results: { won: '동이 텄다', lost: '새벽에 닿지 못했다', count: '지킨 방어선', time: '버틴 시간' },
  },
  breach: {
    lines: BREACH.lines.length, done: ({ linesBroken }) => linesBroken, walls: '방어벽',
    results: { won: '길을 뚫었다', lost: '뚫지 못했다', count: '뚫은 방어벽', time: '걸린 시간' },
  },
};

/** One of the two: {title, brief, results (texts), setups {last(), save(setup)}, best(), wallsText(result), record(result, difficulty)}. */
export function walledBattle(id) {
  const { lines, done, walls, results } = BATTLES[id], { title, brief } = MISSIONS[id], records = createRecords(RECORDS[id]);
  /** "2/3": walls that were held, or broken through. */
  const wallsText = (result) => `${done(result)}/${lines}`;
  return {
    title, brief, results, wallsText,
    setups: { last: records.lastSetup, save: records.saveSetup },
    /** Best run {score, time, kills, won, name (difficulty and walls), at}, or null. */
    best: () => records.best(PLACE),
    /** Store a finished run (missionResult); returns {best (after this run), previous, isNew}. */
    record(result, difficulty) {
      const { score, time, kills, won } = result;
      return records.record(PLACE, { score, time, kills, won, name: `${DIFFICULTY[difficulty].label} · ${walls} ${wallsText(result)}`, at: Date.now() });
    },
  };
}
