// Over the armour panel: what the called turrets, the flying escorts and the machine squad are doing right now, and what they have destroyed.
import { SUPPORT_UI } from '../../config/ui.js';
import { T } from '../../text/index.js';
import { h, createDiff } from '../dom.js';
import { healthLeft, percentLeft } from './util.js';

export const ammoText = (s) => T.hud.support.ammo(percentLeft(s.ammo, s.maxAmmo));
/** What is left of a turret's armour once something has hit it. */
export const hurtText = (s) => (s.hp < s.maxHp ? T.hud.support.armor(healthLeft(s)) : '');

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
  const turrets = new Map(); // sentry → its row
  const turretList = h('div'), escort = createRow(''), squad = createRow('');
  const el = h('div', { class: 'hud-support hidden' }, turretList, escort.el, squad.el);

  function updateTurrets(w) {
    for (const [s, row] of turrets) {
      if (w.sentries.includes(s)) continue;
      row.el.remove();
      turrets.delete(s);
    }
    for (const s of w.sentries) {
      if (s.town) continue;
      let row = turrets.get(s);
      if (!row) {
        if (turrets.size >= SUPPORT_UI.maxTurrets) continue;
        turrets.set(s, row = createRow(s.def.name));
        turretList.append(row.el);
      }
      row.state(`${ammoText(s)}${hurtText(s)} · ${T.hud.support.kills(s.kills ?? 0)}`);
      row.lit(!!s.firing, 'firing');
      row.lit(s.ammo < s.maxAmmo * SUPPORT_UI.ending.ammo || s.hp < s.maxHp * SUPPORT_UI.ending.hp, 'ending');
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
    const allies = w.allies.length, escorted = updateEscort(w);
    updateTurrets(w);
    set('squad', allies > 0, (v) => squad.el.classList.toggle('hidden', !v));
    if (allies) {
      squad.name(T.hud.support.allies(allies));
      squad.state(T.hud.support.kills(w.stats.killsBy?.ally ?? 0));
    }
    set('on', allies > 0 || escorted || turrets.size > 0, (v) => el.classList.toggle('hidden', !v));
  } };
}
