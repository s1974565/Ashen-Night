// Where a ready beacon will land: a caption under the crosshair and a marker on the ground, held at the end of the throw. Where no strike may fall it says why, over people that a second throw calls it, and where a
// roof will stop a part of it, that it does.
// Whom of the player's own side it would hit stands below; with nothing armed the ring takes their colour while a salvo of rockets would.
import { HUD_COLORS, PLAYER, STRIKES, WARD } from '../../config/index.ts';
import { dist, norm } from '../../core/math.ts';
import { beaconSpot } from '../../sim/calls.ts';
import { oursAtRockets, oursUnder } from '../../sim/underfire.ts';
import { judge } from '../../sim/ward.ts';
import { T } from '../../text/index.ts';
import { createDiff } from '../dom.ts';
import { titleBarred, whyBarred } from './events/ward.ts';
import { metres } from './util.ts';
import type { createReticle } from './reticle.ts';
import type { createTargets } from './targets.ts';
import type { World, Input } from '../../sim/types.ts';

interface Threatened {
  me?: boolean;
  allies?: readonly unknown[] | number;
  turrets?: readonly unknown[] | number;
  walls?: readonly unknown[] | number;
  sites?: { name: string }[] | number;
}

const { range } = PLAYER.beacon;

/** What keeps a beacon from the aimed point: '' for nothing, the reach of the throw, or the edge of the arena. */
function limitOf(spot: ReturnType<typeof beaconSpot>, pointX: number, pointY: number) {
  if (dist(spot.x, spot.y, pointX, pointY) < 1) return '';
  return spot.d > range - 1 ? T.hud.throwing.range : T.hud.throwing.edge;
}

/** Whom of ours a strike hits, in a few words: {me, allies, turrets, sites, walls (lists or how many)}. */
export function ownWords({ me = false, allies = [], turrets = [], sites = [], walls = [] }: Threatened) {
  const { you, ally, turret, wall } = T.hud.own, countOf = (list: readonly unknown[] | number) => typeof list === 'number' ? list : list.length, names = Array.isArray(sites) ? [...new Set(sites.map((site) => site.name))] : [];
  return [me && you, countOf(allies) && ally(countOf(allies)), countOf(turrets) && turret(countOf(turrets)), ...names.slice(0, 2), countOf(walls) && wall].filter(Boolean).join(' · ');
}

export function createThrowAim(reticle: ReturnType<typeof createReticle>, targets: ReturnType<typeof createTargets>) {
  const set = createDiff(), mind = (ours: boolean) => set('mind', ours, () => reticle.el.classList.toggle('mind', ours));
  return function update(world: World, input: Input) {
    const strike = STRIKES[world.call.ready!];
    if (!strike) {
      targets.setLanding(null);
      set('arm', '', () => { reticle.el.classList.remove('armed', 'barred'); reticle.armLbl.textContent = ''; });
      set('ours', '', () => { reticle.armOurs.textContent = ''; });
      const player = world.player, rockets = player.mode === 'mech' && player.rocketCd <= 0;
      mind(rockets && oursAtRockets(world, input.pitch ?? 0));
      return;
    }
    const { name, color, jet } = strike, tx = input.tx ?? input.ax, ty = input.ty ?? input.ay;
    const spot = beaconSpot(world, tx, ty), limit = limitOf(spot, tx, ty);
    const { here, at, onward, click, again, partly } = T.hud.throwing, far = `${metres(spot.d)}m`, player = world.player, dir = norm(tx - player.x, ty - player.y), { barred, why, lost } = judge(world, world.call.ready!, spot, ...dir);
    const ours = barred ? null : oursUnder(world, world.call.ready!, spot, ...dir);
    mind(false);
    set('ours', ours ? ownWords(ours) : '', (value) => { reticle.armOurs.textContent = value && T.hud.throwing.under(value); });
    targets.setLanding({ x: spot.x, y: spot.y, color: barred ? HUD_COLORS.danger : color, label: barred ? titleBarred(why!) : limit && `${limit} · ${here}` });
    const asked = world.call.ask?.id === world.call.ready, label = barred ? whyBarred(why!) : asked ? again : lost >= WARD.roof.hint ? partly : limit ? `${limit} · ${at(metres(spot.d))}` : `${name} · ${jet ? onward(far) : far} · ${click}`;
    set('arm', `${world.call.ready}|${label}`, () => {
      reticle.el.classList.add('armed');
      reticle.el.classList.toggle('far', !!limit && !barred && !asked);
      reticle.el.classList.toggle('barred', barred || asked);
      reticle.el.style.setProperty('--c', barred ? HUD_COLORS.danger : asked ? HUD_COLORS.warn : color);
      reticle.armLbl.textContent = label;
    });
  };
}
