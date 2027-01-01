// Japanese: all of its words but the story (story.ink). Names, voices and terms: docs/JAPANESE.md.
import hud from './hud.ts';
import orders from './orders.ts';
import radio from './radio.ts';
import screens from './screens.ts';
import world from './world.ts';

export default {
  self: '日本語',
  ...world,
  /** What they do, beside the name of whoever the player has only just met (ROLES_ON in story/radio.ts, the tag `roles` in story.ink). */
  roles: { moru: 'コックピットAI', crane: '爆撃管制', dara: '要塞責任者' },
  speakers: { moru: 'カナトコ', crane: 'クレイン', dara: 'ダラ', echo: 'コダマ', sol: 'ソル', signal: '救難信号' },
  hud, orders, radio, screens,
};
