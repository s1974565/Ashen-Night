// The giant's strikes with its body (ENEMIES.massif): the ring of its stamp, which runs out over the ground, once over everybody, and its beam that sweeps along a line.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ARMOR, ENEMIES, FINALE, GAME, GIANT, TIDE, VISUALS } from '../src/config/index.ts';
import { besideGate } from '../src/core/world/gate.ts';
import { TAU } from '../src/core/math.ts';
import { spawnAlly } from '../src/sim/allies.ts';
import { spawnBullet, updateBullets } from '../src/sim/combat/bullets.ts';
import { explode, hitFactor } from '../src/sim/combat.ts';
import { spawnEnemy, sunkOf } from '../src/sim/enemies.ts';
import { createVolleys, updateVolleys } from '../src/sim/enemies/volleys.ts';
import { addHazard } from '../src/sim/hazards.ts';
import { overlapsObstacle, unevenness } from '../src/sim/terrain.ts';
import { callFleet } from '../src/sim/fleet.ts';
import { createWorld, emptyInput, stepWorld } from '../src/sim/world.ts';
import { watch } from './lib/battle.mjs';

const Q = ENEMIES.massif.quake;

/** Free play with nobody in it but the player, who stands far off, and the most level open place of it. */
function field() {
  const w = createWorld('skirmish', { seed: 3 }), at = [0, 0];
  w.allies.length = w.sentries.length = w.enemies.length = w.bigEnemies.length = 0;
  let least = Infinity;
  for (let x = 900; x < w.arena.w - 900; x += 60) for (let y = 900; y < w.arena.h - 900; y += 60) {
    const rough = unevenness(w.map, x, y, 300);
    if (rough < least && !overlapsObstacle(w.map, x, y, 300)) { least = rough; [at[0], at[1]] = [x, y]; }
  }
  Object.assign(w.player, { x: 60, y: 60 });
  return { w, at };
}
const stamp = (w, [x, y]) => addHazard(w, { kind: 'circle', x, y, r: 100, t: 1, damage: Q.damage, ring: Q.ring, source: 'quake', big: true });

test('nobody runs from ground that the ring of a stamp has left behind: it strikes once and is gone', () => {
  const { w, at: [x, y] } = field(), a = spawnAlly(w, 'trooper', x + 200, y, { mode: 'hold' });
  Object.assign(a.ai, { postX: a.x, postY: a.y });
  a.hp = a.maxHp = 1e6;
  stamp(w, [x, y]);
  watch(w, 1.05);
  assert.equal(w.hazards[0].kind, 'ring');
  let hits = 0, farthest = 0;
  watch(w, Q.ring.reach / Q.ring.speed, (ev) => { if (ev.type === 'allyHit') hits++; farthest = Math.max(farthest, Math.hypot(a.x - x, a.y - y)); });
  assert.equal(hits, 1);
  assert.equal(w.hazards.length, 0);
  assert.ok(farthest < 400, `${farthest}: thrown, but it does not flee before the ring`);
});

test('a beam that sweeps along a gate says so, one across the open field does not', () => {
  const { w, at: [x, y] } = field(), told = [], dam = createWorld('defence', { seed: 1 }), [gate] = dam.structures;
  const see = (ev) => { if (ev.type === 'telegraph' && ev.source === 'sweep') told.push(ev.gate); return ev.type === 'telegraph' && ev.source === 'sweep'; };
  Object.assign(w.player, { x, y: y + 600 });
  spawnEnemy(w, 'massif', x, y);
  watch(w, 30, see);
  for (const list of [dam.mission.events, dam.allies, dam.sentries]) list.length = 0;
  dam.mission.phases = [{ t: 0, rate: 0, mix: { mite: 1 } }];
  gate.hp = gate.maxHp = 1e9;
  spawnEnemy(dam, 'massif', ...besideGate(gate, ENEMIES.massif.siege.along, -ENEMIES.massif.siege.ahead)); // where it stands to pound it
  watch(dam, 30, see);
  assert.deepEqual(told, [false, true]);
});

test('what others fire at a giant takes no more of it than its guard lets through, the player as much as they hit it for; once the fleet is called there is no guard', () => {
  const { w, at: [x, y] } = field(), e = Object.assign(spawnEnemy(w, 'massif', x, y), { facing: 0 }), { burst } = GIANT.guard;
  const shoot = (owner) => {
    const was = e.hp;
    Object.assign(e.guard, { left: burst, at: w.time });
    for (let i = 0; i < 60; i++) spawnBullet(w, { x: x - 400, y, vx: 3000, vy: 0, damage: 1000, ap: 8, life: 1, owner });
    for (let i = 0; i < 12; i++) updateBullets(w, 1 / 60);
    return was - e.hp;
  };
  assert.ok(Math.abs(shoot('ally') - burst * e.maxHp) < 1);
  assert.equal(shoot('player'), 60000);
  callFleet(w);
  assert.ok(shoot('ally') > burst * e.maxHp * 1.5);
});

test('two of them come together to the last wall of the swarm', () => {
  for (const id of [6, 'breach']) {
    const w = createWorld(id, { seed: 4, giant: true });
    w.giant.t = 0;
    watch(w, 0.1);
    assert.equal([...w.bigEnemies, ...w.rising].filter((e) => e.type === 'massif').length, 2);
  }
});

test('at each of its shares of hull a slab falls: it reels and a pack pours out, on whatever night', () => {
  const { w, at: [x, y] } = field(), S = GIANT.slabs, told = [], e = spawnEnemy(w, 'massif', x, y);
  S.at.forEach((share, i) => {
    w.enemies.length = 0;
    w.enemies.push(e);
    e.hp = e.maxHp * (share - 0.01);
    watch(w, 0.1, (ev) => { if (ev.type === 'giantHurt') told.push(ev.slabs); });
    assert.deepEqual([told.at(-1), told.length, e.slabs, e.state], [i + 1, i + 1, i + 1, 'stagger']);
    assert.ok(e.st > S.stagger - 0.2);
    assert.ok(w.enemies.length > S.pack.n[i] / 3, `${w.enemies.length} poured out`);
  });
});

test('its mouth stands wide open from the moment it shows a beam until that is over, however soon something else comes on top of it, and shuts when it lets go', () => {
  const { w, at: [x, y] } = field(), { beam, sweep } = ENEMIES.massif, e = spawnEnemy(w, 'massif', x, y), S = e.stance, still = () => { for (const id in e.cds) e.cds[id] = 999; };
  const fires = (a) => addHazard(w, { kind: 'line', x: x + 300, y, x2: x + 600, y2: y, w: 100, runs: true, t: a.windup, active: a.time, dps: 0, owner: e, source: 'beam' });
  still();
  watch(w, 2);
  assert.ok(S.open < 0.01, 'shut while it does nothing');
  for (const a of [beam, sweep]) {
    fires(a);
    watch(w, a.windup - 0.1);
    assert.ok(S.open > 0.9, `${S.open}: open before it burns`);
    watch(w, a.time);
    assert.ok(S.open > 0.95, 'open as long as it burns, whatever state it is in');
    watch(w, 2.5);
    assert.ok(S.open < 0.05, 'shut again');
  }
  fires(beam);
  watch(w, 1.5);
  e.hp = e.maxHp * (GIANT.slabs.at[0] - 0.01);
  watch(w, 0.1);
  assert.equal(e.state, 'stagger');
  watch(w, 2.5);
  assert.ok(S.open < 0.05, 'what it was about to do ends with the slab that falls, and its mouth shuts');
});

test('what its mortars fire lands where one is who runs on the way they ran, at most so far ahead, and beside one who turns', () => {
  const { w, at: [x, y] } = field(), e = spawnEnemy(w, 'massif', x, y), p = w.player, { share, most } = GIANT.volley.lead, aimed = (vx) => {
    const v = Object.assign(createVolleys(), { next: 0 });
    w.structures.length = w.map.obstacles.length = w.playerMarked = 0;
    Object.assign(p, { x: x + 900, y, vx, vy: 0, mode: 'mech' });
    Object.assign(e, { facing: 0, foughtAt: w.time });
    w.events.drain();
    updateVolleys(w, v, e, 0.02);
    return w.events.drain().find((ev) => ev.type === 'volley');
  };
  const run = aimed(200), dash = aimed(2000), stand = aimed(0);
  assert.ok(Math.abs(run.tx - p.x - 200 * run.t * share) < 1);
  assert.ok(Math.abs(dash.tx - p.x - most) < 1);
  assert.deepEqual([stand.tx, stand.ty], [p.x, p.y]);
});

test('its weak spot takes twice the damage and no more, its shell a level less where a slab fell, for a round as for a bomb that lands there', () => {
  const { w, at: [x, y] } = field(), e = Object.assign(spawnEnemy(w, 'massif', x, y), { facing: 0 }), { armor, weak } = ENEMIES.massif, { torn } = GIANT.slabs, [, [ahead, , right]] = VISUALS.giants.massif.wounds.at;
  assert.equal(torn, armor - 1);
  for (const slabs of [0, 1, 2, 3]) for (const state of ['move', 'stagger']) {
    Object.assign(e, { slabs, state });
    assert.equal(hitFactor(e, weak.armor + 1, 'weak').share, ARMOR.weak);
    assert.equal(hitFactor(e, armor, 'shell').share, ARMOR.equal, 'the rest of its shell holds');
  }
  assert.deepEqual([torn - 1, torn, torn + 1].map((ap) => hitFactor(e, ap, 'torn').share), [0, ARMOR.equal, 1]);
  const bomb = (slabs, sx, sz) => {
    Object.assign(e, { slabs, hp: e.maxHp });
    Object.assign(e.guard, { left: 1, at: w.time });
    explode(w, x + sx * e.stance.sx, y + sz * e.stance.sx, 10, 1000, { ap: torn, apBlast: torn });
    return Math.round(e.maxHp - e.hp);
  };
  assert.deepEqual([bomb(1, ahead, right), bomb(2, ahead, right), bomb(2, ahead, -right), bomb(3, ahead, -right), bomb(3, -1, 0)], [0, 1, 0, 1, 0].map((on) => on * 1000 * ARMOR.equal));
});

test('its stamping foot comes down on whoever stands right before it, and takes a good part of a mech', () => {
  const { w, at: [x, y] } = field(), { slam, radius, height } = ENEMIES.massif, p = w.player;
  for (const far of [radius + 40, slam.range - 30]) {
    w.enemies.length = w.bigEnemies.length = w.hazards.length = 0;
    const e = spawnEnemy(w, 'massif', x, y);
    for (const id in e.cds) e.cds[id] = id === 'slam' ? 0 : 999;
    Object.assign(p, { x: x + far, y, hp: p.maxHp, mode: 'mech' });
    Object.assign(e, { facing: 0, foughtAt: w.time });
    let hit = null;
    watch(w, slam.windup + 1.5, (ev) => { p.x = x + far; p.y = y; if (ev.type === 'telegraph' && ev.source === 'slam') hit = w.time; return p.hp < p.maxHp * 0.95; });
    assert.ok(hit !== null, 'it stamps');
    assert.ok(p.hp < p.maxHp * 0.85, `${far} before it (${height} high): ${Math.round(p.hp)} of ${p.maxHp} left`);
  }
});

test('however much its mortars throw at once, there is ground close by that nothing comes down on, wide enough for a mech', () => {
  const { w, at: [x, y] } = field(), e = spawnEnemy(w, 'massif', x - 1500, y), p = w.player;
  Object.assign(p, { x, y, vx: 0, vy: 0, mode: 'mech' });
  Object.assign(e, { facing: 0, foughtAt: w.time });
  const met = new Set();
  for (let n = 0; n < 40; n++) {
    const v = Object.assign(createVolleys(), { next: 0 });
    w.hazards.length = w.playerMarked = 0;
    updateVolleys(w, v, e, 0.02);
    met.add(v.last);
    const isFree = (r, a) => w.hazards.every((h) => Math.hypot(h.x - x - Math.cos(a) * r, h.y - y - Math.sin(a) * r) > h.r + p.radius);
    const near = [60, 120, 180, 240, 300].find((r) => Array.from({ length: 24 }, (_, i) => (i / 24) * TAU).some((a) => isFree(r, a)));
    assert.ok(near, `${v.last}: nowhere within 30 m`);
  }
  assert.deepEqual([...met].sort(), Object.keys(GIANT.volley.kinds).sort());
});

test('on the last night the largest break out of the ground before the eyes of the player: until one stands nothing can aim at it or hit it, and then it is where it would have walked to by now', () => {
  const w = createWorld(7, { seed: 3 }), { rises, pace } = GIANT.way, seen = new Map(), rose = [];
  w.finale.index = 1;
  Object.assign(w.finale, { stage: { ...FINALE.stages[1], events: [], ends: 0 }, events: [], t: 1 });
  for (let t = 0; t < 30 && rose.length < 2; t += GAME.fixedDt) {
    stepWorld(w, emptyInput(), GAME.fixedDt);
    w.player.hp = w.player.maxHp;
    for (const ev of w.events.drain()) if (ev.type === 'giantRises') assert.ok(ev.whole && ev.t === rises);
    for (const e of w.rising) {
      if (!seen.has(e)) seen.set(e, { at: w.time, under: sunkOf(e) });
      assert.ok(!w.enemies.includes(e) && !w.bigEnemies.includes(e) && e.hp === e.maxHp);
    }
    for (const [e, one] of seen) if (!rose.includes(e) && w.enemies.includes(e)) {
      assert.ok(Math.abs(w.time - one.at - rises) < 0.1 && one.under > 1 && e.state === 'move' && sunkOf(e) === 0);
      const { r: [near, far] } = TIDE.giants.assault, walked = ENEMIES.massif.speed * pace * e.gait * rises, off = Math.hypot(e.x - w.map.plateau.x, e.y - w.map.plateau.y);
      assert.ok(off > near - walked - 60 && off < far - walked + 200, `${off}`);
      rose.push(e);
    }
  }
  assert.equal(rose.length, 2);
});
