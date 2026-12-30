// What the HUD says and marks for each simulation event: banners, notices, radio reactions, threat markers, hit feedback.
// The handlers live in events/, a file for each thing they are about.
import { goalEvents } from './events/goals.ts';
import { placeEvents } from './events/places.ts';
import { playerEvents } from './events/player.ts';
import { supportEvents } from './events/support.ts';
import { swarmEvents } from './events/swarm.ts';
import { wardEvents } from './events/ward.ts';
import type { World, EventName, GameEvent } from '../../sim/types.ts';
import type { createRadio } from './radio.ts';
import type { createTitle } from './titles.ts';
import type { createTargets } from './targets.ts';
import type { createApproaches } from './approaches.ts';
import type { createDamageArcs } from './damage.ts';
import type { createReticle } from './reticle.ts';
import type { createPicks } from './picks.ts';
import type { createHealth } from './health.ts';
import type { createWeakSpots } from './weakspot.ts';

export type EventParts = {
  world: World;
  banner(text: string, kind: string): void;
  notice(text: string, kind: string): void;
  radio: ReturnType<typeof createRadio>;
  title: ReturnType<typeof createTitle>;
  targets: ReturnType<typeof createTargets>;
  approaches: ReturnType<typeof createApproaches>;
  arcs: ReturnType<typeof createDamageArcs>;
  reticle: ReturnType<typeof createReticle>;
  picks: ReturnType<typeof createPicks>;
  health: ReturnType<typeof createHealth>;
  weakSpots: ReturnType<typeof createWeakSpots>;
};
export type Handlers = { [Name in EventName]?: (event: GameEvent<Name>) => void };

/**
 * Handlers by event type. parts: {world, banner(text, kind) and notice(text, kind), which show a line, and the HUD's parts: radio, title,
 * targets, approaches, arcs, reticle, picks, health, weakSpots}.
 */
export const createEventHandlers = (parts: EventParts): Handlers => ({
  ...playerEvents(parts), ...swarmEvents(parts), ...goalEvents(parts), ...supportEvents(parts), ...placeEvents(parts), ...wardEvents(parts),
});
