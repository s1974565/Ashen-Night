// What the night asks for: buildings and lines to hold, side goals, the way out, the dawn.
import { DEFENCE } from '../../../config/index.js';
import { RADIO_RATE } from '../../../config/ui.js';
import { RADIO_SIDE } from '../../../story/radio.js';
import { dirTo } from '../util.js';
import { rewardText } from './reward.js';

export function goalEvents({ world, banner, notice, radio, titan, targets }) {
  /** Side objective started / done / failed: the panel shows it (goalpanel.js); here what it gave, and a radio line when the radio is free. */
  function side(ev) {
    const s = world.sides?.find((o) => o.id === ev.id), name = ev.name || s?.name || '보조 목표', reward = rewardText(ev.reward ?? s?.reward);
    if (ev.type === 'sideDone' && reward) notice(reward, 'side');
    radio.react(ev.type, ev, { lines: RADIO_SIDE[ev.type], rate: RADIO_RATE.side, vars: { name } });
  }

  return {
    sideStart: side, sideDone: side, sideFail: side,

    structureDown: (ev) => {
      const text = `${ev.name || '건물'} 붕괴`;
      if (world.defence && ev.kind === 'gate') return notice(text, 'danger'); // the banner is for the whole line (lineFall)
      banner(text, 'danger');
      if (world.defence) radio.once('coreDown');
    },
    gateWarn: (ev) => {
      const share = Math.max(1, Math.ceil(ev.share * 100)), dir = dirTo(world.player, ev.x, ev.y);
      banner(`${ev.name} ${share}% · ${dir}`, ev.share > DEFENCE.warnAt.at(-1) ? 'warn' : 'danger');
    },
    lineFall: (ev) => {
      banner(`${ev.next}으로 후퇴`, 'danger');
      radio.react('lineFall', ev);
    },
    lineReady: (ev) => {
      banner('무리가 다시 와요', 'warn');
      radio.react('lineReady', ev);
    },
    truckSafe: () => notice('차량 통과', 'ally'),
    truckLost: () => notice('차량 파괴', 'danger'),

    extractCall: () => banner('철수선 요청', 'ally'),
    extractArrive: () => banner('철수선 도착', 'ally'),
    extracted: () => banner('철수 완료', 'win'),
    extractFail: () => banner('철수 실패', 'danger'),

    objectiveMet: () => banner('목표 달성', 'win'),
    dawn: () => {
      banner('동이 튼다', 'dawn');
      titan.cancel(); // nothing new comes any more
      targets.clearWarning('titan');
    },
    missionWon: (ev) => { if (!ev.extracted) banner('동이 텄다', 'win'); }, // an extraction has its own banner
  };
}
