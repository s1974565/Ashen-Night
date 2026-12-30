// What the HUD says and marks for each simulation event: banners, notices, radio reactions, threat markers, hit feedback.
// The handlers live in events/, a file for each thing they are about.
import { goalEvents } from './events/goals.js';
import { placeEvents } from './events/places.js';
import { playerEvents } from './events/player.js';
import { supportEvents } from './events/support.js';
import { swarmEvents } from './events/swarm.js';
import { wardEvents } from './events/ward.js';

/**
 * Handlers by event type. parts: {world, banner(text, kind) and notice(text, kind), which show a line, and the HUD's parts: radio, title,
 * targets, approaches, arcs, reticle, picks, health, weakSpots}.
 */
export const createEventHandlers = (parts) => ({
  ...playerEvents(parts), ...swarmEvents(parts), ...goalEvents(parts), ...supportEvents(parts), ...placeEvents(parts), ...wardEvents(parts),
});
