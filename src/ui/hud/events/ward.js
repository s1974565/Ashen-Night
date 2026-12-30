// Strikes that are refused or asked back for (sim/ward.js; on the sixth night also under the swarm's roof), and of the second night the outer line as it gives way and what is behind it, and the people one can lose (sim/people.js).
import { T } from '../../../text/index.js';
import { dirTo } from '../util.js';

/** By what a barred strike lies on (strikeDenied.why): the key of its line under the banner, and that of what the radio says. */
const WHY = {
  works: ['strikeCancelledWhy', 'strikeDenied'], plant: ['strikeCancelledPlant', 'strikeDeniedPlant'], station: ['strikeCancelledStation', 'strikeDeniedStation'],
  platform: ['strikeCancelledPlatform', 'strikeDeniedPlatform'], convoy: ['strikeCancelledConvoy', 'strikeDeniedConvoy'],
  roof: ['strikeCancelledRoof', 'strikeDeniedRoof'], land: ['strikeCancelledLand', 'strikeDeniedLand'], tied: ['strikeCancelledTied', 'strikeDeniedTied'],
  homes: ['strikeCancelledHomes', 'strikeDeniedHomes'], full: ['squadsFull', 'strikeDeniedFull'],
};
export const whyBarred = (why) => T.hud.events[WHY[why][0]];
/** What is called off, in a word or two. */
export const titleBarred = (why) => T.hud.events[why === 'full' ? 'squadCancelled' : 'strikeCancelled'];

export function wardEvents({ world, banner, notice, radio, title }) {
  const { events } = T.hud, dir = (ev) => dirTo(world.player, ev.x, ev.y), say = (ev) => radio.react(ev.type, ev);
  return {
    strikeDenied: (ev) => {
      title.denied(titleBarred(ev.why), whyBarred(ev.why), world.time);
      radio.react(WHY[ev.why][1], ev);
    },
    strikeAsk: (ev) => {
      title.denied(events.strikeOverPeople, T.hud.throwing.again, world.time);
      say(ev);
    },
    strikeOff: say, strikeSirens: say, strikeMissedPeople: say,
    strikeHitPeople: (ev) => radio.react(world.works ? 'strikeHitCrew' : 'strikeHitPeople', ev),

    outerWarn: (ev) => banner(events.outerWarn(Math.max(1, Math.round(ev.share * 100)), dir(ev)), ev.share > 0.4 ? 'warn' : 'danger'),
    outerHole: (ev) => { if (!world.ward.broken) banner(events.outerHole(dir(ev)), 'danger'); },
    outerBroken: () => banner(events.outerBroken, 'danger'), // the radio has its line for the event itself
    worksDone: () => banner(events.worksDone, 'win'),
    plantHit: (ev) => {
      notice(events.plantHit(ev.name), 'danger');
      say(ev);
    },
    coreLost: (ev) => {
      if (!ev.left) return; // the plant itself is down: structureDown
      banner(events.plantLost(ev.name), 'danger');
      radio.react(ev.left === 1 ? 'plantLast' : 'plantLost', ev);
    },
    shipLeaps: (ev) => { if (ev.fires) radio.react('shipJump', ev); }, // for what it brings by itself it says nothing
    personDown: (ev) => { if (!ev.struck && world.works) radio.once('crewLost'); },
  };
}
