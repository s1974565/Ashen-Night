// The player: what their shots did, what hit them, the mech lost and found, what they picked up.
import { ENEMIES } from '../../../config/index.ts';
import { RADIO_RATE, WORLD_HUD } from '../../../config/presentation/ui.ts';
import { dist } from '../../../core/math.ts';
import { foes } from '../../../sim/director.ts';
import { T } from '../../../text/index.ts';
import { ownWords } from '../throwaim.ts';
import { CACHE_GAIN } from './reward.ts';
import type { EventParts, Handlers } from '../events.ts';

const mine = (ev: { owner?: string }) => !ev.owner || ev.owner === 'player';

export function playerEvents({ world, banner, notice, radio, arcs, reticle, picks, health, weakSpots }: EventParts): Handlers {
  /** What to do where a screen or a shield stops shots or the player: said once in a while. */
  let nextHint = 0;
  function hint(text: string) {
    if (world.time < nextHint) return;
    nextHint = world.time + WORLD_HUD.screen.repeat;
    notice(text, 'base');
  }
  const onFed = { since: 0, last: -Infinity }; // the player's fire on a shield that furnaces feed
  /** Who keeps at it for a while is told what to shoot at. */
  function atFedShield(ev: { id?: string | number }) {
    const base = world.bases.find(({ id }) => id === ev.id), { after, pause } = RADIO_RATE.shieldFed, now = world.time;
    if (!base || !('takes' in base.def && base.def.takes) || !base.lit) return;
    if (now - onFed.last > pause) onFed.since = now;
    onFed.last = now;
    if (now - onFed.since >= after && radio.react('shieldFed', ev, { vars: { feeds: T.hud.events.fedBy(base.lit) } })) onFed.since = now;
  }
  const screenHint = () => hint(T.hud.events.furnacesFirst), shieldHint = () => hint(T.hud.events.shieldFirst);

  /** A shot thrown back by the screen over a large base's core, not by a shell. */
  const hitScreen = ({ enemy, x: pointX, y: pointY }: { enemy?: string; x: number; y: number }) => enemy === 'nest'
    && world.bases.some(({ core }) => core.screened && dist(core.x, core.y, pointX, pointY) < ENEMIES.nest.radius * 2);

  return {
    hit: (ev) => {
      if (ev.wall || ev.ground || !mine(ev)) return;
      reticle.hit(ev, world.time);
      if (ev.crit && ev.enemy) weakSpots.struck(ev);
      if (ev.bounce && hitScreen(ev)) return screenHint();
      if (ev.bounce) radio.once(ENEMIES[ev.enemy!]?.strides ? `${ev.enemy}Bounce` : ev.rocket ? 'rocketBounce' : 'bounce');
    },
    weakSpotSeen: () => weakSpots.reveal(),
    barrierTouch: shieldHint,
    shieldWear: (ev) => {
      if (ev.owner === 'player' || ev.owner === 'strike') atFedShield(ev);
      if (ev.owner !== 'player') return;
      reticle.hit({ bounce: ev.locked, part: true }, world.time);
      if (ev.locked) hint(T.hud.events.wallsFirst);
    },
    shieldTouch: shieldHint,
    fieldEdge: () => hint(T.hud.events.fieldEdge),
    kill: (ev) => {
      if (mine(ev)) reticle.kill(ev, world.time);
      if (!ENEMIES[ev.enemy]?.boss) return;
      banner(T.hud.events.destroyed(ENEMIES[ev.enemy].name), 'win');
      radio.once(`${ev.enemy}Down`);
      if (ev.enemy === 'colossus' && foes(world).some((enemy) => enemy.type === ev.enemy)) radio.react('bossDown', ev);
    },
    hurt: (ev) => {
      health.hit(world.time);
      if (ev.fromX !== undefined) arcs.add(ev.fromX, ev.fromY!, world.time, ev.friendly);
    },

    eject: (ev) => banner(ev.own ? T.hud.events.ejectOwn : T.hud.events.eject, 'danger'),
    ownFire: (ev) => { // of machines and turrets of their side the notice is enough
      notice(T.hud.events.ownFire(ownWords(ev)), 'danger');
      if (ev.sites.length || ev.me) radio.react(ev.sites.length ? 'ownSite' : 'ownSelf', ev, { vars: { name: ev.sites[0]?.name } });
    },
    reinforce: () => banner(T.hud.events.reinforce, 'ally'),
    mechSpent: ({ left }) => notice(T.hud.events.mechSpent(left), left > 1 ? 'ally' : 'danger'),
    reinforceGain: ({ n: count, left }) => notice(T.hud.events.reinforceGain(count, left), 'ally'),
    embark: () => banner(T.hud.events.embark, 'ally'),

    picked: (ev) => {
      const name = picks.picked(ev, world.time);
      if (name) notice(`${T.hud.picks.picked} · ${name}`, 'side');
    },
    cache: (ev) => {
      const gain = ev.amount ? CACHE_GAIN[ev.kind as keyof typeof CACHE_GAIN](ev.amount, world) : (T.hud.events as Record<string, unknown>)[ev.kind] as string;
      notice(gain ? T.hud.events.cacheWith(gain) : T.hud.events.cache, 'cache');
    },
  };
}
