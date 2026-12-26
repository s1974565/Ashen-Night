// What every screen is made of: panels, headlines, figures, buttons that click, menus that resolve with a pick, toasts.
import { SCREENS } from '../../config/ui.js';
import { h } from '../dom.js';

/** A panel on the dark overlay. how: {width (CSS px), share (most of the view's width it takes, vw), cls}. */
export function panel({ width, share = 94, cls = '' }, ...children) {
  return h('div', { class: 'overlay' }, h('div', { class: `panel ${cls}`, style: `width:min(${width}px,${share}vw)` }, ...children));
}

/** Heading of a panel with something at the right end of its line. */
export const headline = (text, ...right) => h('div', { class: 'headline' }, h('h2', {}, text), h('div', {}, ...right));

const stat = ([label, value], cls = '') => h('div', { class: `stat ${cls}` }, h('div', { class: 'k' }, label), h('div', { class: 'v' }, String(value)));

/** Grid of [label, value] figures under a big first one. */
export const stats = (hero, lines, heroCls = '') => h('div', { class: 'stats' }, stat(hero, `hero ${heroCls}`), lines.map((line) => stat(line)));

export function createKit(root, audio) {
  const click = () => audio.play({ type: 'ui' });
  root.addEventListener('pointerover', (e) => {
    const b = e.target.closest?.('.btn, .card[role=button]');
    if (b && !b.contains(e.relatedTarget)) audio.play({ type: 'hover' });
  });

  function show(node) {
    root.replaceChildren(...(node ? [node] : []));
    const ready = [...root.querySelectorAll('.btn')].filter((b) => !b.disabled); // a disabled button takes no focus
    (ready.find((b) => b.classList.contains('primary')) ?? ready[0])?.focus({ preventScroll: true });
  }

  /** Show build(done); resolves with what done() is called with. */
  const menu = (build) => new Promise((resolve) => show(build(resolve)));

  /** content: text, or [text, node...]. quiet: no more than a link. */
  function button(content, onPress, { primary = false, quiet = false, ...attrs } = {}) {
    return h('button', { class: `btn ${primary ? 'primary' : quiet ? 'quiet' : ''}`, ...attrs, onclick: () => { click(); onPress(); } }, content);
  }

  /** Row of toggle buttons for [[id, label]] choices; onPick(id) runs on a click. */
  function segmented(choices, current, onPick) {
    const box = h('div', { class: 'seg' }, choices.map(([id, text]) => {
      const b = button(text, () => {
        [...box.children].forEach((other) => other.classList.toggle('on', other === b));
        onPick(id);
      });
      b.classList.toggle('on', current === id);
      return b;
    }));
    return box;
  }

  function toast(text) {
    const t = h('div', { class: 'toast' }, text);
    document.body.append(t);
    setTimeout(() => t.remove(), SCREENS.toast);
  }

  /** Copy text (call it inside a click) and say `done`. Resolves false where the page may not use the clipboard. */
  async function copy(text, done) {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      return false;
    }
    toast(done);
    return true;
  }

  return { root, audio, click, show, menu, button, segmented, toast, copy };
}
