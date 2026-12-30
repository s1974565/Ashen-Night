// The defence of the dam (sim/director/defence.ts, sim/worldgen/{valley,doors}.js): a valley with no way round its gates, what a gate stops
// and what it lets through, and how a line is lost, the next one manned and the night won or lost.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, emptyInput, stepWorld } from '../src/sim/world.ts';
import { spawnAlly } from '../src/sim/allies.ts';
import { damageAlly, damageEnemy, damageStructure, hurtPlayer } from '../src/sim/combat.ts';
import { missionResult } from '../src/sim/director.ts';
import { escortOf } from '../src/sim/director/giant.ts';
import { spawnEnemy } from '../src/sim/enemies.ts';
import { beamLine } from '../src/sim/enemies/beams.ts';
import { addHazard } from '../src/sim/hazards.ts';
import { createNav } from '../src/sim/nav.ts';
import { heightAt, overlapsObstacle, resolveObstacles } from '../src/sim/terrain.ts';
import { besideGate, alongGate, behindGate, nearestOn } from '../src/core/world/gate.ts';
import { dist } from '../src/core/math.ts';
import { BREACH, DEFENCE as D, ENEMIES, ENEMY_AI, GIANT, PLAYER, STRIKES } from '../src/config/index.ts';
import { dt, watch } from './lib/battle.mjs';

const NOBODY = [{ t: 0, rate: 0, mix: { mite: 1 } }];

/** The defence without a script; crew: keep the line's machines and turrets. */
function quiet({ seed = 1, crew = false, mission = 'defence' } = {}) {
  const w = createWorld(mission, { seed });
  w.mission.events.length = 0;
  w.mission.phases = NOBODY;
  if (!crew) w.allies.length = w.sentries.length = 0;
  return w;
}

const held = (w) => w.defence.stands[w.defence.index];
const put = (w, x, y) => Object.assign(w.player, { x, y });
/** Lose the line that is held, run, and wait until the next one is in the fight. */
function loseLine(w, see) {
  held(w).sites[0].hp = 0;
  stepWorld(w, emptyInput(), dt);
  put(w, ...w.rally);
  watch(w, 30, (ev, world) => { see?.(ev, world); return ev.type === 'lineReady'; });
}

/** Can a body of radius r get up the valley from north to south past the gates `shut`, also outside the arena? */
function wayRound(w, shut, r) {
  const step = 12, out = ENEMY_AI.bounds, [north, south] = [Math.min(...D.lines[0].gates.map((g) => g.y)) - 900, D.core.y], cols = Math.ceil((w.arena.w + out * 2) / step) + 1, rows = Math.ceil((south - north) / step);
  const free = (k) => {
    const x = (k % cols) * step - out, y = Math.floor(k / cols) * step + north;
    return !shut.some((s) => { const at = nearestOn(s, x, y); return dist(at.x, at.y, x, y) < s.radius + r; }) && !overlapsObstacle(w.map, x, y, r);
  };
  const seen = new Uint8Array(cols * rows), queue = [];
  const visit = (k) => { if (!seen[k]) { seen[k] = 1; if (free(k)) queue.push(k); } };
  for (let c = 0; c < cols; c++) visit(c);
  while (queue.length) {
    const k = queue.pop(), c = k % cols, row = (k - c) / cols;
    if (row === rows - 1) return true;
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) if (c + dc >= 0 && c + dc < cols && row + dr >= 0) visit(k + dr * cols + dc);
  }
  return false;
}

/** Follow the flow field from (x, y) to the player; the gates passed on the way, or null when it does not get there. */
function walk(w, x, y) {
  const nav = createNav(w), b = { x, y }, p = w.player, gates = w.structures.filter((s) => s.half), passed = [];
  for (let i = 0; i < 1000; i++) {
    if (dist(b.x, b.y, p.x, p.y) < 60) return passed;
    const [dx, dy] = nav.dir(b.x, b.y), was = gates.map((s) => behindGate(s, b.x, b.y));
    b.x += dx * 10;
    b.y += dy * 10;
    resolveObstacles(w.map, b, ENEMIES.mite.radius);
    gates.forEach((s, k) => { if (was[k] * behindGate(s, b.x, b.y) <= 0 && Math.abs(alongGate(s, b.x, b.y)) <= s.half) passed.push(s); });
  }
  return null;
}

test('the valley: two gates at its mouth, then one and one, no two alike, each with its towers against the rock, and no way round for the smallest machine', () => {
  for (const seed of [1, 2, 3]) {
    const w = quiet({ seed }), gates = w.structures.filter((s) => s.half), { stands } = w.defence;
    assert.deepEqual(stands.map((s) => s.sites.length), [2, 1, 1, 1]);
    assert.equal(new Set(gates.map((g) => g.half)).size, gates.length);
    assert.equal(new Set(gates.map((g) => g.rot)).size, gates.length);
    for (const g of gates) {
      for (let u = -g.half + 50; u <= g.half - 50; u += 20) // the rock beside it may reach a little way in
        assert.ok(!overlapsObstacle(w.map, ...besideGate(g, u), PLAYER.mech.radius), `${seed} ${g.name}: open at ${u}`);
      for (const side of [-1, 1]) assert.ok(w.map.obstacles.some((o) => o.kind === 'floodgate' && dist(o.x, o.y, ...besideGate(g, side * g.half)) < 90), `${seed} ${g.name}: a tower on side ${side}`);
    }
    for (const [i, { sites, name }] of stands.slice(0, 3).entries()) assert.equal(wayRound(w, sites, ENEMIES.mite.radius), false, `seed ${seed}: a way round line ${i + 1}, ${name}`);
    assert.equal(wayRound(w, [], ENEMIES.mite.radius), true, 'only the gates close it');
  }
});

test('the flow field leads from every head through its gate, and back to it from the line behind', () => {
  const w = quiet();
  for (const [i, { sites, heads }] of w.defence.stands.slice(0, 3).entries()) {
    sites.forEach((s, k) => {
      put(w, ...besideGate(s, 0, 330));
      assert.deepEqual(walk(w, ...heads[k])?.at(-1), s, `line ${i + 1}, ${s.name}`);
      put(w, ...besideGate(s, 0, 60));
      assert.ok(walk(w, ...w.defence.stands[i + 1].rally), `line ${i + 1}, ${s.name}: from the line behind`);
    });
  }
});

test('a door that is down stops every machine on the ground, also a crowd pressing at it, and the player and allies too; one that stands open stops nobody', () => {
  const w = quiet(), [, gate] = held(w).sites, kinds = ['mite', 'beetle', 'bomber', 'charger', 'leaper', 'brood'];
  gate.hp = gate.maxHp = 1e9;
  put(w, ...besideGate(gate, 0, 900));
  for (const [i, kind] of kinds.entries()) for (let k = 0; k < 6; k++) spawnEnemy(w, kind, ...besideGate(gate, -100 + k * 40, -200 - i * 60));
  for (let k = 0; k < 160; k++) spawnEnemy(w, 'mite', ...besideGate(gate, -110 + (k % 12) * 20, -60 - Math.floor(k / 12) * 20));
  let hits = 0;
  watch(w, 14, (ev) => {
    if (ev.type === 'structureHit') { hits++; assert.deepEqual([ev.kind, ev.name], ['gate', gate.name]); }
    for (const e of w.enemies) assert.ok(e.z > 0 || behindGate(gate, e.x, e.y) < 0, `a ${e.type} got through`);
  });
  assert.ok(hits > 50, `${hits} hits`);
  w.enemies.length = w.hazards.length = 0;
  put(w, ...besideGate(gate, 0, 80));
  const ally = spawnAlly(w, 'trooper', ...besideGate(gate, 60, 120)), out = { ...emptyInput(), mx: Math.sin(gate.rot), my: -Math.cos(gate.rot) };
  ally.ai.postY = gate.y - 260;
  watch(w, 5, () => {}, out);
  assert.ok(behindGate(gate, w.player.x, w.player.y) > 0 && behindGate(gate, ally.x, ally.y) > 0);
  gate.open = true;
  w.map.decks.find((d) => d.x === gate.x && d.y === gate.y).whole = false;
  put(w, ...besideGate(gate, 0, 80));
  watch(w, 5, () => {}, out);
  assert.ok(behindGate(gate, w.player.x, w.player.y) < -100);
});

test('sealed gates hold but take no harm and are nobody’s target; a beam that crosses a gate at any angle hits it', () => {
  const w = quiet(), [gate] = held(w).sites, sealed = w.structures.filter((s) => s.sealed);
  assert.equal(sealed.length, w.structures.length - held(w).sites.length);
  for (const s of sealed) { damageStructure(w, s, 500); assert.equal(s.hp, s.maxHp); }
  const beyond = sealed[0], mites = Array.from({ length: 20 }, (_, k) => spawnEnemy(w, 'mite', ...besideGate(beyond, -100 + k * 10, -80)));
  put(w, ...besideGate(beyond, 0, 700));
  watch(w, 4, () => { for (const e of mites) assert.ok(behindGate(beyond, e.x, e.y) < 0 && !e.target?.sealed); });
  w.enemies.length = 0;
  const e = Object.assign(spawnEnemy(w, 'colossus', gate.x - 700, gate.y - 350), { hp: 1e9, maxHp: 1e9 });
  addHazard(w, { ...beamLine(e, gate.x, gate.y, 'ally', 600, ENEMIES.colossus.beam.mouth), w: 64, t: 0.1, active: 1, dps: 200, batter: 400, owner: e, runs: true, once: true, source: 'beam' });
  watch(w, 1.4);
  assert.ok(gate.hp < gate.maxHp, 'the beam goes through the gate, not through its far end');
});

test('a gate loses at most its share a second, warns at a half and a quarter, and nobody mends it', () => {
  const w = quiet(), [gate, other] = held(w).sites, warned = [];
  put(w, ...w.rally);
  const start = w.time;
  watch(w, 40, (ev) => { if (ev.type === 'gateWarn') warned.push([ev.name, Math.round(ev.share * 100)]); return true; });
  while (gate.hp > gate.maxHp * 0.2) {
    for (let k = 0; k < 100; k++) damageStructure(w, gate, 40);
    assert.ok(gate.hp >= gate.maxHp * (1 - D.guard * (w.time - start + 1.1)), 'dealt out over time');
    watch(w, dt, (ev) => { if (ev.type === 'gateWarn') warned.push([ev.name, Math.floor(ev.share * 20) * 5]); });
  }
  assert.ok(w.time - start > 0.75 / D.guard, 'it can be seen coming');
  assert.deepEqual(warned.map(([name]) => name), [gate.name, gate.name]);
  assert.equal(other.hp, other.maxHp);
  const low = gate.hp;
  watch(w, 15);
  assert.equal(gate.hp, low);
});

test('no tank at the dam: those are built later; more light ones instead', () => {
  const w = createWorld(4, { seed: 1 }), n = (type) => w.allies.filter((a) => a.type === type).length;
  assert.ok(!n('tank') && w.defence.stands.every((s) => !s.crew?.some(([type]) => type === 'tank')) && n('trooper') >= 10);
});

test('one gate down gives up its line: everybody falls back, nothing new comes, then the next line is in the fight as its doors are down', () => {
  const w = quiet({ crew: true }), before = held(w), calls = w.reinforce, crew = w.allies.filter((a) => a.crew), seen = {};
  w.mission.phases = [{ t: 0, rate: 30, mix: { mite: 1 } }];
  w.mission.events.push({ t: 0.5, assault: 200 });
  put(w, ...w.rally);
  assert.equal(crew.length, D.lines[0].crew.length * D.lines[0].gates.length);
  watch(w, 1);
  assert.ok(w.assault);
  for (let i = 0; i < 100 && !w.respawn; i++) { w.player.iframes = 0; hurtPlayer(w, 1e6); }
  assert.ok(w.respawn, 'a new mech is on its way');
  before.sites[1].hp = 0;
  const left = w.reinforce;
  stepWorld(w, emptyInput(), dt);
  const next = held(w), alive = w.enemies.length;
  assert.equal(w.defence.phase, 'fallback');
  assert.ok(before.sites.every((s) => s.hp === 0) && !w.assault && !w.musters.length);
  assert.equal(w.reinforce, left + 1);
  assert.ok(w.reinforce <= calls + 1);
  assert.deepEqual([w.respawn.x, w.respawn.y], next.rally, 'it lands behind the next line');
  for (const ev of w.events.drain()) seen[ev.type] = ev;
  assert.deepEqual([seen.lineFall.line, seen.lineFall.next, seen.lineFall.t], [1, next.name, D.fallBack.time[0]]);
  const fell = w.time;
  watch(w, 30, (ev) => {
    assert.notEqual(ev.type, 'spawn');
    if (ev.type !== 'lineReady') assert.ok(next.sites.every((s) => s.sealed) || w.defence.phase === 'hold');
    return ev.type === 'lineReady';
  });
  const took = w.time - fell;
  assert.ok(took >= D.fallBack.shut && took < D.fallBack.time[0] + 1 && alive >= w.enemies.length, `${took} s`); // it is there already: the doors come down behind it
  assert.ok(before.sentries.every((s) => !w.sentries.includes(s)) && next.sentries.every((s) => w.sentries.includes(s)));
  assert.ok(next.sites.every((s) => !s.sealed));
  assert.equal(w.heads, next.heads);
  assert.equal(w.rally, next.rally);
});

test('at the dam an ordinary squad comes down behind the next line each time a line of doors is lost, and none for machines that fall', () => {
  const w = quiet({ mission: 4 }), { force } = w.mission.fresh, size = Object.values(force).reduce((a, b) => a + b, 0);
  assert.deepEqual([force, w.relief], [BREACH.squads.squad.force, null]);
  for (let k = 0; k < 2 * size; k++) damageAlly(w, spawnAlly(w, 'trooper', ...w.rally, { mode: 'hold' }), 1e6);
  watch(w, 5, (ev) => assert.notEqual(ev.type, 'squadSent'));
  for (let line = 0; line < 2; line++) {
    for (const s of held(w).sites) s.hp = 0;
    const sent = [], before = new Set(w.allies);
    watch(w, 9, (ev) => { if (ev.type === 'squadSent') sent.push([ev.x, ev.y]); });
    const [x, y] = held(w).rally, there = w.allies.filter((a) => !before.has(a) && !a.dead && !a.crew && dist(a.x, a.y, x, y) < 500);
    assert.deepEqual([sent, there.length], [[[x, y]], size]);
    put(w, x, y);
    watch(w, 30, (ev) => ev.type === 'lineReady');
    assert.equal(w.defence.phase, 'hold');
  }
});

test('a crowd waiting at a sealed gate cannot rush it the moment the line opens', () => {
  const w = quiet();
  held(w).sites[0].hp = 0;
  stepWorld(w, emptyInput(), dt);
  const [gate] = held(w).sites;
  put(w, gate.x, gate.y + 600);
  for (let k = 0; k < 150; k++) spawnEnemy(w, 'beetle', ...besideGate(gate, -126 + (k % 10) * 28, -60 - Math.floor(k / 10) * 40));
  watch(w, 30, (ev) => ev.type === 'lineReady');
  assert.ok(gate.hp >= gate.maxHp * (1 - D.guard), `${gate.hp} of ${gate.maxHp}`);
  watch(w, 0.5);
  assert.ok(gate.hp < gate.maxHp && gate.hp >= gate.maxHp * (1 - D.guard * 1.6), `${gate.hp} of ${gate.maxHp}`);
});

test('the core gone is the night lost; dawn is the night won, also in the middle of a fallback', () => {
  const w = quiet();
  for (let i = 0; i < 3; i++) loseLine(w);
  assert.equal(held(w).name, D.core.name);
  assert.equal(missionResult(w).linesHeld, 0);
  held(w).sites[0].hp = 0;
  watch(w, 1);
  assert.equal(w.status, 'lost');

  const v = quiet();
  put(v, ...v.rally);
  loseLine(v);
  held(v).sites[0].hp = 0;
  v.mission.duration = v.time + 5;
  watch(v, 4);
  assert.equal(v.defence.phase, 'fallback');
  watch(v, 40);
  assert.equal(v.status, 'won');
  assert.equal(v.defence.phase, 'hold');
  const { linesHeld, score, kills, time } = missionResult(v);
  assert.equal(linesHeld, 1);
  assert.ok(Math.abs(score - (D.score.dawn + D.score.line + kills + time)) <= 1);
});

test('dawn does not end the defence while the giant stands', () => {
  const w = quiet(), e = spawnEnemy(w, 'massif', w.player.x, w.player.y - 2500);
  w.boss = e;
  w.mission.duration = w.time + 1;
  watch(w, 90);
  assert.ok(w.dawn && w.status === 'running');
  assert.equal(w.dawn.left, 1);
  damageEnemy(w, e, 1e9, 0, 0);
  watch(w, 1);
  assert.equal(w.status, 'won');
});

test('the swarm comes from the heads alone, and the same seed plays the same night', () => {
  const [a, b] = [1, 2].map(() => {
    const w = createWorld('defence', { seed: 11 });
    let far = 0, n = 0;
    watch(w, 75, (ev) => {
      if (ev.type !== 'spawn') return;
      n++;
      far = Math.max(far, Math.min(...w.heads.map(([x, y]) => dist(ev.x, ev.y, x, y))));
    });
    assert.ok(n > 300 && far < 600, `${n} machines, one ${Math.round(far)} from a head`);
    return w.enemies.map((e) => [e.type, e.x, e.y]);
  });
  assert.deepEqual(a, b);
});

test('the mech the pilot called comes along when the line falls: waiting on its pad or still falling', () => {
  for (const wait of ['pad', 'beacon']) {
    const w = quiet(), [x, y] = [600, 1900];
    put(w, 700, 1900);
    if (wait === 'pad') w.pickups.push({ kind: 'mech', x, y, life: Infinity, def: STRIKES.mechdrop });
    else w.beacons.push({ id: 'mechdrop', x, y, tx: x, ty: y, dirX: 1, dirY: 0, landed: true, timer: 2, t: 0 });
    w.player.mode = 'pilot';
    held(w).sites[0].hp = 0;
    watch(w, 4);
    const mech = w.pickups.find((k) => k.kind === 'mech'), [rx, ry] = held(w).rally;
    assert.ok(mech && dist(mech.x, mech.y, rx, ry) < 120, wait);
  }
});

/** Lose the first line with the player `v` behind the next door, whose site this returns. */
function onTheWay(w, v) {
  held(w).sites[0].hp = 0;
  stepWorld(w, emptyInput(), dt);
  const [door] = held(w).sites;
  put(w, ...besideGate(door, 0, v));
  return door;
}

test('the door hangs half way as long as the player is outside, the swarm slips in under it a few at a time, and it slams as they are in', () => {
  const w = quiet(), door = onTheWay(w, -500), F = D.fallBack, total = F.time[0], told = [];
  for (let k = 0; k < 200; k++) spawnEnemy(w, 'mite', ...besideGate(door, -120 + (k % 13) * 20, -60 - Math.floor(k / 13) * 20));
  spawnEnemy(w, 'charger', ...besideGate(door, 0, -40));
  const within = () => w.enemies.filter((e) => !e.dead && behindGate(door, e.x, e.y) > 0);
  const stay = (s) => watch(w, s, (ev) => { if (/^door/.test(ev.type)) told.push(ev.type); w.player.iframes = 9; put(w, ...besideGate(door, 0, 60)); });
  stay(total - 0.2);
  assert.equal(within().length, 0, 'nobody before its time');
  stay(20);
  assert.ok(door.open && door.shut === F.half && w.defence.waits, `${door.shut}`);
  const n = within().length;
  assert.ok(n > 20 && n <= F.leak * 21, `${n} slipped in`);
  assert.ok(within().every((e) => ENEMIES[e.type].height <= F.under), 'none of the tall ones');
  put(w, ...besideGate(door, 0, F.inside + 20));
  watch(w, F.slam + 0.2, (ev) => { if (/^door/.test(ev.type)) told.push(ev.type); });
  assert.ok(!door.open && w.defence.phase === 'hold');
  assert.deepEqual(told, ['doorFalls', 'doorWaits', 'doorShut']);
});

test('it waits for machines of ours that are on their way in as well, but no longer than it can', () => {
  for (const cutOff of [false, true]) {
    const w = quiet(), F = D.fallBack, a = spawnAlly(w, 'trooper', 1200, 1800, { mode: 'hold', crew: true });
    if (cutOff) a.hp = a.maxHp = 1e9;
    const door = onTheWay(w, F.inside + 200);
    let t = 0;
    for (; t < 60 && door.open; t += dt) {
      if (cutOff) Object.assign(a, { x: 1200, y: 1800 });
      stepWorld(w, emptyInput(), dt);
    }
    if (cutOff) assert.ok(t > F.time[0] && t < F.time[0] + F.patience + 1, `${t} s for one that never comes`);
    else assert.ok(behindGate(door, a.x, a.y) > 0 && t < F.time[0] + F.patience, `${t} s`);
  }
});

test('nobody jumps up a door or the walls beside it from outside without thrusters; from its bridge and from the hill one gets over them, is told, and lands behind it with the next mech', () => {
  for (const seed of [1, 3]) for (const side of [0, -1, 1]) {
    const w = quiet({ seed }), p = w.player;
    w.abilities.delete('airJump');
    for (const gate of w.structures.filter((s) => s.door)) {
      Object.assign(gate, { open: false, hp: 1e9 });
      w.map.decks.forEach((d) => { d.whole = true; });
      const us = side ? [gate.half + 30, gate.half + 70, gate.half + 110, gate.half + 160] : [0, gate.half * 0.8], into = { mx: -Math.sin(gate.rot), my: Math.cos(gate.rot) };
      for (const u of us) {
        put(w, ...besideGate(gate, (side || 1) * u, -150));
        Object.assign(p, { z: 0, vz: 0, air: false, perch: null, boosted: false, iframes: 99 });
        if (heightAt(w.map, p.x, p.y) > 46 * gate.line + 25) continue; // up on the rocks
        for (let t = 0; t < 9 && Math.abs(alongGate(gate, p.x, p.y)) < gate.half + 190; t += dt) stepWorld(w, { ...emptyInput(), ...into, jump: Math.floor(t * 60) % 26 === 0 }, dt);
        assert.ok(behindGate(gate, p.x, p.y) < 0, `${seed} ${gate.name} ${side * u}: got in at ${Math.round(behindGate(gate, p.x, p.y))}`);
      }
    }
    w.abilities.add('airJump');
    const [gate] = held(w).sites, out = { ...emptyInput(), mx: Math.sin(gate.rot), my: -Math.cos(gate.rot) };
    put(w, ...besideGate(gate, side * (gate.half + 75), 100));
    Object.assign(p, { z: 0, vz: 0, air: false, perch: null, boosted: false });
    w.defence.out = false;
    w.events.drain();
    let told = 0;
    for (let t = 0; t < 6 && !told; t += dt) {
      stepWorld(w, { ...out, jump: Math.floor(t * 60) % 26 === 0 }, dt);
      for (const ev of w.events.drain()) if (ev.type === 'shutOut') told++;
    }
    assert.ok(told && behindGate(gate, p.x, p.y) < -10, `out over ${side}: ${Math.round(behindGate(gate, p.x, p.y))}`);
  }
});

test('the swarm of the defence comes from the north from the first second', () => {
  for (const seed of [1, 2, 3]) assert.equal(quiet({ seed }).front, -Math.PI / 2);
});

test('the night at the dam: no mounted guns; a while into it two colossi walk in, one on the left and one on the right somewhat behind it, and are told of far out; a while after each fall another comes, on the side that is free, until there have been enough', () => {
  for (const difficulty of ['story', 'normal', 'hard']) {
    const w = createWorld(4, { seed: 2, difficulty }), { events, colossi: { t, abreast, flanks, most, after: { [difficulty]: after } } } = w.mission, came = [], told = [], alive = () => w.bigEnemies.filter((e) => e.type === 'colossus' && !e.dead);
    assert.equal(w.sentries.length, 0);
    w.mission.phases = NOBODY;
    events.length = w.allies.length = 0;
    w.giant = null;
    for (const s of w.structures) s.hp = s.maxHp = 1e7;
    put(w, ...besideGate(held(w).sites[0], 0, 40));
    const see = (ev) => {
      if (ev.type === 'spawn' && ev.enemy === 'colossus') came.push(w.time);
      if (ev.type === 'bossArrive') told.push(w.time);
      assert.ok(alive().length <= abreast);
    };
    watch(w, t + 1, see);
    const [a, b] = alive(), mid = w.map.passes[0].x, sideOf = (e) => Math.sign(e.x - mid);
    assert.ok(came.length === abreast && came[0] >= t && a.abroad && b.abroad);
    assert.ok(sideOf(a) === -1 && sideOf(b) === 1 && b.x - a.x > flanks.aside * 1.8 && a.y - b.y > flanks.behind * 0.8, 'the first on the left, the other on the right and behind it');
    watch(w, 70, see);
    const gate = held(w).sites.find((s) => s.hp < s.maxHp);
    assert.ok(alive().length === abreast && gate && behindGate(gate, a.x, a.y) < -100, 'two of them stand before the gates');
    assert.ok(told.length === 1 && told[0] < t + 15, `spoken of once, as they come into view: ${told}`);
    while (came.length < most[difficulty]) {
      const n = came.length, since = w.time, [falls, stays] = alive(), { side } = w.colossi.list.find((c) => c.e === stays);
      damageEnemy(w, falls, 1e9, 0, 0);
      watch(w, after - 1, see);
      assert.equal(came.length, n, 'not at once');
      watch(w, 2, see);
      assert.ok(came.length === n + 1 && came.at(-1) - since >= after);
      assert.equal(sideOf(alive().at(-1)), -side, 'on the side that is free');
    }
    damageEnemy(w, alive()[0], 1e9, 0, 0);
    watch(w, after + 2, see);
    assert.equal(came.length, most[difficulty], 'and there is no more');
  }
});

/** The dam's night before its giant's hour, with nobody but the colossi there may be. */
function beforeTheGiant() {
  const w = createWorld(4, { seed: 2 }), { giant: g, mission } = w;
  mission.phases = NOBODY;
  mission.events.length = w.allies.length = 0;
  for (const s of w.structures) s.hp = s.maxHp = 1e8;
  put(w, ...besideGate(held(w).sites[0], 0, 40));
  Object.assign(w, { time: g.t - 20 });
  return w;
}

test('the giant of the dam comes at its hour whoever still walks: the ground trembles, it gets up on the mountain, and fires its beam at the gates from up there and on its way down', () => {
  const w = beforeTheGiant(), { giant: g } = w, plan = GIANT.when[4], seen = [], beams = [], volleys = [];
  g.t = Math.max(g.t, w.time + 10);
  const due = g.t, see = (ev) => {
    if (['giantStir', 'giantRises'].includes(ev.type)) seen.push([ev.type, w.time]);
    if (ev.type === 'telegraph' && ev.enemy === 'massif' && g.state === 'coming') beams.push(w.time);
    if (ev.type === 'volley') volleys.push(g.state);
  };
  watch(w, 90, (ev) => { see(ev); return g.state === 'here'; });
  assert.ok(w.bigEnemies.some((e) => e.type === 'colossus' && !e.dead), 'the colossi are still there');
  assert.deepEqual(seen.map(([type]) => type), ['giantStir', 'giantRises']);
  assert.ok(Math.abs(seen[0][1] - due + plan.stir) < 0.1 && Math.abs(seen[1][1] - due) < 0.1);
  assert.ok(beams.length >= 1 && beams[0] < due + plan.rises + 3, `fires as soon as it stands: ${beams.map((t) => Math.round(t - due))}`);
  const { windup, time } = ENEMIES.massif.beam;
  assert.ok(w.time - due < plan.rises + plan.walk + beams.length * (windup + 2 * time) + 2, `${Math.round(w.time - due)} s until it is on the field`);
  assert.ok(volleys.includes('coming'), 'on its way in already');
  assert.ok(w.structures.some((s) => s.hp < s.maxHp - 100));
});

test('the colossi of the dam keep coming at their pace while its giant is up; there is no dawn before it has fallen, and after that nobody comes any more', () => {
  const w = beforeTheGiant(), { giant: g, mission } = w, after = mission.colossi.after.normal, came = [], seen = [], see = (ev) => {
    if (ev.type === 'spawn' && ev.enemy === 'colossus') came.push(w.time);
    if (ev.type === 'dawn') seen.push(w.time);
  };
  mission.duration = g.t + 5;
  watch(w, 60, (ev) => { see(ev); return ev.type === 'giantRises'; });
  const up = w.time, n = came.length, clear = () => { for (const e of w.bigEnemies) if (!e.dead && e.type === 'colossus') damageEnemy(w, e, 1e9, 0, 0); };
  clear();
  watch(w, after + 1, see);
  assert.ok(came.length === n + 2 && came[n] >= up + after, `one for each of the two that fell: ${came.map((t) => Math.round(t - up))}`);
  assert.equal(seen.length, 0);
  mission.phases = [{ t: 0, rate: 60, mix: { mite: 1 } }];
  clear();
  watch(w, 1, see);
  const late = came.length;
  damageEnemy(w, g.enemy, 1e9, 0, 0);
  watch(w, 1, see);
  const heads = w.stats.kills + w.enemies.length + w.queue.n;
  watch(w, GIANT.dawn + 2, see);
  assert.equal(came.length, late);
  assert.ok(w.enemies.length + w.queue.n <= heads + 5 && seen.length === 1);
});

test('a machine walks up every ramp onto the bridge and down again without a hop, a slide or a fall', () => {
  const { hill, over, ramp, deck: [, back] } = D.barrage, foot = hill.crest + hill.back, even = (over / hill.back) * PLAYER.mech.speed * dt * 1.1;
  for (const seed of [1, 3]) {
    const w = quiet({ seed }), p = w.player;
    for (const d of w.map.decks) d.whole = true; // also those of the doors that still stand open
    for (const gate of w.structures.filter((s) => s.door)) for (const side of [-1, 1]) {
      const u = side * (gate.half + ramp.from + ramp.wide / 2), way = [[u, foot + 60], [u, hill.crest], [side * (gate.half - 40), back / 2], [u, hill.crest], [u, foot + 60]].map((at) => besideGate(gate, ...at));
      const name = `door ${gate.x} side ${side}`;
      [p.x, p.y] = way[0];
      let was = heightAt(w.map, p.x, p.y);
      for (const [x, y] of way.slice(1)) {
        let t = 0;
        for (; t < 12 && dist(p.x, p.y, x, y) > 12; t += dt) {
          stepWorld(w, { ...emptyInput(), mx: (x - p.x) / 10, my: (y - p.y) / 10 }, dt);
          const now = heightAt(w.map, p.x, p.y);
          assert.ok(!p.air && !p.slips, `${name}: keeps its feet at ${Math.round(behindGate(gate, p.x, p.y))}`);
          assert.ok(Math.abs(now - was) <= even, `${name}: ${now - was} in one step at ${Math.round(behindGate(gate, p.x, p.y))}`);
          was = now;
        }
        assert.ok(t < 12, `${name}: gets there`);
      }
      assert.equal(w.status, 'running');
    }
  }
});

test('beside the giant of the dam a troop of chargers sets off, twice as many of them on hard, and with it all of the stream instead of a part', () => {
  const troopOf = (difficulty) => {
    const w = createWorld(4, { seed: 2, difficulty }), { mission, giant: g } = w, ev = mission.events.find((e) => e.spawn === 'charger');
    mission.phases = NOBODY;
    mission.colossi = null;
    mission.events.splice(0, mission.events.length, Object.assign(ev, { t: 1 }));
    g.t = Infinity;
    let came = 0;
    watch(w, 12, (e) => { if (e.type === 'spawn' && e.enemy === 'charger') came++; });
    return came;
  };
  assert.ok(troopOf('normal') > 0);
  assert.equal(troopOf('hard'), 2 * troopOf('normal'));
  const escort = (difficulty) => { const w = createWorld(4, { seed: 2, difficulty }); w.giant.enemy = w.giant.asleep; return escortOf(w); };
  assert.ok(escort('hard') > escort('normal') && escort('hard') <= 1 && escort('story') === escort('normal'));
});
