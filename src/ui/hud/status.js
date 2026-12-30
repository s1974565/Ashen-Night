// Bottom-left panel: armour, how many mechs are left in reserve, the squads in reserve of a siege, the supply station's help, dash and rocket recharge
// where the mech has them.
import { PLAYER, STRIKES } from '../../config/index.js';
import { clamp } from '../../core/math.js';
import { knows } from '../../sim/player.js';
import { T } from '../../text/index.js';
import { h, createDiff } from '../dom.js';
import { strikeIcon } from '../icons.js';

/** A recharge chip: set(percent). */
function chip(name, key) {
  const set = createDiff(), fill = h('i');
  const el = h('div', { class: 'chip' }, fill, h('span', {}, name), h('kbd', {}, key));
  return { el, update: (left, full) => set('fill', left > 0 ? Math.round((1 - left / full) * 20) * 5 : 100, (v) => {
    fill.style.width = v + '%';
    el.classList.toggle('ok', v >= 100);
  }) };
}

export function createStatus(banner) {
  const set = createDiff(), words = T.hud.status;
  const mode = h('span', { class: 'mode' }), warning = h('span', { class: 'warn' }), value = h('span', { class: 'val' });
  const bar = h('i'), spares = h('b'), spareRow = h('div', { class: 'spares' }, h('i', { html: strikeIcon(STRIKES.mechdrop) }), h('span', {}, words.spares), spares), squads = h('div', { class: 'pips hidden' });
  const charged = h('span', { class: 'boost charge hidden' }), served = h('span', { class: 'boost serve hidden' }, words.served);
  const dash = chip(words.dash, 'Shift'), rocket = chip(words.rockets, words.rocketKey);
  const el = h('div', { class: 'hud-status' },
    h('div', { class: 'lbl' }, h('span', {}, mode, warning), value), h('div', { class: 'bar2 hp' }, bar), spareRow, squads,
    h('div', { class: 'boosts' }, served, charged),
    h('div', { class: 'chips' }, dash.el, rocket.el));

  /** stage: how hurt the player is (hud/health.js). */
  function update(w, stage) {
    const p = w.player, mech = p.mode === 'mech', frac = clamp(p.hp / p.maxHp, 0, 1);
    set('mode', p.mode, (v) => {
      mode.textContent = words.mode[v];
      el.classList.toggle('pilot', v === 'pilot');
    });
    set('dash', knows(w, p, 'dash'), (v) => dash.el.classList.toggle('hidden', !v));
    set('rocket', mech, (v) => rocket.el.classList.toggle('hidden', !v));
    set('hp', Math.ceil(p.hp), (v) => { value.textContent = v; });
    set('bar', Math.round(frac * 200), (v) => { bar.style.width = v / 2 + '%'; });
    set('stage', stage, (v) => el.setAttribute('data-stage', v));
    set('warning', T.hud.health[p.mode]?.[stage - 1] ?? '', (v) => { warning.textContent = v; });
    set('spares', w.reinforce, (n) => {
      spares.textContent = n;
      spareRow.setAttribute('data-left', Math.min(n, 2)); // 0: none, 1: the last one, 2: more
    });
    set('squads', w.relief?.charges ?? -1, (v) => {
      squads.classList.toggle('hidden', v < 0);
      squads.replaceChildren(`${words.squads} `, ...Array.from({ length: w.relief?.most ?? 0 }, (_, i) => h('b', { class: i < v ? 'on' : '' })));
    });
    set('served', !!p.atStation, (v) => served.classList.toggle('hidden', !v));
    set('charged', Math.ceil(p.overcharge || 0), (v) => {
      charged.classList.toggle('hidden', !v);
      charged.textContent = v ? words.overcharge(v) : '';
    });
    const def = PLAYER[mech ? 'mech' : 'pilot'];
    dash.update(p.dashCd, def.dash.cooldown);
    if (mech) rocket.update(p.rocketCd, w.rocketCooldown);
    set('respawn', w.respawn ? Math.ceil(w.respawn.t) : -1, (v) => {
      if (v >= 0) banner(words.respawn(v), 'ally');
    });
  }
  return { el, update };
}
