// The order in which the story plays its nights (NIGHT_ORDER). The id of a night names its battle and never changes; which night of the
// week it is, and so how far along the campaign is, only this says.
import { NIGHT_ORDER } from '../config/index.js';

/** Spreads one campaign seed over the nights. */
export const NIGHT_SALT = 7919;

/** Which night of the week `id` is, from 1. A free mode comes after them all. */
export const nthOf = (id) => (NIGHT_ORDER.indexOf(+id) + 1 || Infinity);

/** The night after `id`, or null after the last. */
export const nightAfter = (id) => NIGHT_ORDER[NIGHT_ORDER.indexOf(id) + 1] ?? null;
