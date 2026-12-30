// Echo sings, aboard the ship, on a night whose mods say so (`echo`, story/consequences.js), once, in the midst of the great assault:
//   'waiting'  until the line is lost under the great assault (line.js)
//   'plea'     the radio despairs, and nobody listens to Echo; the fight goes on
//   'sung'     the swarm listens (enemies/trance.js): nothing new comes and no stage runs on, and every strike is ready
//   'waking'   they come to one by one
//   'beaten'   nothing has changed: they come on as before
// world.lullaby {state, t: s in this state, charged: the radio has called for everything, stirred: that they wake, warned: that more come} or null. Events: plea, lullaby {x, y, t: s until the sound sets out, hush: from there until
// the first note, song: s that it is sung, seconds: from when it sets out until the first of them comes to}, lullabyCharge, lullabyEnd (most of those near the player walk again), stillComing (a while after all are awake), gunLost {left}: a gun falls after that.
import { LULLABY } from '../../config/index.js';
import { dist2 } from '../../core/math.js';
import { quicken } from '../calls.js';
import { entrance, isWaking } from '../enemies.js';

const { plea: PLEA, lead: LEAD, hush: HUSH, song: SONG, charge: CHARGE, dazed: DAZED, beaten: BEATEN, awake: AWAKE, after: AFTER } = LULLABY, SECONDS = HUSH + SONG + DAZED;

export const createLullaby = () => ({ state: 'waiting', t: 0, charged: false, stirred: false, warned: false });

/** Is it still to be sung? */
export const isOpen = ({ lullaby, fleet }) => lullaby?.state === 'waiting' && !fleet;
/** From the first word of it until everybody has seen that it changed nothing the night waits: no fleet is called. */
export const holdsOut = ({ lullaby: l }) => !!l && l.state !== 'waiting' && !(l.state === 'beaten' && l.t >= BEATEN);
/** The whole field listens. */
export const isListening = ({ trance }) => !!trance;

function enter(l, state) {
  l.state = state;
  l.t = 0;
}

/** The line is about to break. */
export function plead(world) {
  enter(world.lullaby, 'plea');
  world.events.emit('plea', {});
}

function sing(world) {
  const { ship, lullaby: l } = world, from = { x: ship.x, y: ship.z, z: ship.y };
  enter(l, 'sung');
  entrance(world, from, SECONDS, LEAD);
  world.events.emit('lullaby', { x: from.x, y: from.y, t: LEAD, hush: HUSH, song: SONG, seconds: SECONDS });
}

/** Do most of those near the player walk again, with nothing left on them of the look they had while they listened? */
function areAwake({ enemies, player: p }) {
  let near = 0, up = 0;
  for (const e of enemies) {
    if (e.dead || dist2(e.x, e.y, p.x, p.y) > AWAKE.near ** 2) continue;
    near++;
    up += e.rapt < AWAKE.rapt;
  }
  return up >= near * AWAKE.share;
}

/** The guns of the player's side that stand. */
const gunsOf = (world) => world.sentries.reduce((n, s) => n + (s.town && !s.dead), 0);

const STEPS = {
  plea(world, l) {
    if (l.t >= PLEA) sing(world);
  },
  sung(world, l) {
    if (!l.charged && l.t >= LEAD + HUSH + CHARGE) {
      l.charged = true;
      quicken(world, 1);
      world.events.emit('lullabyCharge', {});
    }
    if (!isWaking(world) && isListening(world)) return;
    enter(l, 'waking');
  },
  waking(world, l) {
    if (!l.stirred && areAwake(world)) {
      l.stirred = true;
      world.events.emit('lullabyEnd', {});
    }
    if (isListening(world)) return;
    enter(l, 'beaten');
    l.guns = gunsOf(world);
  },
  beaten(world, l) {
    const guns = gunsOf(world);
    if (guns < l.guns) world.events.emit('gunLost', { left: guns });
    l.guns = guns;
    if (l.warned || l.t < AFTER) return;
    l.warned = true;
    world.events.emit('stillComing', {});
  },
};

export function updateLullaby(world, dt) {
  const { lullaby: l } = world;
  l.t += dt;
  STEPS[l.state]?.(world, l);
}
