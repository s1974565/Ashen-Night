// English: all of its words but the story (story.ink).
import hud from './hud.js';
import radio from './radio.js';
import screens from './screens.js';
import world from './world.js';

export default {
  self: 'English',
  ...world,
  speakers: { moru: 'Anvil', crane: 'Crane', dara: 'Dara', yuna: 'Yuna', echo: 'Echo', sol: 'Sol', hajin: 'Hajin' },
  hud, radio, screens,
};
