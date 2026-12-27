// How far the main gun and the rockets are loaded: a fine line each, left and right of the crosshair and clear of it, with its name under
// it. Amber while it loads, green once it may fire again, clearly for a moment and then faint; the main gun's grows shorter with the rounds
// it fires. A gun without a magazine has none. Styles: page.html (.hud-loads).
import { LOAD_UI } from '../../config/index.js';
import { T } from '../../text/index.js';
import { h, createDiff } from '../dom.js';

const { r, span, steps, fresh, box, name } = LOAD_UI;

/** The line right (side 1) or left (-1) of the crosshair, drawn from its lower end up. */
function arcPath(side) {
  const at = (degrees) => {
    const a = (degrees * Math.PI) / 180;
    return `${(side * Math.sin(a) * r).toFixed(2)} ${(-Math.cos(a) * r).toFixed(2)}`;
  };
  return `M${at(90 + span / 2)}A${r} ${r} 0 0 ${side < 0 ? 1 : 0} ${at(90 - span / 2)}`;
}

/** The gauge right (side 1) or left (-1) of the crosshair. update(state, now): {share: 0..1 loaded, loading}, or null to hide it. */
function createGauge(side, label) {
  const set = createDiff(), arc = arcPath(side), { from, to, half } = box;
  const path = (cls) => `<path class="${cls}" d="${arc}" pathLength="100"/>`;
  const el = h('div', { class: `load ${side < 0 ? 'left' : 'right'}`, html:
    `<svg viewBox="${side < 0 ? -to : from} ${-half} ${to - from} ${2 * half}" aria-hidden="true">`
    + `${path('case')}${path('trk')}${path('fill')}<text x="${side * name.x}" y="${name.y}">${label}</text></svg>` });
  const fill = el.querySelector('.fill');
  let loading = false, since = -1e9; // since: when it was last loaded

  return { el, update(state, now) {
    set('on', !!state, (v) => el.classList.toggle('on', v));
    if (!state) { loading = false; since = -1e9; return; }
    if (loading && !state.loading) since = now;
    loading = state.loading;
    set('loads', loading, (v) => el.classList.toggle('loads', v));
    set('fresh', !loading && now - since < fresh, (v) => el.classList.toggle('fresh', v));
    set('share', Math.round(state.share * steps) / steps, (v) => { fill.style.strokeDasharray = `${v * 100} 200`; });
  } };
}

function gunState({ player: p, weapon: { mag, reload } }) {
  if (!mag) return null;
  return p.reload > 0 ? { share: 1 - p.reload / reload, loading: true } : { share: p.rounds / mag, loading: false };
}

function rocketState({ player: p, abilities, rocketCooldown }) {
  return abilities.has('rockets') ? { share: 1 - p.rocketCd / rocketCooldown, loading: p.rocketCd > 0 } : null;
}

/** Both gauges: {el, update(world, now)}. */
export function createLoads() {
  const gun = createGauge(-1, T.hud.loads.gun), rockets = createGauge(1, T.hud.loads.rockets);
  return { el: h('div', { class: 'hud-loads' }, gun.el, rockets.el), update(world, now) {
    const on = world.player.mode === 'mech' && world.status === 'running';
    gun.update(on ? gunState(world) : null, now);
    rockets.update(on ? rocketState(world) : null, now);
  } };
}
