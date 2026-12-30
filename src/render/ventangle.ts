import { TAU } from '../core/math.ts';

/** The side to which obstacle `id` vents before it goes off (rad on the map): its jet leaves there (effects/destruction/tankwarnings.ts), and there its steel glows most (props/destruction.ts). */
export const ventAngle = (id = 0) => (id * 2.399) % TAU;
