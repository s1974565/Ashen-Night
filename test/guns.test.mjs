// The mech's main guns: a magazine poured out and loaded again, and its rockets (sim/player/guns.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { ARMOR, ENEMIES, EXPLOSION, MAG_REST, PLAYER, STRIKES, TIDE, WEAPONS } from '../src/config/index.js';
import { explode, meetAt, spawnBullet, updateBullets } from '../src/sim/combat.js';
import { spawnEnemy } from '../src/sim/enemies.js';
import { heightAt } from '../src/sim/terrain.js';
import { createWorld, emptyInput, stepWorld } from '../src/sim/world.js';

const DT = 1 / 60, BURSTS = Object.values(WEAPONS).filter((gun) => gun.mag);

/** A night the player stands through with one gun: hold(seconds, fire) → its events with their time. */
function range(weapon, change = {}) {
  const world = Object.assign(createWorld(2, { seed: 3, weapon }), change), p = world.player, input = emptyInput();
  world.events.drain();
  let time = 0;
  const hold = (seconds, fire = true) => {
    const seen = [];
    for (const end = time + seconds; time < end; time += DT) {
      p.hp = p.maxHp;
      stepWorld(world, Object.assign(input, { fire, ax: p.x, ay: p.y - 500, tx: p.x, ty: p.y - 500 }), DT);
      for (const ev of world.events.drain()) if (['shot', 'reload', 'reloaded'].includes(ev.type)) seen.push({ type: ev.type, time });
    }
    return seen;
  };
  hold(0.5, false); // the arrival is over
  return { world, p, hold };
}
const count = (events, type) => events.filter((ev) => ev.type === type).length;

test('held fire empties a magazine, loads it and goes on', () => {
  for (const { id, mag, rate, reload } of BURSTS) {
    const { hold } = range(id), events = hold((mag / rate + reload) * 2 + 0.3), done = events.findIndex((ev) => ev.type === 'reload');
    assert.equal(count(events.slice(0, done), 'shot'), mag, `${id}: rounds in a burst`);
    const next = events.find((ev, i) => i > done && ev.type === 'shot');
    assert.ok(Math.abs(next.time - events[done].time - reload) < 0.1, `${id}: ${next.time - events[done].time} s to load`);
    assert.ok(count(events, 'reload') >= 2, `${id}: it goes on by itself`);
  }
});

test('a magazine that was let go early fills up again without a reload', () => {
  for (const { id, mag, rate, reload } of BURSTS) {
    const { p, hold } = range(id);
    hold((mag - 1.5) / rate);
    assert.equal(p.rounds, 1, `${id}: none grows back between two shots of a held trigger`);
    assert.equal(count(hold(1 / rate + MAG_REST + reload, false), 'reload'), 0);
    assert.equal(p.rounds, mag);
  }
});

test('a faster gun loads faster, and one without a magazine never does', () => {
  const { mag, rate, reload } = WEAPONS.piercing, { hold } = range('piercing', { cannonRateMult: 2 });
  assert.equal(count(hold((mag / rate + reload) / 2 + 0.1), 'reloaded'), 1);
  for (const id of Object.keys(WEAPONS).filter((key) => !WEAPONS[key].mag)) assert.equal(count(range(id).hold(6), 'reload'), 0, id);
});

test('rockets leave the way the crosshair looks, up and down too', () => {
  const { world, p } = range('gatling'), { scatter, range: reach } = PLAYER.mech.rockets, input = emptyInput();
  world.enemies.length = 0;
  for (const pitch of [0.8, 0.3, -0.5]) {
    p.rocketCd = 0;
    world.bullets.length = 0;
    stepWorld(world, Object.assign(input, { alt: true, ax: p.x, ay: p.y - 500, pitch }), DT);
    const b = world.bullets.find((shot) => shot.rocket), slope = b.vz / Math.hypot(b.vx, b.vy);
    if (pitch > 0) assert.ok(Math.abs(Math.atan(slope) - pitch) < scatter / reach, `${pitch}: ${Math.atan(slope)}`);
    else assert.ok(slope < 0, `${pitch}: ${slope}`);
    p.rocketQueue = 0;
  }
});

test('rockets reload in the time their upgrades leave', () => {
  const input = Object.assign(emptyInput(), { alt: true });
  const waits = [0, 1, 2, 3].map((rockets) => {
    const world = createWorld(2, { seed: 3, upgrades: { rockets } });
    stepWorld(world, Object.assign(input, { ax: world.player.x, ay: world.player.y - 500 }), DT);
    return world.player.rocketCd;
  });
  assert.deepEqual(waits, [7, 6, 5, 4]);
});

/** What one shot, flying level at a share `at` of its height, or at its 'weak' spot or 'body', takes off the front of a machine that stands still. */
function lost(type, shot, at) {
  const world = createWorld(1, { seed: 11, loadout: [], giant: false }), { x, y } = world.player, { height, radius } = ENEMIES[type];
  world.enemies.length = 0;
  const e = Object.assign(spawnEnemy(world, type, x, y - 600), { hp: 1e6, maxHp: 1e6, facing: Math.PI / 2 }), foot = heightAt(world.map, e.x, e.y), far = Math.max(radius + 80, 900);
  const levels = Array.from({ length: 100 }, (_, i) => (i / 100) * height), meets = (up) => { const met = meetAt(e, 0, -far, 0, -1, up, 0); return met.at < Infinity && met.part; };
  const up = at === 'weak' ? levels.find((z) => meets(z) === 'weak') : at === 'body' ? levels.find((z) => meets(z) === 'shell') : at * height;
  world.grid.insert(e);
  spawnBullet(world, { x, y: e.y + far, z: foot + up, vx: 0, vy: -3000, life: 1, ...shot });
  for (let i = 0; i < 60; i++) updateBullets(world, DT);
  return e.maxHp - e.hp;
}
const near = (a, b, what) => assert.ok(Math.abs(a - b) < 1e-6 * Math.max(1, b), `${what}: ${a} for ${b}`);

test('a round does its damage by penetration and armour alone, twice that on a weak spot, whoever fires', () => {
  for (const owner of ['player', 'ally', 'sentry', 'wing']) {
    for (const type of ['colossus', 'massif']) {
      const { armor, weak: { armor: thin } } = ENEMIES[type], shot = (ap) => ({ damage: 100, ap, owner });
      near(lost(type, shot(armor - 1), 'body'), 0, `${owner}, ${type}: under its armour`);
      near(lost(type, shot(armor), 'body'), 100 * ARMOR.equal, `${owner}, ${type}: an even match`);
      near(lost(type, shot(armor + 1), 'body'), 100, `${owner}, ${type}: over it`);
      near(lost(type, shot(thin), 'weak'), 100 * ARMOR.equal * ARMOR.weak, `${owner}, ${type}: an even match in the weak spot`);
      near(lost(type, shot(thin + 1), 'weak'), 100 * ARMOR.weak, `${owner}, ${type}: the weak spot`);
    }
  }
});

test('a rocket does the same to what it hits, once, at the part it touches', () => {
  const R = PLAYER.mech.rockets, rocket = { damage: R.damage, ap: R.ap, splash: R.splash, rocket: true };
  near(lost('massif', rocket, 'body'), R.damage * ARMOR.equal, 'the hide');
  near(lost('massif', rocket, 'weak'), R.damage * ARMOR.weak, 'the belly');
  near(lost('charger', rocket, 0.5), R.damage, 'a charger from the front');
});

test('a shoulder rocket is for the machine it meets: what stands beside takes a blast of a lower penetration, and a giant none of it', () => {
  const { ap, apBlast, damage, splash } = PLAYER.mech.rockets;
  assert.deepEqual([ap, apBlast], [5, 4]);
  const w = createWorld('defence', { seed: 3 }), lost = (type, share) => {
    const e = Object.assign(spawnEnemy(w, type, 1800, 5000), { hp: 1e5, maxHp: 1e5, emerge: 0 }), before = e.hp;
    w.enemies = [e];
    w.grid.clear();
    if (ENEMIES[type].radius < 40) w.grid.insert(e); // larger ones are looked at one by one
    explode(w, e.x + ENEMIES[type].radius * share, e.y, splash, damage, { ap, apBlast, own: true, noSelf: true });
    e.dead = true;
    return Math.round(before - e.hp);
  };
  assert.deepEqual([lost('colossus', 0.9), lost('colossus', 1.1)], [Math.round(damage * ARMOR.equal), 0]);
  assert.deepEqual([lost('charger', 0.9), lost('charger', 1.1)], [damage, Math.round(damage * ARMOR.equal)]);
});

test('with a machine right at the eyes and a drop beside the feet the rockets fly on the way the player looks, and every hit has a place', () => {
  const world = createWorld(1, { seed: 4 }), p = world.player, piece = world.rampart.pieces.find(({ k }) => k === 1), c = Math.cos(piece.aim), s = Math.sin(piece.aim), pitch = -0.2;
  stepWorld(world, emptyInput(), DT);
  spawnEnemy(world, 'colossus', piece.x + c * 500, piece.y + s * 500);
  const flyer = spawnEnemy(world, 'flyer', piece.x, piece.y);
  let rockets = 0;
  for (let i = 0; i < 400; i++) {
    Object.assign(p, { x: piece.x + c * 8, y: piece.y + s * 8, z: 0, hp: p.maxHp, rocketCd: 0 });
    Object.assign(flyer, { x: p.x + c * 2, y: p.y + s * 2, z: PLAYER.eye.mech - ENEMIES.flyer.height * 0.6, hp: 1e6 });
    stepWorld(world, Object.assign(emptyInput(), { alt: true, yaw: piece.aim, pitch, ax: p.x + c * 300, ay: p.y + s * 300 }), DT);
    for (const b of world.bullets) if (b.rocket) { rockets++; assert.ok(b.vx * c + b.vy * s > 0, 'forward'); }
    for (const ev of world.events.drain()) if (ev.type === 'hit') assert.ok(Number.isFinite(ev.x + ev.y), JSON.stringify(ev));
  }
  assert.ok(rockets > 100);
});

test('a round straight down has no way over the ground, and still meets what stands there at a place', () => {
  const world = createWorld(2, { seed: 3 }), { x, y } = world.player, e = spawnEnemy(world, 'charger', x + 5, y);
  world.events.drain();
  stepWorld(world, emptyInput(), DT);
  Object.assign(e, { x: x + 5, y });
  spawnBullet(world, { x, y, z: heightAt(world.map, x, y) + ENEMIES.charger.height * 0.8, vx: 0, vy: 0, vz: -600, damage: 10, life: 1, radius: 4 });
  updateBullets(world, DT);
  const hits = world.events.drain().filter((ev) => ev.type === 'hit');
  assert.ok(hits.length && hits.every((ev) => Number.isFinite(ev.x + ev.y + ev.z)), JSON.stringify(hits));
});

test('every main gun reaches as far as one sees, only the pellets of the scatter gun lose their force on the way and are gone where none is left', () => {
  const { scatter, ...others } = WEAPONS, [from, to] = scatter.fades;
  for (const gun of Object.values(others)) assert.ok(gun.range >= TIDE.far && !gun.fades, gun.id);
  assert.equal(scatter.range, to);
  const { world, p } = range('scatter'), z = heightAt(world.map, p.x, p.y) + 3000, left = (id) => {
    const { speed, damage, fades, range: reach } = WEAPONS[id];
    world.bullets.length = 0;
    spawnBullet(world, { x: p.x, y: p.y, z, vx: 0, vy: -speed, vz: 0, gun: id, life: reach / speed, damage, fades });
    const [b] = world.bullets;
    return (way) => { while (world.bullets.length && p.y - b.y < way) updateBullets(world, DT); return world.bullets.length ? b.damage / damage : 0; };
  };
  const pellet = left('scatter');
  assert.equal(pellet(from - 40), 1);
  const half = pellet((from + to) / 2);
  assert.ok(half > 0.4 && half < 0.6, `${half}`);
  assert.equal(pellet(to + 40), 0);
  const swift = left('gatling');
  assert.equal(swift(3000), 1);
});

test('a piercing round goes through everybody in its line, dead or not, and a shell of the autocannon ends on the first', () => {
  const felled = (id, type) => {
    const { world, p } = range(id), gun = WEAPONS[id], n = 40;
    world.enemies.length = 0;
    world.grid.clear();
    for (let i = 0; i < n; i++) world.grid.insert(Object.assign(spawnEnemy(world, type, p.x, p.y - 200 - i * 24), { hp: 1e6, maxHp: 1e6 }));
    spawnBullet(world, { ...gun, x: p.x, y: p.y, vx: 0, vy: -gun.speed, gun: id, life: 1, splash: 0 });
    for (let k = 0; k < 60 && world.bullets.length; k++) updateBullets(world, DT);
    return world.enemies.filter((e) => e.hp < e.maxHp).length;
  };
  assert.deepEqual([felled('piercing', 'mite'), felled('piercing', 'mortar')], [40, 40]);
  assert.equal(felled('autocannon', 'mite'), 1);
});

test('whom a shell of the autocannon strikes takes the hit and the blast, whoever stands beside it the blast; a shell of the barrage does twice as much of both', () => {
  const { world, p } = range('autocannon'), { damage, blast, splash, speed } = WEAPONS.autocannon, { barrage } = STRIKES;
  world.enemies.length = 0;
  world.grid.clear();
  const [struck, beside] = [0, splash * EXPLOSION.fall.full].map((dx) => Object.assign(spawnEnemy(world, 'leaper', p.x + dx, p.y - 300), { hp: 1e6, maxHp: 1e6, emerge: 0 }));
  for (const e of [struck, beside]) world.grid.insert(e);
  spawnBullet(world, { ...WEAPONS.autocannon, x: p.x, y: p.y, vx: 0, vy: -speed, gun: 'autocannon', life: 1 });
  for (let k = 0; k < 60 && world.bullets.length; k++) updateBullets(world, DT);
  assert.deepEqual([struck, beside].map((e) => Math.round(1e6 - e.hp)), [damage + blast, blast]);
  assert.deepEqual([barrage.damage, barrage.blast], [2 * (damage + blast), 2 * blast]);
});

test('what each main gun is for: the shells its rounds get through', () => {
  const { gatling, scatter, piercing, autocannon } = WEAPONS, { armor: shell } = ENEMIES.beetle, { armor: hide, weak } = ENEMIES.colossus;
  assert.ok(gatling.ap < scatter.ap && scatter.ap < shell && autocannon.ap === shell && autocannon.ap < hide && piercing.ap === hide);
  assert.ok(Object.values(WEAPONS).every((gun) => gun.ap >= weak.armor), 'every one hurts a giant where it glows');
  assert.ok(!gatling.mag && scatter.mag && piercing.mag && autocannon.mag, 'only the gatling never stops to load');
});

test('a round goes through no wall and nobody, however fast it is', () => {
  const { world, p } = range('piercing'), { speed, damage, range: reach } = WEAPONS.piercing;
  world.enemies.length = 0;
  const e = spawnEnemy(world, 'mite', p.x, p.y - 700);
  world.grid.clear();
  world.grid.insert(e);
  for (let off = 0; off < 100; off += 7) {
    e.dead = false;
    e.hp = 1e9;
    world.bullets.length = 0;
    spawnBullet(world, { x: p.x, y: p.y - 300 - off, vx: 0, vy: -speed, gun: 'piercing', life: reach / speed, damage, radius: 1, owner: 'player' });
    const before = e.hp;
    for (let k = 0; k < 10 && world.bullets.length; k++) updateBullets(world, DT);
    assert.ok(e.hp < before, `from ${300 + off} short of it`);
  }
});
