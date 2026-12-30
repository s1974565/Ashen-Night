// Minimal DOM helpers shared by the HUD and the screens.
import { MAX_DPR } from '../config/presentation/ui.ts';

export type Child = Node | string | number | boolean | null | undefined;
export type Content = Child | readonly Child[];
type Handlers = { [Key in keyof HTMLElementEventMap as `on${Key}`]?: false | ((event: HTMLElementEventMap[Key]) => void) };
type Listener = Handlers[keyof Handlers];
export type Attributes = Handlers & Record<string, string | number | boolean | null | undefined | Listener>;

/** Event targets may also be the window or a text node. */
export function isElement(target: EventTarget | null): target is Element {
  return !!target && 'closest' in target && typeof target.closest === 'function';
}

/** Create an element: h('div', {class, html, onclick, ...attrs}, ...children). */
export function h<Tag extends keyof HTMLElementTagNameMap>(tag: Tag, attrs: Attributes = {}, ...children: Content[]) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs || {})) {
    if (value === undefined || value === null || value === false) continue;
    if (key === 'class') el.className = String(value);
    else if (key === 'html') el.innerHTML = String(value);
    else if (key.startsWith('on')) el.addEventListener(key.slice(2), value as EventListener);
    else el.setAttribute(key, value === true ? '' : String(value));
  }
  for (const child of children.flat()) {
    if (child === null || child === undefined || child === false) continue;
    el.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return el;
}

/** Size a canvas in CSS px for the screen's pixel density. begin() clears it and scales the context back to CSS px. */
export function dprCanvas(canvas: HTMLCanvasElement, width: number, height: number) {
  const dpr = Math.min(MAX_DPR, globalThis.devicePixelRatio || 1);
  canvas.width = width * dpr;
  canvas.height = height * dpr;
  canvas.style.width = width + 'px';
  canvas.style.height = height + 'px';
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');
  return { ctx, dpr, begin: () => { ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, width, height); } };
}

const ARROW: Record<string, string> = { U: '↑', D: '↓', L: '←', R: '→' };

/** Arrow row for a strike code; the first `entered` arrows are lit. */
export function codeEl(code: readonly string[], entered = 0) {
  return h('span', { class: 'code' }, code.map((direction, index) => h('span', { class: index < entered ? 'on' : '' }, ARROW[direction])));
}

/** Light the first n arrows of an element made by codeEl. */
export function setCodeProgress(el: Element, count: number) {
  const arrows = el.children;
  for (let index = 0; index < arrows.length; index++) arrows[index].classList.toggle('on', index < count);
}

/** A strike code as plain text, e.g. "↓ ↑ → ↓". */
export const codeText = (code: readonly string[]) => code.map((direction) => ARROW[direction]).join(' ');

/** Escape text for innerHTML. */
const ENTITIES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
export const esc = (text: unknown) => String(text).replace(/[&<>"]/g, (character) => ENTITIES[character]);

/** Change cache: set(key, value, fn) runs fn(value) only when the value for key changed. */
export function createDiff() {
  const last: Record<string, unknown> = {};
  const set = <Value>(key: string | number, value: Value, fn: (current: Value) => void) => {
    if (last[key] === value) return;
    last[key] = value;
    fn(value);
  };
  return set;
}

/** Short label for a KeyboardEvent.code: 'KeyV' → 'V', 'Digit1' → '1', 'ShiftLeft' → 'Shift', 'Escape' → 'Esc'. */
export const keyLabel = (code: string) => code.replace(/^(Key|Digit|Numpad)/, '').replace(/(Left|Right)$/, '').replace('Escape', 'Esc');
