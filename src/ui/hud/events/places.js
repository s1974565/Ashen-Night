// The map: places walked into, and what is about to happen on the ground: explosions, collapses, burrowers, lightning.
import { ENEMIES } from '../../../config/index.js';
import { WORLD_HUD } from '../../../config/ui.js';
import { T } from '../../../text/index.js';
import { dirTo } from '../util.js';

const D = WORLD_HUD.danger;

export function placeEvents({ world, radio, title, targets }) {
  /** A named place comes up as a title each time, on the radio once per mission. */
  const namedOnRadio = new Set();
  function zoneEnter(ev) {
    if (world.sentries.some((s) => s.place === ev.name)) radio.once('townGuns');
    if (!title.zone(ev, world.time) || namedOnRadio.has(ev.name)) return;
    if (radio.react('zone', ev, { lines: T.radio.react.zone[ev.kind] })) namedOnRadio.add(ev.name);
  }

  /** A collapse caused by a colossus or giant walking through it or by its slam, rather than by the player's fire. */
  const crushed = (ev) => !!ENEMIES[ev.by]?.boss || (!!world.boss && ev.by === 'slam');

  /** A spot on the ground that is about to erupt: marked while it warns, cleared in phase `end`. */
  const eruption = (kind, t, end) => (ev) => {
    if (ev.phase === end) { targets.clearWarning(undefined, ev.x, ev.y, ev.r); return; }
    targets.warn({ x: ev.x, y: ev.y, t: ev.t ?? t, label: T.hud.marks[kind] });
    radio.react(ev.type, ev);
  };

  return {
    zoneEnter,
    tankWarn: (ev) => {
      targets.warn({ id: ev.id, x: ev.x, y: ev.y, t: ev.t ?? D.tankT, label: T.hud.marks.tank, hgt: D.tankH });
      radio.react('tankWarn', ev);
    },
    chainBlast: (ev) => {
      targets.clearWarning(ev.id, ev.x, ev.y, ev.radius);
      radio.react('chainBlast', ev);
    },
    collapse: (ev) => {
      targets.clearWarning(ev.id);
      if (crushed(ev)) radio.react('crush', ev, { vars: { boss: ENEMIES[ENEMIES[ev.by]?.boss ? ev.by : world.boss.type].name } });
      else radio.react('collapse', ev);
    },
    flank: (ev) => {
      targets.warn({ x: ev.x, y: ev.y, t: D.flankT, label: T.hud.marks.flank, count: false });
      radio.react('flank', ev, { vars: { dir: dirTo(world.player, ev.x, ev.y) } });
    },
    burrow: eruption('burrow', D.burrowT, 'emerge'),
    lightning: eruption('lightning', D.lightningT, 'strike'),
  };
}
