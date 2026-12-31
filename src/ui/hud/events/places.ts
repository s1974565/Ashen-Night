// The map: what the radio says of the ground one walks on, and what is about to happen on the ground: explosions, collapses, burrowers.
import { WORLD_HUD } from '../../../config/presentation/ui.ts';
import { lessonAt } from '../../../story/radio.ts';
import { T } from '../../../text/index.ts';
import { dirTo } from '../util.ts';
import type { GameEvent } from '../../../sim/types.ts';
import type { EventParts, Handlers } from '../events.ts';

const danger = WORLD_HUD.danger;

export function placeEvents({ world, radio, targets }: EventParts): Handlers {
  /** Of each kind of ground that is good for something the radio speaks once per mission. No place is named: the whole field has one name, and the loading screen tells it. */
  const spokenOf = new Set<string>();
  function zoneEnter(ev: GameEvent<'zoneEnter'>) {
    if (!world.convoy && ev.place && world.sentries.some((site) => site.place === ev.place)) radio.once('townGuns');
    if (!spokenOf.has(ev.kind) && radio.react(
      'zone', ev,
      { lines: T.radio.react.zone[ev.kind as keyof typeof T.radio.react.zone], lesson: lessonAt(`react.zone.${ev.kind}`) }
    )) spokenOf.add(ev.kind);
  }

  return {
    zoneEnter,
    tankWarn: (ev) => {
      targets.warn({ id: ev.id, x: ev.x, y: ev.y, t: ev.t ?? danger.tankT, label: T.hud.marks.tank, hgt: danger.tankH });
      if (ev.kind === 'tank') radio.react('tankWarn', ev); // a car or a truck has its mark alone
    },
    chainBlast: (ev) => targets.clearWarning((ev as { id?: number }).id, ev.x, ev.y, ev.radius),
    collapse: (ev) => targets.clearWarning(ev.id),
    flank: (ev) => {
      targets.warn({ x: ev.x, y: ev.y, t: danger.flankT, label: T.hud.marks.flank, count: false });
      radio.react('flank', ev, { vars: { dir: dirTo(world.player, ev.x, ev.y) } });
    },
    /** Where they dig their way up is marked until they are out. */
    burrow: (ev) => {
      if (ev.phase === 'emerge') { targets.clearWarning(undefined, ev.x, ev.y, ev.r); return; }
      targets.warn({ x: ev.x, y: ev.y, t: ev.t ?? danger.burrowT, label: T.hud.marks.burrow });
      radio.react('burrow', ev);
    },
  };
}
