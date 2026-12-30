// Big lines over the view: the banner of an event and what was refused.
import { HUD } from '../../config/index.js';
import { WORLD_HUD } from '../../config/ui.js';
import { h, createDiff } from '../dom.js';

export function createBanner() {
  const set = createDiff();
  const el = h('div', { class: 'hud-banner hidden' });
  let until = 0;
  return {
    el,
    show(text, kind, now) {
      el.textContent = text;
      el.className = `hud-banner ${kind}`;
      until = now + HUD.bannerLife;
    },
    update(now) { set('on', now < until, (v) => el.classList.toggle('hidden', !v)); },
  };
}

/** Title over the crosshair: that something was refused. */
export function createTitle() {
  const set = createDiff();
  const el = h('div', { class: 'hud-zone hidden' });
  let until = 0;

  function put(cls, life, now, ...lines) {
    el.className = `hud-zone ${cls}`;
    el.replaceChildren(...lines.map(([part, text]) => h('div', { class: part }, text))); // new elements: their CSS animation starts over
    until = now + life;
  }
  return {
    el,
    /** Something was refused: what, and why, in the middle of the view; nothing holds it back. */
    denied(what, why, now) { put('denied', WORLD_HUD.denied, now, ['nm', what], ['un', why]); },
    update(now) { set('on', now < until, (v) => el.classList.toggle('hidden', !v)); },
  };
}
