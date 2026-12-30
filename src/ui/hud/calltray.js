// Strike calls: the tray at the bottom with every strike's arrow code, lit as the arrows are pressed, and what each is waiting for; larger and in a halo what the battle offers beside them
// (`special`): the fleet's bombardment, and above all the call for a new mech while the pilot has none. createMechCall: the same call in words under the crosshair.
import { LOADOUT_SLOTS, STRIKES } from '../../config/index.js';
import { heldStrikes, isClosed, mechLost, mechWanted, strikeCooldown } from '../../sim/calls.js';
import { squadsFull } from '../../sim/squad/room.js';
import { T } from '../../text/index.js';
import { h, codeEl, createDiff, setCodeProgress } from '../dom.js';
import { strikeIcon } from '../icons.js';

const LOOKS = ['ready', 'cool', 'match', 'dim', 'closed'];

/** One strike of the tray: {id, el, update(world)}. */
function createSlot(id, def) {
  const set = createDiff(), { name, color, code, cooldown, special } = def;
  const shade = h('i', { class: 'shade' }), state = h('span', { class: 'st' }), bar = h('i'), arrows = codeEl(code);
  const el = h('div', { class: `strike slot ${id}`, style: `--c:${color}` },
    h('div', { class: 'ic', html: strikeIcon(def) }, shade), h('div', { class: 'nm' }, name), state, arrows, h('div', { class: 'cdbar' }, bar));

  function update(world) {
    const { ready, entered } = world.call, left = strikeCooldown(world, id), armed = ready === id, closed = isClosed(world, id), full = !left && def.kind === 'squad' && squadsFull(world);
    const matches = !left && entered.length > 0 && entered.every((dir, i) => code[i] === dir);
    const look = closed ? 'closed' : armed ? 'ready' : left ? 'cool' : matches ? 'match' : full || ready || entered.length ? 'dim' : '';
    set('look', look, (v) => LOOKS.forEach((c) => el.classList.toggle(c, c === v)));
    set('state', closed ? '' : armed ? T.hud.tray.throw : left ? T.hud.seconds(Math.ceil(left)) : full ? T.hud.tray.full : T.hud.tray.ready, (v) => { state.textContent = v; });
    set('special', special && (def.kind === 'mechdrop' || !mechWanted(world)), (v) => el.classList.toggle('special', v));
    set('lit', armed ? code.length : matches ? entered.length : 0, (n) => setCodeProgress(arrows, n));
    set('left', Math.round((left / (cooldown * world.cooldownMult || 1)) * 100), (percent) => {
      shade.style.height = percent + '%';
      bar.style.width = 100 - percent + '%';
    });
  }
  return { id, el, update };
}

/** Under the crosshair while a pilot has no mech: that they can call one, its arrows and how many are left; or that there is none. Not while a strike is armed, whose own caption stands there. */
export function createMechCall() {
  const set = createDiff(), { code } = STRIKES.mechdrop, arrows = codeEl(code);
  const word = h('b'), left = h('span', { class: 'left' }), el = h('div', { class: 'mech-call', style: `--c:${STRIKES.mechdrop.color}` }, word, arrows, left);
  return { el, update(world) {
    const { ready, entered } = world.call, on = mechLost(world) && !ready, any = mechWanted(world);
    set('on', on, (v) => el.classList.toggle('on', v));
    if (!on) return;
    set('any', any, (v) => {
      el.classList.toggle('none', !v);
      word.textContent = v ? T.hud.reticle.callMech : T.hud.reticle.noMech;
    });
    set('left', any ? world.reinforce : -1, (n) => { left.textContent = n < 0 ? T.hud.reticle.noMechThen : T.hud.reticle.mechsLeft(n); });
    if (any) set('lit', entered.every((dir, i) => code[i] === dir) ? entered.length : 0, (n) => setCodeProgress(arrows, n));
  } };
}

export function createCallTray() {
  const set = createDiff();
  const key = h('div', { class: 'key' }), row = h('div', { class: 'tray' }), el = h('div', { class: 'hud-tray' }, key, row);
  let slots = [];

  function update(world) {
    const { ready, entered, failFlash } = world.call, ids = heldStrikes(world);
    set('many', world.mission.slots > LOADOUT_SLOTS, (v) => el.classList.toggle('many', v));
    set('ids', ids.join(), () => {
      const before = slots;
      slots = ids.map((id) => before.find((slot) => slot.id === id) ?? createSlot(id, world.arsenal[id]));
      // those that stay are not touched: put in again they would come in with their flash once more
      for (const slot of before) if (!slots.includes(slot)) slot.el.remove();
      for (const [i, { el: at }] of slots.entries()) if (row.children[i] !== at) row.insertBefore(at, row.children[i] ?? null);
    });
    for (const slot of slots) slot.update(world);
    set('mech', mechWanted(world), (v) => el.classList.toggle('mech', v));
    set('key', !!ready || entered.length > 0, (v) => {
      key.classList.toggle('cancel', v);
      key.replaceChildren(h('kbd', {}, v ? 'X' : T.hud.tray.arrows), v ? T.hud.tray.cancel : T.hud.tray.strikes);
    });
    set('fail', failFlash > 0, (v) => el.classList.toggle('fail', v));
  }
  return { el, update };
}
