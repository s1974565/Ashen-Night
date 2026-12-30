// What the player got, in words.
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
  salvage: (count: number, world: World) => (keepsParts(world) ? rewardText(count) : ''),
  ammo: () => T.hud.events.rocketsLoaded,
  medkit: (count: number, world: World) => (world.player.mode === 'mech' ? T.hud.events.armor(count) : T.hud.events.health(count)),
  intel: (count: number) => T.hud.events.strikesSooner(count), // of all strikes together
};
