// The fortress of Reedwater on its first night (sim/worldgen/rampart.ts, sim/director/rampart.ts) and the guns on its walls.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, emptyInput } from '../src/sim/world.ts';
import { spawnEnemy } from '../src/sim/enemies.ts';
import { damageEnemy, damageStructure } from '../src/sim/combat.ts';
import { impactAt, ram } from '../src/sim/enemies/attacks.ts';
import { keepTold, tellRun } from '../src/sim/enemies/runs.ts';
import { reachable } from '../src/sim/sentries.ts';
import { addStation } from '../src/sim/supply.ts';
import { damageObstacle, heightAt, resolveObstacles } from '../src/sim/terrain.ts';
import { markedGiant } from '../src/sim/director.ts';
import { judge } from '../src/sim/ward.ts';
import { wearWall } from '../src/sim/director/wallwear.ts';
import { CONTROLS, ENEMIES, PLAYER, RAMPART, STRIKES } from '../src/config/index.ts';
import { dt, watch } from './lib/battle.mjs';

const night = (id) => createWorld(id, { seed: 7 });
const middle = ({ arena: { w, h } }) => [RAMPART.middle[0] * w, RAMPART.middle[1] * h];

test('on the first night every wall is whole and every gun on it is in order; on the last one is broken, some of the small guns are gone and every great one stands', () => {
  const first = night(1).map, last = night(7).map;
  assert.equal(first.anchors.rampart.length, 2 * RAMPART.outer.reach + 1);
  assert.ok(first.obstacles.every((o) => !o.damage) && !first.rubble.some((r) => r.style === 'rampart'));
  assert.ok([...first.anchors.guns, ...first.anchors.turrets].every((g) => !g.wrecked));
  assert.equal(last.anchors.rampart.length, first.anchors.rampart.length - 2 * RAMPART.hole - 1);
  assert.ok(last.anchors.turrets.some((g) => g.wrecked) && last.anchors.turrets.some((g) => !g.wrecked));
  assert.deepEqual(last.anchors.guns.map((g) => g.post).sort(), first.anchors.guns.map((g) => g.post).sort());
});

test('the small guns stand out before the wall, up on it, where nothing gets at them from its foot', () => {
  const w = night(1), [mx, my] = middle(w), { r } = RAMPART.outer;
  const guns = w.sentries.filter((s) => s.kind === 'turret' && Math.hypot(s.x - mx, s.y - my) > r - 60);
  assert.equal(guns.length, RAMPART.turrets.ready.outer.length, 'few on the first night');
  const last = night(7), [outer, inner] = last.finale.rings;
  const smallGuns = (guns) => guns.filter((gun) => gun.kind !== 'siege' && gun.kind !== 'light').length;
  const finalGuns = [...last.sentries.filter((gun) => gun.kind === 'turret'), ...outer.guns, ...inner.guns];
  assert.ok(smallGuns(finalGuns) > smallGuns(w.sentries), 'more guns protect the walls on the last night');
  for (const s of guns) {
    const ux = (s.x - mx) / Math.hypot(s.x - mx, s.y - my), uy = (s.y - my) / Math.hypot(s.x - mx, s.y - my), x = mx + ux * (r + 130), y = my + uy * (r + 130);
    assert.ok(!reachable(w, s, x, y), 'out of reach from the foot');
    assert.ok(reachable(w, s, s.x - ux * 100, s.y - uy * 100), 'but not from the terrace behind it');
  }
});

test('the great guns are silent while only stragglers come, and all of them open fire on the plain once the large ones are there', () => {
  const w = night(1), [mx, my] = middle(w), from = new Set();
  w.prelude.stage = 'over';
  let woke = 0, near = 0;
  watch(w, 95, (ev) => {
    if (ev.type === 'gunsWake') woke = w.time;
    if (ev.type !== 'sentryShot' || ev.kind !== 'siege') return;
    assert.ok(woke, 'nobody fires before that');
    from.add(ev.id);
    assert.ok(Math.hypot(ev.tx - mx, ev.ty - my) > RAMPART.outer.r + 100);
  });
  assert.ok(woke > RAMPART.calls.surge, `${woke}`);
  assert.ok(from.size >= 9, `${from.size}`);
  const quiet = night(1);
  watch(quiet, 65, () => { near = Math.max(near, quiet.enemies.length); });
  assert.ok(quiet.stats.kills > 5 && near < 40, `a few to warm up on: ${quiet.stats.kills}, ${near}`);
});

test('one gets to the very brim of the outer wall and looks and fires at its foot from there, and no farther', () => {
  const w = night(1), [mx, my] = middle(w), p = w.player, input = { ...emptyInput(), my: -1, jump: true };
  const { r, foot, thick, each } = RAMPART.outer;
  for (const k of [-3, 0, 1, 3]) {
    const a = k * each;
    Object.assign(p, { x: mx + Math.sin(a) * (r - 120), y: my - Math.cos(a) * (r - 120), vx: 0, vy: 0, z: 0 });
    let out = 0;
    Object.assign(input, { mx: Math.sin(a), my: -Math.cos(a) });
    watch(w, 3, () => {}, input);
    out = Math.hypot(p.x - mx, p.y - my) - r;
    assert.ok(out > 24 && out < RAMPART.crown.rail - RAMPART.outer.hh, `piece ${k}: ${out}`);
    const at = foot + thick + 8, down = heightAt(w.map, p.x, p.y) + PLAYER.eye.mech - heightAt(w.map, mx + Math.sin(a) * (r + at + 20), my - Math.cos(a) * (r + at + 20)), steep = Math.atan2(down, at - out);
    assert.ok(steep < -CONTROLS.pitchMin, `who leans on the wall is in the crosshair: ${steep}`);
    assert.ok((30 - out) * Math.tan(steep) < PLAYER.eye.mech, 'the brow is not in the way');
  }
});

test('nobody on top of the wall, however small, gets so far out that the ground under them is the foot of it', () => {
  const { map } = night(1), [mx, my] = [map.crown.x, map.crown.y], { r, each, reach } = RAMPART.outer, top = RAMPART.terrace.outer;
  for (const radius of [5, 8, 15, 30]) for (let a = -reach * each; a <= reach * each; a += 0.013) {
    const at = { x: mx + Math.sin(a) * (r - 130), y: my - Math.cos(a) * (r - 130) };
    for (let i = 0; i < 110; i++) {
      at.x += Math.sin(a) * 2;
      at.y -= Math.cos(a) * 2;
      resolveObstacles(map, at, radius);
      assert.ok(heightAt(map, at.x, at.y) > top - 40, `${radius} wide, ${a.toFixed(2)} rad: ${heightAt(map, at.x, at.y).toFixed(0)}`);
    }
  }
});

/** Night 1 without the crowd: only the colossi come. */
const alone = (seed = 7) => { const w = createWorld(1, { seed, difficulty: 'normal' }); w.rampart.flood.length = 0; w.prelude.stage = 'over'; return w; };
const piece = (w, k) => w.rampart.pieces.find((p) => p.k === k);
/** A step of the sim with nobody at the controls; what is said goes to fn. */
const go = (w, s, fn = () => {}, input) => watch(w, s, fn, input);

test('the colossi are like any other, burn into a piece of the wall each, shot after shot, and one on the wall does not draw them away', () => {
  const w = alone(), said = [], [mx, my] = middle(w);
  go(w, RAMPART.cutters.t + 1);
  assert.equal(w.cutters.list.length, RAMPART.cutters.first.normal);
  for (const { e } of w.cutters.list) {
    assert.equal(e.maxHp, ENEMIES.colossus.hp * w.diff.enemyHp);
    e.hp = e.maxHp * 100; // so that the guns do not get them
  }
  go(w, 90, (ev) => {
    Object.assign(w.player, { x: mx, y: my - RAMPART.outer.r + 40 });
    if (/^giant|^wallCr/.test(ev.type)) said.push(ev);
    return w.cutters.list.every((c) => c.shots > 1);
  });
  assert.deepEqual([...new Set(said.map((ev) => ev.type))].slice(0, 3), ['giantSeen', 'giantAims', 'wallCracks']);
  for (const { piece: p } of w.cutters.list) {
    assert.ok(RAMPART.cutters.at.flat().includes(p.k) && p.harm.beam >= RAMPART.cutters.cut * 0.95, `${p.k}: ${p.harm.beam}`);
    assert.ok(said.some((ev) => ev.type === 'giantAims' && Math.hypot(ev.x - p.x, ev.y - p.y) < 1));
  }
  assert.ok(said.every((ev) => ev.type !== 'giantAims' || w.cutters.list.some(({ piece: p }) => ev.x === p.x && ev.y === p.y)), 'never at the player');
});

test('while a dome over the piece they burn at stops their beams, the wall loses nothing', () => {
  const w = alone(), said = [], [mx, my] = middle(w);
  go(w, RAMPART.cutters.t + 1);
  for (const { e, piece: p } of w.cutters.list) {
    e.hp = e.maxHp * 100;
    addStation(w, { ...STRIKES.resupply, life: Infinity, dome: { ...STRIKES.resupply.dome, hp: Infinity } }, p.x, p.y);
  }
  go(w, 90, (ev) => {
    Object.assign(w.player, { x: mx, y: my - RAMPART.outer.r + 40 });
    said.push(ev.type);
    return said.filter((type) => type === 'giantAims').length > 3;
  });
  assert.ok(said.includes('domeHit') && !said.includes('wallCracks'));
  assert.ok(w.cutters.list.every(({ piece: p }) => !p.harm.beam));
});

test('a good many colossi set off together; then never more live at a time than they may: a while after one of those has fallen the next sets off, up to the last or until the night is nearly over; where they are felled on their way the wall is none the worse', () => {
  const w = alone(), said = [], { first, atOnce, after, most, last } = RAMPART.cutters, sent = [], falls = [];
  for (const s of w.sentries) s.dead = true; // the great guns reach them all the way
  for (let i = 1; i <= 270 * 4; i++) {
    go(w, 0.25, (ev) => { if (/^giants?F|^wall[CWB]/.test(ev.type)) said.push(ev.type); });
    const { list } = w.cutters ?? { list: [] }, alive = list.filter((c) => !c.e.dead), now = w.time - w.held;
    if (list.length > first.normal) assert.ok(alive.length <= atOnce.normal);
    while (sent.length < list.length) sent.push(now);
    if (!alive.length || i % 40) continue; // one falls every 10 s
    damageEnemy(w, alive[0].e, 1e9, 0, 0, 0, 'player');
    falls.push(now);
  }
  assert.ok(sent.length > first.normal && sent.length <= most.normal, `${sent}`);
  const calls = falls.slice(first.normal - atOnce.normal); // the first of them leave no gap yet
  sent.slice(first.normal).forEach((t, i) => assert.ok(Math.abs(t - calls[i] - after) < 0.6 && t < w.mission.duration - last, `${t} after ${calls[i]}`));
  assert.deepEqual(said, Array(atOnce.normal).fill('giantFallsEarly'), 'the radio speaks of the first');
  assert.ok(w.rampart.pieces.every((p) => p.wall.hp === p.wall.maxHp), 'nothing falls by the clock');
});

test('chargers, bombers and the teeth of the crowd wear the wall down where they are, and nowhere else', () => {
  const cause = (type, n) => {
    const w = alone(), p = piece(w, 1), out = RAMPART.outer.thick + RAMPART.outer.foot + 60;
    for (let i = 0; i < n; i++) spawnEnemy(w, type, p.x + Math.cos(p.aim) * (out + (i % 4) * 14), p.y + Math.sin(p.aim) * (out + (i % 4) * 14)).afield = true;
    for (const s of w.sentries) s.dead = true;
    w.allies.length = 0;
    Object.assign(w.player, { x: p.x - Math.cos(p.aim) * 330, y: p.y - Math.sin(p.aim) * 330 }); // whom they are after is right behind it
    go(w, 12);
    return { w, p, harm: p.harm };
  };
  assert.ok(cause('charger', 3).harm.ram >= RAMPART.wear.ram);
  assert.ok(cause('bomber', 3).harm.burst >= RAMPART.wear.burst);
  const { w, harm } = cause('mite', 40);
  assert.ok(harm.teeth > 0 && !harm.ram && !harm.burst);
  assert.ok(w.rampart.pieces.filter((q) => Math.abs(q.k - 1) > 1).every((q) => q.wall.hp === q.wall.maxHp));
});

test('a dense crowd brings the wall down faster than a thin one, head for head: those behind press on those before them', () => {
  const each = (n) => {
    const w = alone(), p = piece(w, 1), face = RAMPART.outer.thick + RAMPART.outer.foot;
    w.sentries.length = w.allies.length = 0;
    for (let i = 0; i < n; i++) spawnEnemy(w, 'mite', p.x + Math.cos(p.aim) * (face + 24 + Math.floor(i / 8) * 20) - Math.sin(p.aim) * ((i % 8) - 3.5) * 18, p.y + Math.sin(p.aim) * (face + 24 + Math.floor(i / 8) * 20) + Math.cos(p.aim) * ((i % 8) - 3.5) * 18).afield = true;
    Object.assign(w.player, { x: p.x - Math.cos(p.aim) * 330, y: p.y - Math.sin(p.aim) * 330 });
    go(w, 2);
    return p.harm.teeth / n;
  };
  assert.ok(each(64) > each(8) * 1.5);
});

test('the run of a charger is told as far as the foot of the wall, and through the gap once the piece has fallen, even while it is told', () => {
  const w = alone(), p = piece(w, 1), [mx, my] = middle(w), def = ENEMIES.charger, foot = RAMPART.outer.r + RAMPART.outer.thick + RAMPART.outer.foot;
  const e = spawnEnemy(w, 'charger', mx + Math.cos(p.aim) * (foot + 200), my + Math.sin(p.aim) * (foot + 200)), end = ({ x2, y2 }) => Math.hypot(x2 - mx, y2 - my);
  Object.assign(e, { dirX: -Math.cos(p.aim), dirY: -Math.sin(p.aim) });
  const hz = tellRun(w, e, def);
  assert.ok(Math.abs(end(hz) - foot) < 12, `${end(hz) - foot}`);
  damageObstacle(w.map, p.wall, 1e9, { source: 'raw' });
  keepTold(w, e, def);
  assert.ok(Math.abs(foot + 200 - end(hz) - def.dashSpeed * def.dashTime) < 1);
});

test('nobody up on the wall is met by a run or a blast at its foot, whoever stands there is', () => {
  const hit = (type, r) => {
    const w = alone(), p = piece(w, 1), [mx, my] = middle(w), at = (d) => ({ x: mx + Math.cos(p.aim) * d, y: my + Math.sin(p.aim) * d });
    Object.assign(w.player, at(r), { mode: 'mech', iframes: 0 });
    const { x, y } = at(type === 'charger' ? r + 40 : RAMPART.outer.r + 110), e = spawnEnemy(w, type, x, y), { hp } = w.player;
    if (type === 'charger') ram(w, e, ENEMIES.charger, 50, 0);
    else impactAt(w, { kind: 'circle', x: e.x, y: e.y, r: 105 }, 50, 0, type);
    return w.player.hp < hp;
  };
  for (const type of ['charger', 'bomber']) {
    assert.ok(!hit(type, RAMPART.outer.r + RAMPART.crown.rail - RAMPART.outer.hh - 2), type);
    assert.ok(hit(type, RAMPART.outer.r + 150), type);
  }
});

test('a strike of the player at the foot of the wall takes a large part of it and never all, the lighter ones less', () => {
  const at = (id) => {
    const w = alone(), p = piece(w, 0), input = emptyInput();
    w.call.loadout.push(id);
    w.call.cooldowns[id] = 0;
    let thrown = false;
    for (let i = 0; i < 22 * 60; i++) {
      Object.assign(w.player, { x: p.x - Math.cos(p.aim) * 330, y: p.y - Math.sin(p.aim) * 330, hp: w.player.maxHp });
      Object.assign(input, { ax: p.x + Math.cos(p.aim) * 60, ay: p.y + Math.sin(p.aim) * 60, codes: !thrown && !w.call.ready ? [...STRIKES[id].code] : [], throwPressed: !!w.call.ready });
      thrown ||= !!w.call.ready;
      watch(w, dt / 2, () => {}, input);
    }
    return 1 - p.wall.hp / p.wall.maxHp;
  };
  const barrage = at('barrage'), strafe = at('strafe');
  assert.ok(barrage > 0.15 && barrage < 0.45, `${barrage}`);
  assert.ok(strafe > 0 && strafe < barrage, `${strafe}`);
});

test('the radio asks for a strike on a colossus only while it burns into the wall, when the mark on it shows', () => {
  const w = alone(), [mx, my] = middle(w), marked = [];
  go(w, RAMPART.cutters.t + 1);
  for (const { e } of w.cutters.list) e.hp = e.maxHp * 100;
  const aside = () => { Object.assign(w.player, { x: mx, y: my + 400 }); };
  go(w, 90, () => { aside(); return w.cutters.list.every((c) => c.shots); });
  for (const { piece: p } of w.cutters.list) wearWall(w, p, 1, p.x, p.y, 'ram');
  go(w, 30, () => { aside(); return w.cutters.list.every((c) => !c.e.burns); });
  assert.ok(w.cutters.list.every((c) => c.shots && !c.e.burns && !c.marked));
  go(w, 2, (ev) => {
    const { x, y } = w.cutters.list[0].e;
    Object.assign(w.player, { x, y: y + 700 });
    if (ev.type === 'giantMarked') marked.push(ev);
  });
  assert.deepEqual(marked, []);
});

test('the strike on a colossus is a gift for the first one alone, and its mark goes once that has been called', () => {
  const w = alone(), [mx, my] = middle(w), marked = [], { strike } = RAMPART.cutters;
  w.call.loadout.push(strike);
  w.call.cooldowns[strike] = 50;
  go(w, RAMPART.cutters.t + 1);
  for (const { e } of w.cutters.list) e.hp = e.maxHp * 100;
  for (const { piece: p } of w.cutters.list) p.wall.hp = p.wall.maxHp = 1e9;
  go(w, 90, (ev) => {
    Object.assign(w.player, { x: mx, y: my - RAMPART.outer.r });
    if (ev.type === 'giantMarked') { marked.push(ev); assert.equal(w.call.cooldowns[strike], 0); assert.ok(markedGiant(w)); w.call.cooldowns[strike] = 3; }
  });
  assert.ok(w.cutters.list.length > 1 && w.cutters.list.every((c) => c.shots));
  assert.equal(marked.length, 1);
  assert.equal(markedGiant(w), null);
});

test('a colossus that comes to a piece that stands leans on it, and is not thrown back again and again', () => {
  const w = alone(), p = piece(w, 1), out = RAMPART.outer.thick + RAMPART.outer.foot + ENEMIES.colossus.radius, [mx, my] = middle(w);
  for (const s of w.sentries) s.dead = true;
  const e = Object.assign(spawnEnemy(w, 'colossus', p.x + Math.cos(p.aim) * (out + 60), p.y + Math.sin(p.aim) * (out + 60)), { hp: 1e9 });
  let last = null, most = 0, least = Infinity;
  go(w, 20, () => {
    Object.assign(e, { cds: { ...e.cds, beam: 9, barrage: 9, summon: 9 } });
    Object.assign(w.player, { x: p.x - Math.cos(p.aim) * 700, y: p.y - Math.sin(p.aim) * 700 });
    if (last) most = Math.max(most, Math.hypot(e.x - last[0], e.y - last[1]));
    last = [e.x, e.y];
    least = Math.min(least, Math.hypot(e.x - mx, e.y - my));
  });
  assert.ok(least < RAMPART.outer.r + out + 5, `it came as far as the wall: ${least - RAMPART.outer.r}`);
  assert.ok(most < 20, `at most ${most} units between two steps`);
});

test('where a piece has fallen, colossi before one that stands go to the hole and up through it, one after another', () => {
  const w = alone(), hole = piece(w, -2), [mx, my] = middle(w), out = RAMPART.outer.thick + RAMPART.outer.foot + ENEMIES.colossus.radius;
  for (const s of w.sentries) s.dead = true;
  wearWall(w, hole, 1, hole.x, hole.y, 'ram');
  const giants = [0, 1].map((k) => { const p = piece(w, k); return Object.assign(spawnEnemy(w, 'colossus', p.x + Math.cos(p.aim) * out, p.y + Math.sin(p.aim) * out), { hp: 1e9 }); }), took = giants.map(() => 0);
  go(w, 40, () => {
    Object.assign(w.player, { x: mx, y: my - RAMPART.inner.r + 200, hp: w.player.maxHp });
    giants.forEach((e, i) => { if (!took[i] && Math.hypot(e.x - mx, e.y - my) < RAMPART.outer.r - 90) took[i] = w.time; });
    return took.every(Boolean);
  });
  assert.ok(took.every(Boolean), `in the yard after ${took} s`);
  assert.ok(piece(w, 0).wall.hp > 0 && piece(w, 1).wall.hp > 0);
});

test('somebody sees where a colossus can be hurt a few seconds after the first round has bounced off one, once', () => {
  const w = alone(), said = [];
  go(w, RAMPART.cutters.t + 1);
  for (const s of w.sentries) s.dead = true;
  w.allies.length = 0;
  go(w, 10, (ev) => said.push([ev.type, w.time]));
  assert.ok(!said.some(([type]) => /shells|weakSpot/.test(type)));
  w.cutters.list[1].e.glanced = true;
  go(w, 12, (ev) => said.push([ev.type, w.time]));
  const at = said.filter(([type]) => /shells|weakSpot/.test(type));
  assert.deepEqual(at.map(([type]) => type), ['shellsBounce', 'weakSpotSeen']);
  assert.ok(Math.abs(at[1][1] - at[0][1] - RAMPART.cutters.glow) < 0.1);
});

test('no two colossi lay their beams on the player at once, and on the first night a beam takes longer to gather', () => {
  const w = alone(), p = piece(w, 0), beams = [];
  for (const s of w.sentries) s.dead = true;
  w.allies.length = 0;
  for (const k of [-0.2, 0, 0.2]) Object.assign(spawnEnemy(w, 'colossus', p.x + k * 2000, p.y - 700), { hp: 1e9, facing: Math.PI / 2 });
  let over = 0;
  go(w, 240, () => {
    Object.assign(w.player, { x: p.x, y: p.y + 30, hp: w.player.maxHp });
    for (const h of w.hazards) if (h.source === 'beam' && h.at === 'player' && !beams.includes(h)) {
      beams.push(h);
      assert.ok(w.time >= over - 1e-6, 'the last one is over');
      over = w.time + h.total + ENEMIES.colossus.beam.time;
      assert.ok(Math.abs(h.total - ENEMIES.colossus.beam.windup * w.mission.warns) < 0.05, `${h.total}`);
    }
  });
  assert.ok(beams.length > 0);
});

test('a piece that the player brings down after the first light falls as at night, and nobody is sent back any more once the night is won', () => {
  const w = alone(), falls = [], after = [];
  Object.assign(w, { cutters: { list: [], next: [], glowAt: null }, time: w.mission.duration });
  go(w, 1);
  assert.ok(w.dawn && w.after);
  const p = piece(w, 1), { rally } = w;
  damageObstacle(w.map, p.wall, p.wall.maxHp * 0.9, { source: 'raw' });
  go(w, 0.1, (ev) => after.push(ev.type));
  assert.ok(after.includes('plateFalls') && !after.includes('wallWorn'));
  damageObstacle(w.map, p.wall, p.wall.maxHp, { source: 'raw' });
  go(w, 0.1, (ev) => { if (ev.type === 'wallBreaks') falls.push(ev); });
  assert.equal(falls.length, 1);
  assert.ok(p.guns.length && p.guns.every((s) => s.dead));
  assert.ok(heightAt(w.map, p.x, p.y) < RAMPART.terrace.outer, 'nobody stands on air');
  assert.equal(w.rally, rally);
});

test('no strike falls on the town or the shelter all night, whatever has become of the wall, but the yard and the land outside are open', () => {
  const w = alone(), [mx, my] = middle(w), [refuge] = w.structures;
  const why = (x, y) => judge(w, 'barrage', { x, y }, 0, 1).why;
  for (const broken of [0, 4]) {
    w.rampart.broken = broken;
    assert.equal(why(mx, my - 100), 'homes');
    assert.equal(judge(w, 'airstrike', refuge, 0, 1).why, 'homes');
    for (const d of [1900, 2100, 2800]) assert.ok(!judge(w, 'barrage', { x: mx, y: my - d }, 0, 1).barred, `${d} north of the middle`);
  }
});

test('a part of the wall comes off each time a third has taken so much more, there and nowhere else', () => {
  const w = alone(), p = piece(w, 1), off = [], side = (i) => (i - 1) * p.wall.hw * 0.66;
  const hurt = (share, i) => damageObstacle(w.map, p.wall, p.wall.maxHp * share, { source: 'raw', x: p.wall.x + Math.cos(p.wall.rot) * side(i), y: p.wall.y + Math.sin(p.wall.rot) * side(i) });
  for (let n = 0; n < 6; n++) {
    hurt(0.08, 0);
    go(w, 0.05, (ev) => { if (ev.type === 'plateFalls') off.push(ev); });
  }
  assert.ok(off.length > 3 && off.every((ev) => ev.id === p.wall.id));
  assert.deepEqual(off.filter((ev) => ev.third === 0).map((ev) => ev.part), RAMPART.wear.sheds.map((_, i) => i).slice(0, p.wall.off[0]));
  const [first, next, last] = p.wall.off;
  assert.ok(first > next && next >= last);
});

test('a piece without a hull falls with its guns and leaves a slope one can walk down and up again', () => {
  const w = alone(), input = emptyInput(), [mx, my] = middle(w), p = w.player, down = [-2, 0, 1];
  let falls = 0;
  for (const k of down) wearWall(w, piece(w, k), 1, piece(w, k).x, piece(w, k).y, 'ram');
  go(w, 0.2, (ev) => { if (ev.type === 'wallBreaks') falls++; });
  assert.equal(falls, down.length);
  for (const q of w.rampart.pieces) {
    assert.equal(!!q.wall.dead, down.includes(q.k), `piece ${q.k}`);
    if (down.includes(q.k)) assert.ok(q.guns.every((s) => s.dead));
  }
  for (const k of down) {
    const a = k * RAMPART.outer.each, spot = (r) => [mx + Math.sin(a) * r, my - Math.cos(a) * r];
    [p.x, p.y] = spot(2180);
    for (const r of [2900, 2180]) {
      const [x, y] = spot(r), there = () => Math.hypot(x - p.x, y - p.y) < 60;
      for (let i = 0; i < 6 * 60 && !there(); i++) {
        Object.assign(input, { mx: (x - p.x) / Math.hypot(x - p.x, y - p.y), my: (y - p.y) / Math.hypot(x - p.x, y - p.y) });
        w.enemies.length = w.bigEnemies.length = 0;
        watch(w, dt / 2, () => {}, input);
      }
      assert.ok(there(), `piece ${k}, ${r > 2500 ? 'out' : 'back'}`);
    }
  }
});

test('at dawn the near half of the swarm still comes and the rest turns back over the horizon', () => {
  const w = night(1);
  w.time = w.mission.duration - 40;
  watch(w, 41, () => {});
  assert.ok(w.dawn);
  const { tide } = w, i = tide.home.findIndex((gone, k) => gone && tide.alive[k]), far = () => Math.hypot(...['x', 'y'].map((c) => tide[`${c}0`][i] + tide[`u${c}`][i] * (tide.clock - tide.born[i]) - w.map.plateau[c]));
  assert.ok(i >= 0 && w.dawn.left > w.enemies.length * 0.5);
  const was = far();
  watch(w, 4);
  assert.ok(far() > was);
});

test('the garrison falls back step by step to the shelter, and the night is lost with that, after the first light as well', () => {
  const steps = [], w = night(1), [refuge] = w.structures;
  w.rampart.flood.length = 0;
  for (const k of [2, 0, -1, 1]) {
    wearWall(w, piece(w, k), 1, piece(w, k).x, piece(w, k).y, 'ram');
    watch(w, 1, (ev) => { if (['wallBreaks', 'yardFalls', 'innerFalls'].includes(ev.type)) steps.push(ev.type); });
  }
  assert.deepEqual(steps, ['wallBreaks', 'wallBreaks', 'wallBreaks', 'yardFalls', 'wallBreaks', 'innerFalls']);
  assert.ok(Math.hypot(w.rally[0] - refuge.x, w.rally[1] - refuge.y) < 300);
  assert.ok([...w.rampart.pieces.flatMap((p) => p.guns), ...w.rampart.inner].every((s) => (s.kind === 'siege' && s.end !== 'felled' ? !s.dead && s.alone : s.dead)), 'only the great guns hold on');
  w.time = w.mission.duration;
  spawnEnemy(w, 'mite', refuge.x, refuge.y - 1200);
  watch(w, 0.1);
  assert.ok(w.dawn && w.status === 'running');
  refuge.guard = Infinity;
  damageStructure(w, refuge, refuge.hp);
  watch(w, 0.1);
  assert.equal(w.status, 'lost');
});

test('nobody of ours stands alone out on the plain on either night: the swarm would turn aside to them', () => {
  for (const id of [1, 7]) for (const seed of [3, 4, 7]) assert.deepEqual(createWorld(id, { seed }).map.emplacements, [], `night ${id}, seed ${seed}`);
});

test('on the last night nothing is left to do beside the fight, and no lamp shines on the base from before it', () => {
  const w = createWorld(7, { seed: 3 });
  assert.deepEqual([w.sides, w.map.caches, w.bases, w.map.decor.filter((d) => d.kind === 'floodmast')], [[], [], [], []]);
});
