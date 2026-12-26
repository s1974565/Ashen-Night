// Who fights beside the player: the machine squad, turrets, the supply station.
import { STRIKES } from '../../../config/index.js';
import { SUPPORT_UI } from '../../../config/ui.js';
import { dist } from '../../../core/math.js';

const TURRET_END = { spent: '탄약 소진', lost: '파괴됨', replaced: '교체됨' };

export function supportEvents({ world, notice, radio }) {
  /** Machines of a squad can fall by the dozen: one name now and then, the support panel counts. */
  let nextLoss = 0;
  function allyDown(ev) {
    if (world.time < nextLoss) return;
    nextLoss = world.time + SUPPORT_UI.lossGap;
    notice(`${ev.name || '기계 아군'} 기능 정지`, 'danger');
  }

  /** Why a turret stopped; those of a line that was given up, and the settlements' far off, go without a word. */
  function sentryEnd({ x, y, name, place, town, cause }) {
    if (!TURRET_END[cause] || (town && dist(world.player.x, world.player.y, x, y) > SUPPORT_UI.postNear)) return;
    notice(`${place ? `${place} ` : ''}${name} ${TURRET_END[cause]}`, town || cause === 'lost' ? 'danger' : '');
  }

  return {
    allyDown,
    sentryEnd,
    allyCallout: radio.callout,
    supplyEnd: () => notice(`${STRIKES.resupply.name} 종료`, 'supply'),
  };
}
