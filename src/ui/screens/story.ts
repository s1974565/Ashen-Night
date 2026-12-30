// Story between the nights: lines appearing one by one, choices, scene titles, the epilogue's cards, and skipping all of it.
import { CONTROLS } from '../../config/presentation/controls.ts';
import { SCREENS } from '../../config/presentation/ui.ts';
import { SPEAKERS, speakerId } from '../../story/radio.ts';
import { T } from '../../text/index.ts';
import { h, keyLabel } from '../dom.ts';
import type { Choice, Line } from '../../story/story.ts';
import type { Kit } from './kit.ts';

const goesOn = (event: KeyboardEvent) => event.code === 'Space' || event.code === 'Enter';

/**
 * createStoryView() -> {mount, line(step), choose(choices), card(step), close}, a view for readStory (story/reader.ts).
 * A press of the skip button or its key goes on without the reader up to the first of: a choice without a default answer, the epilogue,
 * the next mount() (after a night), the end.
 */
export function createStoryScreens({ root, audio, show, click }: Kit) {
  function createStoryView() {
    const log = h('div', { class: 'log' }), choices = h('div', { class: 'choices' }), hint = h('div', { class: 'hint' });
    // never takes the focus, so Space stays "go on"
    const skipButton = h('button', { class: 'skip', tabindex: -1, onmousedown: (event: MouseEvent) => event.preventDefault(), onclick: pressSkip },
      T.screens.story.skip, h('kbd', {}, keyLabel(CONTROLS.skipStory[0])));
    const page = h('div', { class: 'story', onclick: turn }, log, choices, hint);
    let shown = page, skipping = false, keysFrom = 0;
    let turnPage: (() => void) | null = null, endWait: (() => void) | null = null, answer: { resolve(index: number): void; usual?: Choice } | null = null; // what goes on when the reader does, when a pause is over, with an answer
    let sceneCard: HTMLElement | null = null, roles = false; // whether what they do stands beside the names in this scene

    /** Goes on once the reader does. */
    const reader = () => new Promise<void>((resolve) => { turnPage = resolve; });

    /** Goes on after ms, or at once on a skip. */
    const pause = (ms: number) => new Promise<void>((resolve) => {
      const timer = setTimeout(resolve, ms);
      endWait = () => { clearTimeout(timer); resolve(); };
    });

    function turn() {
      turnPage?.();
      turnPage = null;
    }

    function skip() {
      if (skipping || (answer && !answer.usual)) return;
      click();
      skipping = true;
      sceneCard?.remove();
      endWait?.();
      turn();
      if (answer) pick(answer.usual!);
    }

    function pressSkip(event: MouseEvent) {
      event.stopPropagation();
      skip();
    }

    function onKey(event: KeyboardEvent) {
      if (!root.contains(shown)) return;
      if (CONTROLS.skipStory.includes(event.code) && !event.repeat) skip();
      if (goesOn(event) && turnPage && performance.now() >= keysFrom) {
        event.preventDefault();
        turn();
      }
      if (/^Digit[1-9]$/.test(event.code)) choices.querySelectorAll<HTMLButtonElement>('.btn')[+event.code.slice(5) - 1]?.click();
    }
    window.addEventListener('keydown', onKey);

    /** Shows a node with the skip button on it. */
    function open(node: HTMLDivElement) {
      node.append(skipButton);
      shown = node;
      show(node);
    }

    /** Shows the empty page; a skip ends here. */
    function mount() {
      skipping = false;
      log.replaceChildren();
      choices.replaceChildren();
      hint.textContent = '';
      open(page);
    }

    function openScene(title: string) {
      log.replaceChildren();
      if (skipping) return;
      const card = h('div', { class: 'scene-card', onanimationend: () => card.remove() }, title);
      sceneCard = card;
      page.append(card);
    }

    async function line({ speaker, text, tags }: Line) {
      if (tags.scene) {
        roles = !!tags.roles;
        openScene(tags.scene);
        if (!skipping) await pause(SCREENS.sceneLead);
      }
      if (!text) return;
      for (const old of log.children) old.classList.add('old');
      const id = speakerId(speaker);
      log.append(h('div', { class: id === 'sol' ? 'ln you' : speaker ? 'ln' : 'ln narr' },
        speaker ? h(
          'span', { class: 'who', style: `color:${(id && SPEAKERS[id]) || SCREENS.speaker}` }, speaker,
          roles && T.roles[id as keyof typeof T.roles] ? h('i', { class: 'role' }, ` · ${T.roles[id as keyof typeof T.roles]}`) : null
        ) : null, text));
      while (log.children.length > SCREENS.storyLines) log.firstChild!.remove();
      if (skipping) return;
      hint.textContent = T.screens.story.next;
      await reader();
      hint.textContent = '';
    }

    function pick(choice: Choice) {
      const { resolve } = answer!;
      answer = null;
      choices.replaceChildren();
      hint.textContent = '';
      skipButton.classList.remove('hidden');
      resolve(choice.index);
    }

    /** Resolves with the index of the picked choice. */
    function choose(list: Choice[]) {
      const usual = list.find((choice) => choice.tags.default);
      if (skipping && usual) return Promise.resolve(usual.index);
      if (skipping) hint.textContent = T.screens.story.stopped;
      skipping = false;
      skipButton.classList.toggle('hidden', !usual);
      return new Promise<number>((resolve) => {
        answer = { resolve, usual };
        const press = (choice: Choice) => (event: MouseEvent) => {
          event.stopPropagation();
          audio.play({ type: 'choice' });
          pick(choice);
        };
        choices.replaceChildren(...list.map((choice, index) => h('button', { class: 'btn', onclick: press(choice) }, h('span', { class: 'n' }, index + 1), choice.text)));
        choices.querySelector<HTMLButtonElement>('.btn')!.focus({ preventScroll: true });
      });
    }

    /** A page of the epilogue. */
    async function card({ speaker, text, tags }: Line) {
      if (tags.epilogue) skipping = false;
      if (!text || skipping) return;
      keysFrom = performance.now() + SCREENS.epilogueGuard;
      open(h('div', { class: 'overlay', style: 'cursor:pointer', onclick: turn }, h('div', { class: 'epi' },
        speaker ? h('div', { class: 'who' }, speaker) : null, h('div', { class: 'txt' }, text), h('div', { class: 'foot' }, T.screens.story.next))));
      await reader();
    }

    return { mount, line, choose, card, close: () => window.removeEventListener('keydown', onKey) };
  }

  return { createStoryView };
}
