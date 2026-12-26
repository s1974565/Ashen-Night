// Loading screen of a drop: mission title and brief, progress bar with percent, the phases ticking off, a rotating tip,
// then the "ready" prompt. Everything that moves is a CSS transform or opacity, so it keeps moving through a long slice.
import { LOADING } from '../config/loading.js';
import { clamp } from '../core/math.js';
import { LOADING_SCREEN } from '../config/ui.js';
import { h, createDiff } from './dom.js';

/**
 * Creates the loading screen inside root and shows it. info: {eyebrow, title, brief}.
 * Returns {set(fraction, label), ready(onDrop), fail(text), hide()}.
 */
export function createLoadingScreen(root, audio, { eyebrow = '강하 준비', title = '', brief = '' }) {
  const fill = h('i');
  const percent = h('span', { class: 'pc' }, '0%');
  const now = h('span', { class: 'now' }, '강하 준비 중');
  const steps = LOADING.phases.map((p) => h('li', {}, p.label));
  const tip = h('p', { class: 'tip' });
  const foot = h('div', { class: 'load-foot' }, tip);
  const ash = Array.from({ length: LOADING_SCREEN.ash }, (_, i) => h('i', { style: `--n:${i};--x:${(i * 61.8) % 100}` }));
  const el = h('div', { class: 'overlay loading' }, h('div', { class: 'load-ash' }, ash),
    h('div', { class: 'load-box' },
      h('div', { class: 'eyebrow' }, eyebrow), h('h2', {}, title), h('p', { class: 'brief' }, brief),
      h('div', { class: 'load-line' }, now, percent),
      h('div', { class: 'load-bar' }, fill, h('b')),
      h('ul', { class: 'load-steps' }, steps), foot));
  let tipAt = Math.floor(Math.random() * LOADING_SCREEN.tips.length), onKey = null;

  function nextTip() {
    tipAt = (tipAt + 1) % LOADING_SCREEN.tips.length;
    tip.textContent = LOADING_SCREEN.tips[tipAt];
    tip.classList.remove('in');
    requestAnimationFrame(() => tip.classList.add('in')); // restarts the fade
  }
  nextTip();
  const tipTimer = setInterval(nextTip, LOADING_SCREEN.tipEvery * 1000);
  root.replaceChildren(el);

  const write = createDiff();
  /** Progress 0..1 and the label of the running phase (one of LOADING.phases ticks the list). Cheap to call after every slice. */
  function set(fraction, label) {
    write('percent', Math.round(clamp(fraction, 0, 1) * 100), (p) => {
      fill.style.transform = `scaleX(${p / 100})`;
      percent.textContent = `${p}%`;
    });
    if (label) write('label', label, () => {
      const at = LOADING.phases.findIndex((p) => p.label === label);
      now.textContent = label;
      if (at >= 0) steps.forEach((s, i) => { s.className = i < at ? 'done' : i === at ? 'on' : ''; });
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
      now.textContent = '준비 완료';
      return ask('클릭하면 강하해요', { anywhere: true, onPress: onDrop });
    },
    /** Loading failed: shows why; resolves when the player dismisses it. */
    fail(text) {
      el.classList.add('failed');
      now.textContent = '강하를 준비하지 못했어요';
      tip.textContent = text;
      clearInterval(tipTimer);
      return ask('돌아가기');
    },
    hide() {
      clearInterval(tipTimer);
      stopKeys();
      el.remove();
    },
  };
}
