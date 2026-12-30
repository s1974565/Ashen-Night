// English: all of its words but the story (story.ink).
import hud from './hud.js';
import orders from './orders.js';
import radio from './radio.js';
import screens from './screens.js';
import world from './world.js';

export default {
  self: 'English',
  ...world,
  /** What they do, beside the name of whoever the player has only just met (ROLES_ON in story/radio.js, the tag `roles` in story.ink). */
  roles: { moru: 'cockpit AI', crane: 'strike control', dara: 'fortress chief' },
  speakers: { moru: 'Anvil', crane: 'Crane', dara: 'Dara', echo: 'Echo', sol: 'Sol', signal: 'Distress call' },
  hud, orders, radio, screens,
};
