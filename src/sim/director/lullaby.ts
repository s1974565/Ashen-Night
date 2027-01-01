import type { World } from '../types.ts';
// Echo sings, aboard the ship, on a night whose mods say so (`echo`, story/consequences.ts), once, in the midst of the great assault:
//   'waiting'  until the line is lost under the great assault (line.ts)
//   'plea'     the radio despairs, and nobody listens to Echo; the fight goes on
//   'sung'     the swarm listens (enemies/trance.ts): nothing new comes and no stage runs on, and every strike is ready
//   'waking'   they come to one by one
//   'beaten'   nothing has changed: they come on as before
// world.lullaby {state, t: s in this state, charged: the radio has called for everything, stirred: that they wake, warned: that more come} or null. Events: plea, lullaby {x, y, t: s until the sound sets out, hush: from there until
// the first note, song: s that it is sung, seconds: from when it sets out until the first of them comes to}, lullabyCharge, lullabyEnd (most of those near the player walk again), stillComing (a while after all are awake), gunLost {left}: a gun has fallen since, told from a while after that until the fleet is called, as long as a mech is left.
import { LULLABY } from '../../config/index.ts';
import { dist2 } from '../../core/math.ts';
import { quicken } from '../calls.ts';
import { entrance, isWaking } from '../enemies.ts';

const { plea: PLEA, lead: LEAD, hush: HUSH, song: SONG, charge: CHARGE, dazed: DAZED, beaten: BEATEN, awake: AWAKE, after: AFTER, count: COUNT } = LULLABY, SECONDS = HUSH + SONG + DAZED;

export const createLullaby = (): { state: string, t: number, charged: boolean, stirred: boolean, warned: boolean, guns?: number } => ({ state: 'waiting', t: 0, charged: false, stirred: false, warned: false });

/** Is it still to be sung? */
export const isOpen = ({ lullaby, fleet }: World) => lullaby?.state === 'waiting' && !fleet;
/** From the first word of it until everybody has seen that it changed nothing the night waits: no fleet is called. */
export const holdsOut = ({ lullaby: lullaby }: World) => !!lullaby && lullaby.state !== 'waiting' && !(lullaby.state === 'beaten' && lullaby.t >= BEATEN);
/** The whole field listens. */
export const isListening = ({ trance }: World) => !!trance;

function enter(line: NonNullable<World['lullaby']>, state: string) {
  line.state = state;
  line.t = 0;
}

/** The line is about to break. */
export function plead(world: World) {
  enter(world.lullaby!, 'plea');
  world.events.emit('plea', {});
}

function sing(world: World) {
  const { ship, lullaby: lullaby } = world, from = { x: ship.x, y: ship.z, z: ship.y };
  enter(lullaby!, 'sung');
  entrance(world, from, SECONDS, LEAD);
  world.events.emit('lullaby', { x: from.x, y: from.y, t: LEAD, hush: HUSH, song: SONG, seconds: SECONDS });
}

/** Do most of those near the player walk again, with nothing left on them of the look they had while they listened? */
function areAwake({ enemies, player: player }: World) {
  let near = 0, up = 0;
  for (const enemy of enemies) {
    if (enemy.dead || dist2(enemy.x, enemy.y, player.x, player.y) > AWAKE.near ** 2) continue;
    near++;
    up += Number(enemy.rapt < AWAKE.rapt);
  }
  return up >= near * AWAKE.share;
}

/** The guns of the player's side that stand. */
const gunsOf = (world: World) => world.sentries.reduce((count, sentry) => count + Number(sentry.town && !sentry.dead), 0);

const STEPS = {
  plea(world: World, line: NonNullable<World['lullaby']>) {
    if (line.t >= PLEA) sing(world);
  },
  sung(world: World, line: NonNullable<World['lullaby']>) {
    if (!line.charged && line.t >= LEAD + HUSH + CHARGE) {
      line.charged = true;
      quicken(world, 1);
      world.events.emit('lullabyCharge', {});
    }
    if (!isWaking(world) && isListening(world)) return;
    enter(line, 'waking');
  },
  waking(world: World, line: NonNullable<World['lullaby']>) {
    if (!line.stirred && areAwake(world)) {
      line.stirred = true;
      world.events.emit('lullabyEnd', {});
    }
    if (isListening(world)) return;
    enter(line, 'beaten');
    line.guns = gunsOf(world);
  },
  beaten(world: World, line: NonNullable<World['lullaby']>) {
    if (!line.warned && line.t >= AFTER) {
      line.warned = true;
      world.events.emit('stillComing', {});
    }
    if (line.t < COUNT || world.fleet || !world.reinforce) return; // without a mech left the radio has only just time for `lastStand` and `fleetCall`
    const guns = gunsOf(world);
    if (guns < line.guns!) world.events.emit('gunLost', { left: guns });
    line.guns = guns;
  },
};

export function updateLullaby(world: World, deltaTime: number) {
  const lullaby = world.lullaby!;
  lullaby.t += deltaTime;
  STEPS[lullaby.state as keyof typeof STEPS]?.(world, lullaby);
}
