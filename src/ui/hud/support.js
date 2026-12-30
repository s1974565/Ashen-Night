// Over the armour panel: how long the strikes still take, and what the called turrets, the flying escorts and the machine squad are doing right now, and what they have destroyed.
import { SUPPORT_UI } from '../../config/ui.js';
import { callsUnderWay } from '../../sim/calls.js';
import { hullOf } from '../../sim/combat.js';
import { T } from '../../text/index.js';
import { h, createDiff } from '../dom.js';
import { healthLeft, turretLeft } from './util.js';

/** What is left of a turret's armour once something has hit it, the plates around it among it. */
function hurtText(s) {
  const hull = hullOf(s);
  return hull.hp < hull.maxHp ? T.hud.support.armor(healthLeft(hull)) : '';
}

/** How long a call takes to come down, or still goes on. */
export const callTime = (left, coming) => T.hud.support[coming ? 'comingIn' : 'timeLeft'](Math.ceil(left));

function createRow(name) {
  const set = createDiff();
  const title = h('span', { class: 'nm' }, name), state = h('span', { class: 'st' });
  const el = h('div', { class: 'sup' }, h('b', { class: 'dot' }), title, state);
  return { el,
    name: (text) => set('name', text, (v) => { title.textContent = v; }),
    state: (text) => set('state', text, (v) => { state.textContent = v; }),
    lit: (on, kind) => set(kind, on, (v) => el.classList.toggle(kind, v)) };
}

export function createSupport() {
  const set = createDiff();
  const turrets = new Map(); // name of a kind of turret → its row
  const turretList = h('div'), calls = Array.from({ length: SUPPORT_UI.maxCalls }, () => createRow('')), escort = createRow(''), squad = createRow('');
  const el = h('div', { class: 'hud-support hidden' }, calls.map((row) => row.el), turretList, escort.el, squad.el);

  /** What was called and is on its way or still going on; returns how many there are. */
  function updateCalls(w) {
    const list = callsUnderWay(w);
    calls.forEach((row, i) => {
      const call = list[i];
      set(`call${i}`, !!call, (v) => row.el.classList.toggle('hidden', !v));
      if (!call) return;
      row.name(call.def.name);
      row.state(callTime(call.left, call.coming));
      row.lit(!call.coming, 'firing');
      row.lit(!call.coming && call.left < SUPPORT_UI.ending.call, 'ending');
    });
    return list.length;
  }

  /** A row for each kind of turret that stands: how many, and how the one is off that is worst off. */
  function updateTurrets(w) {
    const kinds = new Map();
    for (const s of w.sentries) if (!s.town) kinds.set(s.def.name, [...(kinds.get(s.def.name) ?? []), s]);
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
      const left = (s) => (Number.isFinite(s.maxAmmo) ? s.ammo / s.maxAmmo : 1), whole = (s) => { const { hp, maxHp } = hullOf(s); return hp / maxHp; };
      const low = list.reduce((a, b) => (left(b) < left(a) ? b : a)), hurt = list.reduce((a, b) => (whole(b) < whole(a) ? b : a));
      row.name(list.length > 1 ? T.hud.support.several(name, list.length) : name);
      row.state(`${turretLeft(low)}${Number.isFinite(low.maxAmmo) ? hurtText(hurt) : ''} · ${T.hud.support.kills(list.reduce((sum, s) => sum + (s.kills ?? 0), 0))}`);
      row.lit(list.some((s) => s.firing), 'firing');
      row.lit(left(low) < SUPPORT_UI.ending.ammo || whole(hurt) < SUPPORT_UI.ending.hp, 'ending');
    }
  }

  /** The wing that is with the player; true while there is one. */
  function updateEscort(w) {
    const wing = w.wings.find((g) => !g.gone);
    set('escort', !!wing, (v) => escort.el.classList.toggle('hidden', !v));
    if (!wing) return false;
    escort.name(wing.def.name);
    escort.state(wing.up ? `${T.hud.seconds(Math.ceil(wing.life))} · ${T.hud.support.kills(wing.kills)}` : T.hud.support.onTheWay);
    escort.lit(wing.craft.some((c) => c.firing), 'firing');
    escort.lit(wing.life < SUPPORT_UI.ending.escort, 'ending');
    return true;
  }

  return { el, update(w) {
    const allies = w.allies.length, escorted = updateEscort(w), called = updateCalls(w);
    updateTurrets(w);
    set('squad', allies > 0, (v) => squad.el.classList.toggle('hidden', !v));
    if (allies) {
      squad.name(T.hud.support.allies(allies));
      squad.state(T.hud.support.kills(w.stats.killsBy?.ally ?? 0));
    }
    set('on', allies > 0 || escorted || called > 0 || turrets.size > 0, (v) => el.classList.toggle('hidden', !v));
  } };
}
