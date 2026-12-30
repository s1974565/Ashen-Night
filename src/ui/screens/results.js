// What a battle came to: one sheet for a night of the story and an endless run.
import { BREACH, MISSIONS, WEAPONS } from '../../config/index.js';
import { clock } from '../../core/text.js';
import { T } from '../../text/index.js';
import { h } from '../dom.js';
import { optionLabel, recordEndless } from '../skirmish.js';
import { resultSheet } from './resultsheet.js';

const percent = (n) => `${n}%`;
const parts = (n) => `+${n.toLocaleString()}`;

/** "2 / 3" with a mark for each. */
const tally = (label, n, of) => ({ label, text: `${n} / ${of}`, marks: Array.from({ length: of }, (_, i) => +(i < n)), bad: !n });
const held = ({ time }, mission, words) => ({ label: words.survived, count: time, format: clock });

/** The figure a battle was about, by mission.objective. */
const OUTCOMES = {
  rampart: (res, mission, words) => (res.structureAlive
    ? held(res, mission, words)
    : { label: T.structures.refuge.name, text: words.collapsed, marks: [0], bad: true }), // what the night was lost with
  endless: held,
  defend: ({ structureAlive, structureHp: hp, evacuated, stationStands }, mission, words) => (stationStands
    ? { label: words.evacuated, count: evacuated, format: words.persons, bad: !structureAlive }
    : structureAlive
    ? { label: words.building, count: Math.max(1, Math.round(hp * 100)), format: percent, marks: [hp] }
    : { label: words.buildingLost, text: words.collapsed, marks: [0], bad: true }),
  nests: (res, { nests }, words) => tally(words.nests, nests, nests), // the night is not won before
  lines: ({ linesHeld }, { recipe }, words) => tally(words.lines, linesHeld, recipe.special.stronghold.lines.length),
  breach: ({ linesBroken, baseDown }, mission, words) => (linesBroken === BREACH.lines.length && !baseDown
    ? { label: words.base, text: words.baseStands, bad: true } // all walls are down and it is lost: the base is what was missing
    : tally(words.walls, linesBroken, BREACH.lines.length)),
  convoy: ({ trucksSaved, trucksTotal }, mission, words) => tally(words.trucks, trucksSaved, trucksTotal),
  finale: (res, mission, words) => ({ label: words.boss, text: words.bossDown }),
};
const outcome = (res, mission) => ({ ...OUTCOMES[mission.objective](res, mission, T.screens.results), main: true });

/** id: 'won' | 'half' | 'extracted' */
const verdictOf = (id) => ({ text: T.screens.results[id], look: id === 'half' ? 'half' : undefined });

const kills = (res) => ({ label: T.screens.results.kills, count: res.kills });

/** The score, with the run to compare it with: the best so far, or the one that was just beaten. */
function score(points, { isNew, previous, best }) {
  const other = isNew ? previous : best, words = T.screens.results;
  const than = other && `${isNew ? words.previous : words.best} ${T.screens.points(other.score.toLocaleString())} · ${clock(other.time)}`;
  return { label: words.score, count: points, tag: isNew && words.newRecord, than };
}

/** Rows about the fight. What did not happen has no row. */
const fightRows = ({ strikes, ejects, killsBy = {}, allyLosses, peopleLost, leftBehind }, words = T.screens.results) => [
  [words.leftBehind, leftBehind, words.persons],
  [words.strikes, strikes], [words.byStrikes, killsBy.strike], [words.byTurrets, killsBy.sentry], [words.byAllies, killsBy.ally],
  [words.byEscorts, killsBy.wing], [words.lostAllies, allyLosses, words.machines], [words.people, peopleLost, words.persons], [words.ejects, ejects, words.times],
].filter(([, n]) => n).map(([label, n, format = String]) => [label, format(n.toLocaleString())]);

const timeRow = ({ time }, objective) => [T.screens.results[objective === 'lines' || objective === 'defend' ? 'survived' : 'time'], clock(time)];

/** The base behind the walls of a breakthrough, once it is down. */
const baseRows = ({ baseDown }, words = T.screens.results) => (baseDown ? [[words.base, words.baseDown]] : []);

/** calm(): whether figures stand still from the start. */
export function createResults(kit, calm) {
  const show = (content) => resultSheet(kit, calm(), content);

  return {
    /** An endless run is over: its record is stored here. setup is what skirmish() resolved. Resolves 'retry' (same place) | 'setup' | 'menu'. */
    endlessResults(res, { biome, code, name, weapon }) {
      const record = recordEndless(biome, { score: res.score, time: res.time, kills: res.kills, code, name, at: Date.now() }), words = T.screens.results;
      return show({
        verdict: res.extracted && verdictOf('extracted'),
        place: name || words.endless,
        about: [T.screens.freePlay, optionLabel('biome', biome), WEAPONS[weapon]?.name, T.screens.fail[res.ownFault]],
        figures: [outcome(res, MISSIONS.skirmish), score(res.score, record), { label: words.wave, count: res.wave }],
        lists: [{ rows: [
          [words.kills, res.kills.toLocaleString()],
          ...[[words.wrecked, res.wrecked], [words.caches, res.caches]].filter(([, n]) => n),
          ...fightRows(res),
        ] }],
        foot: h('div', { class: 'seed-share' }, h('span', { class: 'muted' }, T.screens.free.code), h('b', {}, code),
          kit.button(words.copy, () => kit.copy(code, T.screens.free.copied))),
        choices: [[words.samePlace, 'retry'], [words.setup, 'setup'], [T.screens.toTitle, 'menu']],
      });
    },

    /** A night of the story was won. replay: it was played again, and its parts are not kept. */
    results(res, missionId, replay = false) {
      const mission = MISSIONS[missionId], main = outcome(res, mission), words = T.screens.results;
      const time = mission.objective === 'rampart' ? [] : [timeRow(res, mission.objective)];
      const ledger = res.parts.filter((p) => p.amount).map((p) => [p.label, parts(p.amount)]);
      return show({
        verdict: verdictOf(main.bad ? 'half' : 'won'),
        place: mission.title,
        figures: [main, kills(res), ...(replay ? [] : [{ label: words.gained, count: res.salvage, format: parts, look: 'gain' }])],
        lists: [
          { title: words.fight, rows: [...time, ...baseRows(res), ...fightRows(res)] },
          { title: words.ledger, rows: replay ? [] : ledger, look: 'gain' },
        ],
        choices: [[T.screens.next]],
      });
    },
  };
}
