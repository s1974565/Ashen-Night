// Minimal DOM helpers shared by the HUD and the screens.
import { MAX_DPR } from '../config/ui.js';

/** Create an element: h('div', {class, html, onclick, ...attrs}, ...children). */
export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'html') el.innerHTML = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

/** Size a canvas in CSS px for the screen's pixel density. begin() clears it and scales the context back to CSS px. */
export function dprCanvas(canvas, w, hgt) {
  const dpr = Math.min(MAX_DPR, globalThis.devicePixelRatio || 1);
  canvas.width = w * dpr;
  canvas.height = hgt * dpr;
  canvas.style.width = w + 'px';
  canvas.style.height = hgt + 'px';
  const ctx = canvas.getContext('2d');
  return { ctx, dpr, begin: () => { ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, w, hgt); } };
}

const ARROW = { U: '↑', D: '↓', L: '←', R: '→' };

/** Arrow row for a strike code; the first `entered` arrows are lit. */
export function codeEl(code, entered = 0) {
  return h('span', { class: 'code' }, code.map((d, i) => h('span', { class: i < entered ? 'on' : '' }, ARROW[d])));
}

/** Light the first n arrows of an element made by codeEl. */
export function setCodeProgress(el, n) {
  const arrows = el.children;
  for (let i = 0; i < arrows.length; i++) arrows[i].classList.toggle('on', i < n);
}

/** A strike code as plain text, e.g. "↓ ↑ → ↓". */
export const codeText = (code) => code.map((d) => ARROW[d]).join(' ');

/** Escape text for innerHTML. */
export const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/** Change cache: set(key, value, fn) runs fn(value) only when the value for key changed. */
export function createDiff() {
  const last = {};
  const set = (key, value, fn) => {
    if (last[key] === value) return;
    last[key] = value;
    fn(value);
  };
  return set;
}

/** Short label for a KeyboardEvent.code: 'KeyV' → 'V', 'Digit1' → '1', 'ShiftLeft' → 'Shift', 'Escape' → 'Esc'. */
export const keyLabel = (code) => code.replace(/^(Key|Digit|Numpad)/, '').replace(/(Left|Right)$/, '').replace('Escape', 'Esc');
