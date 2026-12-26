// "Click to take the seat" over a mission while the pointer is free.
import { T } from '../../text/index.js';
import { h } from '../dom.js';

export function createLockPrompt(root) {
  let prompt = null;
  return {
    /** onClick runs inside the click (it asks for the pointer lock). Safe to call every frame. */
    showLockPrompt(onClick) {
      if (prompt && root.contains(prompt)) return;
      prompt = h('div', { class: 'lock-prompt', onclick: onClick }, h('div', { class: 'lp' },
        h('div', { class: 'big' }, T.screens.lock),
        h('div', { class: 'small' }, h('kbd', {}, 'Esc'), ` ${T.hud.pause}`)));
      root.append(prompt);
    },
    hideLockPrompt() {
      prompt?.remove();
      prompt = null;
    },
  };
}
