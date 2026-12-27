// Who fights beside the player: the machine squad, turrets, flying escorts, the supply station.
import { STRIKES } from '../../../config/index.js';
import { SUPPORT_UI } from '../../../config/ui.js';
import { dist } from '../../../core/math.js';
import { T } from '../../../text/index.js';

export function supportEvents({ world, notice, radio }) {
  /** Machines of a squad can fall by the dozen: one name now and then, the support panel counts. */
  let nextLoss = 0;
  function allyDown(ev) {
    if (world.time < nextLoss) return;
    nextLoss = world.time + SUPPORT_UI.lossGap;
    notice(T.hud.events.allyDown(ev.name || T.hud.ally), 'danger');
  }

  /** Why a turret stopped; those of a line that was given up, and the settlements' far off, go without a word. */
  function sentryEnd({ x, y, name, place, town, cause }) {
    const end = T.hud.events.turretEnd[cause];
    if (!end || (town && dist(world.player.x, world.player.y, x, y) > SUPPORT_UI.postNear)) return;
    notice(`${place ? `${place} ` : ''}${name} ${end}`, town || cause === 'lost' ? 'danger' : '');
  }

  return {
    allyDown,
    sentryEnd,
    allyCallout: radio.callout,
    allyTank: () => {
      notice(T.hud.events.allyTank, 'ally');
      radio.once('allyTank');
    },
    allyDrop: (ev) => {
      notice(T.hud.events.allyDrop(ev.n), 'ally');
      radio.once('allyDrop');
    },
    wingUp: (ev) => notice(T.hud.events.wingUp(ev.name), 'ally'),
    wingLeave: (ev) => notice(`${T.hud.events.wingLeave(ev.name)} · ${T.hud.support.kills(ev.kills)}`, 'ally'),
    supplyEnd: () => notice(T.hud.events.supplyEnd(STRIKES.resupply.name), 'supply'),
  };
}
