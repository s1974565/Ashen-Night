// English: all of its words but the story (story.ink).
import hud from './hud.ts';
import orders from './orders.ts';
import radio from './radio.ts';
import screens from './screens.ts';
import world from './world.ts';

export default {
  self: 'English',
  ...world,
  /** What they do, beside the name of whoever the player has only just met (ROLES_ON in story/radio.ts, the tag `roles` in story.ink). */
  roles: { moru: 'cockpit AI', crane: 'strike control', dara: 'fortress chief' },
  speakers: { moru: 'Anvil', crane: 'Crane', dara: 'Dara', echo: 'Echo', sol: 'Sol', signal: 'Distress call' },
  hud, orders, radio, screens,
};
