// Hints over the strike tray, one at a time: on the first night each until the player has done what it asks (story/radio.js TUTORIAL),
// on later ones how to use what the mech has just learned (ABILITY_HINTS), once ever.
import { GAME, STRIKES } from '../../config/index.js';
import { ABILITY_HINT_LIFE, RECORDS, TUTORIAL_LOOK } from '../../config/ui.js';
import { angleDiff } from '../../core/math.js';
import { load, store } from '../../core/storage.js';
import { ABILITY_HINTS, TUTORIAL, TUTORIAL_STRIKE } from '../../story/radio.js';
import { codeText, h, createDiff } from '../dom.js';
import { isStoryNight } from './util.js';

const EVENT_DONE = { shot: 'shot', jump: 'jumped', codeOk: 'codeOk', throw: 'thrown' };
const TAUGHT = GAME.saveKey + RECORDS.taughtKey;

/** The first night's lessons, with a strike that is along tonight. */
function lessons({ call: { loadout } }) {
  const { name, code } = STRIKES[loadout.includes(TUTORIAL_STRIKE) ? TUTORIAL_STRIKE : loadout[0] ?? TUTORIAL_STRIKE];
  const fill = { strike: name, code: codeText(code).split(' ').map((arrow) => `<kbd>${arrow}</kbd>`).join('') };
  return TUTORIAL.map(({ text, done }) => ({ html: text.replace(/\{(\w+)\}/g, (_, key) => fill[key]), done }));
}

/** Abilities whose hint nobody has seen yet, on a night of the story. */
function newAbilities(world) {
  if (!isStoryNight(world)) return [];
  const taught = load(TAUGHT) ?? [];
  return Object.keys(ABILITY_HINTS).filter((id) => world.abilities.has(id) && !taught.includes(id)).map((id) => ({
    html: ABILITY_HINTS[id],
    done: (s) => s.time > s.shownAt + ABILITY_HINT_LIFE,
    shown: () => { taught.push(id); store(TAUGHT, taught); },
  }));
}

export function createTutorial(world) {
  const set = createDiff();
  const el = h('div', { class: 'hud-tip hidden' }), hints = world.mission.tutorial ? lessons(world) : newAbilities(world);
  if (!hints.length) return { el, handleEvent() {}, update() {} };
  const s = { looked: false, moved: false, shot: false, crit: false, critAt: 0, jumped: false, codeOk: false, thrown: false, thrownAt: 0, time: 0, shownAt: 0 };
  const yaw0 = world.player.aim;
  let at = 0;
  function done(what) {
    s[what] = true;
    if (`${what}At` in s) s[`${what}At`] = world.time;
  }
  function show(hint) {
    el.classList.toggle('hidden', !hint);
    if (!hint) return;
    s.shownAt = world.time;
    el.innerHTML = hint.html;
    hint.shown?.();
  }
  return {
    el,
    handleEvent(ev) {
      if (EVENT_DONE[ev.type]) done(EVENT_DONE[ev.type]);
      else if (ev.type === 'hit' && ev.crit && ev.owner === 'player' && !s.crit) done('crit');
    },
    update(input, yaw) {
      s.time = world.time;
      if (input.mx || input.my) s.moved = true;
      if (Math.abs(angleDiff(yaw0, yaw)) > TUTORIAL_LOOK) s.looked = true;
      if (hints[at]?.done(s)) at++;
      set('hint', hints[at], show);
    },
  };
}
