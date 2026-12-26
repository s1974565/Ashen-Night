// What the player got, in words.
import { T } from '../../../text/index.js';
import { isStoryNight } from '../util.js';

/** Reward as short text: a number, a string, or {name|label|text} / {kind, amount}. */
export function rewardText(r) {
  if (r === undefined || r === null || r === '') return '';
  if (typeof r === 'number') return T.hud.events.parts(r);
  if (typeof r === 'string') return r;
  return r.name || r.label || r.text || (r.amount ? `+${r.amount}` : '');
}

/** What breaking a base gave: parts, which buy something only between the nights of the story, or points in free play. */
export const baseReward = (ev, world) => [
  ev.salvage && isStoryNight(world) ? rewardText(ev.salvage) : '',
  ev.score && world.endless ? T.hud.events.points(ev.score.toLocaleString()) : '',
].filter(Boolean).join(' · ');

/** What a supply cache gave, by its kind: the amount of the cache event with its unit. */
export const CACHE_GAIN = {
  salvage: (n, w) => (isStoryNight(w) ? rewardText(n) : ''),
  ammo: (n, w) => {
    if (w.player.mode !== 'mech') return T.hud.events.recall(Math.round(n * 100));
    return w.abilities.has('rockets') ? T.hud.events.rocketsLoaded : T.hud.events.overcharged(n);
  },
  medkit: (n, w) => (w.player.mode === 'mech' ? T.hud.events.armor(n) : T.hud.events.health(n)),
  intel: (n) => T.hud.events.strikesSooner(n), // of all strikes together
};
