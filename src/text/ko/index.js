// Korean: all of its words but the story (story.ink).
import hud from './hud.js';
import radio from './radio.js';
import screens from './screens.js';
import world from './world.js';

export default {
  self: '한국어',
  ...world,
  speakers: { moru: '모루', crane: '크레인', dara: '다라', yuna: '유나', echo: '메아리', sol: '솔', hajin: '하진' },
  hud, radio, screens,
};
