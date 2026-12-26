// Loading screen of a drop: mission title and brief, progress bar with percent, the phases ticking off, a rotating tip,
// then the "ready" prompt. Everything that moves is a CSS transform or opacity, so it keeps moving through a long slice.
import { LOADING } from '../config/loading.js';
import { clamp } from '../core/math.js';
import { LOADING_SCREEN } from '../config/ui.js';
import { T } from '../text/index.js';
import { h, createDiff } from './dom.js';

/**
 * Creates the loading screen inside root and shows it. info: {eyebrow, title, brief}.
 * Returns {set(fraction, phase), ready(onDrop), fail(text), hide()}.
 */
export function createLoadingScreen(root, audio, { eyebrow = T.screens.loading.title, title = '', brief = '' }) {
  const words = T.screens.loading;
  const fill = h('i');
  const percent = h('span', { class: 'pc' }, '0%');
  const now = h('span', { class: 'now' }, words.preparing);
  const steps = LOADING.phases.map((p) => h('li', {}, words.phases[p.id]));
  const tip = h('p', { class: 'tip' });
  const foot = h('div', { class: 'load-foot' }, tip);
  const ash = Array.from({ length: LOADING_SCREEN.ash }, (_, i) => h('i', { style: `--n:${i};--x:${(i * 61.8) % 100}` }));
  const el = h('div', { class: 'overlay loading' }, h('div', { class: 'load-ash' }, ash),
    h('div', { class: 'load-box' },
      h('div', { class: 'eyebrow' }, eyebrow), h('h2', {}, title), h('p', { class: 'brief' }, brief),
      h('div', { class: 'load-line' }, now, percent),
      h('div', { class: 'load-bar' }, fill, h('b')),
      h('ul', { class: 'load-steps' }, steps), foot));
  let tipAt = Math.floor(Math.random() * words.tips.length), onKey = null;

  function nextTip() {
    tipAt = (tipAt + 1) % words.tips.length;
    tip.textContent = words.tips[tipAt];
    tip.classList.remove('in');
    requestAnimationFrame(() => tip.classList.add('in')); // restarts the fade
  }
  nextTip();
  const tipTimer = setInterval(nextTip, LOADING_SCREEN.tipEvery * 1000);
  root.replaceChildren(el);

  const write = createDiff();
  /** Progress 0..1 and the id of the running phase (LOADING.phases), which ticks the list. Cheap to call after every slice. */
  function set(fraction, phase) {
    write('percent', Math.round(clamp(fraction, 0, 1) * 100), (p) => {
      fill.style.transform = `scaleX(${p / 100})`;
      percent.textContent = `${p}%`;
    });
    if (phase) write('phase', phase, () => {
      const at = LOADING.phases.findIndex((p) => p.id === phase);
      now.textContent = words.phases[phase];
      steps.forEach((s, i) => { s.className = i < at ? 'done' : i === at ? 'on' : ''; });
    });
  }

  /** Add a button and wait for it, or for a click anywhere; onPress() runs inside the click or key handler itself. */
  function ask(text, { anywhere = false, onPress } = {}) {
    return new Promise((resolve) => {
      const button = h('button', { class: 'btn primary' }, text), target = anywhere ? el : button;
      const go = (e) => {
        e.preventDefault();
        target.removeEventListener('click', go);
        stopKeys();
        audio.play({ type: 'ui' });
        onPress?.();
        resolve();
      };
      onKey = (e) => { if ((e.code === 'Space' || e.code === 'Enter') && !e.repeat) go(e); };
      window.addEventListener('keydown', onKey);
      target.addEventListener('click', go);
      el.classList.toggle('asking', anywhere);
      foot.prepend(button);
      button.focus({ preventScroll: true });
    });
  }
  function stopKeys() { window.removeEventListener('keydown', onKey); }

  return {
    el,
    set,
    /** Everything is loaded: resolves when the player clicks or presses Space or Enter; onDrop() runs inside that gesture. */
    ready(onDrop) {
      set(1);
      steps.forEach((s) => { s.className = 'done'; });
      now.textContent = words.ready;
      return ask(words.drop, { anywhere: true, onPress: onDrop });
    },
    /** Loading failed: shows why; resolves when the player dismisses it. */
    fail(text) {
      el.classList.add('failed');
      now.textContent = words.failed;
      tip.textContent = text;
      clearInterval(tipTimer);
      return ask(words.back);
    },
    hide() {
      clearInterval(tipTimer);
      stopKeys();
      el.remove();
    },
  };
}
