// Bottom-left panel: armour, reinforcements left, the supply station's help, the recall gauge of an ejected pilot, dash and rocket
// recharge where the mech has them.
import { HEALTH_ALERT, PLAYER } from '../../config/index.js';
import { clamp } from '../../core/math.js';
import { knows } from '../../sim/player.js';
import { h, createDiff } from '../dom.js';

const MODE_LABEL = { mech: '기갑 장갑', pilot: '조종사', dropping: '증원 기갑 낙하 중' };

/** A recharge chip: set(percent). */
function chip(name, key) {
  const set = createDiff(), fill = h('i');
  const el = h('div', { class: 'chip' }, fill, h('span', {}, name), h('kbd', {}, key));
  return { el, update: (left, full) => set('fill', left > 0 ? Math.round((1 - left / full) * 20) * 5 : 100, (v) => {
    fill.style.width = v + '%';
    el.classList.toggle('ok', v >= 100);
  }) };
}

/** Recall gauge, shown while the player is out of the mech; banner(text, kind) announces that it is full. */
function recallGauge(banner) {
  const set = createDiff();
  const value = h('span'), bar = h('i');
  const el = h('div', { class: 'recall hidden' }, h('div', { class: 'lbl' }, h('span', {}, '기갑 재호출'), value), h('div', { class: 'bar2 rc' }, bar));
  let ready = false;
  return { el, update(w) {
    const p = w.player, pilot = p.mode === 'pilot', was = ready, percent = Math.round(p.recall * 100);
    set('on', pilot, (v) => el.classList.toggle('hidden', !v));
    ready = pilot && p.recall >= 1 && !w.mechPending;
    if (!pilot) return;
    set('percent', percent, (v) => { bar.style.width = v + '%'; });
    set('text', p.recall < 1 ? percent + '%' : w.mechPending ? '낙하 중' : '준비됨', (v) => { value.textContent = v; });
    if (ready && !was) banner('기갑을 부르세요', 'ally');
  } };
}

export function createStatus(banner) {
  const set = createDiff();
  const mode = h('span', { class: 'mode' }), warning = h('span', { class: 'warn' }), value = h('span', { class: 'val' });
  const bar = h('i'), pips = h('div', { class: 'pips' });
  const charged = h('span', { class: 'boost charge hidden' }), served = h('span', { class: 'boost serve hidden' }, '보급 중');
  const recall = recallGauge(banner), dash = chip('돌진', 'Shift'), rocket = chip('로켓', '우클릭');
  const el = h('div', { class: 'hud-status' },
    h('div', { class: 'lbl' }, h('span', {}, mode, warning), value), h('div', { class: 'bar2 hp' }, bar), pips,
    h('div', { class: 'boosts' }, served, charged), recall.el,
    h('div', { class: 'chips' }, dash.el, rocket.el));

  /** stage: how hurt the player is (hud/health.js). */
  function update(w, stage) {
    const p = w.player, mech = p.mode === 'mech', frac = clamp(p.hp / p.maxHp, 0, 1);
    set('mode', p.mode, (v) => {
      mode.textContent = MODE_LABEL[v];
      el.classList.toggle('pilot', v === 'pilot');
    });
    set('dash', knows(w, p, 'dash'), (v) => dash.el.classList.toggle('hidden', !v));
    set('rocket', mech && w.abilities.has('rockets'), (v) => rocket.el.classList.toggle('hidden', !v));
    set('hp', Math.ceil(p.hp), (v) => { value.textContent = v; });
    set('bar', Math.round(frac * 200), (v) => { bar.style.width = v / 2 + '%'; });
    set('stage', stage, (v) => el.setAttribute('data-stage', v));
    set('warning', HEALTH_ALERT.stages[stage - 1]?.[p.mode] ?? '', (v) => { warning.textContent = v; });
    const most = w.diff?.reinforce ?? w.reinforce;
    set('pips', `${w.reinforce}/${most}`, () => pips.replaceChildren('증원 ',
      ...Array.from({ length: Math.max(w.reinforce, most) }, (_, i) => h('b', { class: i < w.reinforce ? 'on' : '' }))));
    set('served', !!p.atStation, (v) => served.classList.toggle('hidden', !v));
    set('charged', Math.ceil(p.overcharge || 0), (v) => {
      charged.classList.toggle('hidden', !v);
      charged.textContent = v ? `과충전 ${v}초` : '';
    });
    recall.update(w);
    const def = PLAYER[mech ? 'mech' : 'pilot'];
    dash.update(p.dashCd, def.dash.cooldown);
    if (mech) rocket.update(p.rocketCd, def.rockets.cooldown);
    set('respawn', w.respawn ? Math.ceil(w.respawn.t) : -1, (v) => {
      if (v >= 0) banner(`증원 낙하 ${v}초`, 'ally');
    });
  }
  return { el, update };
}
