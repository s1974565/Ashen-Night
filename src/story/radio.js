// In-mission radio chatter and tutorial hints without their words: who speaks in which colour, when, and what a mission says in its own way.
// The words are in text/<language>/radio.js (T.radio), read whenever a line is said. A line there is [speaker id, words].
import { T } from '../text/index.js';

/** Speaker colours shared by the HUD radio and the story view; the names shown are T.speakers. */
export const SPEAKERS = { moru: '#7fd1ff', crane: '#ffe066', dara: '#ffb347', yuna: '#8ff5e8', echo: '#c9b8ff', sol: '#e6f3ff', hajin: '#b9d98c' };
/** The id of a speaker whose name T.speakers has; undefined for anybody else. */
export const speakerId = (name) => Object.keys(T.speakers).find((id) => T.speakers[id] === name);
/** Radio colour for an allied machine speaking under its own call sign. */
export const SPEAKER_ALLY = '#9ccfe0';

/** When the lines of T.radio.timed are said, in the same order: { t }, or { before } counted back from dawn. None is said after dawn. */
export const RADIO_TIMES = {
  1: [{ t: 2 }, { t: 14 }, { t: 72 }, { t: 118 }, { before: 20 }],
  2: [{ t: 2 }, { t: 18 }, { t: 128 }, { before: 15 }],
  3: [{ t: 3 }, { t: 20 }, { before: 20 }],
  4: [{ t: 2 }, { t: 18 }, { t: 96 }, { before: 20 }],
  5: [{ t: 2 }, { t: 30 }, { before: 20 }],
  6: [{ t: 3 }, { t: 16 }, { before: 20 }],
  7: [{ t: 3 }, { t: 30 }, { t: 118 }, { before: 20 }],
  defence: [{ t: 2 }, { t: 18 }, { before: 60 }],
  breach: [{ t: 2 }, { t: 16 }],
};

/** A mission's timed lines: [{ t | before, line }]. */
export const timedLines = (missionId) => (RADIO_TIMES[missionId] ?? []).map((when, i) => ({ ...when, get line() { return T.radio.timed[missionId][i]; } }));

/** The parts of T.radio with the event lines that a mission says in its own words, the first that has one speaks. */
const EVENTS_IN = { 1: ['eventsAtNight1'], 4: ['eventsAtNight4', 'eventsAtGates'], defence: ['eventsAtGates'], 6: ['eventsAtWalls'], breach: ['eventsAtWalls'], 7: ['eventsAtLast'] };

/**
 * What a mission says to a simulation event type, or to a key the HUD gives (once per mission): a line, or a list of them that answer each
 * other; null or undefined: nothing at all.
 */
export function eventLine(missionId, key) {
  const part = EVENTS_IN[missionId]?.find((name) => T.radio[name][key] !== undefined);
  return T.radio[part ?? 'events'][key];
}

/** The line for the first sighting of an enemy type in a mission; null: no announcement. */
export function firstSeenLine(type) {
  const line = T.radio.firstSeen[type];
  return line === undefined ? T.radio.firstSeenDefault : line;
}

/** The strike the tutorial has the player call (the first one taken along where it is left behind). */
export const TUTORIAL_STRIKE = 'strafe';
/**
 * When each hint of T.radio.tutorial is done (night 1, first person): shown in order, each until its condition is met.
 * Condition state: { looked, moved, shot, crit, critAt, jumped, codeOk, thrown, thrownAt, time }.
 */
export const TUTORIAL_DONE = [
  (s) => s.looked && s.moved && s.shot,
  (s) => (s.crit && s.time > s.critAt + 4) || s.time > 25, // the weak spots
  (s) => s.jumped || s.time > 32,
  (s) => s.codeOk,
  (s) => s.thrown,
  (s) => s.time > s.thrownAt + 6,
];
