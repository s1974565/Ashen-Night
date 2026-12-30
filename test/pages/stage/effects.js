// Scenarios for effects (render/effects): strikes and hits on flat ground, and a breaking, burning, wet world on the sample map.
import { ENEMIES, STRIKES, OBSTACLE_SHAPES, SURFACE_ID, TURRETS } from '../../../src/config/index.js';
import { killEnemy } from '../../../src/sim/combat.js';
import { wearDome } from '../../../src/sim/domes.js';
import { planSalvo } from '../../../src/sim/salvo.js';
import { addSentry } from '../../../src/sim/sentries.js';
import { addStation } from '../../../src/sim/supply.js';
import { number } from '../../lib/scene.js';
import { SOUTH, NORTH } from './director.js';

const T0 = 0.4; // when staged events start: ?t= picks the moment after it
const CRAWL = 0.05; // drift of machines that should stay in the picture
const jitter = (width) => (Math.random() - 0.5) * width;

const beacon = (S, id, at, timer, more) => {
  const [x, y] = S.ahead(...at);
  S.world.beacons.push({ id, x, y, landed: true, timer, t: 2, dirX: 0, dirY: -1, ...more });
};
/** A telegraphed circle, thrown from `from` when given. */
const circle = (S, at, r, t, total, source, { from, ...more } = {}) => {
  const [x, y] = S.ahead(...at), [ox, oy] = from ? S.ahead(...from) : [];
  S.world.hazards.push({ kind: 'circle', x, y, r, t, total, ox, oy, source, ...more });
};
const line = (S, from, to, w, t, total, source, more) => {
  const [x, y] = S.ahead(...from), [x2, y2] = S.ahead(...to);
  S.world.hazards.push({ kind: 'line', x, y, x2, y2, w, t, total, source, ...more });
};
/** The foot of a beam. */
const spotAt = (S, at) => { const [x, y] = S.ahead(...at); return { x, y, z: 0 }; };

/** Effects in front of the player on the flat map; what has to be seen fresh is timed back from the end. */
const ON_FLAT = {
  booms(S) {
    S.watch();
    [0.05, 0.15, 0.35, 0.8, 1.6].forEach((age, i) => {
      const [x, y] = S.ahead(350, -240 + i * 120);
      S.at(S.duration - age, () => S.boom(x, y, 85));
      S.label(`${age} s`, { x, y });
    });
    ['mite', 'beetle', 'charger', 'brood'].forEach((type, i) => {
      const e = S.enemy(type, S.ahead(190, -200 + i * 130));
      S.at(S.duration - 0.1 - i * 0.25, () => killEnemy(S.world, e, 'player'));
    });
    S.sendAt(S.duration - 0.3, 'impact', ...S.ahead(200, 250), { r: 72, source: 'spit' });
  },
  telegraphs(S) {
    S.watch(-0.2);
    line(S, [400, -180], [120, -40], 46, 0.4, 0.95, 'charge', { visualOnly: true });
    S.enemy('charger', S.ahead(400, -180), { state: 'windup', facing: Math.atan2(280, 140) });
    circle(S, [240, 80], 72, 0.5, 1.15, 'spit', { from: [600, 250] });
    circle(S, [120, 160], 60, 0.9, 1.15, 'spit', { from: [500, 300] });
    circle(S, [200, -100], 110, 0.3, 1.4, 'slam', { big: true });
    line(S, [700, 300], [200, 150], 60, 0, 1.3, 'beam', { firing: true, active: 1, spot: spotAt(S, [350, 195]) });
    S.enemy('colossus', S.ahead(740, 300), { facing: Math.atan2(500, -150), state: 'beam' });
    for (let i = 0; i < 8; i++) {
      const [x, y] = S.ahead(400 - i * 20, i * 30);
      S.world.enemyShots.push({ x, y, z: 14, vx: -20, vy: 420, kind: 'bolt' });
    }
  },
  strikes(S) {
    const { duration } = S;
    S.watch(-0.14);
    beacon(S, 'barrage', [450, -120], 1);
    beacon(S, 'cluster', [250, 150], 1.5, { dirX: 0.3, dirY: -0.95 });
    beacon(S, 'sentry', [200, -240], 0.5);
    beacon(S, 'resupply', [150, 300], 2, { landed: false, t: 0.3 });
    for (let i = 0; i < 8; i++) S.at(duration * (0.4 + i * 0.08), () => S.boom(...S.ahead(600 + i * 20, -100 + i * 50), 85));
    S.sendAt(duration - 0.25, 'rail', ...S.ahead(550, 250), { id: 'railgun' });
    const [x0, y0] = S.ahead(700, -600), [x1, y1] = S.ahead(600, 700);
    S.sendAt(duration - 0.8, 'jet', x0, y0, { id: 'strafe', pass: 0, top: 900, x0, y0, x1, y1, dur: 1.6, lead: 0 });
    for (let i = 0; i < 5; i++) S.sendAt(duration - 0.3 + i * 0.05, 'strafe', ...S.ahead(600, -50 + i * 30), { id: 'strafe' });
    S.sendAt(duration - 0.3, 'emp', ...S.ahead(450, -350), { id: 'emp', r: 200 });
    S.at(duration - 0.05, () => S.boom(...S.ahead(450, 100), 140));
  },
  /** The rail gun on a giant ?far= ahead: its three shots, ?wait= s before the first. */
  rail(S) {
    const far = number('far', 900), e = S.enemy('massif', S.ahead(far), { vx: 0, vy: 0 }), def = STRIKES.railgun, wait = number('wait', 0.7);
    const { height: h, radius: r } = ENEMIES.massif, b = { id: 'railgun', x: e.x, y: e.y, landed: true, timer: wait, t: 2, dirX: 0, dirY: -1, prey: e, fired: 0 };
    S.look([S.p.x, 44, S.p.y], [S.p.x, number('at', 420), S.p.y - far]);
    S.world.beacons.push(b);
    S.each((time) => {
      b.timer = wait - time;
      if (b.fired >= def.shots || b.timer + b.fired * def.gap > 0) return;
      S.send('rail', e.x, e.y, { id: 'railgun', n: b.fired++, h, r });
      S.send('explosion', e.x, e.y, { radius: def.radius, source: 'railgun' });
      if (b.fired === def.shots) S.world.beacons.length = 0;
    });
  },
  /** Three pods of a squad: one landed, one landing, one in the air. */
  squaddrop(S) {
    S.watch(-0.05);
    const [x, y] = S.ahead(260), pods = [[-60, 0, 0], [60, 20, 0.45], [0, -70, 0.9]].map(([dx, dy, after]) => ({ x: x + dx, y: y + dy, after }));
    const b = { id: 'squad', x, y, landed: true, timer: 0.4, t: 2, dirX: 0, dirY: -1, pods };
    S.world.beacons.push(b);
    S.each((time, dt) => { b.timer -= dt; });
    for (const pod of pods) S.sendAt(0.4 + pod.after, 'pod', pod.x, pod.y, { id: 'squad' });
  },
  /** The station from orbit under its dome, allies and a turret in it and the swarm at its foot: ?left= of its hull, ?beam=1 with a colossus that burns into it. */
  dome(S) {
    S.watch(-0.12);
    const [x, y] = S.ahead(number('far', 420), 0), { world } = S, left = number('left', 1);
    addStation(world, STRIKES.resupply, x, y);
    world.pickups[0].life *= 0.5; // long up
    const [dome] = world.domes;
    dome.hp = dome.maxHp * left;
    for (let i = 0; i < 10; i++) S.ally(i % 5 ? 'trooper' : 'walker', [x + Math.cos(i * 0.63) * 130, y + Math.sin(i * 0.63) * 130], { overcharge: 9 });
    Object.assign(addSentry(world, TURRETS.gun, x + 40, y - 60), { overcharge: 9 });
    for (let i = 0; i < 90; i++) S.enemy(i % 9 ? 'mite' : 'beetle', [x + Math.cos(i * 0.07) * (dome.r + 16 + (i % 4) * 22), y + Math.sin(i * 0.07) * (dome.r + 16 + (i % 4) * 22)], {});
    for (let i = 0; i < 20; i++) S.at(S.duration * (0.3 + i * 0.03), () => wearDome(world, dome, 60, x - dome.r * Math.cos(i), y - dome.r * Math.sin(i) * 0.4, dome.ground + 60));
    if (!number('beam', 0)) return;
    const e = S.enemy('colossus', [x + 900, y], {});
    world.hazards.push({ kind: 'line', x: x + 400, y, x2: x - 300, y2: y, w: 72, t: 0, total: 1, active: 9, lasts: 9, runs: true, firing: true, owner: e, source: 'beam', spot: { x: x + 200, y, z: 0 }, stop: { dome, x: x + dome.r * 0.8, y, z: dome.ground + dome.h * 0.6 } });
  },
  /** The sunlance on a massif: it goes into the middle of its body. ?far= */
  lance(S) {
    const e = S.enemy('massif', S.ahead(number('far', 1500)), { vx: 0, vy: 0 });
    S.watch(number('pitch', 0.3));
    S.world.fields.push({ id: 'sunlance', def: STRIKES.sunlance, x: e.x, y: e.y, prey: e, t: 2 });
  },
  fields(S) {
    S.watch(-0.12);
    for (const [id, at] of [['emp', [600, -350]], ['napalm', [550, 0]], ['sunlance', [650, 300]]]) {
      const [x, y] = S.ahead(...at);
      const def = STRIKES[id] || { kind: id, radius: 150, life: 8 };
      S.world.fields.push({ id, def, x, y, t: 2, pools: def.kind === 'fire' ? planSalvo(S.world.rng, { x, y }, def) : null });
    }
    for (const at of [[620, -380], [570, -320], [570, 0], [1000, -10], [980, 50]]) S.enemy('mite', S.ahead(...at), { stun: at[0] > 900 ? 1 : 0 });
  },
  /** A pack under sustained fire from the player, a sentry and allies; hits on a wall, kills. */
  hits(S) {
    const { duration } = S;
    S.watch();
    const pack = [['beetle', 170, -40], ['charger', 200, 60], ['mite', 140, -100], ['spitter', 150, 120], ['mite', 120, 10]].map(([type, ...at]) => S.enemy(type, S.ahead(...at)));
    for (let i = 0; i < 90; i++) {
      const e = pack[i % pack.length], crit = i % 5 === 0;
      S.at(duration - 1.5 + i / 60, () => S.send('hit', e.x + jitter(16), e.y + 6, { z: 10, owner: ['player', 'player', 'sentry', 'ally'][i % 4], crit }));
    }
    for (let i = 0; i < 20; i++) S.at(duration - 1 + i * 0.05, () => S.send('hit', ...S.ahead(100, -165 + jitter(30)), { wall: true }));
    [['charger', 250, 60, 0.6], ['mite', 220, -70, 0.25], ['brood', 220, 150, 0.1]].forEach(([type, far, side, before]) => {
      const e = S.enemy(type, S.ahead(far, side));
      S.at(duration - before, () => killEnemy(S.world, e, 'player'));
    });
    const [x, y] = S.ahead(70, 150);
    S.world.sentries.push({ id: 900, x, y, kind: 'gun', aim: -2.2, life: 20, maxLife: 40, spin: 1, firing: true, def: TURRETS.gun });
    for (let i = 0; i < 6; i++) S.sendAt(duration - 0.3 + i * 0.05, 'sentryShot', x, y, { aim: -2.2, kind: 'gun' });
  },
  /** Huge blasts: an airstrike bomb, a railgun shot and a colossus dying, staggered so all read at once. */
  big(S) {
    const { duration } = S, colossus = S.enemy('colossus', S.ahead(650, 250));
    S.watch(-0.02);
    S.at(duration - 1.4, () => killEnemy(S.world, colossus, 'strike'));
    S.at(duration - 0.9, () => S.boom(...S.ahead(600, -240), 160, 'airstrike'));
    S.sendAt(duration - 0.35, 'rail', ...S.ahead(550), { id: 'railgun' });
    S.at(duration - 0.35, () => S.boom(...S.ahead(550), 60, 'railgun'));
  },
  /** The player's rounds striking each surface, tracers from the muzzles, enemy hits with ichor and crits. */
  impacts(S) {
    S.watch(-0.3, { eye: 44 });
    SURFACES.forEach((name, i) => {
      const [x, y] = S.ahead(130, STRIP * (i - (SURFACES.length - 1) / 2));
      S.label(name, { x, y: y - 40 });
      for (let k = 0; k < 7; k++) S.sendAt(T0 + 0.6 + k * 0.09 + i * 0.01, 'hit', x + jitter(12), y + jitter(30), { z: 0, ground: true });
    });
    const machines = ['beetle', 'mite', 'charger'].map((type, i) => S.enemy(type, S.ahead(240, -60 + i * 60)));
    for (let k = 0; k < 30; k++) {
      const e = machines[k % 3];
      S.at(T0 + 0.5 + k * 0.03, () => S.send('hit', e.x + jitter(10), e.y + 8, { z: 10, owner: 'player', crit: k % 5 === 0 }));
    }
    for (let i = 0; i < 18; i++) { // rounds in flight from the twin muzzles toward the crosshair
      const [mx, my] = S.ahead(32, i % 2 ? 12 : -12), [tx, ty] = S.ahead(140, jitter(30)), f = 0.15 + (i / 18) * 0.8;
      const d = [tx - mx, ty - my, -34], speed = 1500 / Math.hypot(...d);
      S.world.bullets.push({ x: mx + d[0] * f, y: my + d[1] * f, z: 34 + d[2] * f, vx: d[0] * speed, vy: d[1] * speed, vz: d[2] * speed, owner: 'player' });
    }
  },
  /** Footprints on every surface. */
  steps(S) {
    S.watch(-0.32);
    SURFACES.forEach((name, i) => {
      const [x, y] = S.ahead(130, STRIP * (i - (SURFACES.length - 1) / 2));
      S.label(name, { x, y: y - 50 });
      for (let k = 0; k < 4; k++) S.sendAt(T0 + k * 0.32 + i * 0.03, 'footstep', x, y + 30 - k * 26, { mode: 'mech' });
    });
  },
  /** The extraction zone with the ship overhead, a side objective. */
  feel(S) {
    const { world } = S, [ex, ey] = S.ahead(450, -100), [bx, by] = S.ahead(250, 170);
    world.extract = { x: ex, y: ey, r: 120, t: 10, total: 30, state: 'boarding' };
    world.sides = [{ id: 1, kind: 'beacon', name: 'x', x: bx, y: by, r: 90, state: 'active', progress: 0.6 }];
    for (let k = 0; k < 6; k++) S.sendAt(T0 + 0.2 + k * 0.05, 'kill', ...S.ahead(200, 70 + k * 8), { enemy: 'mite', radius: 13, crit: true, kx: 0, ky: 0 });
  },
};

const SURFACES = ['dirt', 'sand', 'snow', 'mud', 'shallow', 'asphalt', 'grass', 'bridge'], STRIP = 48;
/** Strips of every surface in front of the player. */
function paintStrips(map) {
  const { x0, y0, cell, cols, data } = map.surface, [px, py] = map.anchors.player, width = STRIP * SURFACES.length;
  for (let y = py - 240; y <= py - 40; y += cell) for (let x = px - width / 2; x < px + width / 2; x += cell) {
    data[Math.round((y - y0) / cell) * cols + Math.round((x - x0) / cell)] = SURFACE_ID[SURFACES[Math.floor((x - px + width / 2) / STRIP)]];
  }
}

// ------------------------------------------------------------ on the sample map
const SIZE = { // [half sizes or radius, height]
  house: [[60, 45], 70], apartment: [[110, 60], 220], highrise: [[80, 80], 600], shop: [[55, 40], 50], tree: [14, 180],
  watertower: [36, 220], pylon: [16, 250], chimney: [22, 360], tank: [70, 90], car: [[22, 11], 16], warehouse: [[160, 90], 120],
  greenhouse: [[70, 30], 40], barn: [[80, 55], 90], church: [[70, 110], 120], container: [[48, 21], 50],
};
const PLACES = 90000; // ids of placed obstacles, above those of the sample map

/** Adds obstacles to a map: [kind, style, x, y, rot?]. */
const place = (list) => (map) => list.forEach(([kind, style, x, y, rot = 0], i) => {
  const shape = OBSTACLE_SHAPES[kind], [size, height] = SIZE[kind];
  map.obstacles.push({ id: PLACES + i, kind, style, shape, x, y, rot, height, blocksShots: true, hp: 800, maxHp: 800, base: 0, explosive: kind === 'tank' || kind === 'car',
    ...(shape === 'circle' ? { r: size } : { hw: size[0], hh: size[1] }) });
});

/** A scenario in the town of the sample map; run gets the placed obstacles, `at` is where the camera stands: [x, y, pitch, yaw]. */
const inTown = (seconds, at, placed, run, look) => ({
  map: 'sample', seconds, look, edit: place(placed),
  run(S) {
    const [x, y, pitch, yaw] = at;
    S.watch(pitch, { x, y, yaw });
    run?.(S, S.world.map.obstacles.filter((o) => o.id >= PLACES).sort((a, b) => a.id - b.id));
  },
});
/** Things placed to break as soon as the scenario starts, one after the other. */
const breakAll = (falls = []) => (S, placed) => placed.forEach((o, i) => S.at(T0 + i * 0.1, () => S.collapse(o, falls[i] !== undefined && { dir: falls[i], len: o.height })));
const march = (S, types, count, columns, [x, y], [dx, dy], more) => {
  for (let i = 0; i < count; i++) S.enemy(types[i % types.length], [x + (i % columns) * dx, y + Math.floor(i / columns) * dy], more);
};

const IN_TOWN = {
  collapse: inTown(1.4, [1330, 3120, 0.06], [['house', 'brick', 1040, 2620], ['apartment', 'panel', 1330, 2600], ['house', 'cottage', 1610, 2630], ['warehouse', 'metal', 1330, 2330]], breakAll()),
  highrise: inTown(3, [1350, 3300, 0.22], [['highrise', 'glass', 1350, 2500], ['shop', 'store', 1200, 2700]], (S, [tower]) => S.at(T0, () => S.collapse(tower))),
  topple: inTown(1.6, [1350, 2980, 0.02], [['tree', 'pine', 1000, 2600], ['watertower', undefined, 1230, 2600], ['pylon', undefined, 1480, 2600], ['chimney', undefined, 1720, 2580]],
    breakAll([0.3, Math.PI - 0.25, 0.5, Math.PI + 2.6])),
  /** Shots chipping every material. */
  chips: inTown(1.5, [1350, 2900, -0.02], [['house', 'brick', 1130, 2620], ['barn', 'red', 1290, 2600], ['container', 'rust', 1430, 2650], ['greenhouse', undefined, 1560, 2640], ['tree', 'broad', 1650, 2700]],
    (S, placed) => placed.forEach((o, i) => {
      const face = o.y + (o.hh ?? o.r);
      S.label(o.kind, { x: o.x, y: face }, 40);
      for (let k = 0; k < 40; k++) S.sendAt(T0 + k * 0.03 + i * 0.01, 'obstacleHit', o.x + jitter(30), face, { id: o.id, kind: o.kind, amount: 20 });
    })),
  /** A fuel tank goes up beside cars and houses; the simulation carries the chain on. */
  chain: inTown(3, [1350, 3250, 0.08], [['tank', 'fuel', 1300, 2600], ['car', 'sedan', 1450, 2620, 0.4], ['car', 'van', 1160, 2690, -0.3], ['apartment', 'brick', 1500, 2480], ['tree', 'broad', 1000, 2550], ['tree', 'pine', 1700, 2600], ['house', 'timber', 950, 2350]],
    (S, [tank]) => {
      S.live = true;
      S.at(T0, () => S.collapse(tank));
    }, { biome: 'township' }),
  /** Machines of both sides wading, a mech's steps and a blast in the water. */
  wade: inTown(1.6, [840, 1330, -0.1, NORTH - 0.75], [], (S) => {
    const river = S.world.map.water.find((w) => w.kind === 'river'), [x, y] = river.pts[1];
    march(S, ['mite', 'beetle', 'charger', 'leaper'], 14, 5, [x - 60, y + 150], [35, 50], { vx: -50, vy: 10, facing: Math.PI });
    S.ally('walker', [x + 60, y + 260], { vx: -30, vy: -10, facing: Math.PI });
    for (let i = 0; i < 6; i++) S.sendAt(T0 + i * 0.25, 'footstep', x + 40 - i * 12, y + 300, { mode: 'mech' });
    S.sendAt(T0 + 1.1, 'explosion', x, y + 60, { radius: 90, big: false, source: 'barrage' });
  }),
  birds: inTown(1.4, [1350, 2900, 0.42], [['tree', 'broad', 1100, 2500], ['tree', 'pine', 1250, 2450], ['house', 'brick', 1450, 2500], ['tree', 'broad', 1600, 2470], ['church', 'stone', 1350, 2250]], (S) => {
    S.at(T0, () => S.boom(1300, 2620, 90));
    S.at(T0 + 0.3, () => S.boom(1450, 2650, 70, 'rocket'));
  }),
  fireflies: inTown(2, [2250, 1300, -0.1], [], null, { biome: 'farmland' }),
  /** Moths around street lamps. */
  moths: {
    ...inTown(2, [900, 1960, 0.1], []),
    edit: (map) => [[900, 1860], [1140, 1920]].forEach(([x, y]) => map.decor.push({ kind: 'lamp', x, y, rot: 0, scale: 1 })),
  },
  embers: inTown(2, [1350, 3000, 0.05], [['warehouse', 'metal', 1250, 2550], ['chimney', undefined, 1500, 2500]],
    (S) => S.sendAt(T0, 'chainBlast', 1350, 2700, { radius: 90, kind: 'car' }), { biome: 'industrial', weather: { kind: 'ash', intensity: 0.7, wind: [25, 5] } }),
  rain: inTown(1.5, [1350, 3250, -0.02], [], (S) => {
    march(S, ['mite', 'mite', 'beetle', 'spitter', 'charger'], 80, 16, [1100, 2500], [32, 60], { vy: 60, facing: SOUTH });
    ['trooper', 'launcher', 'walker'].forEach((type, i) => S.ally(type, [1250 + i * 60, 2850]));
  }, { weather: { kind: 'rain', intensity: 1, wind: [18, 6] } }),
};

const onFlat = ([name, run]) => [name, {
  seconds: 1.5,
  edit: name === 'impacts' || name === 'steps' ? paintStrips : undefined,
  run(S) { S.drift = CRAWL; run(S); },
}];

export const EFFECTS = { ...Object.fromEntries(Object.entries(ON_FLAT).map(onFlat)), ...IN_TOWN };
