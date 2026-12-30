// How far who sent the distress signal has come along with the player (SIGNAL.comes): the simulation says by it when they are aboard, the view and the pictures where they are.
import { SIGNAL } from '../config/index.js';
import { clamp } from './math.js';

const { after, run, climb } = SIGNAL.comes;

/** Its way from the house to the player: 0 (it sits where it was found) to 1. */
export const runOf = ({ foundAt }, now) => (foundAt === null ? 0 : clamp((now - foundAt - after) / run, 0, 1));
/** Its way up the machine: 0 (still below) to 1 (in its place). */
export const climbOf = ({ foundAt }, now) => (foundAt === null ? 0 : clamp((now - foundAt - after - run) / climb, 0, 1));
