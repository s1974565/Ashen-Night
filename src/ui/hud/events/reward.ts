// What the player got, in words.
import { CACHE_REWARDS } from '../../../config/index.ts';
import { T } from '../../../text/index.ts';
import { keepsParts } from '../util.ts';
import type { World } from '../../../sim/types.ts';

/** Reward as short text: a number, a string, or {name|label|text} / {kind, amount}. */
export function rewardText(reward: number | string | { name?: string; label?: string; text?: string; amount?: number } | null | undefined) {
  if (reward === undefined || reward === null || reward === '') return '';
  if (typeof reward === 'number') return T.hud.events.parts(reward);
  if (typeof reward === 'string') return reward;
  return reward.name || reward.label || reward.text || (reward.amount ? `+${reward.amount}` : '');
}

/** What breaking a base gave: parts, which buy something only between the nights of the story, or points in free play. */
export const baseReward = (ev: { score?: number; salvage?: Parameters<typeof rewardText>[0] }, world: World) => [
  ev.salvage && keepsParts(world) ? rewardText(ev.salvage) : '',
  ev.score && world.endless ? T.hud.events.points(ev.score.toLocaleString()) : '',
].filter(Boolean).join(' · ');

/** What a supply cache gave, by its kind: the amount of the cache event with its unit. */
export const CACHE_GAIN = {
  salvage: (count: number, world: World) => keepsParts(world) ? T.hud.events.cacheParts(count) : T.hud.events.unbankedParts(count),
  ammo: (seconds: number) => T.hud.events.rocketBoost(seconds, CACHE_REWARDS.ammo.cooldownCut),
  medkit: (seconds: number) => T.hud.events.medkit(seconds, CACHE_REWARDS.medkit.speedBonus),
};
