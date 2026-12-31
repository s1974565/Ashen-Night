// What the night asks for: buildings and lines to hold, side goals, the way out, the dawn.
import { DEFENCE, ENEMIES, TRAIN } from '../../../config/index.ts';
import { convoyLeft } from '../../../sim/director.ts';
import { T } from '../../../text/index.ts';
import { dirTo } from '../util.ts';
import { rewardText } from './reward.ts';
import type { GameEvent } from '../../../sim/types.ts';
import type { EventParts, Handlers } from '../events.ts';

export function goalEvents({ world, banner, notice, radio }: EventParts): Handlers {
  let lost = 0; // carriers of the convoy
  const initialEscort = world.convoy ? escortCount() : 0;
  let escortWarning = 0;

  function escortCount() {
    let count = 0;
    for (const ally of world.allies) if (!ally.dead && ally.mode === 'escort') count++;
    return count;
  }

  function reportEscortLosses() {
    if (!initialEscort || world.convoy?.over || world.dawn || world.ending || world.status !== 'running' || escortWarning === 2) return;
    const left = escortCount();
    const level = left <= initialEscort / 3 ? 2 : left <= 2 * initialEscort / 3 ? 1 : 0;
    if (level <= escortWarning) return;
    escortWarning = level;
    radio.once(level === 1 ? 'escortThin' : 'escortCritical');
  }

  /** A side objective is done: the panel shows it (goalpanel.ts), here what it gave. */
  function sideDone(ev: GameEvent<'sideDone'>) {
    const reward = rewardText(ev.reward ?? world.sides?.find((side) => side.id === ev.id)?.reward);
    if (reward) notice(reward, 'side');
  }

  return {
    sideDone, sideStart: () => radio.once('sideHow'),
    structureDown: (ev) => {
      if (world.works && ev.kind !== 'generator') return; // coreLost says it (ward.ts)
      const text = T.hud.events.collapsed(ev.name || T.hud.events.building);
      if (world.defence && ev.kind === 'gate') return notice(text, 'danger'); // the banner is for the whole line (lineFall)
      banner(text, 'danger');
      if (world.defence) radio.once('coreDown');
    },
    gateWarn: (ev) => {
      const share = Math.max(1, Math.ceil(ev.share * 100)), dir = dirTo(world.player, ev.x, ev.y);
      banner(`${ev.name} ${share}% · ${dir}`, ev.share > DEFENCE.warnAt.at(-1)! ? 'warn' : 'danger');
    },
    lineFall: (ev) => {
      banner(T.hud.events.lineFall(ev.next!), 'danger');
      radio.react('lineFall', ev);
    },
    lineReady: () => banner(T.hud.events.lineReady, 'warn'),
    doorFalls: (ev) => banner(T.hud.events.doorFalls(ev.name), 'warn'),
    doorWaits: () => banner(T.hud.events.doorWaits, 'danger'),
    shutOut: (ev) => {
      banner(T.hud.events.shutOut, 'danger');
      radio.react('shutOut', ev);
    },
    convoyWaits: (ev) => {
      notice(T.hud.events.convoyWaits, 'base');
      radio.react('convoyWaits', ev);
    },
    convoyFlees: (ev) => {
      notice(T.hud.events.convoyFlees(ev.n), 'danger');
      radio.react('convoyFlees', ev);
    },
    convoyHalt: (ev) => banner(T.hud.events.convoyHalt(ev.name), 'danger'),
    postJoined: ({ name }) => radio.say(T.radio.eventsAtConvoy.escortReinforced, { name }),
    heapDown: (ev) => { if (ev.left) notice(T.hud.events.heapsLeft(ev.left), 'base'); }, // after the last one convoyGo speaks
    legQuiet: () => notice(T.hud.events.legQuiet, 'base'),
    scuteOff: (ev) => { if (ev.left) notice(T.hud.events.scuteOff(ENEMIES[ev.enemy].name, ev.left), 'base'); },
    glandDown: (ev) => { if (ev.left) notice(T.hud.events.glandsLeft(ev.left), 'base'); }, // after the last one shieldDown speaks
    convoyGo: (ev) => {
      banner(T.hud.events.convoyGo, 'win');
      if (!ev.left) radio.once('convoyLast');
    },
    convoyLost: () => banner(T.hud.events.convoyLost, 'danger'),
    wallWorn: () => banner(T.hud.events.wallCracks, 'warn'),
    wallCracks: () => banner(T.hud.events.wallCut, 'warn'),
    wallBreaks: (ev) => (ev.n > 1 ? notice : banner)(T.hud.events.wallBreaks(dirTo(world.player, ev.x, ev.y)), 'danger'),
    yardFalls: () => notice(T.hud.events.yardFalls, 'danger'),
    innerFalls: (ev) => banner(T.hud.events.innerFalls(world.structures[0].name, dirTo(world.player, ev.x, ev.y)), 'danger'),
    trainHit: (ev) => banner(T.hud.marks.train(Math.max(1, Math.ceil(ev.left * 100))), ev.left > TRAIN.warnAt.at(-1)! ? 'warn' : 'danger'),
    trainDown: (ev) => {
      banner(`${T.hud.events.trainLost} · ${T.hud.events.lineBlocked(ev.line + 1)}`, 'danger');
      if (ev.open === world.trains.length - 1) radio.once(ev.aboard ? 'trainLost' : 'trainLostEmpty');
      else radio.react('trainLostAgain', ev);
    },
    stationBroken: (ev) => banner(`${T.hud.events.outerBroken} · ${dirTo(world.player, ev.x, ev.y)}`, 'danger'),
    residentsHit: (ev) => { if (ev.by === 'swarm') radio.once('peopleHunted'); },
    allyDown: reportEscortLosses,
    truckSafe: () => {
      notice(T.hud.events.truckSafe, 'ally');
      if (convoyLeft(world).length) radio.once('carrierIn'); // of the last one the end of the night speaks
    },
    truckLost: () => {
      notice(T.hud.events.truckLost, 'danger');
      lost++;
      if (convoyLeft(world).length) radio.once(`carrierLost${lost}`);
    },

    extractCall: () => banner(T.hud.events.extractCall, 'ally'),
    extractArrive: () => banner(T.hud.events.extractArrive, 'ally'),
    extracted: () => banner(T.hud.events.extracted, 'win'),
    extractFail: () => banner(T.hud.events.extractFail, 'danger'),

    objectiveMet: () => banner(T.hud.events.objectiveMet, 'win'),
    dawn: () => {
      banner(T.hud.events.dawnNear, 'dawn');
      if (world.missionId === 2) radio.once(world.structures[0].hp <= 0 ? 'dawnFallen' : world.works ? 'dawnWorks' : 'dawnStation');
    },
    nightWon: () => banner(T.hud.events.nightWon, 'win'),
    missionWon: (ev) => { if (!ev.extracted && !ev.lifted) banner(T.hud.events.dawn, 'win'); }, // an extraction has its own banner, and the way home none
  };
}
