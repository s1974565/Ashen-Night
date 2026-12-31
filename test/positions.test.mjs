// Positions stay asleep until the player holds their switches. Their defenders draw part of the swarm.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ALLY_AI, SIDES, SIDE_RULES, STRIKES } from '../src/config/index.ts';
import { openSides, startSide, updateSides } from '../src/sim/director/sides.ts';
import { updatePositions } from '../src/sim/director/positions.ts';
import { spawnAlly } from '../src/sim/allies.ts';
import { luredBy } from '../src/sim/lure.ts';
import { createWorld } from '../src/sim/world.ts';
import { damageObstacle } from '../src/sim/terrain.ts';
import { dt, watch } from './lib/battle.mjs';

const night = (seed = 5) => createWorld(3, { seed });

/** Power the checkpoint through the full simulation before testing combat and resupply. */
function wakeCheckpoint(w) {
  const pos = w.positions.find(q => q.kind === 'outpost');
  Object.assign(w.player, { x: pos.box.x, y: pos.box.y + 40 });
  let wakes = 0;
  watch(w, 40, (ev, { enemies }) => {
    for (const enemy of enemies) if (!enemy.objective) enemy.dead = true;
    if (ev.type === 'positionWakes') {
      wakes++;
      const member = pos.members.at(-1);
      if (member.kind === 'sentry') assert.equal(member.t.ammo, member.t.maxAmmo);
    }
    if (ev.type === 'positionOn') assert.ok(ev.first && ev.kind === pos.kind);
    return pos.state === 'awake';
  });
  assert.equal(wakes, pos.guns.length + pos.crew.length);
  assert.equal(pos.state, 'awake');
  return pos;
}

test('one who walks into a machine at rest is held up by it', () => {
  const w = night(), [c] = w.positions.find(pos => pos.kind === 'quarryWest').crew, p = w.player;
  Object.assign(p, { x: c.x + 5, y: c.y });
  watch(w, dt);
  assert.ok(Math.hypot(p.x - c.x, p.y - c.y) > p.radius);
});

test('a ruined workshop still sends the crew through its door and waits while the exit is occupied', () => {
  const w = createWorld(5, { seed: 7 }), post = w.positions[0], { door } = post;
  const shop = w.map.obstacles.find(o => o.style === 'motorpool' && Math.hypot(o.x - door.x, o.y - door.y) < 100);
  assert.ok(shop && damageObstacle(w.map, shop, shop.hp, { source: 'raw' }));
  openSides(w);
  Object.assign(w.player, post.box);
  updateSides(w, SIDE_RULES.hold);
  Object.assign(w.player, { x: door.x, y: door.y });
  w.events.drain();
  updatePositions(w, 12);
  assert.equal(post.members.length, post.guns.length);
  Object.assign(w.player, post.box);
  updatePositions(w, dt);
  const first = post.members.at(-1).t;
  assert.deepEqual([first.x, first.y, first.facing], [door.x, door.y, door.face]);
  updatePositions(w, 1);
  assert.equal(post.members.length, post.guns.length + 1);
});

test('a spent rocket sentry stays at the checkpoint and can be resupplied', () => {
  const world = night(), checkpoint = wakeCheckpoint(world);
  const rocket = checkpoint.guns.find(mount => mount.kind === 'rocket').gun;
  rocket.ammo = 0;
  const signals = [];
  const record = event => {
    if (event.x === rocket.x && event.y === rocket.y && ['gunEmpty', 'gunRefilled'].includes(event.type)) signals.push(event.type);
  };
  watch(world, 0.2, record);
  assert.ok(rocket.empty && !rocket.dead && world.sentries.includes(rocket));
  const def = world.arsenal.resupply ?? STRIKES.resupply;
  world.pickups.push({ kind: 'resupply', x: rocket.x + 30, y: rocket.y, life: 30, maxLife: 30, def });
  rocket.hp = rocket.maxHp / 2;
  watch(world, 2, record);
  assert.ok(rocket.hp > rocket.maxHp / 2);
  assert.ok(!rocket.empty && rocket.ammo > 0 && rocket.ammo < rocket.maxAmmo);
  assert.deepEqual(signals, ['gunEmpty', 'gunRefilled']);
});

test('the crew can hold a checkpoint after all its guns have been destroyed', () => {
  const w = night(), pos = wakeCheckpoint(w);
  for (const { t, kind } of pos.members) if (kind === 'sentry') t.dead = true;
  watch(w, 0.2);
  assert.ok(pos.holds, 'the crew can still defend the checkpoint');
  for (const { x, y } of pos.guns) {
    assert.equal(luredBy({ x, y, lure: pos }, Infinity)?.kind, 'ally');
  }
  for (const { t, kind } of pos.members) if (kind === 'ally') t.hp = 0;
  let lost = 0;
  watch(w, 0.2, (ev) => { lost += ev.type === 'positionLost'; });
  assert.ok(!pos.holds && pos.state === 'lost' && lost === 1);
});

test('survivors can exceed the normal unit cap only within the spare capacity', () => {
  const { force } = SIDES.survivors.reward, all = Object.values(force).reduce((a, n) => a + n, 0);
  const w = createWorld(2, { seed: 5 }), p = w.player;
  while (spawnAlly(w, 'trooper', p.x, p.y, { mode: 'follow' }));
  const done = () => {
    const s = startSide(w, 'survivors'), had = w.allies.length;
    Object.assign(p, { x: s.x, y: s.y });
    updateSides(w, SIDE_RULES.hold);
    return w.allies.length - had;
  };
  const first = done();
  done();
  assert.ok(first > 0 && first <= all);
  assert.ok(w.allies.length <= ALLY_AI.maxAlive + ALLY_AI.spare);
});

test('a paused side objective resumes when the player comes back', () => {
  const w = createWorld('skirmish', { seed: 3 }), s = startSide(w, 'survivors'), p = w.player;
  const parked = s.crew.map(ally => ally.id);
  assert.ok(parked.length);
  p.mode = 'mech';
  Object.assign(p, { x: s.x, y: s.y });
  updateSides(w, SIDE_RULES.hold / 2);
  assert.equal(s.progress, 0.5);
  p.x = s.x + s.r + 200;
  updateSides(w, 3);
  assert.ok(!s.holding && Math.abs(s.progress - 0.5) < 0.01, 'it keeps what it has');
  p.x = s.x;
  updateSides(w, SIDE_RULES.hold / 2);
  assert.equal(s.state, 'done');
  assert.ok(!s.crew?.length);
  assert.deepEqual(w.allies.filter(a => parked.includes(a.id)).map(a => a.id), parked);
});
