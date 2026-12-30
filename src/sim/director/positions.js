// Old positions of the player's side in the canyon (POSITIONS): guns and machines that nobody switched off twelve years ago, only their power. Until the player has held the switch (sides.js) they are
// part of the scenery and nobody minds them. Then they wake one after another, with what hull and rounds they have left, hold their place, and draw a share of the swarm (sim/lure.js).
//
// world.positions, null on other nights: [{kind, name, x, y, r, box {x, y}, guns, crew (as on the map, and `awake`, `hull`, `rounds`, `gun` (the sentry it became); the machines stand there as an ally at rest looks), state 'asleep' | 'waking' | 'awake' | 'lost',
// t (s since the switch), left (who is still to wake), members [{t, kind 'sentry' | 'ally'}], holds (can anybody there fight?), way (the flow field there)}].
// Events: positionOn {kind, name, x, y, first}, positionWakes {x, y, up, gun}, positionLost {kind, name, x, y}.
import { ALLIES, ENEMIES, POSITIONS as P } from '../../config/index.js';
import { taken } from '../../core/heads.js';
import { spawnAlly } from '../allies.js';
import { lureOf } from '../lure.js';
import { addSentry } from '../sentries.js';
import { addGroup } from '../squad/state.js';

/** A further machine that has no place of its own there stands halfway to where the next in the row would. */
const beside = (c) => ({ ...c, x: c.x - Math.sin(c.face) * (P.parked.apart / 2), y: c.y + Math.cos(c.face) * (P.parked.apart / 2) });

export function setupPositions(world) {
  const { rng } = world, places = world.map.anchors.positions;
  if (!places) return;
  world.positions = places.map((at) => ({
    ...at, name: P.places[at.kind].name, state: 'asleep', t: 0, left: [], members: [], holds: false, way: null,
    guns: at.guns.map((g) => ({ ...g, awake: false, gun: null, hull: rng.range(...P.hull), rounds: rng.range(...P.rounds) })),
    crew: taken(at.crew, world.swarm, (c) => c.type, beside).map((c) => ({ ...c, id: world.nextId++, awake: false, hull: rng.range(...P.hull), asleep: true, radius: ALLIES[c.type].radius, vx: 0, vy: 0, facing: c.face, aim: c.face, pitch: -0.2, pose: 'idle', state: 'idle', fireT: Infinity, flash: 0, hp: 1, maxHp: 1 })),
  }));
}

/** Its power is back: from now on they wake. */
export function wakePosition(world, kind) {
  const pos = world.positions.find((q) => q.kind === kind), first = world.positions.every((q) => q.state === 'asleep'), { name, x, y } = pos;
  Object.assign(pos, { state: 'waking', t: 0, left: [...pos.guns, ...pos.crew], way: world.nav.toward(pos) });
  world.events.emit('positionOn', { kind, name, x, y, first });
}

function wakeGun(world, pos, g) {
  const def = P.guns[g.kind], s = addSentry(world, def, g.x, g.y, { ...g, town: true, place: pos.name });
  s.hp = s.maxHp * g.hull;
  s.ammo = Math.round(s.maxAmmo * g.rounds);
  g.gun = s;
  pos.members.push({ t: s, kind: 'sentry' });
}

function wakeMachine(world, pos, c) {
  pos.group ??= addGroup(world, pos.x, pos.y);
  const a = spawnAlly(world, c.type, c.x, c.y, { mode: 'hold', group: pos.group, face: c.face, crew: true });
  a.id = c.id; // it is the one that stood there
  a.hp = a.maxHp * c.hull;
  pos.members.push({ t: a, kind: 'ally' });
}

function wakeNext(world, pos) {
  const one = pos.left.shift(), gun = !one.type;
  one.awake = true;
  (gun ? wakeGun : wakeMachine)(world, pos, one);
  world.events.emit('positionWakes', { x: one.x, y: one.y, up: one.up ?? 0, gun });
  if (pos.members.length > 1) return;
  pos.holds = true; // the first of them: whoever is about already hears of it too
  for (const e of world.enemies) if (!e.dead && !e.lure && !e.post && !e.objective && !ENEMIES[e.type].static && !ENEMIES[e.type].boss) e.lure = lureOf(world, e.x, e.y);
}

const fights = ({ t }) => !t.dead && t.hp > 0 && !t.empty;

/** Machines at rest stand in the way like any others. */
function standFirm({ player: p }, crew) {
  for (const c of crew) {
    const { radius, height } = ALLIES[c.type], dx = p.x - c.x, dy = p.y - c.y, d = Math.hypot(dx, dy) || 1, least = radius + p.radius;
    if (c.awake || d >= least || p.z > height) continue;
    p.x = c.x + (dx / d) * least;
    p.y = c.y + (dy / d) * least;
  }
}

export function updatePositions(world, dt) {
  for (const pos of world.positions ?? []) {
    if (pos.state === 'lost') continue;
    standFirm(world, pos.crew);
    if (pos.state === 'asleep') continue;
    pos.way.ready(pos.box.x, 0);
    if (pos.state === 'waking') {
      pos.t += dt;
      while (pos.left.length && pos.t >= P.wake.first + P.wake.each * pos.members.length) wakeNext(world, pos);
      if (!pos.left.length) pos.state = 'awake';
      continue;
    }
    pos.holds = pos.members.some(fights);
    if (pos.members.some(({ t }) => !t.dead && t.hp > 0)) continue;
    pos.state = 'lost';
    world.events.emit('positionLost', { kind: pos.kind, name: pos.name, x: pos.x, y: pos.y });
  }
}
