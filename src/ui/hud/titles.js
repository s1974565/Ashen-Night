// Big lines over the view: the banner of an event and the name of a place the player walks into.
import { HUD } from '../../config/index.js';
import { TITAN_UI, WORLD_HUD } from '../../config/ui.js';
import { T } from '../../text/index.js';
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

/** Title in the middle of the view: the name of a place, or the giant's announcement, which no place name replaces. */
export function createTitle() {
  const set = createDiff();
  const el = h('div', { class: 'hud-zone hidden' });
  const shownAt = {}; // zone name → when it was last up
  let until = 0, heldUntil = 0;

  function put(cls, life, now, ...lines) {
    el.className = `hud-zone ${cls}`;
    el.replaceChildren(...lines.map(([part, text]) => h('div', { class: part }, text))); // new elements: their CSS animation starts over
    until = now + life;
  }
  return {
    el,
    /** Show the name of the zone in a zoneEnter event; false when it was up a moment ago or something greater is. */
    zone(ev, now) {
      if (!ev.name || now < heldUntil || now - (shownAt[ev.name] ?? -Infinity) < WORLD_HUD.zone.repeat) return false;
      shownAt[ev.name] = now;
      put('', WORLD_HUD.zone.life, now, ['kd', T.zones[ev.kind] || ''], ['nm', ev.name]);
      return true;
    },
    /** The giant is on its way: over, name and under are lines of text. */
    titan(over, name, under, now) {
      put('titan', TITAN_UI.title, now, ['kd', over], ['nm', name], ['un', under]);
      heldUntil = until;
    },
    update(now) { set('on', now < until, (v) => el.classList.toggle('hidden', !v)); },
  };
}
