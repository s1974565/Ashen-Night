// What the preparation and the loading screen say that one has to do: a short numbered list for each mission, in the order it is done, and what limits them. The words are T.orders; its numbers are read from the configuration here.
import { BREACH, ENDLESS, MISSIONS, NIGHT_PLACES, NIGHT_RECIPES, STRIKES } from '../config/index.js';
import { closedStrikes } from '../core/campaign.js';
import { T } from '../text/index.js';
import { h } from './dom.js';

const targetOf = (id, mods) => mods?.defendTarget ?? MISSIONS[id].defendTarget;

/** The name of the land a mission is fought in, or undefined in free play, where only its map knows. */
export const landOf = (id, mods) => (MISSIONS[id].recipe ?? NIGHT_PLACES[id]?.[targetOf(id, mods)] ?? NIGHT_RECIPES[id])?.name;

/** What T.orders[what] says of mission `id`: its list, or what its function makes of the numbers and places. */
function wordsOf(what, id, mods) {
  const words = T.orders[what][id];
  return typeof words === 'function' ? words({
    place: targetOf(id, mods), trucks: mods?.trucks ?? MISSIONS[id].trucks, walls: BREACH.lines.length, leaveFrom: ENDLESS.extract.minWave,
  }) : words;
}

/** The orders of mission `id`, in the language that is on: {goals: [text], limits: [[what, its rule]], empty where nothing binds the player}. mods: what the story changes about the night (defendTarget, trucks); refunds: what came back
 * for the strikes that it closes (refundClosed). */
export const ordersOf = (id, mods, refunds = {}) => ({ goals: wordsOf('goals', id, mods),
  limits: [...(wordsOf('limits', id, mods) ?? []), ...closedStrikes(id).map((strike) => [STRIKES[strike].name, T.orders.closed(refunds[strike])])] });

/** One of them on the page: a heading over its lines; null without any. numbered: they are done in this order. */
const part = (head, lines, numbered = false) => (lines.length ? [h('h3', {}, head), h(numbered ? 'ol' : 'ul', {}, lines.map((line) => h('li', {}, line)))] : null);

/** The goals of a mission, what limits the player there and what earlier deeds bring ([[the deed, what came of it]]): one under the other, all of the same size and weight. */
export const briefing = ({ goals, limits, rewards = [] }) => h('div', { class: 'briefing' },
  part(T.orders.head, goals, true), part(T.orders.limitsHead, limits.map(([what, rule]) => `${what}: ${rule}`)),
  part(T.orders.rewardsHead, rewards.map(([deed, gain]) => h('span', {}, h('span', { class: 'deed' }, `${deed}: `), gain))));
