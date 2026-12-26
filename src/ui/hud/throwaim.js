// Where a ready beacon will land: a caption under the crosshair and a marker on the ground, held at the end of the throw.
import { PLAYER, STRIKES } from '../../config/index.js';
import { dist } from '../../core/math.js';
import { beaconSpot } from '../../sim/calls.js';
import { T } from '../../text/index.js';
import { createDiff } from '../dom.js';
import { metres } from './util.js';

const { range } = PLAYER.beacon;

/** What keeps a beacon from the aimed point: '' for nothing, the reach of the throw, or the edge of the arena. */
function limitOf(spot, x, y) {
  if (dist(spot.x, spot.y, x, y) < 1) return '';
  return spot.d > range - 1 ? T.hud.throwing.range : T.hud.throwing.edge;
}

export function createThrowAim(reticle, targets) {
  const set = createDiff();
  return function update(w, input) {
    const strike = STRIKES[w.call.ready];
    if (!strike) {
      targets.setLanding(null);
      set('arm', '', () => { reticle.el.classList.remove('armed'); reticle.armLbl.textContent = ''; });
      return;
    }
    const { name, color, jet } = strike, tx = input.tx ?? input.ax, ty = input.ty ?? input.ay;
    const spot = beaconSpot(w, tx, ty), limit = limitOf(spot, tx, ty);
    const { here, at, onward, click } = T.hud.throwing, far = `${metres(spot.d)}m`;
    targets.setLanding({ x: spot.x, y: spot.y, color, label: limit && `${limit} · ${here}` });
    const label = limit ? `${limit} · ${at(metres(spot.d))}` : `${name} · ${jet ? onward(far) : far} · ${click}`;
    set('arm', `${w.call.ready}|${label}`, () => {
      reticle.el.classList.add('armed');
      reticle.el.classList.toggle('far', !!limit);
      reticle.el.style.setProperty('--c', color);
      reticle.armLbl.textContent = label;
    });
  };
}
