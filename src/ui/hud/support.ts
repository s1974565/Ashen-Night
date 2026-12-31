// Over the armour panel: how long the strikes still take, and what the called turrets, the flying escorts and the machine squad are doing right now, and what they have destroyed.
import { SUPPORT_UI } from '../../config/presentation/ui.ts';
import { callsUnderWay } from '../../sim/calls.ts';
import { hullOf } from '../../sim/combat.ts';
import { T } from '../../text/index.ts';
import { h, createDiff } from '../dom.ts';
import { healthLeft, turretLeft } from './util.ts';
import type { World, Sentry } from '../../sim/types.ts';

/** What is left of a turret's armour once something has hit it, the plates around it among it. */
function hurtText(sentry: Sentry) {
  const hull = hullOf(sentry);
  return hull.hp < hull.maxHp ? T.hud.support.armor(healthLeft(hull)) : '';
}

/** How long a call takes to come down, or still goes on. */
export const callTime = (left: number, coming: boolean) => T.hud.support[coming ? 'comingIn' : 'timeLeft'](Math.ceil(left));

function createRow(name: string) {
  const set = createDiff();
  const title = h('span', { class: 'nm' }, name), state = h('span', { class: 'st' });
  const el = h('div', { class: 'sup' }, h('b', { class: 'dot' }), title, state);
  return { el,
    name: (text: string) => set('name', text, (value) => { title.textContent = value; }),
    state: (text: string) => set('state', text, (value) => { state.textContent = value; }),
    lit: (on: boolean, kind: string) => set(kind, on, (value) => el.classList.toggle(kind, value)) };
}

export function createSupport() {
  const set = createDiff();
  const turrets = new Map<string, ReturnType<typeof createRow>>(); // name of a kind of turret → its row
  const turretList = h('div'), calls = Array.from({ length: SUPPORT_UI.maxCalls }, () => createRow('')), escort = createRow(''), squad = createRow('');
  const el = h('div', { class: 'hud-support hidden' }, calls.map((row) => row.el), turretList, escort.el, squad.el);

  /** What was called and is on its way or still going on; returns how many there are. */
  function updateCalls(world: World) {
    const list = callsUnderWay(world);
    calls.forEach((row, index) => {
      const call = list[index];
      set(`call${index}`, !!call, (value) => row.el.classList.toggle('hidden', !value));
      if (!call) return;
      row.name(call.def.name);
      row.state(callTime(call.left, call.coming));
      row.lit(!call.coming, 'firing');
      row.lit(!call.coming && call.left < SUPPORT_UI.ending.call, 'ending');
    });
    return list.length;
  }

  /** A row for each kind of turret that stands: how many, and how the one is off that is worst off. */
  function updateTurrets(world: World) {
    const kinds = new Map<string, Sentry[]>();
    for (const sentry of world.sentries) {
      if (sentry.town) continue;
      const name = sentry.def.name!, group = kinds.get(name);
      if (group) group.push(sentry);
      else kinds.set(name, [sentry]);
    }
    for (const [name, row] of turrets) {
      if (kinds.has(name)) continue;
      row.el.remove();
      turrets.delete(name);
    }
    for (const [name, list] of kinds) {
      let row = turrets.get(name);
      if (!row) {
        turrets.set(name, row = createRow(name));
        turretList.append(row.el);
      }
      const left = (sentry: Sentry) => (Number.isFinite(sentry.maxAmmo) ? sentry.ammo / sentry.maxAmmo : 1), whole = (sentry: Sentry) => { const { hp, maxHp } = hullOf(sentry); return hp / maxHp; };
      const low = list.reduce((current, candidate) => (left(candidate) < left(current) ? candidate : current)), hurt = list.reduce((current, candidate) => (whole(candidate) < whole(current) ? candidate : current));
      row.name(list.length > 1 ? T.hud.support.several(name, list.length) : name);
      row.state(`${turretLeft(low)}${Number.isFinite(low.maxAmmo) ? hurtText(hurt) : ''} · ${T.hud.support.kills(list.reduce((sum, sentry) => sum + (sentry.kills ?? 0), 0))}`);
      row.lit(list.some((sentry) => sentry.firing), 'firing');
      row.lit(left(low) < SUPPORT_UI.ending.ammo || whole(hurt) < SUPPORT_UI.ending.hp, 'ending');
      row.lit(list.some((sentry) => sentry.empty), 'empty');
    }
  }

  /** The wing that is with the player; true while there is one. */
  function updateEscort(world: World) {
    const wing = world.wings.find((group) => !group.gone);
    set('escort', !!wing, (value) => escort.el.classList.toggle('hidden', !value));
    if (!wing) return false;
    escort.name(wing.def.name);
    escort.state(wing.up ? `${T.hud.seconds(Math.ceil(wing.life))} · ${T.hud.support.kills(wing.kills)}` : T.hud.support.onTheWay);
    escort.lit(wing.craft.some((craft) => craft.firing), 'firing');
    escort.lit(wing.life < SUPPORT_UI.ending.escort, 'ending');
    return true;
  }

  return { el, update(world: World) {
    const allies = world.allies.length, escorted = updateEscort(world), called = updateCalls(world);
    updateTurrets(world);
    set('squad', allies > 0, (value) => squad.el.classList.toggle('hidden', !value));
    if (allies) {
      squad.name(T.hud.support.allies(allies));
      squad.state(T.hud.support.kills(world.stats.killsBy?.ally ?? 0));
    }
    set('on', allies > 0 || escorted || called > 0 || turrets.size > 0, (value) => el.classList.toggle('hidden', !value));
  } };
}
