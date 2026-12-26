// Over the armour panel: what the called turrets and the machine squad are doing right now, and what they have destroyed.
import { SUPPORT_UI } from '../../config/ui.js';
import { h, createDiff } from '../dom.js';
import { healthLeft, percentLeft } from './util.js';

export const ammoText = (s) => `탄약 ${percentLeft(s.ammo, s.maxAmmo)}%`;
/** What is left of a turret's armour once something has hit it. */
export const hurtText = (s) => (s.hp < s.maxHp ? ` · 장갑 ${healthLeft(s)}%` : '');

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
  const turretList = h('div'), squad = createRow(''), el = h('div', { class: 'hud-support hidden' }, turretList, squad.el);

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
      row.state(`${ammoText(s)}${hurtText(s)} · 처치 ${s.kills ?? 0}`);
      row.lit(!!s.firing, 'firing');
      row.lit(s.ammo < s.maxAmmo * SUPPORT_UI.ending.ammo || s.hp < s.maxHp * SUPPORT_UI.ending.hp, 'ending');
    }
  }

  return { el, update(w) {
    const allies = w.allies.length;
    updateTurrets(w);
    set('squad', allies > 0, (v) => squad.el.classList.toggle('hidden', !v));
    if (allies) {
      squad.name(`기계 아군 ${allies}대`);
      squad.state(`처치 ${w.stats.killsBy?.ally ?? 0}`);
    }
    set('on', allies > 0 || turrets.size > 0, (v) => el.classList.toggle('hidden', !v));
  } };
}
