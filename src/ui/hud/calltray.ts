// Strike calls: the tray at the bottom with every strike's arrow code, lit as the arrows are pressed, and what each is waiting for; larger and in a halo what the battle offers beside them
// (`special`): the fleet's bombardment, and above all the call for a new mech while the pilot has none. createMechCall: the same call in words under the crosshair.
import { LOADOUT_SLOTS, STRIKES } from '../../config/index.ts';
import { heldStrikes, isClosed, mechLost, mechWanted, strikeCooldown } from '../../sim/calls.ts';
import { squadsFull } from '../../sim/squad/room.ts';
import { T } from '../../text/index.ts';
import { h, codeEl, createDiff, setCodeProgress } from '../dom.ts';
import { strikeIcon } from '../icons.ts';
import type { World } from '../../sim/types.ts';

const LOOKS = ['ready', 'cool', 'match', 'dim', 'closed'];

/** One strike of the tray: {id, el, update(world)}. */
function createSlot(id: string, def: World['arsenal'][string]) {
  const set = createDiff(), { name, color, code, cooldown, special } = def;
  const shade = h('i', { class: 'shade' }), state = h('span', { class: 'st' }), bar = h('i'), arrows = codeEl(code);
  const el = h('div', { class: `strike slot ${id}`, style: `--c:${color}` },
    h('div', { class: 'ic', html: strikeIcon(def) }, shade), h('div', { class: 'nm' }, name), state, arrows, h('div', { class: 'cdbar' }, bar));

  function update(world: World) {
    const { ready, entered } = world.call, left = strikeCooldown(world, id), armed = ready === id, closed = isClosed(world, id), full = !left && def.kind === 'squad' && squadsFull(world);
    const matches = !left && entered.length > 0 && entered.every((dir, index) => code[index] === dir);
    const look = closed ? 'closed' : armed ? 'ready' : left ? 'cool' : matches ? 'match' : full || ready || entered.length ? 'dim' : '';
    set('look', look, (value) => LOOKS.forEach((className) => el.classList.toggle(className, className === value)));
    set('state', closed ? '' : armed ? T.hud.tray.throw : left ? T.hud.seconds(Math.ceil(left)) : full ? T.hud.tray.full : T.hud.tray.ready, (value) => { state.textContent = value; });
    set('special', special && (def.kind === 'mechdrop' || !mechWanted(world)), (value) => el.classList.toggle('special', value));
    set('lit', armed ? code.length : matches ? entered.length : 0, (count) => setCodeProgress(arrows, count));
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
  return { el, update(world: World) {
    const { ready, entered } = world.call, on = mechLost(world) && !ready, any = mechWanted(world);
    set('on', on, (value) => el.classList.toggle('on', value));
    if (!on) return;
    set('any', any, (value) => {
      el.classList.toggle('none', !value);
      word.textContent = value ? T.hud.reticle.callMech : T.hud.reticle.noMech;
    });
    set('left', any ? world.reinforce : -1, (count) => { left.textContent = count < 0 ? T.hud.reticle.noMechThen : T.hud.reticle.mechsLeft(count); });
    if (any) set('lit', entered.every((dir, index) => code[index] === dir) ? entered.length : 0, (count) => setCodeProgress(arrows, count));
  } };
}

export function createCallTray() {
  const set = createDiff();
  const key = h('div', { class: 'key' }), row = h('div', { class: 'tray' }), el = h('div', { class: 'hud-tray' }, key, row);
  let slots: ReturnType<typeof createSlot>[] = [];

  function update(world: World) {
    const { ready, entered, failFlash } = world.call, ids = heldStrikes(world);
    set('many', (world.mission.slots ?? 0) > LOADOUT_SLOTS, (value) => el.classList.toggle('many', value));
    set('ids', ids.join(), () => {
      const before = slots;
      slots = ids.map((id) => before.find((slot) => slot.id === id) ?? createSlot(id, world.arsenal[id]));
      // those that stay are not touched: put in again they would come in with their flash once more
      for (const slot of before) if (!slots.includes(slot)) slot.el.remove();
      for (const [index, { el: at }] of slots.entries()) if (row.children[index] !== at) row.insertBefore(at, row.children[index] ?? null);
    });
    for (const slot of slots) slot.update(world);
    set('mech', mechWanted(world), (value) => el.classList.toggle('mech', value));
    set('key', !!ready || entered.length > 0, (value) => {
      key.classList.toggle('cancel', value);
      key.replaceChildren(h('kbd', {}, value ? 'X' : T.hud.tray.arrows), value ? T.hud.tray.cancel : T.hud.tray.strikes);
    });
    set('fail', failFlash > 0, (value) => el.classList.toggle('fail', value));
  }
  return { el, update };
}
