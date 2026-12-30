import { TAU } from '../core/math.js';

/** The side to which obstacle `id` vents before it goes off (rad on the map): its jet leaves there (effects/destruction/tankwarnings.js), and there its steel glows most (props/destruction.js). */
export const ventAngle = (id = 0) => (id * 2.399) % TAU;
