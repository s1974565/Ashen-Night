// In-mission radio chatter and tutorial hints without their words: who speaks in which colour, when, and what a mission says in its own way.
// The words are in text/<language>/radio.ts (T.radio), read whenever a line is said. A line there is [speaker id, words].
import * as pigment from '../theme/effects.ts';
import { T } from '../text/index.ts';
import type { MissionId } from '../config/index.ts';

export type Speaker = keyof typeof SPEAKERS;
export type RadioLine = readonly [Speaker, string];
type Exchange = RadioLine | readonly RadioLine[] | null;
export interface TutorialState {
  looked: boolean; moved: boolean; shot: boolean; crit: boolean; critAt: number; jumped: boolean;
  salvo: boolean; codeOk: boolean; thrown: boolean; thrownAt: number; time: number; shownAt: number; drill: boolean;
}

/** Speaker colours shared by the HUD radio and the story view; the names shown are T.speakers. */
export const SPEAKERS = { moru: pigment.sky825, crane: pigment.gold910, dara: pigment.amber822, echo: pigment.violet822, sol: pigment.slate958, signal: pigment.steel807 };
/** The night on whose radio what they do stands beside their names. */
export const ROLES_ON = 1;
/** The id of a speaker whose name T.speakers has; undefined for anybody else. */
export const speakerId = (name: string | null) => (Object.keys(T.speakers) as Speaker[]).find((id) => T.speakers[id] === name);

/** When the lines of T.radio.timed are said, in the same order: s into the battle, none after dawn. The first night says its words as things happen (eventsAtNight1). */
export const RADIO_TIMES: Record<string, number[]> = { 2: [18], 3: [6], 4: [18], 5: [2], 6: [3, 16], 7: [22], defence: [2], breach: [2, 16] };

/** A mission's timed lines: [{ t, line, lesson }]. */
export const timedLines = (missionId: MissionId) => (RADIO_TIMES[missionId] ?? []).map((time, lineIndex) => ({
  t: time, get line() { return T.radio.timed[missionId as keyof typeof T.radio.timed][lineIndex]; },
  lesson: lessonAt(`timed.${missionId}.${lineIndex}`)
}));

/** The parts of T.radio with the event lines that a mission says in its own words, the first that has one speaks. */
type EventTable = Extract<keyof typeof T.radio, `events${string}`>;
const EVENTS_IN: Record<string, EventTable[]> = {
  1: ['eventsAtNight1'], 2: ['eventsAtNight2'], 3: ['eventsAtNight3'], 4: ['eventsAtNight4', 'eventsAtGates'],
  5: ['eventsAtConvoy'], defence: ['eventsAtGates'], 6: ['eventsAtNight6', 'eventsAtWalls'],
  breach: ['eventsAtWalls'], 7: ['eventsAtLast']
};

/** The part of T.radio that a mission takes its words for a key from. */
const partOf = (missionId: MissionId, key: string) => EVENTS_IN[missionId]?.find((name) => Object.hasOwn(T.radio[name], key)) ?? 'events';

/**
 * What a mission says to a simulation event type, or to a key the HUD gives (once per mission): a line, or a list of them that answer each
 * other; null or undefined: nothing at all.
 */
export function eventLine(missionId: MissionId, key: string) {
  const lines: Record<string, Exchange | undefined> = T.radio[partOf(missionId, key)];
  return lines[key];
}

/**
 * The lines that teach something: {where it stands in T.radio: id of the lesson}. A lesson is told once in the whole game (ui/taught.ts), whichever of its
 * lines comes first; what is reported or belongs to the story is not in here. Every line of T.radio.firstSeen is a lesson too.
 */
const LESSONS: Record<string, string> = {
  'timed.2.0': 'marks',
  'timed.4.0': 'gates', 'timed.defence.0': 'gates', 'timed.6.0': 'wallBases', 'timed.breach.0': 'wallBases', 'timed.6.1': 'walls', 'timed.breach.1': 'walls',
  ...Object.fromEntries(['bounce', 'rocketBounce', 'eject', 'colossusArrive', 'massifArrive', 'massifBounce', 'colossusBounce', 'volley_spore', 'volley_trail', 'volley_resin', 'volley_husk', 'baseAlert',
    'nestStirs', 'shieldWear', 'codeFail', 'allySpawn', 'resupplied', 'wingUp', 'townGuns', 'domeUp', 'emp', 'picksOffer', 'sideHow'].map((key) => [`events.${key}`, key])),
  'eventsAtNight3.nestPlates': 'plates', 'eventsAtWalls.baseAlert': 'baseAlert',
  'react.burrow': 'burrow', 'react.zone.city': 'towers', 'react.zone.industrial': 'tanks', 'react.zone.river': 'water',
};

/** Lines of the story that teach the same all the same: they are always said, and the lesson need not follow them. */
const TOLD: Record<string, string> = {
  'eventsAtNight1.tryStrafing': 'strikes', 'eventsAtNight1.weakSpotSeen': 'colossusBounce',
  'eventsAtNight4.colossusArrive': 'colossusArrive', 'eventsAtNight4.massifArrive': 'massifArrive',
  'eventsAtNight4.massifBounce': 'massifBounce'
};

/** The lesson of the line at a place in T.radio; undefined: it teaches nothing. */
export const lessonAt = (place: string) => LESSONS[place];
/** What a mission's words for an event teach: {lesson, always: they are said even if it is known}. */
export function eventLesson(missionId: MissionId, key: string) {
  const place = `${partOf(missionId, key)}.${key}`;
  return { lesson: LESSONS[place] ?? TOLD[place], always: !LESSONS[place] };
}
export const firstSeenLesson = (type: string) => `firstSeen.${type}`;

/** What goes without saying on a mission: mines lie before every gate of the swarm's. */
const UNSAID: Record<string, string[]> = { 6: ['mine'], breach: ['mine'] };

/** The line for the first sighting of an enemy type on a mission; undefined: no announcement. */
export function firstSeenLine(missionId: MissionId, type: string) {
  const lines: Record<string, RadioLine | undefined> = T.radio.firstSeen;
  return UNSAID[missionId]?.includes(type) ? undefined : lines[type];
}

/** The strike the tutorial has the player call (the first one taken along where it is left behind). */
export const TUTORIAL_STRIKE = 'strafe';
/** The night is `t` s old, and the hint has stood long enough to be read, or the radio asks for the strike: whoever has not done what it says by then goes on without. */
const late = (progress: TutorialState, time: number) => progress.drill || progress.time > Math.max(time, progress.shownAt + 6);

/**
 * When each hint of T.radio.tutorial is done (night 1, first person): shown in order, each until its condition is met.
 * Those of the strike (TUTORIAL_CALL: from, to) wait until the radio asks for it, and are shown then even to who knows them.
 * Condition state: { looked, moved, shot, crit, critAt, jumped, codeOk, thrown, thrownAt, time, shownAt (when the hint appeared), drill (the radio has asked for the strike) }.
 */
export const TUTORIAL_DONE: ((state: TutorialState) => boolean)[] = [
  (progress) => progress.looked && progress.moved && progress.shot,
  (progress) => (progress.crit && progress.time > progress.critAt + 4) || late(progress, 25), // the weak spots
  (progress) => progress.jumped || late(progress, 32),
  (progress) => progress.codeOk,
  (progress) => progress.thrown,
  (progress) => progress.time > progress.thrownAt + 6,
];
export const TUTORIAL_CALL = [3, 5];
