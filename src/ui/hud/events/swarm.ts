// The swarm: who comes and from where, its bosses and the giant, its bases and gates as they fall.
import { BREACH, ENEMIES, WORLD_HUD } from '../../../config/index.ts';
import { roofPanels } from '../../../core/world/roof.ts';
import { fallOver } from '../../../sim/roof.ts';
import { T } from '../../../text/index.ts';
import { wallOf } from '../../../sim/director.ts';
import { compassWord, dirTo } from '../util.ts';
import { baseReward } from './reward.ts';
import type { EventParts, Handlers } from '../events.ts';

export function swarmEvents({ world, banner, notice, radio, title, approaches, targets }: EventParts): Handlers {
  const baseOf = (ev: { id?: string | number }) => world.bases.find((baseEntry) => baseEntry.id === ev.id);
  const dir = (ev: { x: number; y: number }) => dirTo(world.player, ev.x, ev.y);
  let firstBreak: object | null = null; // the first wall is broken and the roof over its gate about to fall: what that means is told after the fall

  /** Where a crowd comes from: the way to turn, or that it covers more than one. */
  function whence(ev: { x: number; y: number }) {
    if (!((world.heads?.length ?? 0) > 1) || world.rampart) return dir(ev);
    return world.defence || (world.breach && wallOf(world)) ? T.hud.events.allGates : T.hud.events.manySides;
  }

  /** Each wave of a horde is announced; the radio speaks of the first. */
  function horde(ev: { x: number; y: number; a: number }) {
    const { wave, of } = world.horde || {};
    banner(`${world.endless ? T.hud.goals.greatAssault : T.hud.goals.lastAssault}${wave && of ? ` ${wave}/${of}` : ''} · ${whence(ev)}`, 'danger');
    if (wave && wave > 1) return;
    radio.react('horde', ev, { vars: { side: compassWord(ev.a) }, lines: T.radio.react.horde[world.missionId as keyof typeof T.radio.react.horde] ?? T.radio.react.horde.default });
  }

  return {
    spawn: (ev: { enemy: string | { type: string } }) => radio.firstSeen(typeof ev.enemy === 'string' ? ev.enemy : ev.enemy?.type),
    pack: (ev) => approaches.pack(ev.a),
    raid: (ev) => {
      approaches.pack(ev.a);
      if (!world.breach) notice(T.hud.events.raid(ev.name), 'warn'); // there they never stop
    },
    // who else sets off, large ones and giants too, shows on the compass, the radar and the map without a word
    wave: (ev) => { if (ev.n) banner(T.hud.events.wave(ev.n), 'warn'); },
    breather: (ev) => banner(T.hud.events.waveBeaten(ev.n), 'ally'),
    surge: () => { if (!world.rampart) notice(T.hud.events.surge, 'warn'); }, // on the first night the radio and the sirens say it
    assault: (ev) => {
      if (ev.phase === 'pour') return;
      if (ev.horde) horde(ev);
      else banner(`${T.hud.events.largePack} · ${whence(ev)}`, 'danger');
    },

    stage: (ev) => {
      if (T.hud.events.stage[ev.id as keyof typeof T.hud.events.stage]) banner(T.hud.events.stage[ev.id as keyof typeof T.hud.events.stage], 'danger');
      if (ev.id === 'flood') radio.once('lastFlood');
    },
    lastStand: () => radio.once('lastStand'),
    lullaby: (ev) => radio.rest(ev.t + ev.seconds),

    herdSeen: (ev) => { if (ev.as === 'herd') radio.once('lastColossi'); },
    bossArrive: (ev) => {
      banner(T.hud.events.bossArrive(ENEMIES[ev.enemy].name, ev.spots.length), 'danger');
      radio.once(`${ev.enemy}Arrive`);
    },
    telegraph: (ev) => {
      const { source, gate, x: pointX, y: pointY, t: duration } = ev, marks = T.hud.marks;
      const label = source === 'quake' || (source === 'sweep' && gate) ? marks[source] : source === 'sweep' || (source === 'beam' && ev.at === 'player') ? marks.firing(ENEMIES[ev.enemy!].name) : null;
      if (label) targets.warn({ x: pointX, y: pointY, t: duration, label, hgt: WORLD_HUD.danger.beamH, far: true });
    },
    gateStruck: (ev) => { if (ev.share > 0.05) radio.once('gateStruck'); },
    volley: (ev) => radio.once(`volley_${ev.kind}`),
    giantHurt: (ev) => banner(T.hud.events.giantHurt(ENEMIES[ev.enemy].name, ev.slabs, ev.slabs + ev.left), 'win'),

    roofCrack: (ev) => {
      if (fallOver(world, world.player.x, world.player.y)) banner(T.hud.goals.roofFalls, 'danger');
      else notice(T.hud.events.roofCracks, 'danger');
      radio.once('roofCracks');
    },
    roofFall: ({ panel }) => {
      const { line } = roofPanels[panel];
      radio.once(line === BREACH.lines.length - 1 ? 'roofLast' : 'roofFirst');
      if (firstBreak) radio.react('lineBreak', firstBreak);
      firstBreak = null;
    },
    roofHit: () => radio.once('roofBlocks'),
    screamAnswer: () => radio.once('scream'),
    baseAlert: (ev) => notice(`${ev.name} · ${T.hud.baseGuide[(baseOf(ev)?.def as { takes?: number } | undefined)?.takes ? 'fed' : ev.size as keyof typeof T.hud.baseGuide]}`, 'base'),
    baseDown: (ev) => {
      const reward = baseReward(ev, world);
      banner(T.hud.events.baseDown(ev.name), 'win');
      if (reward) notice(reward, 'side');
    },
    furnaceDown: (ev) => {
      if (ev.takes) notice(T.hud.events.shieldLoses(Math.round(ev.takes * 100), ev.left), 'base');
      else if (ev.left) notice(T.hud.events.furnacesLeft(ev.left), 'base'); // after the last one lineBreak, gateOpen or coreBared speaks
    },
    lineBreak: (ev) => {
      banner(T.hud.events.lineBreak(ev.name), 'win');
      if (ev.left) notice(T.hud.events.gatesShut(ev.left), 'base');
      if (ev.index === 1 && world.falls.some(({ t: duration }) => duration < BREACH.roof.fall.cracks)) firstBreak = ev;
      else radio.react('lineBreak', ev);
    },
    gateOpen: (ev) => notice(T.hud.events.gateOpen(ev.name), 'side'),
    shieldDown: (ev) => {
      banner(T.hud.events.shieldDown, 'win');
      if (!world.mother) radio.react(baseOf(ev)?.core.screened === false ? 'coreBared' : 'shieldDown', ev); // the mother of the nests has words of her own
    },
    coreBared: (ev) => {
      if (baseOf(ev)?.shield) return banner(T.hud.events.feedCut, 'win'); // its furnaces stood outside: the shield is still up
      banner(T.hud.events.coreBared, 'win');
      radio.react('coreBared', ev);
    },
  };
}
