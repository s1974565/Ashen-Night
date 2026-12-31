// Bottom-left panel: armour, how many mechs are left in reserve, the squads in reserve of a siege, the supply station's help, dash and rocket recharge
// where the mech has them.
import { CACHE_REWARDS, PLAYER, STRIKES } from '../../config/index.ts';
import { clamp } from '../../core/math.ts';
import { knows } from '../../sim/player.ts';
import { T } from '../../text/index.ts';
import { h, createDiff } from '../dom.ts';
import { strikeIcon } from '../icons.ts';
import { cacheGlow } from './loads.ts';
import type { HealthState } from './health.ts';
import type { World } from '../../sim/types.ts';

/** A recharge chip: set(percent). */
function chip(name: string, key: string) {
  const set = createDiff(), fill = h('i');
  const el = h('div', { class: 'chip' }, fill, h('span', {}, name), h('kbd', {}, key));
  return { el, update: (left: number, full: number) => set('fill', left > 0 ? Math.round((1 - left / full) * 20) * 5 : 100, (value) => {
    fill.style.width = value + '%';
    el.classList.toggle('ok', value >= 100);
  }) };
}

export function createStatus(banner: (text: string, kind: string) => void) {
  const set = createDiff(), words = T.hud.status;
  const mode = h('span', { class: 'mode' }), warning = h('span', { class: 'warn' }), hpValue = h('span', { class: 'val' });
  const bar = h('i'), spares = h('b'), spareRow = h(
    'div', { class: 'spares' }, h('i', { html: strikeIcon(STRIKES.mechdrop) }), h('span', {}, words.spares),
    spares
  ), squads = h('div', { class: 'pips hidden' });
  function timedBoost(key: string, style: string, label: (seconds: number) => string) {
    const el = h('span', { class: `boost ${style} hidden` });
    return { el, update: (remaining: number) => set(key, Math.ceil(remaining), (value) => {
      el.classList.toggle('hidden', !value);
      el.textContent = value ? label(value) : '';
    }) };
  }
  const charged = timedBoost('charged', 'charge', words.overcharge), served = h('span', { class: 'boost serve hidden' }, words.served);
  const rockets = timedBoost('rockets', 'charge', seconds => words.rocketBoost(seconds, CACHE_REWARDS.ammo.cooldownCut));
  const protectedByKit = timedBoost('medkit', 'serve', seconds => words.invulnerable(seconds, CACHE_REWARDS.medkit.speedBonus));
  const dash = chip(words.dash, 'Shift'), rocket = chip(words.rockets, words.rocketKey);
  const health = h('div', { class: 'bar2 hp' }, bar);
  const healthGlow = cacheGlow(health), rocketGlow = cacheGlow(rocket.el);
  const el = h('div', { class: 'hud-status' },
    h('div', { class: 'lbl' }, h('span', {}, mode, warning), hpValue), health, spareRow, squads,
    h('div', { class: 'boosts' }, served, charged.el, rockets.el, protectedByKit.el),
    h('div', { class: 'chips' }, dash.el, rocket.el));

  function update(world: World, { stage, immunity }: HealthState) {
    const player = world.player, mech = player.mode === 'mech';
    const frac = immunity > 0 ? 1 : clamp(player.hp / player.maxHp, 0, 1);
    set('mode', player.mode, (value) => {
      mode.textContent = words.mode[value];
      el.classList.toggle('pilot', value === 'pilot');
    });
    set('dash', knows(world, player, 'dash'), (value) => dash.el.classList.toggle('hidden', !value));
    set('rocket', mech, (value) => rocket.el.classList.toggle('hidden', !value));
    set('hp', Math.ceil(player.hp), (value) => { hpValue.textContent = String(value); });
    set('bar', Math.round(frac * 200), (value) => { bar.style.width = value / 2 + '%'; });
    set('stage', stage, (value) => el.setAttribute('data-stage', String(value)));
    set('warning', T.hud.health[player.mode as keyof typeof T.hud.health]?.[stage - 1] ?? '', (value) => { warning.textContent = value; });
    set('spares', world.reinforce, (remaining) => {
      spares.textContent = String(remaining);
      spareRow.setAttribute('data-left', String(Math.min(remaining, 2))); // 0: none, 1: the last one, 2: more
    });
    set('squads', world.relief?.charges ?? -1, (value) => {
      squads.classList.toggle('hidden', value < 0);
      squads.replaceChildren(`${words.squads} `, ...Array.from({ length: world.relief?.most ?? 0 }, (_, index) => h('b', { class: index < value ? 'on' : '' })));
    });
    set('served', !!player.atStation, (value) => served.classList.toggle('hidden', !value));
    charged.update(player.overcharge || 0);
    rockets.update(player.rocketBoost || 0);
    protectedByKit.update(immunity);
    healthGlow(immunity > 0, world.time);
    rocketGlow(mech && world.status === 'running' && player.rocketBoost > 0, world.time);
    const def = PLAYER[mech ? 'mech' : 'pilot'];
    dash.update(player.dashCd, def.dash.cooldown);
    if (mech) rocket.update(player.rocketCd, world.rocketCooldown);
    set('respawn', world.respawn ? Math.ceil(world.respawn.t) : -1, (value) => {
      if (value >= 0) banner(words.respawn(value), 'ally');
    });
  }
  return { el, update };
}
