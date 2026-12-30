// Where a ready beacon will land: a caption under the crosshair and a marker on the ground, held at the end of the throw. Where no strike may fall it says why, over people that a second throw calls it, and where a
// roof will stop a part of it, that it does.
// Whom of the player's own side it would hit stands below; with nothing armed the ring takes their colour while a salvo of rockets would.
import { HUD_COLORS, PLAYER, STRIKES, WARD } from '../../config/index.js';
import { dist, norm } from '../../core/math.js';
import { beaconSpot } from '../../sim/calls.js';
import { oursAtRockets, oursUnder } from '../../sim/underfire.js';
import { judge } from '../../sim/ward.js';
import { T } from '../../text/index.js';
import { createDiff } from '../dom.js';
import { titleBarred, whyBarred } from './events/ward.js';
import { metres } from './util.js';

const { range } = PLAYER.beacon;

/** What keeps a beacon from the aimed point: '' for nothing, the reach of the throw, or the edge of the arena. */
function limitOf(spot, x, y) {
  if (dist(spot.x, spot.y, x, y) < 1) return '';
  return spot.d > range - 1 ? T.hud.throwing.range : T.hud.throwing.edge;
}

/** Whom of ours a strike hits, in a few words: {me, allies, turrets, sites, walls (lists or how many)}. */
export function ownWords({ me = false, allies = [], turrets = [], sites = [], walls = [] }) {
  const { you, ally, turret, wall } = T.hud.own, n = (list) => list.length ?? list, names = Array.isArray(sites) ? [...new Set(sites.map((s) => s.name))] : [];
  return [me && you, n(allies) && ally(n(allies)), n(turrets) && turret(n(turrets)), ...names.slice(0, 2), n(walls) && wall].filter(Boolean).join(' · ');
}

export function createThrowAim(reticle, targets) {
  const set = createDiff(), mind = (ours) => set('mind', ours, () => reticle.el.classList.toggle('mind', ours));
  return function update(w, input) {
    const strike = STRIKES[w.call.ready];
    if (!strike) {
      targets.setLanding(null);
      set('arm', '', () => { reticle.el.classList.remove('armed', 'barred'); reticle.armLbl.textContent = ''; });
      set('ours', '', () => { reticle.armOurs.textContent = ''; });
      const p = w.player, rockets = p.mode === 'mech' && p.rocketCd <= 0;
      mind(rockets && oursAtRockets(w, input.pitch ?? 0));
      return;
    }
    const { name, color, jet } = strike, tx = input.tx ?? input.ax, ty = input.ty ?? input.ay;
    const spot = beaconSpot(w, tx, ty), limit = limitOf(spot, tx, ty);
    const { here, at, onward, click, again, partly } = T.hud.throwing, far = `${metres(spot.d)}m`, p = w.player, dir = norm(tx - p.x, ty - p.y), { barred, why, lost } = judge(w, w.call.ready, spot, ...dir);
    const ours = barred ? null : oursUnder(w, w.call.ready, spot, ...dir);
    mind(false);
    set('ours', ours ? ownWords(ours) : '', (v) => { reticle.armOurs.textContent = v && T.hud.throwing.under(v); });
    targets.setLanding({ x: spot.x, y: spot.y, color: barred ? HUD_COLORS.danger : color, label: barred ? titleBarred(why) : limit && `${limit} · ${here}` });
    const asked = w.call.ask?.id === w.call.ready, label = barred ? whyBarred(why) : asked ? again : lost >= WARD.roof.hint ? partly : limit ? `${limit} · ${at(metres(spot.d))}` : `${name} · ${jet ? onward(far) : far} · ${click}`;
    set('arm', `${w.call.ready}|${label}`, () => {
      reticle.el.classList.add('armed');
      reticle.el.classList.toggle('far', !!limit && !barred && !asked);
      reticle.el.classList.toggle('barred', barred || asked);
      reticle.el.style.setProperty('--c', barred ? HUD_COLORS.danger : asked ? HUD_COLORS.warn : color);
      reticle.armLbl.textContent = label;
    });
  };
}
