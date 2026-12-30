// Hints over the strike tray, one at a time: on the first night each until the player has done what it asks (story/radio.ts TUTORIAL_DONE),
// on later ones how to use what the mech has just learned (T.radio.abilityHints); and on any night of the story, before those, how to fire the rockets, as soon as
// there is somebody large enough for them. Each once ever (ui/taught.ts).
import { ENEMIES, STRIKES } from '../../config/index.ts';
import { ABILITY_HINT_LIFE, ROCKET_HINT, TUTORIAL_LOOK } from '../../config/presentation/ui.ts';
import { angleDiff, dist2 } from '../../core/math.ts';
import { heavyOne } from '../../sim/combat.ts';
import { TUTORIAL_CALL, TUTORIAL_DONE, TUTORIAL_STRIKE } from '../../story/radio.ts';
import { T } from '../../text/index.ts';
import { codeText, h, createDiff } from '../dom.ts';
import { isTaught, setTaught } from '../taught.ts';
import { isStoryNight } from './util.ts';
import type { TutorialState } from '../../story/radio.ts';
import type { World, GameEvent, Input } from '../../sim/types.ts';

type Action = 'shot' | 'jumped' | 'codeOk' | 'thrown' | 'salvo' | 'crit';
type Hint = { html: string; done(state: TutorialState): boolean; waits?: boolean | null; shown?(): void; over?(): void };

const EVENT_DONE: Record<string, Action> = { shot: 'shot', jump: 'jumped', codeOk: 'codeOk', throw: 'thrown', rocketSalvo: 'salvo' };
const ROCKETS = 'rockets';

// A hint: { html, done(state), shown(), over(), waits (until the radio asks for the strike it is about) }.

const lesson = (index: number) => `tutorial.${index}`;

/** The first night's lessons that are still to be learnt, with a strike that is along tonight. */
function lessons({ call: { loadout }, prelude, again }: World) {
  const strike = STRIKES[loadout.includes(TUTORIAL_STRIKE) ? TUTORIAL_STRIKE : loadout[0] ?? TUTORIAL_STRIKE];
  const code = codeText(strike.code).split(' ').map((arrow) => `<kbd>${arrow}</kbd>`).join('');
  const [from, to] = TUTORIAL_CALL, calls = (index: number) => index >= from && index <= to, asked = prelude && !again;
  return TUTORIAL_DONE.map((done, index) => ({
    waits: asked && calls(index),
    html: T.radio.tutorial[index].replace('{strike}', strike.name).replace('{code}', code), done,
    over: () => setTaught(lesson(index))
  })).filter((hint, index) => hint.waits || !isTaught(lesson(index)));
}

/** Abilities whose hint nobody has seen yet, on a night of the story. */
function newAbilities(world: World) {
  if (!isStoryNight(world)) return [];
  return Object.keys(T.radio.abilityHints).filter((id) => world.abilities.has(id) && !isTaught(id)).map((id) => ({
    html: T.radio.abilityHints[id as keyof typeof T.radio.abilityHints],
    done: (progress: TutorialState) => progress.time > progress.shownAt + ABILITY_HINT_LIFE,
    shown: () => setTaught(id),
  }));
}

/** How to fire the rockets; null where it is known. It waits until ready() and then goes before the others until the first salvo, `life` s at most. */
function rocketHint(world: World) {
  if (!isStoryNight(world) || isTaught(ROCKETS)) return null;
  const { player: player } = world, { mass, near, life, look } = ROCKET_HINT, isNear = (pointX: number, pointY: number) => dist2(pointX, pointY, player.x, player.y) < near * near;
  let next = 0;
  return {
    html: T.radio.rocketHint,
    ready() {
      if (player.mode !== 'mech' || world.time < next) return false;
      next = world.time + look;
      return world.enemies.some((enemy) => !enemy.dead && !ENEMIES[enemy.type].static && ENEMIES[enemy.type].mass >= mass && isNear(enemy.x, enemy.y)) || !!heavyOne(world, mass, isNear, 0);
    },
    done: (progress: TutorialState) => progress.salvo || progress.time > progress.shownAt + life,
    over: () => setTaught(ROCKETS),
  };
}

export function createTutorial(world: World) {
  const set = createDiff();
  const el = h('div', { class: 'hud-tip hidden' }), hints: Hint[] = world.mission.tutorial ? lessons(world) : newAbilities(world);
  let urgent = rocketHint(world), due = false;
  if (!hints.length && !urgent) return { el, handleEvent() {}, update() {} };
  const progress = {
    looked: false, moved: false, shot: false, crit: false, critAt: 0, jumped: false, salvo: false, codeOk: false,
    thrown: false, thrownAt: 0, time: 0, shownAt: 0, drill: false
  };
  const yaw0 = world.player.aim;
  let at = 0;
  function done(what: Action) {
    progress[what] = true;
    if (what === 'crit') progress.critAt = world.time;
    if (what === 'thrown') progress.thrownAt = world.time;
  }
  let shown: Hint | null | undefined = null;
  function show(hint: Hint | null | undefined) {
    shown = hint;
    el.classList.toggle('hidden', !hint);
    if (!hint) return;
    el.innerHTML = hint.html;
    progress.shownAt = world.time;
    hint.shown?.();
  }
  return {
    el,
    handleEvent(ev: GameEvent) {
      if (EVENT_DONE[ev.type]) done(EVENT_DONE[ev.type]);
      else if (ev.type === 'hit' && ev.crit && ev.owner === 'player' && !progress.crit) done('crit');
    },
    update(input: Input, yaw: number) {
      progress.time = world.time;
      progress.drill = world.prelude?.drill?.called != null || world.prelude?.stage === 'over';
      if (input.mx || input.my) progress.moved = true;
      if (Math.abs(angleDiff(yaw0, yaw)) > TUTORIAL_LOOK) progress.looked = true;
      due ||= !!urgent?.ready();
      if (urgent && (progress.salvo || (due && shown === urgent && urgent.done(progress)))) {
        urgent.over();
        urgent = null;
        due = false;
      }
      if (!due && shown === hints[at] && hints[at]?.done(progress)) hints[at++].over?.();
      set('hint', due ? urgent : hints[at]?.waits && !progress.drill ? undefined : hints[at], show);
    },
  };
}
