// Strike calls: the tray at the bottom with every strike's arrow code, lit as the arrows are pressed, and what each is waiting for.
import { availableStrikes, strikeCooldown } from '../../sim/calls.js';
import { T } from '../../text/index.js';
import { h, codeEl, createDiff, setCodeProgress } from '../dom.js';
import { strikeIcon } from '../icons.js';

const LOOKS = ['ready', 'cool', 'match', 'dim'];

/** One strike of the tray: {el, update(world)}. */
function createSlot(id, def) {
  const set = createDiff(), { name, role, color, code, cooldown } = def;
  const shade = h('i', { class: 'shade' }), state = h('span', { class: 'st' }), bar = h('i'), arrows = codeEl(code);
  const el = h('div', { class: 'strike slot', style: `--c:${color}` },
    h('div', { class: 'ic', html: strikeIcon(def) }, shade), h('div', { class: 'nm' }, name), state,
    h('div', { class: 'rl' }, role || '\u00a0'), arrows, h('div', { class: 'cdbar' }, bar));

  function update(world) {
    const { ready, entered } = world.call, left = strikeCooldown(world, id), armed = ready === id;
    const matches = !left && entered.length > 0 && entered.every((dir, i) => code[i] === dir);
    const look = armed ? 'ready' : left ? 'cool' : matches ? 'match' : ready || entered.length ? 'dim' : '';
    set('look', look, (v) => LOOKS.forEach((c) => el.classList.toggle(c, c === v)));
    set('state', armed ? T.hud.tray.throw : left ? T.hud.seconds(Math.ceil(left)) : T.hud.tray.ready, (v) => { state.textContent = v; });
    set('lit', armed ? code.length : matches ? entered.length : 0, (n) => setCodeProgress(arrows, n));
    set('left', Math.round((left / (cooldown * world.cooldownMult || 1)) * 100), (percent) => {
      shade.style.height = percent + '%';
      bar.style.width = 100 - percent + '%';
    });
  }
  return { el, update };
}

export function createCallTray() {
  const set = createDiff();
  const key = h('div', { class: 'key' }), row = h('div', { class: 'tray' }), el = h('div', { class: 'hud-tray' }, key, row);
  let slots = [];

  function update(world) {
    const { ready, entered, failFlash } = world.call, ids = availableStrikes(world);
    set('ids', ids.join(), () => {
      slots = ids.map((id) => createSlot(id, world.arsenal[id]));
      row.replaceChildren(...slots.map((slot) => slot.el));
    });
    for (const slot of slots) slot.update(world);
    set('key', !!ready || entered.length > 0, (v) => key.replaceChildren(h('kbd', {}, v ? 'X' : T.hud.tray.arrows), v ? T.hud.tray.cancel : T.hud.tray.strikes));
    set('fail', failFlash > 0, (v) => el.classList.toggle('fail', v));
  }
  return { el, update };
}
