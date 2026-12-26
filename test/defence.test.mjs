// The three-line defence (sim/director/defence.js, sim/worldgen/stronghold.js): a pass with no way round its gates, what a gate stops
// and what it lets through, and how a line is lost, the next one manned and the night won or lost.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, emptyInput, stepWorld } from '../src/sim/world.js';
import { spawnAlly } from '../src/sim/allies.js';
import { damageEnemy, damageStructure, hurtPlayer } from '../src/sim/combat.js';
import { missionResult } from '../src/sim/director.js';
import { spawnEnemy } from '../src/sim/enemies.js';
import { addHazard } from '../src/sim/hazards.js';
import { createNav } from '../src/sim/nav.js';
import { overlapsObstacle, resolveObstacles } from '../src/sim/terrain.js';
import { dist } from '../src/core/math.js';
import { DEFENCE as D, ENEMIES, ENEMY_AI, PLAYER, STRIKES } from '../src/config/index.js';
import { dt, watch } from './lib/battle.mjs';

const NOBODY = [{ t: 0, rate: 0, mix: { mite: 1 } }];

/** The defence without a script; crew: keep the line's machines and turrets. */
function quiet({ seed = 1, crew = false } = {}) {
  const w = createWorld('defence', { seed });
  w.mission.events.length = 0;
  w.mission.phases = NOBODY;
  if (!crew) w.allies.length = w.sentries.length = 0;
  return w;
}

const held = (w) => w.defence.stands[w.defence.index];
const put = (w, x, y) => Object.assign(w.player, { x, y });
/** Lose the line that is held, and wait until the next one is in the fight. */
function loseLine(w, see) {
  held(w).sites[0].hp = 0;
  watch(w, 30, (ev, world) => { see?.(ev, world); return ev.type === 'lineReady'; });
}

/** Can a body of radius r get from north to south of wall `y`, also outside the arena, with its gates shut? */
function wayRound(w, y, r) {
  const step = 10, reach = 260, out = ENEMY_AI.bounds, cols = (w.arena.w + out * 2) / step + 1, rows = (reach * 2) / step + 1;
  const shut = w.structures.filter((s) => s.half && s.y === y);
  const free = (k) => {
    const px = (k % cols) * step - out, py = Math.floor(k / cols) * step + y - reach;
    return !shut.some((s) => Math.abs(py - y) < s.radius + r && Math.abs(px - s.x) < s.half + r) && !overlapsObstacle(w.map, px, py, r);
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

/** Follow the flow field from (x, y) to the player; the names of the gates passed on the way, or null when it does not get there. */
function walk(w, x, y) {
  const nav = createNav(w), b = { x, y }, p = w.player, gates = w.structures.filter((s) => s.half), passed = [];
  for (let i = 0; i < 1000; i++) {
    if (dist(b.x, b.y, p.x, p.y) < 60) return passed;
    const [dx, dy] = nav.dir(b.x, b.y), was = b.y;
    b.x += dx * 10;
    b.y += dy * 10;
    resolveObstacles(w.map, b, ENEMIES.mite.radius);
    for (const s of gates) if ((was - s.y) * (b.y - s.y) <= 0 && was !== b.y && Math.abs(b.x - s.x) <= s.half) passed.push(s);
  }
  return null;
}

test('the pass: three walls with 3, 2 and 1 gates 300 wide, bunkers behind them, and no way round for the smallest machine', () => {
  for (const seed of [1, 2, 3]) {
    const w = quiet({ seed }), gates = w.structures.filter((s) => s.half);
    assert.deepEqual(w.defence.stands.map((s) => s.sites.length), [3, 2, 1, 1]);
    for (const g of gates) {
      assert.equal(g.half * 2, 300);
      for (let x = g.x - 100; x <= g.x + 100; x += 20) // the rock beside it may reach a little way in
         assert.ok(!overlapsObstacle(w.map, x, g.y, PLAYER.mech.radius), `${seed} ${g.y} ${g.name}: open at ${x}`);
      assert.equal(w.map.obstacles.filter((o) => o.kind === 'bunker' && dist(o.x, o.y, g.x, g.y) < 350).length, 2);
    }
    for (const { y } of D.lines) assert.equal(wayRound(w, y, ENEMIES.mite.radius), false, `seed ${seed}: a way round the wall at ${y}`);
    assert.equal(wayRound({ ...w, structures: [] }, D.lines[0].y, ENEMIES.mite.radius), true, 'only the gates close it');
  }
});

test('the flow field leads from every head through its gate, and back to it from the line behind', () => {
  const w = quiet();
  for (const [i, { sites, heads }] of w.defence.stands.slice(0, 3).entries()) {
    sites.forEach((s, k) => {
      put(w, s.x, s.y + D.rally);
      assert.deepEqual(walk(w, ...heads[k])?.at(-1), s, `line ${i + 1}, ${s.name}`);
      put(w, s.x, s.y + 60);
      assert.ok(walk(w, ...w.defence.stands[i + 1].rally), `line ${i + 1}, ${s.name}: from the line behind`);
    });
  }
});

test('a gate stops every machine on the ground, also a crowd pressing at it, but neither the player nor allies', () => {
  const w = quiet(), [, gate] = held(w).sites, kinds = ['mite', 'beetle', 'bomber', 'charger', 'leaper', 'brood'];
  gate.hp = gate.maxHp = 1e9;
  put(w, gate.x, gate.y + 900);
  for (const [i, kind] of kinds.entries()) for (let k = 0; k < 6; k++) spawnEnemy(w, kind, gate.x - 130 + k * 50, gate.y - 200 - i * 60);
  for (let k = 0; k < 160; k++) spawnEnemy(w, 'mite', gate.x - 130 + (k % 14) * 20, gate.y - 60 - Math.floor(k / 14) * 20);
  let hits = 0;
  watch(w, 14, (ev) => {
    if (ev.type === 'structureHit') { hits++; assert.deepEqual([ev.kind, ev.name], ['gate', gate.name]); }
    for (const e of w.enemies) assert.ok(e.z > 0 || e.y < gate.y, `a ${e.type} got through`);
  });
  assert.ok(hits > 50, `${hits} hits`);
  w.enemies.length = w.hazards.length = 0;
  put(w, gate.x, gate.y + 80);
  const ally = spawnAlly(w, 'trooper', gate.x + 100, gate.y + 120);
  ally.ai.postY = gate.y - 260;
  watch(w, 5, () => {}, { ...emptyInput(), my: -1 });
  assert.ok(w.player.y < gate.y - 100 && ally.y < gate.y - 200);
});

test('sealed gates hold but take no harm and are nobody’s target; a beam that crosses a gate at any angle hits it', () => {
  const w = quiet(), [gate] = held(w).sites, sealed = w.structures.filter((s) => s.sealed);
  assert.equal(sealed.length, w.structures.length - 3);
  for (const s of sealed) { damageStructure(w, s, 500); assert.equal(s.hp, s.maxHp); }
  const beyond = sealed[0], mites = Array.from({ length: 20 }, (_, k) => spawnEnemy(w, 'mite', beyond.x - 100 + k * 10, beyond.y - 80));
  put(w, beyond.x, beyond.y + 700);
  watch(w, 4, () => { for (const e of mites) assert.ok(e.y < beyond.y && !e.target?.sealed); });
  w.enemies.length = 0;
  addHazard(w, { kind: 'line', x: gate.x - 300, y: gate.y - 150, x2: gate.x + 900, y2: gate.y + 450, w: 64, t: 0.1, active: 0.5, dps: 200, source: 'beam' });
  watch(w, 1);
  assert.ok(gate.hp < gate.maxHp, 'the beam goes through the gate, not through its far end');
});

test('a gate loses at most its share a second, warns at a half and a quarter, and mends once it is left alone', () => {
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
  watch(w, D.repair.after - 1);
  assert.ok(gate.hp === low);
  watch(w, 6);
  assert.ok(gate.hp > low);
});

test('one gate down gives up its line: everybody falls back, nothing new comes, then the next line is in the fight', () => {
  const w = quiet({ crew: true }), before = held(w), calls = w.reinforce, crew = w.allies.filter((a) => a.crew), seen = {};
  w.mission.phases = [{ t: 0, rate: 30, mix: { mite: 1 } }];
  w.mission.events.push({ t: 0.5, assault: 200 });
  put(w, ...w.rally);
  assert.equal(crew.length, 9);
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
  assert.equal(w.beacons.filter((b) => b.id === D.fallBack.cover.strike).length, 3);
  for (const ev of w.events.drain()) seen[ev.type] = ev;
  assert.deepEqual([seen.lineFall.line, seen.lineFall.next, seen.lineFall.t], [1, next.name, D.fallBack.time[0]]);
  const fell = w.time;
  watch(w, 30, (ev) => {
    assert.notEqual(ev.type, 'spawn');
    if (ev.type !== 'lineReady') assert.ok(next.sites.every((s) => s.sealed) || w.defence.phase === 'hold');
    return ev.type === 'lineReady';
  });
  assert.ok(Math.abs(w.time - fell - D.fallBack.time[0]) < 0.1 && alive >= w.enemies.length);
  assert.ok(before.sentries.every((s) => !w.sentries.includes(s)) && next.sentries.every((s) => w.sentries.includes(s)));
  assert.ok(next.sites.every((s) => !s.sealed));
  assert.equal(w.heads, next.heads);
  assert.equal(w.rally, next.rally);
});

test('a crowd waiting at a sealed gate cannot rush it the moment the line opens', () => {
  const w = quiet();
  held(w).sites[0].hp = 0;
  stepWorld(w, emptyInput(), dt);
  const [gate] = held(w).sites;
  put(w, gate.x, gate.y + 600);
  for (let k = 0; k < 150; k++) spawnEnemy(w, 'beetle', gate.x - 130 + (k % 10) * 28, gate.y - 60 - Math.floor(k / 10) * 40);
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

test('the swarm of the defence comes from the north from the first second', () => {
  for (const seed of [1, 2, 3]) assert.equal(quiet({ seed }).front, -Math.PI / 2);
});
