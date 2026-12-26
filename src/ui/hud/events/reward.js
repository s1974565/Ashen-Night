// What the player got, in words.
import { isStoryNight } from '../util.js';

/** Reward as short Korean text: a number, a string, or {name|label|text} / {kind, amount}. */
export function rewardText(r) {
  if (r === undefined || r === null || r === '') return '';
  if (typeof r === 'number') return `부품 +${r}`;
  if (typeof r === 'string') return r;
  return r.name || r.label || r.text || (r.amount ? `+${r.amount}` : '');
}

/** What breaking a base gave: parts, which buy something only between the nights of the story, or points in free play. */
export const baseReward = (ev, world) => [
  ev.salvage && isStoryNight(world) ? rewardText(ev.salvage) : '',
  ev.score && world.endless ? `${ev.score.toLocaleString()}점` : '',
].filter(Boolean).join(' · ');

/** What a supply cache gave, by its kind: the amount of the cache event with its unit. */
export const CACHE_GAIN = {
  salvage: (n, w) => (isStoryNight(w) ? rewardText(n) : ''),
  ammo: (n, w) => {
    if (w.player.mode !== 'mech') return `기갑 재호출 +${Math.round(n * 100)}%`;
    return w.abilities.has('rockets') ? '로켓 장전' : `주무기 ${n}초 과충전`;
  },
  medkit: (n, w) => `${w.player.mode === 'mech' ? '장갑' : '체력'} +${n}`,
  intel: (n) => `폭격 대기 ${n}초 단축`, // of all strikes together
};
