// How far the main gun and the rockets are loaded: a fine line each, left and right of the crosshair and clear of it, with its name under
// it. Amber while it loads, green once it may fire again, clearly for a moment and then faint; the main gun's grows shorter with the rounds
// it fires. A gun without a magazine has none. Styles: page.html (.hud-loads).
import { LOAD_UI } from '../../config/index.ts';
import { T } from '../../text/index.ts';
import { h, createDiff } from '../dom.ts';
import type { World } from '../../sim/types.ts';

const { r: radius, span, steps, fresh, box, name } = LOAD_UI;

/** The rocket gauges and health bar breathe together on the simulation clock, including pauses. */
export function cacheGlow(el: HTMLElement) {
  const set = createDiff();
  return (active: boolean, now: number) => {
    set('active', active, (value) => el.classList.toggle('cache-lit', value));
    if (active) {
      const pulse = 0.5 + 0.5 * Math.cos(now * 2 * Math.PI);
      set('pulse', pulse.toFixed(2), (value) => el.style.setProperty('--cache-pulse', value));
    }
  };
}

/** The line right (side 1) or left (-1) of the crosshair, drawn from its lower end up. */
function arcPath(side: number) {
  const at = (degrees: number) => {
    const angle = (degrees * Math.PI) / 180;
    return `${(side * Math.sin(angle) * radius).toFixed(2)} ${(-Math.cos(angle) * radius).toFixed(2)}`;
  };
  return `M${at(90 + span / 2)}A${radius} ${radius} 0 0 ${side < 0 ? 1 : 0} ${at(90 - span / 2)}`;
}

/** The gauge right (side 1) or left (-1) of the crosshair. update(state, now): {share: 0..1 loaded, loading}, or null to hide it. */
function createGauge(side: number, label: string) {
  const set = createDiff(), arc = arcPath(side), { from, to, half } = box;
  const path = (cls: string) => `<path class="${cls}" d="${arc}" pathLength="100"/>`;
  const el = h('div', { class: `load ${side < 0 ? 'left' : 'right'}`, html:
    `<svg viewBox="${side < 0 ? -to : from} ${-half} ${to - from} ${2 * half}" aria-hidden="true">`
    + `${path('case')}${path('trk')}${path('fill')}<text x="${side * name.x}" y="${name.y}">${label}</text></svg>` });
  const fill = el.querySelector<SVGPathElement>('.fill')!;
  let loading = false, since = -1e9; // since: when it was last loaded

  return { el, update(state: { share: number; loading: boolean } | null, now: number) {
    set('on', !!state, (value) => el.classList.toggle('on', value));
    if (!state) { loading = false; since = -1e9; return; }
    if (loading && !state.loading) since = now;
    loading = state.loading;
    set('loads', loading, (value) => el.classList.toggle('loads', value));
    set('fresh', !loading && now - since < fresh, (value) => el.classList.toggle('fresh', value));
    set('share', Math.round(state.share * steps) / steps, (value) => { fill.style.strokeDasharray = `${value * 100} 200`; });
  } };
}

function gunState({ player: player, weapon: { mag, reload } }: World) {
  if (!mag) return null;
  return player.reload > 0 ? { share: 1 - player.reload / reload!, loading: true } : { share: player.rounds / mag, loading: false };
}

const rocketState = ({ player: player, rocketCooldown }: World) => ({ share: 1 - player.rocketCd / rocketCooldown, loading: player.rocketCd > 0 });

/** Both gauges: {el, update(world, now)}. */
export function createLoads() {
  const gun = createGauge(-1, T.hud.loads.gun), rockets = createGauge(1, T.hud.loads.rockets);
  const glow = cacheGlow(rockets.el);
  return { el: h('div', { class: 'hud-loads' }, gun.el, rockets.el), update(world: World, now: number) {
    const on = world.player.mode === 'mech' && world.status === 'running';
    gun.update(on ? gunState(world) : null, now);
    rockets.update(on ? rocketState(world) : null, now);
    glow(on && world.player.rocketBoost > 0, now);
  } };
}
