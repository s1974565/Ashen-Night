// What every screen is made of: panels, section heads, buttons that click, menus that resolve with a pick, toasts.
import { DIFFICULTY } from '../../config/index.ts';
import { T } from '../../text/index.ts';
import { SCREENS } from '../../config/presentation/ui.ts';
import { h, isElement } from '../dom.ts';
import type { Content, Attributes } from '../dom.ts';
import type { createAudio } from '../../audio/index.ts';

export type Kit = ReturnType<typeof createKit>;
export type Audio = ReturnType<typeof createAudio>;

/** A panel on the dark overlay. how: {width (CSS px), share (most of the view's width it takes, vw), cls}. */
export function panel({ width, share = 94, cls = '' }: { width: number; share?: number; cls?: string }, ...children: Content[]) {
  return h('div', { class: 'overlay' }, h('div', { class: `panel ${cls}`, style: `width:min(${width}px,${share}vw)` }, ...children));
}

/** Heading of a section of a panel. aside: what stands quietly behind it, text or a node: how many are picked, the name of a place. */
export const sectionHead = (title: string, aside: Content = null) => h('h3', { class: 'sec' }, title, aside !== null && h('span', { class: 'aside' }, aside));

/** A bar that stays at the top of a panel while the rest scrolls. counts: [[label, value], ...], the first one large; end: node at its right end. */
export const stockBar = (counts: [string, Content][], end: Content = null) => h('div', { class: 'stock' },
  counts.map(([label, value], index) => h('span', { class: index ? 'count' : 'count main' }, `${label} `, h('b', {}, value))), end);

export const optionRow = (label: string, control: HTMLElement) => h('div', { class: 'opt-row' }, h('div', { class: 'k' }, label), control);

/** Buttons that set setup.difficulty. */
export const difficultyRow = ({ segmented }: Kit, setup: { difficulty: string }) => optionRow(T.screens.difficulty,
  segmented(Object.entries(DIFFICULTY).map(([id, difficulty]) => [id, difficulty.label]), setup.difficulty, (id) => { setup.difficulty = id; }));

export function createKit(root: HTMLElement, audio: Audio) {
  const click = () => audio.play({ type: 'ui' });
  root.addEventListener('pointerover', (event) => {
    if (!isElement(event.target)) return;
    const hovered = event.target.closest('.btn, .card[role=button]');
    if (!hovered || (event.relatedTarget instanceof Node && hovered.contains(event.relatedTarget))) return;
    audio.play({ type: 'hover' });
  });

  function show(node: Node | null) {
    root.replaceChildren(...(node ? [node] : []));
    const ready = [...root.querySelectorAll<HTMLButtonElement>('.btn')].filter((buttonEl) => !buttonEl.disabled); // a disabled button takes no focus
    (ready.find((buttonEl) => buttonEl.classList.contains('primary')) ?? ready[0])?.focus({ preventScroll: true });
  }

  /** Show build(done); resolves with what done() is called with. */
  const menu = <Pick = void>(build: (done: (pick: Pick) => void) => Node) => new Promise<Pick>((resolve) => show(build(resolve)));

  /** content: text, or [text, node...]. quiet: no more than a link. */
  function button(content: Content, onPress: () => void, { primary = false, quiet = false, ...attrs }: Attributes = {}) {
    return h('button', { class: `btn ${primary ? 'primary' : quiet ? 'quiet' : ''}`, ...attrs, onclick: () => { click(); onPress(); } }, content);
  }

  /** A link that opens in a tab of its own, so that the game stays where it is. content: its address without the scheme if none is given. */
  const link = (address: string, content = address.replace('https://', '')) => h('a', { class: 'link', href: address, target: '_blank', rel: 'noopener noreferrer', onclick: click }, content);

  /** Row of toggle buttons for [[id, label]] choices; onPick(id) runs on a click. */
  function segmented(choices: readonly (readonly string[])[], current: string | undefined | null, onPick: (id: string) => void) {
    const box = h('div', { class: 'seg' }, choices.map(([id, text]) => {
      const buttonEl = button(text, () => {
        [...box.children].forEach((other) => other.classList.toggle('on', other === buttonEl));
        onPick(id);
      });
      buttonEl.classList.toggle('on', current === id);
      return buttonEl;
    }));
    return box;
  }

  function toast(text: string) {
    const toastEl = h('div', { class: 'toast' }, text);
    document.body.append(toastEl);
    setTimeout(() => toastEl.remove(), SCREENS.toast);
  }

  /** Copy text (call it inside a click) and say `done`. Resolves false where the page may not use the clipboard. */
  async function copy(text: string, done: string) {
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
