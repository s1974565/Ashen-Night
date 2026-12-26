// The player: what their shots did, what hit them, the mech lost and found, what they picked up.
import { ENEMIES } from '../../../config/index.js';
import { WORLD_HUD } from '../../../config/ui.js';
import { dist } from '../../../core/math.js';
import { T } from '../../../text/index.js';
import { CACHE_GAIN } from './reward.js';

const mine = (ev) => !ev.owner || ev.owner === 'player';

export function playerEvents({ world, banner, notice, radio, arcs, reticle, picks, health }) {
  /** What to do where a screen stops shots or the player: said once in a while. */
  let nextHint = 0;
  function screenHint() {
    if (world.time < nextHint) return;
    nextHint = world.time + WORLD_HUD.screen.repeat;
    notice(T.hud.events.furnacesFirst, 'base');
  }

  /** A shot thrown back by the screen over a large base's core, not by a shell. */
  const hitScreen = ({ enemy, x, y }) => enemy === 'nest'
    && world.bases.some(({ core }) => core.screened && dist(core.x, core.y, x, y) < ENEMIES.nest.radius * 2);

  return {
    hit: (ev) => {
      if (ev.wall || ev.ground || !mine(ev)) return;
      reticle.hit(ev, world.time);
      if (ev.bounce && hitScreen(ev)) return screenHint();
      if (ev.bounce) radio.once(ENEMIES[ev.enemy]?.rockets ? 'massifBounce' : ev.rocket ? 'rocketBounce' : 'bounce');
    },
    barrierTouch: screenHint,
    kill: (ev) => {
      if (mine(ev)) reticle.kill(ev, world.time);
      if (!ENEMIES[ev.enemy]?.boss) return;
      banner(T.hud.events.destroyed(ENEMIES[ev.enemy].name), 'win');
      radio.once(`${ev.enemy}Down`);
    },
    hurt: (ev) => {
      health.hit(world.time);
      if (ev.fromX !== undefined) arcs.add(ev.fromX, ev.fromY, world.time, ev.friendly);
    },

    eject: () => banner(T.hud.events.eject, 'danger'),
    reinforce: () => banner(T.hud.events.reinforce, 'ally'),
    reinforceGain: () => notice(T.hud.events.reinforceGain, 'ally'),
    embark: () => banner(T.hud.events.embark, 'ally'),

    picked: (ev) => {
      const name = picks.picked(ev, world.time);
      if (name) notice(`${T.hud.picks.picked} · ${name}`, 'side');
    },
    cache: (ev) => {
      const gain = ev.amount ? CACHE_GAIN[ev.kind](ev.amount, world) : T.hud.events[ev.kind];
      notice(gain ? T.hud.events.cacheWith(gain) : T.hud.events.cache, 'cache');
      radio.react('cache', ev);
    },
  };
}
