// The swarm: who comes and from where, its bosses and the giant, its bases and gates as they fall.
import { ENEMIES, GIANT } from '../../../config/index.js';
import { T } from '../../../text/index.js';
import { wallOf } from '../gates.js';
import { giantName } from '../titan.js';
import { compassWord, dirTo } from '../util.js';
import { baseReward } from './reward.js';

export function swarmEvents({ world, banner, notice, radio, title, approaches }) {
  const dir = (ev) => dirTo(world.player, ev.x, ev.y);

  /** Where a crowd comes from: the way to turn, or that it covers more than one. */
  function whence(ev) {
    if (!(world.heads?.length > 1)) return dir(ev);
    return world.defence || (world.breach && wallOf(world)) ? T.hud.events.allGates : T.hud.events.manySides;
  }

  /** Each wave of a horde is announced; the radio speaks of the first. */
  function horde(ev) {
    const { wave, of } = world.horde || {};
    banner(`${world.endless ? T.hud.goals.greatAssault : T.hud.goals.lastAssault}${wave && of ? ` ${wave}/${of}` : ''} · ${whence(ev)}`, 'danger');
    if (wave > 1) return;
    radio.react('horde', ev, { vars: { side: compassWord(ev.a) }, lines: T.radio.react.horde[world.missionId] ?? T.radio.react.horde.default });
  }

  return {
    spawn: (ev) => radio.firstSeen(typeof ev.enemy === 'string' ? ev.enemy : ev.enemy?.type),
    pack: (ev) => approaches.pack(ev.a),
    raid: (ev) => {
      approaches.pack(ev.a);
      if (!world.breach) notice(T.hud.events.raid(ev.name), 'warn'); // there they never stop
    },
    wave: (ev) => {
      const def = ENEMIES[ev.spawn];
      if (ev.n) banner(T.hud.events.wave(ev.n), 'warn');
      else if (!def.boss) banner(ev.count > 1 ? T.hud.events.comingMany(def.name, ev.count) : T.hud.events.coming(def.name), 'warn');
    },
    breather: (ev) => banner(T.hud.events.waveBeaten(ev.n), 'ally'),
    surge: () => notice(T.hud.events.surge, 'warn'),
    assault: (ev) => {
      if (ev.phase !== 'warn') return;
      if (ev.horde) horde(ev);
      else banner(`${T.hud.events.largePack} · ${whence(ev)}`, 'danger');
    },

    bossArrive: (ev) => {
      banner(T.hud.events.bossArrive(ENEMIES[ev.enemy].name, ev.spots.length), 'danger');
      radio.once(ev.enemy !== GIANT.enemy && world.giant?.state === 'here' ? 'giantCalls' : `${ev.enemy}Arrive`);
    },
    titanWarn: (ev) => {
      title.titan(T.hud.events.titan, giantName(world), T.hud.events.titanIn(dir(ev), Math.ceil(ev.t)), world.time);
    },
    volley: (ev) => radio.once(`volley_${ev.kind}`),
    giantHurt: (ev) => {
      banner(T.hud.events.giantHurt(ENEMIES[ev.enemy].name, ev.slabs, ev.slabs + ev.left), 'win');
      radio.once('giantHurt');
    },

    baseAlert: (ev) => notice(`${ev.name} · ${T.hud.baseGuide[ev.size]}`, 'base'),
    baseDown: (ev) => {
      const reward = baseReward(ev, world);
      banner(T.hud.events.baseDown, 'win');
      if (reward) notice(reward, 'side');
      radio.react('baseDown', ev);
    },
    furnaceDown: (ev) => {
      if (ev.left) notice(T.hud.events.furnacesLeft(ev.left), 'base'); // after the last one lineBreak, gateOpen or coreBared speaks
    },
    lineBreak: (ev) => {
      banner(T.hud.events.lineBreak(ev.name), 'win');
      if (ev.left) notice(T.hud.events.gatesShut(ev.left), 'base');
      radio.react('lineBreak', ev);
    },
    gateOpen: (ev) => notice(T.hud.events.gateOpen(ev.name), 'side'),
    shieldDown: (ev) => {
      banner(T.hud.events.shieldDown, 'win');
      radio.react('shieldDown', ev);
    },
    coreBared: (ev) => {
      banner(T.hud.events.coreBared, 'win');
      radio.react('coreBared', ev);
    },
  };
}
