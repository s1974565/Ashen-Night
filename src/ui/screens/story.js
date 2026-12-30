// Story between the nights: lines appearing one by one, choices, scene titles, the epilogue's cards, and skipping all of it.
import { CONTROLS } from '../../config/controls.js';
import { SCREENS } from '../../config/ui.js';
import { SPEAKERS, speakerId } from '../../story/radio.js';
import { T } from '../../text/index.js';
import { h, keyLabel } from '../dom.js';

const goesOn = (e) => e.code === 'Space' || e.code === 'Enter';

/**
 * createStoryView() -> {mount, line(step), choose(choices), card(step), close}, a view for readStory (story/reader.js).
 * A press of the skip button or its key goes on without the reader up to the first of: a choice without a default answer, the epilogue,
 * the next mount() (after a night), the end.
 */
export function createStoryScreens({ root, audio, show, click }) {
  function createStoryView() {
    const log = h('div', { class: 'log' }), choices = h('div', { class: 'choices' }), hint = h('div', { class: 'hint' });
    // never takes the focus, so Space stays "go on"
    const skipButton = h('button', { class: 'skip', tabindex: -1, onmousedown: (e) => e.preventDefault(), onclick: pressSkip },
      T.screens.story.skip, h('kbd', {}, keyLabel(CONTROLS.skipStory[0])));
    const page = h('div', { class: 'story', onclick: turn }, log, choices, hint);
    let shown = page, skipping = false, keysFrom = 0;
    let turnPage = null, endWait = null, answer = null; // what goes on when the reader does, when a pause is over, with an answer
    let sceneCard = null, roles = false; // whether what they do stands beside the names in this scene

    /** Goes on once the reader does. */
    const reader = () => new Promise((resolve) => { turnPage = resolve; });

    /** Goes on after ms, or at once on a skip. */
    const pause = (ms) => new Promise((resolve) => {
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
      if (answer) pick(answer.usual);
    }

    function pressSkip(e) {
      e.stopPropagation();
      skip();
    }

    function onKey(e) {
      if (!root.contains(shown)) return;
      if (CONTROLS.skipStory.includes(e.code) && !e.repeat) skip();
      if (goesOn(e) && turnPage && performance.now() >= keysFrom) {
        e.preventDefault();
        turn();
      }
      if (/^Digit[1-9]$/.test(e.code)) choices.querySelectorAll('.btn')[+e.code.slice(5) - 1]?.click();
    }
    window.addEventListener('keydown', onKey);

    /** Shows a node with the skip button on it. */
    function open(node) {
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

    function openScene(title) {
      log.replaceChildren();
      if (skipping) return;
      const card = h('div', { class: 'scene-card', onanimationend: () => card.remove() }, title);
      sceneCard = card;
      page.append(card);
    }

    async function line({ speaker, text, tags }) {
      if (tags.scene) {
        roles = !!tags.roles;
        openScene(tags.scene);
        if (!skipping) await pause(SCREENS.sceneLead);
      }
      if (!text) return;
      for (const old of log.children) old.classList.add('old');
      const id = speakerId(speaker);
      log.append(h('div', { class: id === 'sol' ? 'ln you' : speaker ? 'ln' : 'ln narr' },
        speaker ? h('span', { class: 'who', style: `color:${SPEAKERS[id] || SCREENS.speaker}` }, speaker, roles && T.roles[id] ? h('i', { class: 'role' }, ` · ${T.roles[id]}`) : null) : null, text));
      while (log.children.length > SCREENS.storyLines) log.firstChild.remove();
      if (skipping) return;
      hint.textContent = T.screens.story.next;
      await reader();
      hint.textContent = '';
    }

    function pick(choice) {
      const { resolve } = answer;
      answer = null;
      choices.replaceChildren();
      hint.textContent = '';
      skipButton.classList.remove('hidden');
      resolve(choice.index);
    }

    /** Resolves with the index of the picked choice. */
    function choose(list) {
      const usual = list.find((c) => c.tags.default);
      if (skipping && usual) return Promise.resolve(usual.index);
      if (skipping) hint.textContent = T.screens.story.stopped;
      skipping = false;
      skipButton.classList.toggle('hidden', !usual);
      return new Promise((resolve) => {
        answer = { resolve, usual };
        const press = (choice) => (e) => {
          e.stopPropagation();
          audio.play({ type: 'choice' });
          pick(choice);
        };
        choices.replaceChildren(...list.map((c, i) => h('button', { class: 'btn', onclick: press(c) }, h('span', { class: 'n' }, i + 1), c.text)));
        choices.querySelector('.btn').focus({ preventScroll: true });
      });
    }

    /** A page of the epilogue. */
    async function card({ speaker, text, tags }) {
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
