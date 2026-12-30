// The guns that people have mounted (sim/combat/plates.ts, sim/siegeguns.ts, sim/director/mounts.ts): their plates, what the great ones fire at, and what becomes of them from the first night to the last.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Compiler } from 'inkjs/compiler/Compiler';
import { ALLY_AI, DEFENCE, EMPLACEMENTS, ENEMIES, ENEMY_AI, RAMPART, STRIKES, STRIKE_RULES, VISUALS, TURRETS } from '../src/config/index.ts';
import { angleDiff } from '../src/core/math.ts';
import { damageSentry, hullOf } from '../src/sim/combat.ts';
import { missionResult } from '../src/sim/director.ts';
import { giveUpGuns } from '../src/sim/director/mounts.ts';
import { spawnEnemy } from '../src/sim/enemies.ts';
import { drawMark } from '../src/sim/enemies/marks.ts';
import { covers, footOf } from '../src/sim/front.ts';
import { addSentry, callSentry } from '../src/sim/sentries.ts';
import { addStation } from '../src/sim/supply.ts';
import { wearWall } from '../src/sim/director/wallwear.ts';
import { heightAt } from '../src/sim/terrain.ts';
import { createWorld } from '../src/sim/world.ts';
import { applyMissionResult, missionModsFromStory } from '../src/story/consequences.ts';
import { createStory } from '../src/story/story.ts';
import { LANGUAGES, language, setLanguage } from '../src/text/index.ts';
import { dt, watch } from './lib/battle.mjs';

const { siege } = DEFENCE.turrets, UP = -Math.PI / 2, GREAT = { ...siege, hp: 8000 };

/** The plain before Reedwater on the last night with nothing on it but what a test puts there: one great gun in the open that looks north. */
function range(opts) {
  const w = createWorld(7, { seed: 5, giant: false, ...opts });
  w.finale.over = true;
  w.allies.length = w.sentries.length = w.enemies.length = 0;
  w.gunsAwake = true;
  Object.assign(w.player, { x: 300, y: 7000 });
  return { w, gun: addSentry(w, GREAT, 2700, 3000, { aim: UP, town: true }) };
}
/** One that stands where it is put. */
function stands(w, type, x, y) {
  const e = spawnEnemy(w, type, x, y);
  return Object.assign(e, { hp: 1e9, maxHp: 1e9, slow: 0, spot: [x, y] });
}
/** `seconds` go by; nobody moves and nobody strikes. Returns the events of these types. */
function shots(w, seconds, ...types) {
  const seen = [];
  for (let t = 0; t < seconds; t += dt) {
    for (const e of w.enemies) Object.assign(e, { x: e.spot[0], y: e.spot[1], vx: 0, vy: 0, cd: 9, cds: Object.fromEntries(Object.keys(e.cds ?? {}).map((k) => [k, 9])) });
    watch(w, dt / 2, (ev) => { if (types.includes(ev.type)) seen.push(ev); });
  }
  return seen;
}

test('a blow falls on the plate that faces it, then on the next one round, and on the gun only once none stands', () => {
  const { w, gun: s } = range(), from = { x: s.x + 200, y: s.y - 500 }, whole = hullOf(s);
  assert.equal(s.plates.length, siege.plates.n);
  assert.equal(whole.maxHp, GREAT.hp, 'they are part of its hull');
  damageSentry(w, s, s.plateHp * 0.6, false, from);
  const hit = s.plates.find((p) => p.hp < s.plateHp);
  assert.ok(Math.abs(angleDiff(s.aim + hit.a, Math.atan2(-500, 200))) < 0.5 && s.hp === s.maxHp);
  damageSentry(w, s, s.plateHp, false, from);
  const [fell] = w.events.drain().filter((ev) => ev.type === 'gunPlate');
  assert.deepEqual([hit.hp, fell.id, fell.left], [0, s.id, siege.plates.n - 1]);
  assert.ok(Math.abs(angleDiff(s.plates.find((p) => p.hp > 0 && p.hp < s.plateHp).a, hit.a)) < 1, 'its neighbour takes the rest');
  damageSentry(w, s, GREAT.hp * siege.plates.share - s.plateHp * 1.6 + 100, false, from);
  assert.ok(s.plates.every((p) => p.hp === 0) && Math.abs(s.maxHp - s.hp - 100) < 1e-6 && !s.dead);
  damageSentry(w, s, s.hp, false, from);
  assert.ok(s.dead && s.end === 'lost');
});

test('a station mends a plate that still stands, never one that has fallen', () => {
  const { w, gun: s } = range();
  Object.assign(s.plates[0], { hp: 0 });
  Object.assign(s.plates[1], { hp: 10 });
  addStation(w, { ...STRIKES.resupply, dome: null }, s.x + 60, s.y + 60);
  watch(w, 5);
  assert.ok(s.plates[0].hp === 0 && s.plates[1].hp > 10);
});

test('a turret that the player called has no plates and turns all the way round', () => {
  const { w } = range(), s = callSentry(w, TURRETS.gun, 1000, 1000, UP);
  assert.ok(!s.plates.length && covers(s, 1000, 2000));
});

test('a great gun fires at the nearest large one in its front, and at the crowd where there is none', () => {
  const { w, gun: s } = range();
  const far = stands(w, 'colossus', 2700, 1000), near = stands(w, 'colossus', 1500, 2300), side = stands(w, 'colossus', 3000, 3400);
  for (let i = 0; i < 30; i++) stands(w, 'mite', 2700 + (i % 6) * 20, 2300 + i * 4);
  assert.ok(!covers(s, side.x, side.y) && covers(s, near.x, near.y) && covers(s, far.x, far.y));
  let fired = shots(w, 20, 'sentryShot');
  assert.ok(fired.length >= 2 && fired.every((ev) => Math.hypot(ev.tx - near.x, ev.ty - near.y) < 200), 'the nearest one, not the one behind it');
  for (const e of [far, near]) e.dead = true;
  fired = shots(w, 20, 'sentryShot').slice(1);
  assert.ok(fired.length >= 1 && fired.every((ev) => ev.ty < 2700), 'the crowd');
});

test('of a crowd at the foot of the wall and one as large far off it takes the far one, and the near one when there is no other; a giant goes before both, wherever it stands', () => {
  const lands = (...at) => { // how far off the first shot is meant for
    const { w, gun: { y } } = range();
    for (const [type, off] of at) for (let i = 0; i < (type === 'mite' ? 30 : 1); i++) stands(w, type, 2640 + (i % 6) * 20, y - off + i * 2);
    return y - shots(w, 12, 'sentryShot')[0].ty;
  };
  const near = ['mite', 700], far = ['mite', 1900], ram = ['charger', 650];
  assert.ok(lands(near, ram, far) > 1600);
  assert.ok(lands(near, ram) < 900);
  assert.ok(Math.abs(lands(near, far, ['colossus', 1000]) - 1000) < 200);
});

test('on the last night the great guns wake as the first giant sets off on the horizon, and fire at it as far as they reach', () => {
  const w = createWorld(7, { seed: 3 }), fired = [], woke = [];
  watch(w, 26);
  assert.ok(!w.gunsAwake, 'nothing large is about yet');
  watch(w, 20, (ev) => {
    if (ev.type === 'gunsWake') woke.push(w.time);
    if (ev.type === 'sentryShot' && ev.kind === 'siege') fired.push(Math.hypot(ev.tx - ev.x, ev.ty - ev.y));
  });
  const first = w.bigEnemies.find((e) => e.type === 'colossus');
  assert.equal(woke.length, 1);
  assert.ok(first && Math.max(...fired) > 4000 && fired.every((d) => d < siege.reach[1] * (1 + siege.spread * 2)), `${Math.max(...fired) | 0}`);
});

test('it never fires so near that its own blast would reach it, at a large one no more than at a crowd', () => {
  const { w, gun: s } = range();
  assert.ok(siege.reach[0] > siege.splash + s.radius);
  stands(w, 'colossus', 2700, 3000 - siege.reach[0] + 30);
  for (let i = 0; i < 20; i++) stands(w, 'mite', 2600 + i * 10, 2750);
  assert.equal(shots(w, 15, 'sentryShot').length, 0);
});

test('its shell strikes one of them whole and bursts around it, now and then on the weak point, and every six seconds, slower once it is nearly gone, from one barrel and then the other', () => {
  const { w, gun } = range(), big = stands(w, 'colossus', 2700, 1900), by = stands(w, 'charger', 2700 + ENEMIES.colossus.radius + 90, 1900);
  big.facing = UP; // its back is to the gun: the weak point can be reached
  const hits = shots(w, 180, 'siegeHit', 'sentryShot'), n = hits.filter((ev) => ev.type === 'sentryShot').length, landed = hits.filter((ev) => ev.type === 'siegeHit');
  assert.ok(n >= 26 && n <= 33, `${n}`);
  assert.ok(landed.length > n * 0.7 && landed.every((ev) => ev.id === big.id));
  const sides = hits.filter((ev) => ev.type === 'sentryShot').map((ev) => ev.side);
  assert.ok(sides.every((side, i) => !i || side === -sides[i - 1]));
  const weak = landed.filter((ev) => ev.weak).length;
  assert.ok(weak > 0 && weak < landed.length * 0.7, `${weak} of ${landed.length}, by chance ${ALLY_AI.weakAim}`);
  assert.ok(1e9 - big.hp > landed.length * siege.damage * 0.5 && by.hp < 1e9 && 1e9 - by.hp < landed.length * siege.blast * 1.01);
  gun.hp = gun.maxHp * 0.3;
  const slow = shots(w, 180, 'sentryShot').length;
  assert.ok(slow >= 19 && slow <= 25, `${slow}`);
});

test('its barrel points along the way its shell sets out on, whether the mark is low or tall, near, far or walking, and stays so after the shot', () => {
  const { gravity, muzzle: { up, ahead, beside } } = siege, { scale, axis, tip } = VISUALS.sentries.siege;
  assert.ok(Math.abs(up - axis * scale) + Math.abs(ahead - tip * scale) + Math.abs(beside - VISUALS.sentries.apart * scale) < 0.1, 'the muzzle is where it is drawn');
  for (const [type, x, y, walks] of [['colossus', 2100, 1300, 0], ['mite', 2900, 2200, 0], ['colossus', 1600, 1900, 46], ['mite', 3300, 500, 0]]) {
    const { w, gun: s } = range(), e = stands(w, type, x, y);
    e.hp = e.maxHp = 1e9;
    s.up = 58;
    let n = 0;
    for (let t = 0; t < 25; t += dt) {
      Object.assign(e, { hp: 1e9, x: e.spot[0] + walks * t, y: e.spot[1], vx: walks, vy: 0, cd: 9, cds: {} });
      watch(w, dt / 2, (ev) => {
        if (ev.type !== 'sentryShot') return;
        n++;
        const c = Math.cos(ev.aim), a = Math.sin(ev.aim), d = ahead * Math.cos(ev.pitch), mx = ev.x + c * d - a * beside * ev.side, my = ev.y + a * d + c * beside * ev.side, foot = heightAt(w.map, s.x, s.y) + s.up;
        const vx = (ev.tx - mx) / ev.delay, vy = (ev.ty - my) / ev.delay, vz = (heightAt(w.map, ev.tx, ev.ty) + ev.high - foot - up - ahead * Math.sin(ev.pitch)) / ev.delay + (gravity * ev.delay) / 2;
        assert.ok(Math.abs(angleDiff(ev.aim, Math.atan2(vy, vx))) < siege.spread * 1.6, `${type} ${angleDiff(ev.aim, Math.atan2(vy, vx))}`);
        assert.ok(Math.abs(ev.pitch - Math.atan2(vz, Math.hypot(vx, vy))) < 0.03, `${type} ${ev.pitch} ${Math.atan2(vz, Math.hypot(vx, vy))}`);
        const flown = ev.delay * walks;
        assert.ok(Math.hypot(ev.tx - e.x - flown, ev.ty - e.y) < ENEMIES[type].radius * 0.6 + siege.spread * 2600 * 1.5, 'it meets one that walks');
      });
    }
    assert.ok(n >= (type === 'mite' ? 1 : 3), `${type}: ${n}`); // at dawn the small ones are gone
  }
});

test('the small guns stand on bastions out before the wall with nothing of it under their barrels, fire at what is some way off, leave alone what is right below, and fire through no wall', () => {
  for (const [id, n] of [[1, 20], [7, 30]]) {
    const w = createWorld(id, { seed: 5, giant: false }), middle = [RAMPART.middle[0] * w.arena.w, RAMPART.middle[1] * w.arena.h], small = w.sentries.filter((s) => s.brow);
    assert.ok(small.length >= n, `${small.length}`);
    w.enemies.length = w.allies.length = 0;
    for (const s of small) {
      const out = Math.hypot(s.x - middle[0], s.y - middle[1]), inner = out < RAMPART.inner.r + 100, wall = inner ? RAMPART.inner : RAMPART.outer;
      assert.ok(out > wall.r + 45, 'out before the brow and its ribs');
      assert.ok(Math.abs(footOf(w, s) - RAMPART.terrace[inner ? 'inner' : 'outer'] - RAMPART.parapet - RAMPART.turrets.bastion.over) < 0.1, 'as high as the parapet');
    }
    const one = small.find((s) => s.kind === 'turret' && footOf(w, s) < 0), at = (out, beside) => [one.x + Math.cos(one.front) * out - Math.sin(one.front) * beside, one.y + Math.sin(one.front) * out + Math.cos(one.front) * beside];
    const fires = (x, y) => {
      for (const e of w.enemies) e.dead = true;
      w.sentries = [Object.assign(one, { target: null, look: 0, cd: 0, aim: one.front, hp: one.maxHp })];
      const mite = stands(w, 'mite', x, y);
      let n = 0;
      for (let t = 0; t < 3; t += dt) {
        w.enemies = [Object.assign(mite, { hp: 1e9, x, y, vx: 0, vy: 0, cd: 9 })];
        watch(w, dt / 2, (ev) => { n += ev.type === 'sentryShot' && ev.id === one.id; });
      }
      return n > 0;
    };
    assert.ok(fires(...at(760, 0)) && fires(...at(640, 0)) && fires(...at(560, 400)), 'far out, and to the side');
    assert.ok(!fires(...at(250, 0)) && !fires(...at(20, 300)), 'not steeply down, nor along the wall');
  }
  const { w } = range(), behind = addSentry(w, { ...DEFENCE.turrets.gun }, 2700, 3000, { aim: UP, town: true }), mite = stands(w, 'mite', 2700, 2700);
  assert.ok(shots(w, 1.8, 'sentryShot').some((ev) => ev.id === behind.id));
  behind.walls = [{ x: 2700, y: 2850, rot: 0, hw: 60, hh: 10, base: heightAt(w.map, 2700, 2850), height: 80 }];
  assert.ok(!shots(w, 1.8, 'sentryShot').some((ev) => ev.id === behind.id) && !mite.dead, 'a wall between them');
});

test('at every bearing and height it can aim at, the barrels of a gun pass between and over the plates around it', () => {
  const V = VISUALS.sentries, half = { siege: V.apart + 0.4, turret: V.apart + 0.4, gun: V.barrel.spread + 0.1 };
  for (const [kind, def, low] of [['siege', siege, siege.pitch[0]], ['turret', EMPLACEMENTS.turret, STRIKE_RULES.sentry.turret.tilt[0]], ['gun', DEFENCE.turrets.gun, STRIKE_RULES.sentry.tilt[0]]]) {
    const { w } = range(), s = addSentry(w, def, 2000, 3000, { aim: 1, town: true }), { out } = V.plates[kind], wide = def.plates.over / def.plates.n;
    for (const p of s.plates) assert.ok(Math.abs(angleDiff(p.a, 0)) - wide / 2 > Math.asin(half[kind] / out) - 1e-6, `${kind}: ${p.a}`);
    assert.ok(low >= -0.6 && s.plates.length % 2 === 0);
  }
});

test('every gun that people mount has a name in both languages', () => {
  const was = language;
  for (const id of Object.keys(LANGUAGES)) {
    setLanguage(id);
    for (const def of [...Object.values(DEFENCE.turrets), EMPLACEMENTS.turret, EMPLACEMENTS.gun]) assert.ok(def.name, id);
    for (const night of [1, 7]) for (const s of createWorld(night, { seed: 5, giant: false }).sentries) assert.ok(s.def.name, `${night} ${s.kind}`);
  }
  setLanguage(was);
});

test('a great gun of a line that was given up fires on until the swarm has it, which gets at its back now', () => {
  const w = createWorld(7, { seed: 3, giant: false }), [{ great }] = w.finale.rings, [s] = great, was = hullOf(s).hp;
  giveUpGuns(great);
  assert.ok(great.every((g) => !g.dead && g.alone));
  for (let i = 0; i < 25; i++) spawnEnemy(w, 'mite', s.x + Math.cos(s.aim + Math.PI) * 60 + i, s.y + Math.sin(s.aim + Math.PI) * 60);
  watch(w, 12);
  assert.ok(hullOf(s).hp < was);
});

test('a giant has beams for the guns, the player and their allies on both nights, and for the walls while they are whole', () => {
  for (const id of [1, 7]) {
    const w = createWorld(id, { seed: 4, giant: false }), gun = w.sentries.find((s) => s.kind === 'siege' && s.x < w.arena.w / 2), out = (r) => [gun.x + Math.cos(gun.front) * r, gun.y + Math.sin(gun.front) * r];
    const e = spawnEnemy(w, 'colossus', ...out(420));
    e.facing = gun.front + Math.PI;
    [w.player.x, w.player.y] = out(200);
    w.player.mode = 'mech';
    w.allies.length = 0;
    w.allies.push({ x: gun.x, y: gun.y + 60, dead: false });
    const n = {};
    for (let i = 0; i < 400; i++) { const { kind } = drawMark(w, e, 100, 1100); n[kind] = (n[kind] ?? 0) + 1; }
    const kinds = Object.keys(n).sort();
    assert.deepEqual(kinds, ['ally', 'player', 'sentry', ...(id === 1 ? ['wall'] : [])], `night ${id}`);
    assert.ok(Object.values(n).every((k) => k > 400 * Math.min(...Object.values(ENEMY_AI.marks.share)) * 0.6 && k < 280), JSON.stringify(n));
  }
});

test('what the first night cost stands again on the last, patched, with less of a hull and gaps in its plates; without a memory of it some of them do', () => {
  const first = createWorld(1, { seed: 7 }), { hull, gaps, usual } = RAMPART.patched;
  const [gun] = first.rampart.pieces.find((p) => p.k === 4).guns;
  damageSentry(first, gun, 1e6);
  watch(first, 0.1);
  const { gunsLost } = missionResult(first);
  assert.deepEqual(gunsLost, [gun.post]);

  const greats = (mods) => createWorld(7, { seed: 7, ...(mods && { mods }) }).sentries.filter((s) => s.kind === 'siege'), last = greats({ gunsLost }), all = first.map.anchors.guns.length;
  assert.equal(last.length, all, 'nobody gives one up');
  assert.deepEqual(last.filter((s) => s.patched).map((s) => s.post), [gun.post]);
  const patched = last.find((s) => s.patched), whole = last.find((s) => !s.patched);
  assert.equal(hullOf(patched).maxHp, hullOf(whole).maxHp * hull);
  assert.deepEqual(patched.plates.flatMap((p, i) => (p.hp ? [] : [i])), gaps);
  assert.deepEqual(greats().filter((s) => s.patched).map((s) => s.post).sort(), [...usual].sort());
  assert.ok(greats({ gunsLost: [] }).every((s) => !s.patched));
});

test('the story remembers them from the first night on', () => {
  const ink = fs.readFileSync(new URL('../src/text/ko/story.ink', import.meta.url), 'utf8'), json = new Compiler(ink).Compile().ToJson(), result = { won: true, time: 282, structures: [], bonus: null };
  const after = (gunsLost) => { const st = createStory(json); applyMissionResult(1, st, { ...result, gunsLost }); const again = createStory(json); again.load(st.save()); return again; };
  const of = (st) => missionModsFromStory(7, st).gunsLost;
  assert.deepEqual(of(after(['great:0:2', 'small:0:2:1'])), ['great:0:2', 'small:0:2:1']);
  assert.deepEqual(of(after([])), []);
});

test('a gun goes down with the wall it stands on', () => {
  const w = createWorld(1, { seed: 7 }), p = w.rampart.pieces.find((o) => o.k === 2), ends = [];
  wearWall(w, p, 1, p.x, p.y, 'ram');
  watch(w, 0.2, (ev) => { if (ev.type === 'sentryEnd') ends.push(ev.cause); });
  assert.ok(ends.length && ends.every((c) => c === 'felled'));
});
