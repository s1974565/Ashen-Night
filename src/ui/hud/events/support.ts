// Who fights beside the player: the machine squad, turrets, flying escorts, the supply station.
import { STRIKES } from '../../../config/index.ts';
import { SUPPORT_UI } from '../../../config/presentation/ui.ts';
import { dist } from '../../../core/math.ts';
import { T } from '../../../text/index.ts';
import type { GameEvent } from '../../../sim/types.ts';
import type { EventParts, Handlers } from '../events.ts';

export function supportEvents({ world, banner, notice, radio }: EventParts): Handlers {
  /** Why a turret stopped; those of a line that was given up, and the settlements' far off, go without a word. */
  function sentryEnd({ x: pointX, y: pointY, name, place, town, cause }: GameEvent<'sentryEnd'>) {
    const end = T.hud.events.turretEnd[cause as keyof typeof T.hud.events.turretEnd];
    if (!end || (town && dist(world.player.x, world.player.y, pointX, pointY) > SUPPORT_UI.postNear)) return;
    notice(`${place ? `${place} ` : ''}${name} ${end}`, town || cause === 'lost' ? 'danger' : '');
  }

  /** One of an old position has nothing left to fire: only near the player, and what helps, for whoever has it with them. */
  function gunEmpty({ x: pointX, y: pointY }: GameEvent<'gunEmpty'>) {
    if (world.call.loadout.includes('resupply') && dist(world.player.x, world.player.y, pointX, pointY) < SUPPORT_UI.postNear) radio.react('gunEmpty', { x: pointX, y: pointY });
  }

  return {
    gunEmpty,
    sentryEnd,
    allyTank: (ev) => {
      notice(T.hud.events.allyTank, 'ally');
      if (world.breach) radio.react('allyTank', ev);
    },
    allyDrop: () => notice(T.hud.events.allyDrop, 'ally'),
    allyReturn: ({ n: count, reserve }) => {
      if (count) notice(T.hud.events.allyReturn(count), 'ally');
      if (reserve) notice(T.hud.events.allyReserve(reserve), 'ally');
    },
    squadSent: () => notice(T.hud.events.allyDrop, 'ally'),
    // a squad's worth has fallen: the next one drops, or there is none in stock; and one is ready again
    squadFill: (ev) => notice(T.hud.events.squadFill(ev.left), 'ally'),
    squadOut: (ev) => {
      notice(T.hud.events.squadOut, 'danger');
      radio.react('squadNone', ev);
    },
    squadReady: (ev) => notice(T.hud.events.squadReady(ev.left), 'ally'),
    fleetCall: () => radio.once('fleetCall'),
    fleetSeen: () => radio.once('fleetSeen'),
    fleetArrive: () => {
      banner(T.hud.events.fleet, 'win');
      notice(T.hud.events.fleetStrike(STRIKES.armada.name), 'ally');
      radio.once('fleetArrive');
      radio.once('bombardReady');
    },
    fleetWaits: (ev) => radio.react('beaconWanted', ev),
    bombard: () => radio.once('bombard'),
    wingUp: (ev) => notice(T.hud.events.wingUp(ev.name), 'ally'),
    wingLeave: (ev) => notice(`${T.hud.events.wingLeave(ev.name)} · ${T.hud.support.kills(ev.kills)}`, 'ally'),
    domeDown: () => notice(T.hud.events.domeDown, 'danger'),
    supplyEnd: () => notice(T.hud.events.supplyEnd(STRIKES.resupply.name), 'supply'),
  };
}
