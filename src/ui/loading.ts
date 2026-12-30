// Loading screen of a drop: the name of the land, the mission's title and goals (ui/orders.ts), a drawing of the field with the landing (ui/dropmap.ts), a thin progress bar with percent,
// then the prompt to drop. Nothing else: what one sees anyway is not explained. Everything that moves is a CSS transform or opacity, so it keeps moving through a long slice.
import { LOADING_SCREEN } from '../config/presentation/ui.ts';
import { T } from '../text/index.ts';
import { h } from './dom.ts';
import { createDropMap } from './dropmap.ts';
import { createLoadBar } from './loadbar.ts';
import { briefing } from './orders.ts';
import type { Audio } from './screens/kit.ts';
import type { Briefing } from './orders.ts';
import type { World } from '../sim/types.ts';

export type LoadInfo = Partial<Briefing> & { title?: string; eyebrow?: string; arena?: readonly number[]; expected: number };

/**
 * Creates the loading screen inside root and shows it. info: {eyebrow (the mission), title (the name of the land), goals, limits: as in ordersOf(), rewards: as in describeMods(), arena: [w, h] of its field, if that is known, expected: ms it will probably take}.
 * Returns {hold(share): the bar stands there, for pictures, show(world): step generator that draws the field once it is there, ready(onDrop), fail(text), hide()}.
 */
export function createLoadingScreen(root: HTMLElement, audio: Audio, { eyebrow = '', title = '', goals = [], limits = [], rewards = [], arena, expected }: LoadInfo) {
  const words = T.screens.loading;
  const bar = createLoadBar(expected), heading = h('h2', {}, title), field = createDropMap(arena);
  const now = h('span', { class: 'now' }), foot = h('div', { class: 'load-foot' });
  const ash = Array.from({ length: LOADING_SCREEN.ash }, (_, index) => h('i', { style: `--n:${index};--x:${(index * 61.8) % 100}` }));
  const el = h('div', { class: 'overlay loading' }, h('div', { class: 'load-ash' }, ash),
    h('div', { class: 'load-box' },
      h('div', { class: 'load-about' },
        h('div', {}, h('div', { class: 'eyebrow' }, eyebrow), heading, goals.length ? briefing({ goals, limits, rewards }) : null),
        goals.length ? field.el : null),
      h('div', { class: 'load-line' }, now, bar.percent),
      bar.el, foot));
  let onKey: ((event: KeyboardEvent) => void) | null = null;
  root.replaceChildren(el);

  /** Add a button and wait for it, or for a click anywhere; onPress() runs inside the click or key handler itself. */
  function ask(text: string, { anywhere = false, onPress }: { anywhere?: boolean; onPress?: () => void } = {}) {
    return new Promise<void>((resolve) => {
      const button = h('button', { class: 'btn primary' }, text), target = anywhere ? el : button;
      const go = (event: Event) => {
        event.preventDefault();
        target.removeEventListener('click', go);
        stopKeys();
        audio.play({ type: 'ui' });
        onPress?.();
        resolve();
      };
      onKey = (event) => { if ((event.code === 'Space' || event.code === 'Enter') && !event.repeat) go(event); };
      window.addEventListener('keydown', onKey);
      target.addEventListener('click', go);
      el.classList.toggle('asking', anywhere);
      foot.prepend(button);
      button.focus({ preventScroll: true });
    });
  }
  function stopKeys() { window.removeEventListener('keydown', onKey!); }

  return {
    el,
    hold: bar.hold,
    * show(world: World) {
      heading.textContent = world.map.name;
      yield* field.prepare(world);
    },
    /** Everything is loaded: resolves when the player clicks or presses Space or Enter; onDrop() runs inside that gesture. */
    ready(onDrop: () => void) {
      bar.finish();
      return ask(words.drop, { anywhere: true, onPress: onDrop });
    },
    /** Loading failed: shows why; resolves when the player dismisses it. */
    fail(text: string) {
      bar.hold();
      el.classList.add('failed');
      now.textContent = words.failed;
      foot.append(h('p', { class: 'why' }, text));
      return ask(words.back);
    },
    hide() {
      bar.stop();
      stopKeys();
      el.remove();
    },
  };
}
