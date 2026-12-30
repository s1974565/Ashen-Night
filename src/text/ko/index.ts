// Korean: all of its words but the story (story.ink).
import hud from './hud.ts';
import orders from './orders.ts';
import radio from './radio.ts';
import screens from './screens.ts';
import world from './world.ts';

export default {
  self: '한국어',
  ...world,
  /** What they do, beside the name of whoever the player has only just met (ROLES_ON in story/radio.ts, the tag `roles` in story.ink). */
  roles: { moru: '조종석 AI', crane: '폭격 관제', dara: '요새 책임자' },
  speakers: { moru: '모루', crane: '크레인', dara: '다라', echo: '메아리', sol: '솔', signal: '구조 신호' },
  hud, orders, radio, screens,
};
