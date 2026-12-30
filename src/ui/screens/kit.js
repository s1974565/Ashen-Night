// What every screen is made of: panels, section heads, buttons that click, menus that resolve with a pick, toasts.
import { SCREENS } from '../../config/ui.js';
import { h } from '../dom.js';

/** A panel on the dark overlay. how: {width (CSS px), share (most of the view's width it takes, vw), cls}. */
export function panel({ width, share = 94, cls = '' }, ...children) {
  return h('div', { class: 'overlay' }, h('div', { class: `panel ${cls}`, style: `width:min(${width}px,${share}vw)` }, ...children));
}

/** Heading of a section of a panel. aside: what stands quietly behind it, text or a node: how many are picked, the name of a place. */
export const sectionHead = (title, aside = null) => h('h3', { class: 'sec' }, title, aside !== null && h('span', { class: 'aside' }, aside));

/** A bar that stays at the top of a panel while the rest scrolls. counts: [[label, value], ...], the first one large; end: node at its right end. */
export const stockBar = (counts, end = null) => h('div', { class: 'stock' },
  counts.map(([label, value], i) => h('span', { class: i ? 'count' : 'count main' }, `${label} `, h('b', {}, value))), end);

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

  /** A link that opens in a tab of its own, so that the game stays where it is. content: its address without the scheme if none is given. */
  const link = (address, content = address.replace('https://', '')) => h('a', { class: 'link', href: address, target: '_blank', rel: 'noopener noreferrer', onclick: click }, content);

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

  return { root, audio, click, show, menu, button, link, segmented, toast, copy };
}
