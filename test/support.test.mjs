import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, stepWorld, emptyInput } from '../src/sim/world.ts';
import { spawnAlly } from '../src/sim/allies.ts';
import { spawnEnemy } from '../src/sim/enemies.ts';
import { openGround, overlapsObstacle } from '../src/sim/terrain.ts';
import { availableStrikes, launchStrike } from '../src/sim/calls.ts';
import { hurtPlayer } from '../src/sim/combat.ts';
import { jetRun } from '../src/sim/salvo.ts';
import { DIFFICULTY, STRIKES, STRIKE_RULES, PLAYER, GAME, SHIP } from '../src/config/index.ts';

const finite = (o) => Number.isFinite(o.x) && Number.isFinite(o.y);

test('strike codes are unique and prefix-free', () => {
  const codes = Object.values(STRIKES).map((d) => d.code.join(''));
  for (const [i, a] of codes.entries()) {
    assert.ok(a.length >= 3 && a.length <= 5, a);
    for (const [j, b] of codes.entries()) if (i !== j) assert.ok(!b.startsWith(a), `${a} is a prefix of ${b}`);
  }
});

test('no other code begins like the one of a new mech, which also goes through after a slip', () => {
  const { mechdrop: { code }, ...others } = STRIKES, codes = Object.values(others).map((def) => def.code);
  assert.ok(codes.every((other) => other.slice(0, 2).join('') !== code.slice(0, 2).join('')));
  const loadout = Object.keys(others).filter((id) => !STRIKES[id].special), known = loadout.map((id) => STRIKES[id].code), w = createWorld(2, { seed: 5, loadout });
  const begins = (keys) => known.some((other) => keys.every((dir, i) => other[i] === dir));
  for (const other of known) for (let n = 0; n < other.length; n++) {
    const slip = other.slice(0, n);
    if (n && begins([...slip, code[0]])) continue; // nobody can tell yet which of the two it is
    Object.assign(w.player, { mode: 'pilot', hp: w.player.maxHp });
    Object.assign(w.call, { entered: [], ready: null });
    for (const dir of [...slip, ...code]) stepWorld(w, { ...emptyInput(), codes: [dir] }, GAME.fixedDt);
    assert.equal(w.call.ready, 'mechdrop', [...slip, ...code].join(''));
  }
});

for (const id of Object.keys(STRIKES)) {
  test(`strike ${id} resolves and runs 15 s`, () => {
    const w = createWorld(1, { seed: 5 });
    const p = w.player;
    const x = p.x + 260, y = p.y;
    for (let i = 0; i < 12; i++) spawnEnemy(w, i % 3 ? 'mite' : 'beetle', x + (i % 4) * 30, y + (i >> 2) * 30);
    w.beacons.push({ id, x, y, tx: x, ty: y, dirX: 1, dirY: 0, landed: true, timer: 0.1, t: 0 });
    const input = { ...emptyInput(), ax: x, ay: y, tx: x + 100, ty: y };
    for (let t = 0; t < 15 && w.status === 'running'; t += GAME.fixedDt) stepWorld(w, input, GAME.fixedDt);
    w.events.drain();
    assert.equal(w.beacons.length, 0);
    for (const o of [p, ...w.enemies, ...w.allies, ...w.sentries, ...w.fields]) assert.ok(finite(o), `${id}: NaN position`);
  });
}

const SALVOS = Object.keys(STRIKES).filter((id) => STRIKES[id].count);

/** Calls a salvo in an empty world and plays it: its planned points, when the beacon came down and every impact {x, y, t}. */
function playSalvo(id, seed) {
  const w = createWorld(1, { seed }), def = STRIKES[id], impacts = [], hit = def.kind === 'strafe' ? 'strafe' : 'explosion';
  launchStrike(w, id, w.player.x + 500, w.player.y, 0.6, 0.8);
  const [beacon] = w.beacons;
  let points = null;
  for (let t = 0; t < def.delay + 30; t += GAME.fixedDt) {
    stepWorld(w, emptyInput(), GAME.fixedDt);
    points ??= beacon.points.map((at) => [...at]); // known from the first step on
    for (const ev of w.events.drain()) if (ev.type === hit && (hit === 'strafe' || ev.source === id)) impacts.push({ x: ev.x, y: ev.y, t });
  }
  return { points, impacts };
}

for (const id of SALVOS) {
  test(`${id}: every shell lands where it was announced, in order, after its fall from the ship`, () => {
    const { points, impacts } = playSalvo(id, 7), def = STRIKES[id];
    assert.equal(impacts.length, points.length);
    impacts.forEach(({ x, y, t }, n) => {
      assert.ok(Math.hypot(x - points[n][0], y - points[n][1]) < 1e-6, `shell ${n}`);
      if (!def.jet) assert.ok(t > SHIP.falls.shell.flight, `shell ${n} is seen falling all the way`);
    });
    assert.deepEqual(playSalvo(id, 7).points, points, 'the same seed scatters the same way');
  });
}

test('a strike plane is over the first point of its line when the drops begin', () => {
  for (const def of [STRIKES.strafe, STRIKES.airstrike]) {
    const run = jetRun({ x: 100, y: 50, dirX: 0, dirY: 1 }, def), k = run.lead / run.dur;
    assert.ok(Math.hypot(run.x0 + (run.x1 - run.x0) * k - 100, run.y0 + (run.y1 - run.y0) * k - 50) < 1e-6);
  }
});

test('allies fight on their own in night 2', () => {
  const w = createWorld(2, { seed: 2 });
  assert.ok(w.allies.length > 0);
  let shots = 0;
  for (let t = 0; t < 30 && w.status === 'running'; t += GAME.fixedDt) {
    stepWorld(w, emptyInput(), GAME.fixedDt);
    for (const ev of w.events.drain()) if (ev.type === 'allyShot') shots++;
  }
  assert.ok(shots > 0 && w.stats.kills > 0, `allies shot ${shots}, kills ${w.stats.kills}`);
});

test('followers stand in a line that is wider than it is deep, and all of it shoots', () => {
  const w = createWorld('breach', { seed: 5 }), { player: p } = w;
  w.allies.length = w.enemies.length = 0;
  w.front = -Math.PI / 2;
  for (let i = 0; i < 24; i++) spawnAlly(w, 'trooper', p.x + (i % 6) * 30, p.y + Math.floor(i / 6) * 30, { mode: 'follow' });
  const line = [...w.allies], span = (key) => Math.max(...line.map((a) => a.ai[key])) - Math.min(...line.map((a) => a.ai[key])), fired = new Set();
  stepWorld(w, emptyInput(), GAME.fixedDt);
  assert.ok(span('postX') > 3 * span('postY'), `${span('postX')} wide, ${span('postY')} deep`);
  spawnEnemy(w, 'nest', p.x, p.y - 700).hp = 1e6;
  for (let t = 0; t < 12; t += GAME.fixedDt) {
    p.hp = p.maxHp;
    stepWorld(w, emptyInput(), GAME.fixedDt);
    for (const ev of w.events.drain()) if (ev.type === 'allyShot') fired.add(ev.ally);
  }
  assert.ok(line.every((a) => a.dead || fired.has(a.id)), `${fired.size} of ${line.length} shot`);
});

test('a replacement mech lands where the pilot can reach it, even when its beacon is inside a rock', () => {
  const w = createWorld(3, { seed: 7 }), { map } = w, r = PLAYER.pilot.radius;
  let blocked = 0;
  for (let y = 200; y < map.arena.h - 200; y += 60) {
    for (let x = 200; x < map.arena.w - 200; x += 60) {
      if (!overlapsObstacle(map, x, y, r)) continue;
      blocked++;
      const [ox, oy] = openGround(map, x, y, PLAYER.mech.radius, STRIKE_RULES.podSearch);
      assert.ok(!overlapsObstacle(map, ox, oy, PLAYER.mech.radius), `no open ground around (${x}, ${y})`);
    }
  }
  assert.ok(blocked > 0);
  const { x, y } = map.obstacles.find((o) => o.x > 300 && o.y > 300 && overlapsObstacle(map, o.x, o.y, r));
  w.beacons.push({ id: 'mechdrop', x, y, tx: x, ty: y, dirX: 1, dirY: 0, landed: true, timer: 0, t: 0 });
  stepWorld(w, emptyInput(), GAME.fixedDt);
  const pod = w.pickups.find((k) => k.kind === 'mech');
  assert.ok(!overlapsObstacle(map, pod.x, pod.y, r));
});

test('a new mech can be called at once as long as there are any in reserve, and takes one of them', () => {
  const w = createWorld(2, { seed: 7 }), p = w.player, had = w.reinforce;
  for (let loss = 0; loss < had; loss++) {
    assert.ok(!availableStrikes(w).includes('mechdrop'));
    p.iframes = 0;
    hurtPlayer(w, 1e6, { own: true });
    assert.equal(p.mode, 'pilot');
    assert.ok(availableStrikes(w).includes('mechdrop'));
    w.call.ready = 'mechdrop';
    for (let t = 0; t < 20 && p.mode === 'pilot'; t += GAME.fixedDt) {
      w.enemies.length = 0;
      p.iframes = 1;
      const to = w.pickups.find((k) => k.kind === 'mech'), ax = p.x + 100, ay = p.y;
      stepWorld(w, { ...emptyInput(), ax, ay, throwPressed: w.call.ready === 'mechdrop', ...(to && { mx: to.x - p.x, my: to.y - p.y }) }, GAME.fixedDt);
    }
    assert.equal(p.mode, 'mech', `aboard again after loss ${loss + 1}`);
  }
  assert.equal(w.reinforce, 0);
  p.iframes = 0;
  hurtPlayer(w, 1e6, { own: true });
  assert.ok(p.mode === 'pilot' && !availableStrikes(w).includes('mechdrop'), 'on foot, and none left to call');
  p.iframes = 0;
  hurtPlayer(w, 1e6, { own: true });
  assert.equal(w.status, 'lost');
});

test('who falls on foot gets the mech they had called, or one more out of the reserve; the numbers are those of the difficulty on every night', () => {
  for (const called of [false, true]) {
    const w = createWorld(2, { seed: 7 }), p = w.player, had = w.reinforce, spent = [];
    p.iframes = 0;
    hurtPlayer(w, 1e6, { own: true });
    if (called) {
      w.call.ready = 'mechdrop';
      stepWorld(w, { ...emptyInput(), ax: p.x + 100, ay: p.y, throwPressed: true }, GAME.fixedDt);
      assert.ok(w.mechPending && w.reinforce === had - 1);
    }
    p.iframes = 0;
    hurtPlayer(w, 1e6, { own: true });
    spent.push(...w.events.drain().filter((ev) => ev.type === 'mechSpent'));
    assert.ok(w.status === 'running' && w.respawn && !w.mechPending);
    assert.equal(w.reinforce, had - 1);
    if (!called) assert.deepEqual(spent.map((ev) => ev.left), [had - 1]);
  }
  for (const difficulty of Object.keys(DIFFICULTY)) for (const id of [1, 4, 6, 7, 'defence', 'skirmish']) assert.equal(createWorld(id, { seed: 1, difficulty }).reinforce, DIFFICULTY[difficulty].reinforce);
});

test('a pilot dying with a mech call armed spends one reserve and can call again after landing', () => {
  const world = createWorld(2, { seed: 7 });
  const { player, reinforce } = world;
  const loseVehicleOrPilot = () => {
    player.iframes = 0;
    hurtPlayer(world, 1e6, { own: true });
  };
  const armMech = () => stepWorld(world, { ...emptyInput(), codes: STRIKES.mechdrop.code }, GAME.fixedDt);
  const tryThrow = () => stepWorld(world, { ...emptyInput(), ax: player.x + 100, ay: player.y, throwPressed: true }, GAME.fixedDt);

  loseVehicleOrPilot();
  armMech();
  assert.equal(world.call.ready, 'mechdrop');
  loseVehicleOrPilot();
  assert.equal(player.mode, 'dropping');
  assert.equal(world.call.ready, null);
  for (let elapsed = 0; player.mode === 'dropping' && elapsed < PLAYER.reinforce.delay + 1; elapsed += GAME.fixedDt) tryThrow();
  assert.equal(player.mode, 'mech');
  assert.equal(world.reinforce, reinforce - 1);
  assert.equal(world.stats.strikesCalled, 0);
  assert.equal(world.mechPending, false);
  assert.ok(!world.beacons.some(beacon => beacon.id === 'mechdrop'));

  loseVehicleOrPilot();
  armMech();
  tryThrow();
  assert.equal(world.reinforce, reinforce - 2);
  assert.ok(world.mechPending);
  assert.ok(world.beacons.some(beacon => beacon.id === 'mechdrop' && Number.isFinite(beacon.z)));
});

test('a reinforcement cannot throw a supply beacon until the player has landed', () => {
  const world = createWorld(2, { seed: 7, loadout: ['resupply'] });
  for (const mode of ['pilot', 'dropping']) {
    world.player.iframes = 0;
    hurtPlayer(world, 1e6, { own: true });
    assert.equal(world.player.mode, mode);
  }
  const input = { ...emptyInput(), ax: world.player.x + 100, ay: world.player.y, throwPressed: true };
  world.call.ready = 'resupply';
  world.respawn.t = GAME.fixedDt;
  stepWorld(world, input, GAME.fixedDt);
  assert.equal(world.player.mode, 'mech');
  assert.equal(world.call.ready, 'resupply');
  assert.equal(world.stats.strikesCalled, 0);
  assert.ok(!world.call.cooldowns.resupply);
  assert.ok(!world.beacons.some(beacon => beacon.id === 'resupply'));
  stepWorld(world, input, GAME.fixedDt);
  assert.equal(world.stats.strikesCalled, 1);
  assert.ok(world.beacons.some(beacon => beacon.id === 'resupply' && Number.isFinite(beacon.z)));
});

test('a pilot on foot finds something of use in a cache of rockets too', () => {
  const w = createWorld(2, { seed: 7 }), p = w.player;
  Object.assign(p, { mode: 'pilot', maxHp: 100, hp: 10 });
  w.map.caches = [{ id: 1, kind: 'ammo', x: p.x, y: p.y }];
  w.events.drain();
  stepWorld(w, emptyInput(), GAME.fixedDt);
  assert.ok(p.hp > 40 && w.events.drain().some((e) => e.type === 'cache' && e.kind === 'medkit'));
});

test('napalm: every canister sets its own ground alight, together they leave no hole, and nothing burns twice', () => {
  const def = STRIKES.napalm, w = createWorld(1, { seed: 4 }), x = w.player.x + 600, { y } = w.player;
  launchStrike(w, 'napalm', x, y);
  let first = 0;
  for (let t = 0; t < def.delay + def.count * def.interval + 0.2; t += GAME.fixedDt) {
    stepWorld(w, emptyInput(), GAME.fixedDt);
    first ||= w.fields[0]?.pools.length ?? 0;
  }
  const [{ pools }] = w.fields;
  assert.ok(first <= 1 && pools.length === def.count, 'one after another');
  const lit = (px, py) => pools.filter(([ax, ay]) => Math.hypot(ax - px, ay - py) < def.splash).length;
  let open = 0, seen = 0;
  for (let dx = -def.spread; dx <= def.spread; dx += 10) {
    for (let dy = -def.spread; dy <= def.spread; dy += 10) if (Math.hypot(dx, dy) < def.spread) { seen++; open += !lit(x + dx, y + dy); }
  }
  assert.ok(open / seen < 0.04, `${open} of ${seen} left out`);
  for (const [ax, ay] of pools) assert.ok(Math.hypot(ax - x, ay - y) + def.splash <= def.radius + def.spread * 0.03);
  const crowded = pools.find(([ax, ay]) => lit(ax, ay) > 1), beetle = Object.assign(spawnEnemy(w, 'nest', ...crowded), { hp: 1e6, maxHp: 1e6 });
  stepWorld(w, emptyInput(), GAME.fixedDt);
  assert.ok(beetle.hp > 1e6 - def.dps * GAME.fixedDt * 1.5, 'overlapping fires burn like one');
});

test('the sunlance hunts giants by itself, sweeps on to the next one and follows the crosshair only without them', () => {
  const w = createWorld(1, { seed: 9, loadout: [], giant: false }), p = w.player, def = STRIKES.sunlance, aim = {};
  [p.x, p.y] = w.map.anchors.again; // out of the village, where no strike goes
  Object.assign(aim, { x: p.x, y: p.y - 400 });
  w.allies.length = 0;
  const giant = (dx, dy, hp) => Object.assign(spawnEnemy(w, 'colossus', p.x + dx, p.y + dy), { hp, cds: { slam: 999, beam: 999, summon: 999, barrage: 999 } });
  const first = giant(500, 0, 12000), second = giant(500, 500, 9000), off = (e) => Math.hypot(e.x - w.fields[0].x, e.y - w.fields[0].y);
  spawnEnemy(w, 'mite', p.x + 200, p.y);
  launchStrike(w, 'sunlance', p.x + 300, p.y);
  let last = null, fell = 0;
  for (let t = 0; t < def.delay + def.life - 0.5; t += GAME.fixedDt) {
    p.hp = p.maxHp;
    stepWorld(w, { ...emptyInput(), ax: aim.x, ay: aim.y }, GAME.fixedDt);
    w.events.drain();
    const [f] = w.fields;
    if (!f) continue;
    if (!last) assert.ok(off(first) < 5, 'it comes down on the biggest');
    else assert.ok(Math.hypot(f.x - last.x, f.y - last.y) <= def.follow * GAME.fixedDt + 1e-6, 'it never jumps');
    last = { x: f.x, y: f.y };
    fell ||= first.dead && second.dead ? off(aim) : 0;
  }
  assert.ok(first.dead && second.dead, `left: ${first.hp}, ${second.hp}`);
  assert.ok(off(aim) < fell - 50, 'with none left it comes to the crosshair');
});
