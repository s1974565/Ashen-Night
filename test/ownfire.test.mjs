// The player's own strikes hurt their side in full (sim/combat/ownfire.ts). Shoulder rockets are safe near the convoy.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFENCE, DESTRUCTION, PLAYER, STRIKES } from '../src/config/index.ts';
import { besideGate } from '../src/core/world/gate.ts';
import { spawnAlly } from '../src/sim/allies.ts';
import { explode, hullOf, spawnBullet, updateBullets } from '../src/sim/combat.ts';
import { missionResult } from '../src/sim/director.ts';
import { spawnEnemy } from '../src/sim/enemies.ts';
import { oursUnder } from '../src/sim/underfire.ts';
import { heightAt } from '../src/sim/terrain.ts';
import { judge } from '../src/sim/ward.ts';
import { createWorld, emptyInput, stepWorld } from '../src/sim/world.ts';

const DT = 1 / 60, { blast: damage, splash } = STRIKES.barrage, own = { ap: 5, own: true };

/** The valley of the dam with nobody of the swarm in it; or another place. */
function valley(opts, where = 'defence') {
  const w = createWorld(where, { seed: 3, loadout: ['barrage', 'airstrike', 'napalm', 'sunlance'], ...opts });
  w.allies.length = 0;
  Object.assign(w.player, { x: 300, y: 3000, iframes: 0 });
  return w;
}
function step(w, seconds, input = {}, see = () => {}) {
  for (let t = 0; t < seconds; t += DT) {
    w.enemies.length = Math.min(w.enemies.length, w.kept ?? 0);
    stepWorld(w, Object.assign(emptyInput(), { ax: w.player.x, ay: w.player.y - 500 }, input), DT);
    for (const ev of w.events.drain()) see(ev);
  }
}
function call(w, id, x, y, see) {
  w.call.ready = id;
  step(w, DT / 2, { throwPressed: true, tx: x, ty: y, ax: x, ay: y }, see);
}

test('one shell of a called strike takes its whole damage off a turret, a gate, an ally and the player', () => {
  const w = valley(), [gate] = w.structures, gun = w.sentries.at(-1), p = w.player;
  explode(w, gate.x, gate.y, splash, damage, own);
  assert.equal(gate.maxHp - gate.hp, damage, 'past the guard of a gate');
  explode(w, gun.x, gun.y, splash, damage, own);
  assert.equal(Math.round(hullOf(gun).maxHp - hullOf(gun).hp), damage, 'its plates and its own hull together');
  const tank = spawnAlly(w, 'tank', 700, 3000, { mode: 'hold' });
  explode(w, tank.x, tank.y, splash, damage, own);
  assert.equal(Math.round(tank.maxHp - tank.hp), damage);
  explode(w, p.x, p.y, splash, damage / 4, own);
  explode(w, p.x, p.y, splash, damage, own);
  assert.equal(p.maxHp - p.hp, damage * 1.25, 'the flinch after a hit is no shelter');
  explode(w, p.x + p.radius, p.y, splash, damage, own);
  assert.ok(p.mode === 'pilot', 'the one that takes what is left is the end of the mech, off the middle too');
  assert.ok(w.events.drain().some((ev) => ev.type === 'eject' && ev.own));
});

test('a dash or being thrown clear protects from it, and a gate whose turn has not come is hit too', () => {
  const w = valley(), p = w.player, later = w.structures.find((s) => s.sealed);
  p.iframes = 0.3;
  explode(w, p.x, p.y, splash, damage, own);
  assert.equal(p.hp, p.maxHp);
  explode(w, later.x, later.y, splash, damage, own);
  assert.equal(later.maxHp - later.hp, damage);
});

test('fire and the lance burn ours as they burn the swarm', () => {
  const w = valley(), [gate] = w.structures;
  Object.assign(w.player, { x: gate.x, y: gate.y + 700 });
  call(w, 'sunlance', gate.x, gate.y);
  step(w, 8, { tx: gate.x, ty: gate.y, ax: gate.x, ay: gate.y });
  assert.ok(gate.hp < gate.maxHp * 0.3, `${gate.hp}`);
});

test('a wall between heights counts: a gun up on it is out of reach of a burst at its foot', () => {
  const w = valley(), [gun] = w.sentries;
  gun.up = 200;
  explode(w, gun.x + 40, gun.y, STRIKES.cluster.splash, damage, own);
  assert.equal(gun.hp, gun.maxHp);
});

test('aiming tells who would be hit, and only by what hurts', () => {
  const w = valley(), [gate] = w.structures, [x, y] = besideGate(gate, 0, 0);
  spawnAlly(w, 'trooper', x, y + 200, { mode: 'hold' });
  const ours = oursUnder(w, 'barrage', { x, y }, 0, -1);
  assert.deepEqual([ours.me, ours.allies.length, ours.sites[0]], [false, 1, gate]);
  assert.deepEqual(ours.turrets, w.sentries.slice(0, DEFENCE.lines[0].turrets.length));
  assert.equal(oursUnder(w, 'barrage', { x, y: y - 800 }, 0, -1).n, 0);
  assert.equal(oursUnder(w, 'sentry', { x, y }, 0, -1), null);
  assert.ok(oursUnder(w, 'barrage', w.player, 0, -1).me);
});

test('a rocket is live only after a short flight: until then it strikes what it meets, through light ones that it kills, and it never hurts the one who fired it', () => {
  const w = valley(), p = Object.assign(w.player, { x: 1800, y: 5000 }), { arm, damage: hit, splash: wide, ap } = PLAYER.mech.rockets;
  const shoot = (foes) => {
    w.enemies = foes.map(([type, off]) => spawnEnemy(w, type, p.x, p.y - off));
    w.kept = foes.length;
    const bursts = [], all = [...w.enemies], hulls = all.map((e) => e.hp);
    spawnBullet(w, { x: p.x, y: p.y, z: heightAt(w.map, p.x, p.y) + 30, vx: 0, vy: -1300, vz: 0, life: 0.5, rocket: true, shoulder: true, damage: hit, ap, splash: wide, radius: 6 });
    step(w, 0.4, {}, (ev) => { if (ev.type === 'explosion' && ev.owner === 'player') bursts.push(ev); });
    assert.equal(p.hp, p.maxHp);
    return { bursts, lost: all.map((e, i) => hulls[i] - e.hp) };
  };
  const near = shoot([['brood', 110]]);
  assert.ok(near.bursts.length === 0 && near.lost[0] > 0, JSON.stringify(near));
  const past = shoot([['mite', 60], ['brood', arm + 160]]);
  assert.ok(past.lost[0] > 0 && past.lost[1] > 0 && past.bursts.length === 1, JSON.stringify(past));
});

function shoulderBlast(w, x, y) {
  const { damage, ap, splash } = PLAYER.mech.rockets;
  spawnBullet(w, { x: x - 10, y, tx: x, ty: y, vx: 600, vy: 0, life: 1, rocket: true, shoulder: true, damage, ap, splash });
  w.bullets.at(-1).unarmed = 0;
  updateBullets(w, DT);
}

test('a live shoulder rocket clears a carrier without hurting it or its escort', () => {
  const w = createWorld(5, { seed: 3 }), { damage, splash } = PLAYER.mech.rockets;
  const truck = w.trucks[0], escort = w.allies.find(ally => ally.mode === 'escort');
  const { x, y } = w.convoy.mid;
  Object.assign(truck, { x, y, s: x });
  Object.assign(escort, { x, y });
  const foe = spawnEnemy(w, 'mite', x, y);
  w.grid.insert(foe);
  const before = [truck.hp, escort.hp];
  shoulderBlast(w, x, y);
  assert.ok(foe.dead);
  assert.deepEqual([truck.hp, escort.hp], before);
  explode(w, x, y, splash, damage, own);
  assert.ok(truck.hp < before[0] && escort.hp < before[1]);
});

test('the night says so when it was lost to the player\'s own strike', () => {
  const w = valley(), p = w.player;
  Object.assign(w, { reinforce: 0 });
  for (let dealt = 0; dealt < p.maxHp; dealt += damage) explode(w, p.x, p.y, splash, damage, own);
  assert.equal(p.mode, 'pilot');
  p.iframes = 0;
  explode(w, p.x, p.y, splash, STRIKES.airstrike.damage, own);
  assert.equal(w.status, 'lost');
  assert.equal(missionResult(w).ownFault, 'own');
});

test('no strike is flown onto a carrier of the convoy, one beside them is, and supplies always', () => {
  const w = createWorld(5, { seed: 3 }), [t] = w.trucks, ux = Math.cos(t.heading), uy = Math.sin(t.heading), out = { x: t.x + ux * 1000, y: t.y + uy * 1000 };
  for (const id of ['barrage', 'cluster', 'napalm', 'railgun', 'sunlance', 'airstrike', 'strafe']) {
    const { barred, why } = judge(w, id, t, ux, uy);
    assert.ok(barred && why === 'convoy', id);
    assert.ok(!judge(w, id, out, ux, uy).barred, id);
  }
  for (const id of ['resupply', 'sentry', 'emp', 'squad']) assert.ok(!judge(w, id, t, ux, uy).barred, id);
  const waits = { ...w.call.cooldowns };
  Object.assign(w.player, { x: t.x, y: t.y + 200 });
  call(w, 'railgun', t.x, t.y);
  assert.equal(w.call.ready, 'railgun', 'it stays in hand');
  assert.deepEqual(w.call.cooldowns, waits);
  for (const one of w.trucks) Object.assign(one, { hp: 0, state: 'lost' });
  assert.ok(!judge(w, 'railgun', { x: t.x, y: t.y }, ux, uy).barred, 'one that is lost is a wreck');
});

test('people who fall to a burning tank are nobody\'s fault, those under a called strike are the player\'s', () => {
  const w = createWorld(2, { seed: 3, mods: { defendTarget: 'generator' } }), [first, second] = w.people.list;
  shoulderBlast(w, first.x, first.y);
  assert.ok(w.events.drain().some(event => event.type === 'explosion' && event.source === 'rocket'));
  assert.equal(w.people.lost, 0);
  explode(w, first.x, first.y, 5, 10, { friendly: true, source: 'chain', owner: DESTRUCTION.envOwner });
  assert.ok(first.dead);
  assert.equal(w.stats.peopleStruck, 0);
  explode(w, second.x, second.y, 5, 10, own);
  assert.ok(second.dead && w.stats.peopleStruck > 0);
});
