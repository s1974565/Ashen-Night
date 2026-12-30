// What sets the strikes that stay apart from each other: turrets are no weapon against giants, a station serves all of the player's side, an EMP slows and strips, the escort is for light armour and the squad for more.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ALLIES, ARMOR, DEFENCE, ENEMIES, GAME, STRIKES, STRIKE_RULES, WEAPONS, WORKS, TURRETS } from '../src/config/index.js';
import { strikeAt } from '../src/core/arsenal.js';
import { spawnAlly } from '../src/sim/allies.js';
import { armorOf } from '../src/sim/combat/armor.js';
import { spawnEnemy } from '../src/sim/enemies.js';
import { boostOf, paceOf } from '../src/sim/overcharge.js';
import { penetration } from '../src/sim/combat.js';
import { addSentry } from '../src/sim/sentries.js';
import { addStation, giveStation } from '../src/sim/supply.js';
import { callWing } from '../src/sim/wing.js';
import { createWorld, emptyInput, stepWorld } from '../src/sim/world.js';

/** What a called turret takes off one machine in some seconds, on open ground beside the player. */
function takes(id, type, seconds = 6) {
  const w = createWorld('defence', { seed: 3 }), p = w.player;
  w.enemies.length = w.allies.length = w.sentries.length = 0;
  const s = addSentry(w, TURRETS[id], p.x, p.y), e = Object.assign(spawnEnemy(w, type, p.x + (ENEMIES[type].radius > 40 ? 420 : 120), p.y), { hp: 1e6, maxHp: 1e6, emerge: 0 });
  let aimed = false; // others that the night sends get their share of the shots
  for (let t = 0; t < seconds; t += GAME.fixedDt) {
    w.enemies = [e];
    e.stun = 1;
    p.hp = p.maxHp;
    s.hp = s.maxHp;
    stepWorld(w, emptyInput(), GAME.fixedDt);
    aimed ||= s.target === e;
  }
  return { lost: 1e6 - e.hp, shots: s.maxAmmo - s.ammo, aimed };
}

test('a turret shoots only at whose body it gets through: guns leave giants to the rocket turret, which finds no weak spot either', () => {
  {
    const { lost, aimed } = takes('gun', 'colossus');
    assert.deepEqual([lost, aimed], [0, false]);
  }
  assert.ok(takes('gun', 'spitter').lost > 0);
  const { lost, shots } = takes('rocket', 'colossus'), { damage } = TURRETS.rocket;
  assert.ok(lost > 0 && lost <= shots * damage * ARMOR.equal + 1, `${lost} by ${shots}`);
});

test('whoever stands in a station is repaired, hits half as hard again and loads in half the time, whoever set it up; strikes come back no sooner', () => {
  const { boost, load, pace } = STRIKE_RULES.station;
  assert.deepEqual([boost, load], [1.5, 2]);
  for (const add of [(w, p) => addStation(w, STRIKES.resupply, p.x, p.y), (w, p) => giveStation(w, {}, p.x, p.y)]) {
    const w = createWorld('defence', { seed: 3, weapon: 'scatter' }), p = w.player, spent = { rocketCd: 5, rounds: 0, reload: 1 };
    w.enemies.length = w.allies.length = w.sentries.length = 0;
    const tank = spawnAlly(w, 'tank', p.x + 60, p.y, { mode: 'hold' }), gun = addSentry(w, TURRETS.gun, p.x, p.y + 60), far = spawnAlly(w, 'trooper', p.x + 900, p.y, { mode: 'hold' });
    add(w, p);
    stepWorld(w, emptyInput(), GAME.fixedDt);
    Object.assign(p, spent);
    w.call.cooldowns.barrage = 50;
    for (const one of [tank, gun]) one.hp = one.maxHp / 2;
    Object.assign(tank.ai, { mag: 0, reloadT: 3 });
    stepWorld(w, emptyInput(), GAME.fixedDt);
    assert.ok(Math.abs(50 - w.call.cooldowns.barrage - GAME.fixedDt) < 1e-9);
    const faster = (was, now) => Math.round(((was - now) / GAME.fixedDt) * 100) / 100;
    assert.deepEqual([faster(5, p.rocketCd), faster(1, p.reload), faster(3, tank.ai.reloadT)], [load, load, load]);
    for (const one of [p, tank, gun]) assert.deepEqual([boostOf(one), paceOf(one)], [boost, pace]);
    for (const one of [tank, gun]) assert.ok(one.hp > one.maxHp / 2, 'repaired');
    assert.equal(boostOf(far), 1);
    w.pickups.length = 0;
    for (let t = 0; t < 0.5; t += GAME.fixedDt) stepWorld(w, emptyInput(), GAME.fixedDt);
    assert.deepEqual([boostOf(tank), boostOf(gun), boostOf(p)], [1, 1, boost], 'theirs is gone as they leave, the player keeps it for a moment');
  }
});

test('an EMP slows everybody in it, giants too, takes one level off their armour, silences what is rooted and brings down what flies', () => {
  const w = createWorld('defence', { seed: 3 }), p = w.player, { radius, slow } = STRIKES.emp;
  w.enemies.length = w.bigEnemies.length = w.allies.length = 0;
  const [colossus, beetle, thorn, flyer, outside] = [['colossus', 300], ['beetle', 200], ['thorn', 260], ['flyer', 150], ['beetle', radius + 200]].map(([type, dx]) => spawnEnemy(w, type, p.x + dx, p.y - 200));
  w.fields.push({ id: 'emp', def: STRIKES.emp, x: p.x + 200, y: p.y - 200, t: 0 });
  for (let i = 0; i < 2; i++) stepWorld(w, emptyInput(), GAME.fixedDt);
  for (const e of [colossus, beetle]) assert.ok(e.slow <= slow + 0.05 && armorOf(e, 5) === 4 && !(e.stun > 0), e.type);
  assert.ok(thorn.stun > 0 && flyer.dead);
  assert.ok(outside.slow === 1 && armorOf(outside, 5) === 5);
  assert.ok(strikeAt('emp', 3).radius > radius * 1.4 && strikeAt('emp', 3).life === STRIKES.emp.life);
});

test('no gun, turret, strike or ally bounces off light armour: whoever is below a beetle takes at least a part of every hit', () => {
  const light = Object.entries(ENEMIES).filter(([, { armor }]) => armor < ENEMIES.beetle.armor);
  assert.ok(light.length > 5);
  for (const row of [WEAPONS, STRIKES, TURRETS, ALLIES, DEFENCE.turrets, { turret: WORKS.turret }]) {
    for (const [id, { ap }] of Object.entries(row)) if (ap !== undefined) for (const [type, { armor }] of light) assert.ok(penetration(ap, armor) > 0, `${id} on ${type}`);
  }
});

test('the flying escort goes for weak points: from the back where only that is soft, and leaves giants alone; the squad gets through armour, the more so with every upgrade', () => {
  const lost = (type, facing) => {
    const w = createWorld('defence', { seed: 3 }), p = w.player;
    w.enemies.length = w.allies.length = w.sentries.length = 0;
    const e = Object.assign(spawnEnemy(w, type, p.x + (ENEMIES[type].radius > 40 ? 420 : 200), p.y), { hp: 1e6, maxHp: 1e6, emerge: 0 });
    let shots = 0;
    callWing(w, STRIKES.wing);
    for (let t = 0; t < 8; t += GAME.fixedDt) {
      w.enemies = [e];
      Object.assign(e, { stun: 1, facing });
      Object.assign(w.player, { hp: p.maxHp });
      stepWorld(w, emptyInput(), GAME.fixedDt);
      for (const ev of w.events.drain()) shots += ev.type === 'wingShot';
    }
    return { share: (1e6 - e.hp) / (shots * STRIKES.wing.damage), shots };
  };
  for (const [type, facing] of [['mite', Math.PI], ['beetle', Math.PI], ['beetle', 0], ['charger', Math.PI]]) {
    const { share, shots } = lost(type, facing);
    assert.ok(shots > 100 && share > 0.5, `${type}: ${shots} rounds, ${share.toFixed(2)} of their damage`);
  }
  for (const type of ['colossus', 'massif']) assert.equal(lost(type, Math.PI).shots, 0, type);
  const heads = ({ force }) => Object.values(force).reduce((a, b) => a + b, 0), piercing = ({ force }) => force.launcher / heads({ force }), [low, top] = [0, 3].map((level) => strikeAt('squad', level));
  assert.ok(penetration(ALLIES.launcher.ap, ENEMIES.colossus.armor) > 0 && ALLIES.walker.ap < ENEMIES.beetle.armor);
  assert.ok(heads(top) > heads(low) && heads(top) < heads(low) * 2 && piercing(top) > piercing(low) * 1.3);
});

test('a launcher fires one rocket at a time, one about every four seconds, and at a thick shell before a crowd of small ones', () => {
  const w = createWorld('defence', { seed: 3 }), p = w.player, { reload, prefers, damage } = ALLIES.launcher;
  w.enemies.length = w.bigEnemies.length = w.allies.length = w.sentries.length = 0;
  const gun = spawnAlly(w, 'launcher', p.x + 200, p.y, { mode: 'hold' }), hold = (e) => Object.assign(e, { hp: 1e6, maxHp: 1e6, emerge: 0 });
  const foes = [hold(spawnEnemy(w, 'charger', p.x + 200, p.y - 520)), ...Array.from({ length: 6 }, (_, i) => hold(spawnEnemy(w, 'mite', p.x + 420 + i * 20, p.y - 320)))], shots = [];
  assert.ok(ENEMIES.charger.armor >= prefers && ENEMIES.mite.armor < prefers && damage > ENEMIES.mite.hp);
  for (let t = 0; t < 20; t += GAME.fixedDt) {
    w.enemies = foes.slice(0, 7);
    for (const e of w.enemies) e.stun = 1;
    Object.assign(gun, { hp: gun.maxHp });
    Object.assign(p, { hp: p.maxHp });
    stepWorld(w, emptyInput(), GAME.fixedDt);
    for (const ev of w.events.drain()) if (ev.type === 'allyShot' && ev.ally === gun.id) shots.push(w.time);
  }
  const [least, most] = reload;
  assert.ok(shots.length >= 4 && shots.slice(1).every((t, i) => t - shots[i] > least && t - shots[i] < most + 1), shots.map((t) => t.toFixed(1)).join(' '));
  const [thick, ...small] = foes.slice(0, 7).map((e) => 1e6 - e.hp);
  assert.ok(thick > 0 && small.every((lost) => lost < thick / 2), `${thick} against ${small}`);
});

test('mech and pilot get a twentieth of all their health back each second after 3 s without a hit, and a tenth in a station, which does not come on top', () => {
  for (const mode of ['mech', 'pilot']) {
    const w = createWorld('defence', { seed: 3 }), p = w.player, step = (seconds) => { const was = p.hp; for (let t = 0; t < seconds - 1e-9; t += GAME.fixedDt) stepWorld(w, emptyInput(), GAME.fixedDt); return (p.hp - was) / p.maxHp / seconds; };
    w.enemies.length = 0;
    w.mission = { ...w.mission, phases: [{ t: 0, rate: 0, mix: { mite: 1 } }] };
    step(1);
    Object.assign(p, { mode, maxHp: 400, hp: 40, regenTimer: 0 });
    assert.equal(step(2.9), 0, mode);
    step(0.2);
    assert.ok(Math.abs(step(2) - 0.05) < 1e-3, mode);
    addStation(w, STRIKES.resupply, p.x, p.y);
    p.regenTimer = 0;
    step(0.1);
    for (const quiet of [false, true]) assert.ok(Math.abs(step(quiet ? 1 : 2.5) - 0.1) < 1e-3, `${mode}: under fire or not`);
  }
});
