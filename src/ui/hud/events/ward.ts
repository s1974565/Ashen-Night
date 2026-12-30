// Strikes that are refused or asked back for (sim/ward.ts; on the sixth night also under the swarm's roof), and of the second night the outer line as it gives way and what is behind it, and the people one can lose (sim/people.ts).
import { T } from '../../../text/index.ts';
import { dirTo } from '../util.ts';
import type { EventParts, Handlers } from '../events.ts';

/** By what a barred strike lies on (strikeDenied.why): the key of its line under the banner, and that of what the radio says. */
const WHY: Record<string, [keyof typeof T.hud.events, string]> = {
  works: ['strikeCancelledWhy', 'strikeDenied'], plant: ['strikeCancelledPlant', 'strikeDeniedPlant'], station: ['strikeCancelledStation', 'strikeDeniedStation'],
  platform: ['strikeCancelledPlatform', 'strikeDeniedPlatform'], convoy: ['strikeCancelledConvoy', 'strikeDeniedConvoy'],
  roof: ['strikeCancelledRoof', 'strikeDeniedRoof'], land: ['strikeCancelledLand', 'strikeDeniedLand'], tied: ['strikeCancelledTied', 'strikeDeniedTied'],
  homes: ['strikeCancelledHomes', 'strikeDeniedHomes'], full: ['squadsFull', 'strikeDeniedFull'],
};
export const whyBarred = (why: string) => T.hud.events[WHY[why][0]] as string;
/** What is called off, in a word or two. */
export const titleBarred = (why: string) => T.hud.events[why === 'full' ? 'squadCancelled' : 'strikeCancelled'];

export function wardEvents({ world, banner, notice, radio, title }: EventParts): Handlers {
  const { events } = T.hud, dir = (ev: { x: number; y: number }) => dirTo(world.player, ev.x, ev.y), say = (ev: { type: string }) => radio.react(ev.type, ev);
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
    outerHole: (ev) => { if (!world.ward!.broken) banner(events.outerHole(dir(ev)), 'danger'); },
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
