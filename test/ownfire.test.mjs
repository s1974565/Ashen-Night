// The player's own strikes and rockets hurt their own side in full (sim/combat/ownfire.ts), what nobody called does not, and no strike is flown onto the convoy (sim/ward.ts).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONVOY, DESTRUCTION, FAIRNESS, PLAYER, STRIKES } from '../src/config/index.ts';
import { besideGate } from '../src/core/world/gate.ts';
import { spawnAlly } from '../src/sim/allies.ts';
import { launchStrike } from '../src/sim/calls.ts';
import { explode, hullOf, spawnBullet } from '../src/sim/combat.ts';
import { convoyLeft, missionResult } from '../src/sim/director.ts';
import { spawnEnemy } from '../src/sim/enemies.ts';
import { oursAtRockets, oursUnder } from '../src/sim/underfire.ts';
import { heightAt, overlapsObstacle, unevenness } from '../src/sim/terrain.ts';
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
/** The player throws the armed strike at (x, y). */
function call(w, id, x, y, see) {
  w.call.ready = id;
  step(w, DT / 2, { throwPressed: true, tx: x, ty: y, ax: x, ay: y }, see);
}

/** The most level place with nothing in the way within r of it. */
function open(w, r) {
  let best = null, least = Infinity;
  for (let x = r; x < w.arena.w - r; x += 60) for (let y = r; y < w.arena.h - r; y += 60) {
    const rough = unevenness(w.map, x, y, r);
    if (rough < least && !overlapsObstacle(w.map, x, y, r)) [best, least] = [{ x, y }, rough];
  }
  return best;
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

test('what the player did not call hurts as before: capped for them, and no gate or turret', () => {
  const w = valley(), p = w.player, [gate] = w.structures;
  explode(w, p.x, p.y, splash, damage, { ap: 5, friendly: true });
  assert.ok(p.maxHp - p.hp <= p.maxHp * FAIRNESS.friendlyFireFrac);
  launchStrike(w, 'barrage', gate.x, gate.y);
  step(w, 25);
  assert.equal(gate.hp, gate.maxHp);
  assert.ok(w.sentries.every((s) => s.hp === s.maxHp));
});

test('a called barrage on a gate wears it and its guns down, and the player hears whom it hit', () => {
  const w = valley({ seed: 6 }), [gate] = w.structures, told = [];
  Object.assign(w.player, { x: gate.x, y: gate.y + 880 });
  call(w, 'barrage', gate.x, gate.y);
  step(w, 26, {}, (ev) => { if (ev.type === 'ownFire') told.push(ev); });
  assert.ok(gate.maxHp - gate.hp > damage * 10, `${gate.hp}`);
  assert.ok(told.some((ev) => ev.sites.includes(gate)) && told.some((ev) => ev.turrets));
  assert.ok(!told.some((ev) => ev.me), 'from so far off the player is safe');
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
  assert.deepEqual([ours.me, ours.allies.length, ours.turrets.length, ours.sites[0]], [false, 1, 3, gate]);
  assert.equal(oursUnder(w, 'barrage', { x, y: y - 800 }, 0, -1).n, 0);
  assert.equal(oursUnder(w, 'sentry', { x, y }, 0, -1), null);
  assert.ok(oursUnder(w, 'barrage', w.player, 0, -1).me);
});

test('most of a squad runs out of a strike called over its head', () => {
  let alive = 0, all = 0;
  for (const seed of [1, 2, 3, 4, 5, 6]) { // one barrage is much luck
    const w = valley({ seed }, 'skirmish'), { x, y } = open(w, 200);
    Object.assign(w.player, { x: x + 120, y });
    for (let i = 0; i < 12; i++) spawnAlly(w, 'trooper', x - 75 + (i % 4) * 50, y - 50 + Math.floor(i / 4) * 50, { mode: 'follow' });
    all += w.allies.length;
    w.player.iframes = 99;
    call(w, 'barrage', x, y);
    step(w, 24);
    alive += w.allies.length;
  }
  assert.ok(alive >= all * 0.5, `${alive} of ${all}`);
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

test('the tubes fire at whatever stands right before the mech, and the crosshair tells when ours are in the way', () => {
  const w = valley(), p = w.player, shots = [], down = -Math.atan2(PLAYER.eye.mech, 70);
  step(w, 0.5, { alt: true, ax: p.x, ay: p.y - 500, pitch: down }, (ev) => shots.push(ev.type));
  assert.ok(shots.includes('rocketSalvo'));
  assert.equal(p.hp, p.maxHp);
  assert.equal(oursAtRockets(w, down), false);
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

test('the column waits before a strike that lies across the road, and drives on when it is over', () => {
  const w = createWorld(5, { seed: 3 }), { convoy: c } = w, seen = [];
  w.mods.spawnMult = 0;
  const follow = (seconds) => step(w, seconds, {}, (ev) => { seen.push(ev.type); Object.assign(w.player, { x: c.mid.x - c.mid.hy * 90, y: c.mid.y + c.mid.hx * 90, iframes: 1 }); });
  follow(9);
  const [first] = w.trucks, from = first.s, reach = STRIKES.barrage.spread + STRIKES.barrage.splash;
  Object.assign(w.player, { x: first.x + 300, y: first.y });
  call(w, 'barrage', first.x + reach + 160, first.y, (ev) => seen.push(ev.type));
  assert.ok(w.beacons.some((b) => b.own));
  let least = Infinity;
  for (let i = 0; i < 20; i++) {
    follow(1);
    least = Math.min(least, first.v);
  }
  assert.ok(least < 2, `${least}`);
  assert.ok(seen.includes('convoyWaits'));
  assert.equal(seen.filter((type) => type === 'convoyWaits').length, 1);
  assert.ok(convoyLeft(w).every((t) => t.hp === t.maxHp), 'nobody was hit');
  assert.ok(first.s - from < 400);
  step(w, 14, {}, () => { Object.assign(w.player, { x: first.x + 1300, y: first.y, iframes: 1 }); });
  assert.ok(first.v > CONVOY.drive.speed * 0.4, `it goes on: ${first.v}`);
});

test('carriers on the rim of a strike get off the road, hardly faster than they ever drive, and come back into line', () => {
  const w = createWorld(5, { seed: 3 }), { convoy: c, trucks } = w, seen = [], { drive, flee } = CONVOY;
  w.mods.spawnMult = 0;
  let fastest = 0, farthest = 0;
  const beside = () => Object.assign(w.player, { x: c.mid.x - c.mid.hy * 90, y: c.mid.y + c.mid.hx * 90, iframes: 1 });
  const follow = (seconds) => step(w, seconds, {}, (ev) => {
    seen.push(ev.type);
    beside();
    for (const t of trucks) { fastest = Math.max(fastest, t.v); farthest = Math.max(farthest, Math.abs(t.lat)); }
  });
  follow(9);
  const [first] = trucks, k = Math.cos(first.heading), s = Math.sin(first.heading);
  const x = first.x - s * -575, y = first.y + k * -575;
  Object.assign(w.player, { x: x - 300, y });
  call(w, 'cluster', x, y, (ev) => seen.push(ev.type));
  assert.ok(w.beacons.some((b) => b.own));
  follow(8);
  assert.equal(seen.filter((type) => type === 'convoyFlees').length, 1);
  assert.ok(farthest > 100, `off the road: ${farthest}`);
  assert.ok(fastest <= drive.speed * flee.faster + 1, `${fastest}`);
  assert.ok(trucks.every((t) => t.hp > t.maxHp * 0.7));
  follow(45);
  assert.ok(trucks.every((t) => !t.flee && Math.abs(t.lat) <= drive.weave + 1), 'all of them on the road again');
  assert.deepEqual(convoyLeft(w).map((t) => t.n).length, trucks.length);
});

test('people who fall to a burning tank are nobody\'s fault, those under a called strike are the player\'s', () => {
  const w = createWorld(2, { seed: 3, mods: { defendTarget: 'generator' } }), [first, second] = w.people.list;
  explode(w, first.x, first.y, 5, 10, { friendly: true, source: 'chain', owner: DESTRUCTION.envOwner });
  assert.ok(first.dead);
  assert.equal(w.stats.peopleStruck, 0);
  explode(w, second.x, second.y, 5, 10, own);
  assert.ok(second.dead && w.stats.peopleStruck > 0);
});
