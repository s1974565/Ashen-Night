// Hints over the strike tray, one at a time: on the first night each until the player has done what it asks (story/radio.js TUTORIAL_DONE),
// on later ones how to use what the mech has just learned (T.radio.abilityHints); and on any night of the story, before those, how to fire the rockets, as soon as
// there is somebody large enough for them. Each once ever (ui/taught.js).
import { ENEMIES, STRIKES } from '../../config/index.js';
import { ABILITY_HINT_LIFE, ROCKET_HINT, TUTORIAL_LOOK } from '../../config/ui.js';
import { angleDiff, dist2 } from '../../core/math.js';
import { heavyOne } from '../../sim/combat.js';
import { TUTORIAL_CALL, TUTORIAL_DONE, TUTORIAL_STRIKE } from '../../story/radio.js';
import { T } from '../../text/index.js';
import { codeText, h, createDiff } from '../dom.js';
import { isTaught, setTaught } from '../taught.js';
import { isStoryNight } from './util.js';

const EVENT_DONE = { shot: 'shot', jump: 'jumped', codeOk: 'codeOk', throw: 'thrown', rocketSalvo: 'salvo' };
const ROCKETS = 'rockets';

// A hint: { html, done(state), shown(), over(), waits (until the radio asks for the strike it is about) }.

const lesson = (i) => `tutorial.${i}`;

/** The first night's lessons that are still to be learnt, with a strike that is along tonight. */
function lessons({ call: { loadout }, prelude, again }) {
  const strike = STRIKES[loadout.includes(TUTORIAL_STRIKE) ? TUTORIAL_STRIKE : loadout[0] ?? TUTORIAL_STRIKE];
  const code = codeText(strike.code).split(' ').map((arrow) => `<kbd>${arrow}</kbd>`).join('');
  const [from, to] = TUTORIAL_CALL, calls = (i) => i >= from && i <= to, asked = prelude && !again;
  return TUTORIAL_DONE.map((done, i) => ({ waits: asked && calls(i), html: T.radio.tutorial[i].replace('{strike}', strike.name).replace('{code}', code), done, over: () => setTaught(lesson(i)) })).filter((hint, i) => hint.waits || !isTaught(lesson(i)));
}

/** Abilities whose hint nobody has seen yet, on a night of the story. */
function newAbilities(world) {
  if (!isStoryNight(world)) return [];
  return Object.keys(T.radio.abilityHints).filter((id) => world.abilities.has(id) && !isTaught(id)).map((id) => ({
    html: T.radio.abilityHints[id],
    done: (s) => s.time > s.shownAt + ABILITY_HINT_LIFE,
    shown: () => setTaught(id),
  }));
}

/** How to fire the rockets; null where it is known. It waits until ready() and then goes before the others until the first salvo, `life` s at most. */
function rocketHint(world) {
  if (!isStoryNight(world) || isTaught(ROCKETS)) return null;
  const { player: p } = world, { mass, near, life, look } = ROCKET_HINT, isNear = (x, y) => dist2(x, y, p.x, p.y) < near * near;
  let next = 0;
  return {
    html: T.radio.rocketHint,
    ready() {
      if (p.mode !== 'mech' || world.time < next) return false;
      next = world.time + look;
      return world.enemies.some((e) => !e.dead && !ENEMIES[e.type].static && ENEMIES[e.type].mass >= mass && isNear(e.x, e.y)) || !!heavyOne(world, mass, isNear, 0);
    },
    done: (s) => s.salvo || s.time > s.shownAt + life,
    over: () => setTaught(ROCKETS),
  };
}

export function createTutorial(world) {
  const set = createDiff();
  const el = h('div', { class: 'hud-tip hidden' }), hints = world.mission.tutorial ? lessons(world) : newAbilities(world);
  let urgent = rocketHint(world), due = false;
  if (!hints.length && !urgent) return { el, handleEvent() {}, update() {} };
  const s = { looked: false, moved: false, shot: false, crit: false, critAt: 0, jumped: false, salvo: false, codeOk: false, thrown: false, thrownAt: 0, time: 0, shownAt: 0, drill: false };
  const yaw0 = world.player.aim;
  let at = 0;
  function done(what) {
    s[what] = true;
    if (`${what}At` in s) s[`${what}At`] = world.time;
  }
  let shown = null;
  function show(hint) {
    shown = hint;
    el.classList.toggle('hidden', !hint);
    if (!hint) return;
    el.innerHTML = hint.html;
    s.shownAt = world.time;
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
      s.drill = world.prelude?.drill?.called != null || world.prelude?.stage === 'over';
      if (input.mx || input.my) s.moved = true;
      if (Math.abs(angleDiff(yaw0, yaw)) > TUTORIAL_LOOK) s.looked = true;
      due ||= !!urgent?.ready();
      if (urgent && (s.salvo || (due && shown === urgent && urgent.done(s)))) {
        urgent.over();
        urgent = null;
        due = false;
      }
      if (!due && shown === hints[at] && hints[at]?.done(s)) hints[at++].over?.();
      set('hint', due ? urgent : hints[at]?.waits && !s.drill ? undefined : hints[at], show);
    },
  };
}
