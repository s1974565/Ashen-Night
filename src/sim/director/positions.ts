import type { World } from '../types.ts';
import type { PositionState, RestingGun, RestingMachine } from './types.ts';
// Old positions of the player's side in the canyon (POSITIONS): guns and machines that nobody switched off twelve years ago, only their power. Until the player has held the switch (sides.ts) they are
// part of the scenery and nobody minds them. Then they wake one after another, with what hull and rounds they have left, hold their place, and draw a share of the swarm (sim/lure.ts).
//
// world.positions, null on other nights: [{kind, name, x, y, r, box {x, y}, guns, crew (as on the map, and `awake`, `hull`, `rounds`, `gun` (the sentry it became); the machines stand there as an ally at rest looks), state 'asleep' | 'waking' | 'awake' | 'lost',
// t (s since the switch), left (who is still to wake), members [{t, kind 'sentry' | 'ally'}], holds (can anybody there fight?), way (the flow field there)}].
// Events: positionOn {kind, name, x, y, first}, positionWakes {x, y, up, gun}, positionLost {kind, name, x, y}.
import { ALLIES, ENEMIES, POSITIONS } from '../../config/index.ts';
import { taken } from '../../core/battle/heads.ts';
import { spawnAlly } from '../allies.ts';
import { lureOf } from '../lure.ts';
import { addSentry } from '../sentries.ts';
import { addGroup } from '../squad/state.ts';

/** A further machine that has no place of its own there stands halfway to where the next in the row would. */
const beside = (machine: Pick<RestingMachine, "x" | "y" | "type" | "face">) => ({
  ...machine, x: machine.x - Math.sin(machine.face) * (POSITIONS.parked.apart / 2),
  y: machine.y + Math.cos(machine.face) * (POSITIONS.parked.apart / 2)
});

export function setupPositions(world: World) {
  const { rng } = world, places = world.map.anchors.positions;
  if (!places) return;
  world.positions = places.map((at) => ({
    ...at, name: POSITIONS.places[at.kind as keyof typeof POSITIONS.places].name, state: 'asleep', t: 0, left: [], members: [], holds: false, way: null,
    guns: at.guns.map((gun) => ({ ...gun, awake: false, gun: null, hull: rng.range(...POSITIONS.hull), rounds: rng.range(...POSITIONS.rounds) })),
    crew: taken(at.crew, world.swarm, (machine) => machine.type, beside).map((machine) => ({
      ...machine, id: world.nextId++, awake: false, hull: rng.range(...POSITIONS.hull), asleep: true,
      radius: ALLIES[machine.type].radius, vx: 0, vy: 0, facing: machine.face, aim: machine.face, pitch: -0.2,
      pose: 'idle', state: 'idle', fireT: Infinity, flash: 0, hp: 1, maxHp: 1
    })),
  }));
}

/** Its power is back: from now on they wake. */
export function wakePosition(world: World, kind: string) {
  const pos = world.positions!.find((positionState) => positionState.kind === kind)!, first = world.positions!.every((positionState) => positionState.state === 'asleep'), { name, x: positionX, y: positionY } = pos;
  Object.assign(pos, { state: 'waking', t: 0, left: [...pos.guns, ...pos.crew], way: world.nav.toward(pos) });
  world.events.emit('positionOn', { kind, name, x: positionX, y: positionY, first });
}

function wakeGun(world: World, pos: PositionState, restingGun: RestingGun) {
  const def = POSITIONS.guns[restingGun.kind as keyof typeof POSITIONS.guns], sentry = addSentry(world, def, restingGun.x, restingGun.y, { ...restingGun, town: true, place: pos.name });
  sentry.hp = sentry.maxHp * restingGun.hull;
  sentry.ammo = Math.round(sentry.maxAmmo * restingGun.rounds);
  restingGun.gun = sentry;
  pos.members.push({ t: sentry, kind: 'sentry' });
}

function wakeMachine(world: World, pos: PositionState, restingMachine: RestingMachine) {
  pos.group ??= addGroup(world, pos.x, pos.y);
  const ally = spawnAlly(world, restingMachine.type, restingMachine.x, restingMachine.y, { mode: 'hold', group: pos.group, face: restingMachine.face, crew: true });
  ally!.id = restingMachine.id; // it is the one that stood there
  ally!.hp = ally!.maxHp * restingMachine.hull;
  pos.members.push({ t: ally!, kind: 'ally' });
}

function wakeNext(world: World, pos: PositionState) {
  const one = pos.left.shift()!, gun = !('type' in one && one.type);
  one.awake = true;
  if (gun) wakeGun(world, pos, one as RestingGun);
  else wakeMachine(world, pos, one);
  world.events.emit('positionWakes', { x: one.x, y: one.y, up: 'up' in one ? one.up ?? 0 : 0, gun });
  if (pos.members.length > 1) return;
  pos.holds = true; // the first of them: whoever is about already hears of it too
  for (const enemy of world.enemies) if (!enemy.dead && !enemy.lure && !enemy.post && !enemy.objective && !ENEMIES[enemy.type].static && !ENEMIES[enemy.type].boss) enemy.lure = lureOf(world, enemy.x, enemy.y);
}

const fights = ({ t: member }: PositionState['members'][number]) => !member.dead && member.hp > 0 && !("empty" in member && member.empty);

/** Machines at rest stand in the way like any others. */
function standFirm({ player: player }: World, crew: RestingMachine[]) {
  for (const restingMachine of crew) {
    const { radius, height } = ALLIES[restingMachine.type], dx = player.x - restingMachine.x, dy = player.y - restingMachine.y, distance = Math.hypot(dx, dy) || 1, least = radius + player.radius;
    if (restingMachine.awake || distance >= least || player.z > height) continue;
    player.x = restingMachine.x + (dx / distance) * least;
    player.y = restingMachine.y + (dy / distance) * least;
  }
}

export function updatePositions(world: World, deltaTime: number) {
  for (const pos of world.positions ?? []) {
    if (pos.state === 'lost') continue;
    standFirm(world, pos.crew);
    if (pos.state === 'asleep') continue;
    pos.way!.ready(pos.box.x, 0);
    if (pos.state === 'waking') {
      pos.t += deltaTime;
      while (pos.left.length && pos.t >= POSITIONS.wake.first + POSITIONS.wake.each * pos.members.length) wakeNext(world, pos);
      if (!pos.left.length) pos.state = 'awake';
      continue;
    }
    pos.holds = pos.members.some(fights);
    if (pos.members.some(({ t: sentry }) => !sentry.dead && sentry.hp > 0)) continue;
    pos.state = 'lost';
    world.events.emit('positionLost', { kind: pos.kind, name: pos.name, x: pos.x, y: pos.y });
  }
}
