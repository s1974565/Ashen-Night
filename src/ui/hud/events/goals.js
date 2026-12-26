// What the night asks for: buildings and lines to hold, side goals, the way out, the dawn.
import { DEFENCE } from '../../../config/index.js';
import { RADIO_RATE } from '../../../config/ui.js';
import { T } from '../../../text/index.js';
import { dirTo } from '../util.js';
import { rewardText } from './reward.js';

export function goalEvents({ world, banner, notice, radio }) {
  /** Side objective started / done / failed: the panel shows it (goalpanel.js); here what it gave, and a radio line when the radio is free. */
  function side(ev) {
    const s = world.sides?.find((o) => o.id === ev.id), name = ev.name || s?.name || T.hud.marks.side, reward = rewardText(ev.reward ?? s?.reward);
    if (ev.type === 'sideDone' && reward) notice(reward, 'side');
    radio.react(ev.type, ev, { lines: T.radio.side[ev.type], rate: RADIO_RATE.side, vars: { name } });
  }

  return {
    sideStart: side, sideDone: side, sideFail: side,

    structureDown: (ev) => {
      const text = T.hud.events.collapsed(ev.name || T.hud.events.building);
      if (world.defence && ev.kind === 'gate') return notice(text, 'danger'); // the banner is for the whole line (lineFall)
      banner(text, 'danger');
      if (world.defence) radio.once('coreDown');
    },
    gateWarn: (ev) => {
      const share = Math.max(1, Math.ceil(ev.share * 100)), dir = dirTo(world.player, ev.x, ev.y);
      banner(`${ev.name} ${share}% · ${dir}`, ev.share > DEFENCE.warnAt.at(-1) ? 'warn' : 'danger');
    },
    lineFall: (ev) => {
      banner(T.hud.events.lineFall(ev.next), 'danger');
      radio.react('lineFall', ev);
    },
    lineReady: (ev) => {
      banner(T.hud.events.lineReady, 'warn');
      radio.react('lineReady', ev);
    },
    truckSafe: () => notice(T.hud.events.truckSafe, 'ally'),
    truckLost: () => notice(T.hud.events.truckLost, 'danger'),

    extractCall: () => banner(T.hud.events.extractCall, 'ally'),
    extractArrive: () => banner(T.hud.events.extractArrive, 'ally'),
    extracted: () => banner(T.hud.events.extracted, 'win'),
    extractFail: () => banner(T.hud.events.extractFail, 'danger'),

    objectiveMet: () => banner(T.hud.events.objectiveMet, 'win'),
    dawn: () => {
      banner(T.hud.events.dawnNear, 'dawn');
    },
    missionWon: (ev) => { if (!ev.extracted) banner(T.hud.events.dawn, 'win'); }, // an extraction has its own banner
  };
}
