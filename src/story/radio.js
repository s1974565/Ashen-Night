// In-mission radio chatter and tutorial hints without their words: who speaks in which colour, when, and what a mission says in its own way.
// The words are in text/<language>/radio.js (T.radio), read whenever a line is said. A line there is [speaker id, words].
import { T } from '../text/index.js';

/** Speaker colours shared by the HUD radio and the story view; the names shown are T.speakers. */
export const SPEAKERS = { moru: '#7fd1ff', crane: '#ffe066', dara: '#ffb347', echo: '#c9b8ff', sol: '#e6f3ff', signal: '#b8c2c6' };
/** The night on whose radio what they do stands beside their names. */
export const ROLES_ON = 1;
/** The id of a speaker whose name T.speakers has; undefined for anybody else. */
export const speakerId = (name) => Object.keys(T.speakers).find((id) => T.speakers[id] === name);

/** When the lines of T.radio.timed are said, in the same order: s into the battle, none after dawn. The first night says its words as things happen (eventsAtNight1). */
export const RADIO_TIMES = { 2: [18], 3: [6], 4: [18], 5: [2], 6: [3, 16], 7: [22], defence: [2], breach: [2, 16] };

/** A mission's timed lines: [{ t, line, lesson }]. */
export const timedLines = (missionId) => (RADIO_TIMES[missionId] ?? []).map((t, i) => ({ t, get line() { return T.radio.timed[missionId][i]; }, lesson: lessonAt(`timed.${missionId}.${i}`) }));

/** The parts of T.radio with the event lines that a mission says in its own words, the first that has one speaks. */
const EVENTS_IN = { 1: ['eventsAtNight1'], 2: ['eventsAtNight2'], 3: ['eventsAtNight3'], 4: ['eventsAtNight4', 'eventsAtGates'], 5: ['eventsAtConvoy'], defence: ['eventsAtGates'], 6: ['eventsAtNight6', 'eventsAtWalls'], breach: ['eventsAtWalls'], 7: ['eventsAtLast'] };

/** The part of T.radio that a mission takes its words for a key from. */
const partOf = (missionId, key) => EVENTS_IN[missionId]?.find((name) => T.radio[name][key] !== undefined) ?? 'events';

/**
 * What a mission says to a simulation event type, or to a key the HUD gives (once per mission): a line, or a list of them that answer each
 * other; null or undefined: nothing at all.
 */
export const eventLine = (missionId, key) => T.radio[partOf(missionId, key)][key];

/**
 * The lines that teach something: {where it stands in T.radio: id of the lesson}. A lesson is told once in the whole game (ui/taught.js), whichever of its
 * lines comes first; what is reported or belongs to the story is not in here. Every line of T.radio.firstSeen is a lesson too.
 */
const LESSONS = {
  'timed.2.0': 'marks',
  'timed.4.0': 'gates', 'timed.defence.0': 'gates', 'timed.6.0': 'wallBases', 'timed.breach.0': 'wallBases', 'timed.6.1': 'walls', 'timed.breach.1': 'walls',
  ...Object.fromEntries(['bounce', 'rocketBounce', 'eject', 'colossusArrive', 'massifArrive', 'massifBounce', 'colossusBounce', 'volley_spore', 'volley_trail', 'volley_resin', 'volley_husk', 'baseAlert',
    'nestStirs', 'shieldWear', 'codeFail', 'allySpawn', 'resupplied', 'wingUp', 'townGuns', 'domeUp', 'emp', 'picksOffer', 'sideHow'].map((key) => [`events.${key}`, key])),
  'eventsAtNight3.nestPlates': 'plates', 'eventsAtWalls.baseAlert': 'baseAlert',
  'react.burrow': 'burrow', 'react.zone.city': 'towers', 'react.zone.industrial': 'tanks', 'react.zone.river': 'water',
};

/** Lines of the story that teach the same all the same: they are always said, and the lesson need not follow them. */
const TOLD = { 'eventsAtNight1.tryStrafing': 'strikes', 'eventsAtNight1.weakSpotSeen': 'colossusBounce', 'eventsAtNight4.colossusArrive': 'colossusArrive', 'eventsAtNight4.massifArrive': 'massifArrive', 'eventsAtNight4.massifBounce': 'massifBounce' };

/** The lesson of the line at a place in T.radio; undefined: it teaches nothing. */
export const lessonAt = (place) => LESSONS[place];
/** What a mission's words for an event teach: {lesson, always: they are said even if it is known}. */
export function eventLesson(missionId, key) {
  const place = `${partOf(missionId, key)}.${key}`;
  return { lesson: LESSONS[place] ?? TOLD[place], always: !LESSONS[place] };
}
export const firstSeenLesson = (type) => `firstSeen.${type}`;

/** What goes without saying on a mission: mines lie before every gate of the swarm's. */
const UNSAID = { 6: ['mine'], breach: ['mine'] };

/** The line for the first sighting of an enemy type on a mission; undefined: no announcement. */
export const firstSeenLine = (missionId, type) => (UNSAID[missionId]?.includes(type) ? undefined : T.radio.firstSeen[type]);

/** The strike the tutorial has the player call (the first one taken along where it is left behind). */
export const TUTORIAL_STRIKE = 'strafe';
/** The night is `t` s old, and the hint has stood long enough to be read, or the radio asks for the strike: whoever has not done what it says by then goes on without. */
const late = (s, t) => s.drill || s.time > Math.max(t, s.shownAt + 6);

/**
 * When each hint of T.radio.tutorial is done (night 1, first person): shown in order, each until its condition is met.
 * Those of the strike (TUTORIAL_CALL: from, to) wait until the radio asks for it, and are shown then even to who knows them.
 * Condition state: { looked, moved, shot, crit, critAt, jumped, codeOk, thrown, thrownAt, time, shownAt (when the hint appeared), drill (the radio has asked for the strike) }.
 */
export const TUTORIAL_DONE = [
  (s) => s.looked && s.moved && s.shot,
  (s) => (s.crit && s.time > s.critAt + 4) || late(s, 25), // the weak spots
  (s) => s.jumped || late(s, 32),
  (s) => s.codeOk,
  (s) => s.thrown,
  (s) => s.time > s.thrownAt + 6,
];
export const TUTORIAL_CALL = [3, 5];
