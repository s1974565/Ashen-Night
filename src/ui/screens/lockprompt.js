// "Click to take the seat" over a mission while the pointer is free.
import { h } from '../dom.js';

export function createLockPrompt(root) {
  let prompt = null;
  return {
    /** onClick runs inside the click (it asks for the pointer lock). Safe to call every frame. */
    showLockPrompt(onClick) {
      if (prompt && root.contains(prompt)) return;
      prompt = h('div', { class: 'lock-prompt', onclick: onClick }, h('div', { class: 'lp' },
        h('div', { class: 'big' }, '클릭해서 조종석에 앉기'),
        h('div', { class: 'small' }, h('kbd', {}, 'Esc'), ' 일시 정지')));
      root.append(prompt);
    },
    hideLockPrompt() {
      prompt?.remove();
      prompt = null;
    },
  };
}
