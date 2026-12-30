// The map: what the radio says of the ground one walks on, and what is about to happen on the ground: explosions, collapses, burrowers.
import { WORLD_HUD } from '../../../config/ui.js';
import { lessonAt } from '../../../story/radio.js';
import { T } from '../../../text/index.js';
import { dirTo } from '../util.js';

const D = WORLD_HUD.danger;

export function placeEvents({ world, radio, targets }) {
  /** Of each kind of ground that is good for something the radio speaks once per mission. No place is named: the whole field has one name, and the loading screen tells it. */
  const spokenOf = new Set();
  function zoneEnter(ev) {
    if (ev.place && world.sentries.some((s) => s.place === ev.place)) radio.once('townGuns');
    if (!spokenOf.has(ev.kind) && radio.react('zone', ev, { lines: T.radio.react.zone[ev.kind], lesson: lessonAt(`react.zone.${ev.kind}`) })) spokenOf.add(ev.kind);
  }

  return {
    zoneEnter,
    tankWarn: (ev) => {
      targets.warn({ id: ev.id, x: ev.x, y: ev.y, t: ev.t ?? D.tankT, label: T.hud.marks.tank, hgt: D.tankH });
      if (ev.kind === 'tank') radio.react('tankWarn', ev); // a car or a truck has its mark alone
    },
    chainBlast: (ev) => targets.clearWarning(ev.id, ev.x, ev.y, ev.radius),
    collapse: (ev) => targets.clearWarning(ev.id),
    flank: (ev) => {
      targets.warn({ x: ev.x, y: ev.y, t: D.flankT, label: T.hud.marks.flank, count: false });
      radio.react('flank', ev, { vars: { dir: dirTo(world.player, ev.x, ev.y) } });
    },
    /** Where they dig their way up is marked until they are out. */
    burrow: (ev) => {
      if (ev.phase === 'emerge') { targets.clearWarning(undefined, ev.x, ev.y, ev.r); return; }
      targets.warn({ x: ev.x, y: ev.y, t: ev.t ?? D.burrowT, label: T.hud.marks.burrow });
      radio.react('burrow', ev);
    },
  };
}
