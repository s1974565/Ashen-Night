// Gunfire measured: every gun alone near and far, held triggers, and the crowded fights of a night.
import { ALLIES, PLAYER, SOUND, STRIKES, WEAPONS } from '../../../src/config/index.js';
import { noiseGen } from '../../../src/audio/dsp.js';
import { makeSampleMap } from '../../fixtures/sample-map.js';
import { finalizeMap } from '../../../src/sim/terrain.js';
import { SR, analyse, buzz, measureShot, pulse, sheet, wav } from './analysis.js';
import { fakeWorld, scene, trigger } from './stage.js';

const QUIET = { music: 0, ambience: 0 };

/** Random draws of the engine repeat from run to run, so numbers of two builds compare. */
async function seeded(fn) {
  const random = Math.random;
  Math.random = noiseGen(5).next01;
  try { return await fn(); } finally { Math.random = random; }
}

/** The rounds of an ally's gun over [from, to] s at the cadence of its config row: [[t, first of a magazine]...]. */
function roundTimes(def, from, to, rnd) {
  const out = [];
  let mag = def.mag, t = from + rnd.range(0.1, 0.6);
  while (t < to) {
    for (let k = Math.round(rnd.range(...def.burst)); k > 0 && mag > 0 && t < to; k--, mag--) { out.push([t, false]); t += rnd.range(0.85, 1.2) / def.rate; }
    if (mag <= 0) { out.push([t, true]); t += rnd.range(...def.reload); mag = def.mag; } else t += rnd.range(...def.burstGap);
  }
  return out;
}

// ---------- what can be on the field: each part is part(from, to) -> script(t, world, play) ----------
const cannon = (rate = WEAPONS.gatling.rate, overcharge = 0) => (from, to) => {
  const held = trigger(rate);
  let side = 1;
  return (t, w, play) => {
    w.player.overcharge = overcharge;
    held(t, t > from && t < to, () => play({ type: 'shot', mode: 'mech', side: (side = -side), x: 0, y: 0 }));
  };
};

/** One of the guns with a magazine, held: it pours it out and loads (sim/player/guns.js). */
const magazine = ({ id, mag, rate, reload }) => (from, to) => {
  let side = 1, left = mag, next = from;
  return (t, w, play, dt) => {
    const p = w.player;
    p.reload = Math.max(0, (p.reload ?? 0) - dt);
    if (p.reload > 0 || t < next || t > to) return;
    next = t + 1 / rate;
    play({ type: 'shot', mode: 'mech', gun: id, side: (side = -side), x: 0, y: 0 });
    if (--left) return;
    left = mag;
    p.reload = reload;
  };
};

/** A gatling turret at (x, y): spins up, fires, spins down. */
const turret = (id, x, y, rate = STRIKES.sentry.rate) => (from, to) => {
  const held = trigger(rate), s = { id, kind: 'gun', def: STRIKES.sentry, aim: 0, life: 40, maxLife: 45, spin: 0, firing: false };
  return (t, w, play, dt) => {
    if (!w.sentries.includes(s)) { s.x = w.player.x + x; s.y = w.player.y + y; w.sentries.push(s); }
    const on = t > from && t < to;
    s.spin = Math.min(1, Math.max(0, s.spin + (on ? dt / 0.4 : -dt / 0.9)));
    s.firing = on && s.spin > 0.6;
    held(t, s.firing, () => play({ type: 'sentryShot', id, kind: 'gun', spin: s.spin, aim: 0, x, y }));
  };
};

/** `count` machines of a type standing in a ring, r0 units from the player and `step` more for each. */
const squad = (type, count, r0, step, seed) => (from, to) => {
  const rnd = noiseGen(seed), cues = [];
  for (let i = 0; i < count; i++) {
    const a = i * 2.4 + seed, r = r0 + i * step;
    for (const [t, reload] of roundTimes(ALLIES[type], from, to, rnd)) cues.push([t, { type: reload ? 'allyReload' : 'allyShot', allyType: type, ally: seed * 100 + i, x: Math.cos(a) * r, y: Math.sin(a) * r }]);
  }
  return cued(cues);
};

/** The barrage of the strike table around (x, y), its beacon included. */
const barrage = (x, y) => (from) => {
  const def = STRIKES.barrage, rnd = noiseGen(3), cues = [[from, { type: 'beacon', id: 'barrage', x, y }]];
  for (let i = 0; i < def.count; i++) {
    const a = rnd.range(0, 6.28), r = Math.sqrt(rnd.next01()) * def.spread;
    cues.push([from + def.delay + i * def.interval, { type: 'explosion', x: x + Math.cos(a) * r, y: y + Math.sin(a) * r, radius: def.splash, big: def.splash > 100, source: 'barrage', owner: 'strike' }]);
  }
  return cued(cues);
};

const salvo = (x, y) => (from) => {
  const { count, interval, splash } = PLAYER.mech.rockets, rnd = noiseGen(9), cues = [[from, { type: 'rocketSalvo', count, x: 0, y: 0 }]];
  for (let i = 0; i < count; i++) cues.push([from + 0.5 + i * interval, { type: 'explosion', x: x + rnd.range(-60, 60), y: y + rnd.range(-60, 60), radius: splash, big: splash > 100, source: 'rocket', owner: 'player' }]);
  return cued(cues);
};

/** What a fight does to the swarm: hits and deaths ahead of the player. */
const swarm = (perSecond) => (from, to) => {
  const rnd = noiseGen(21), cues = [];
  for (let t = from; t < to; t += 1 / perSecond) {
    const at = { x: rnd.range(200, 600), y: rnd.range(-250, 250), enemy: 'mite', owner: rnd.next01() < 0.5 ? 'player' : 'ally' };
    cues.push([t, { type: 'hit', ...at, crit: rnd.next01() < 0.1 }]);
    if (rnd.next01() < 0.5) cues.push([t, { type: 'kill', ...at, radius: 13 }]);
  }
  return cued(cues);
};

const once = (at, ev) => () => cued([[at, ev]]);

function cued(cues) {
  cues.sort((a, b) => a[0] - b[0]);
  let next = 0;
  return (t, w, play) => { for (; next < cues.length && cues[next][0] <= t; next++) play(cues[next][1]); };
}

const ARMY = [squad('trooper', 26, 70, 14, 1), squad('launcher', 6, 160, 30, 2), squad('walker', 2, 140, 60, 3), squad('proxy', 1, 100, 0, 4)];
const shells = STRIKES.barrage.delay + STRIKES.barrage.count * STRIKES.barrage.interval;

/** name: [seconds, from, to (of the held triggers), parts] */
const FIGHTS = {
  'cannon 5 s': [7, 0.5, 5.5, [cannon()]],
  ...Object.fromEntries(Object.values(WEAPONS).filter((gun) => gun.mag).map((gun) => [`magazine ${gun.id}`, [7, 0.5, 5.5, [magazine(gun)]]])),
  'cannon 42 per s': [5, 0.5, 4, [cannon(42)]],
  'cannon overcharged': [5, 0.5, 4, [cannon(undefined, 5)]],
  'turret @150': [6, 0.5, 4, [turret(1, 150, 0)]],
  'turret @800': [6, 0.5, 4, [turret(1, 800, 0)]],
  'turret @1800': [6, 0.5, 4, [turret(1, 1800, 0)]],
  '12 troopers + walker': [7, 0.5, 6, [squad('trooper', 12, 80, 18, 1), squad('walker', 1, 140, 0, 2)]],
  'whole army': [7, 0.5, 6, ARMY],
  'tank @100': [7, 0.5, 6, [squad('tank', 1, 100, 0, 5)]],
  'tank @900 + army': [7, 0.5, 6, [squad('tank', 1, 900, 0, 5), ...ARMY]],
  'rocket salvo': [6, 0.5, 5, [salvo(350, 0)]],
  'barrage': [4 + shells, 0.5, shells, [barrage(420, 80)]],
  'barrage + cannon': [4 + shells, 0.5, shells, [barrage(420, 80), cannon()]],
  'everything': [4 + shells, 0.5, shells, [barrage(420, 80), cannon(undefined, 5), ...ARMY, turret(1, 200, -150), turret(2, -300, 300), salvo(300, 0), swarm(60), once(8, { type: 'telegraph', source: 'shell', x: 80, y: 0, r: 100, t: 1.8 })]],
};

async function perform(map, secs, scripts, mute) {
  const { w, h } = map.arena;
  const world = fakeWorld(map, { player: { x: w * 0.5, y: h * 0.5, vx: 0, vy: 0, mode: 'mech', hp: 600, maxHp: 600, overcharge: 0 } });
  let last = 0;
  return scene(secs, world, (t, wd, audio, l) => {
    const play = (ev) => audio.play(ev.x === undefined ? ev : { ...ev, x: wd.player.x + ev.x, y: wd.player.y + (ev.y ?? 0) }, l);
    for (const script of scripts) script(t, wd, play, t - last);
    last = t;
  }, { music: !mute, mute });
}

export const gunReport = (filter) => seeded(async () => {
  const map = makeSampleMap();
  finalizeMap(map);
  SOUND.ambience.spots = {}; // no far guns or creaks in between
  const fights = {}, specs = [], wavs = {};
  for (const [name, [secs, from, to, parts]] of Object.entries(FIGHTS)) {
    if (filter && !name.includes(filter)) continue;
    const r = await perform(map, secs, parts.map((part) => part(from, to)), name === 'everything' ? null : QUIET);
    const body = r.chs.map((d) => d.slice((from + 1) * SR, to * SR)), all = analyse(r.chs, SR, 160);
    fights[name] = { ...measureShot(body, SR), peak: all.peak, over: all.over, nan: all.nan, pulse: pulse(r.chs, SR, from + 1, to), ...buzz(r.chs, SR, from + 1, to), voices: r.maxVoices, sources: r.sources };
    specs.push({ name, cols: all.cols });
    wavs[name] = wav(r.chs, SR);
  }
  return { shots: filter ? {} : await singles(map), fights, png: sheet(specs), wavs };
});

/** Single sounds, one after another in one render: near, on the way and far. */
async function singles(map) {
  const SLOT = 2.5, solos = [];
  for (const allyType of Object.keys(ALLIES)) {
    for (const x of [100, 400, 1200]) solos.push([`${allyType} @${x}`, { type: 'allyShot', allyType, ally: 1, x }]);
    solos.push([`${allyType} reload @60`, { type: 'allyReload', allyType, x: 60 }]);
  }
  for (const x of [100, 1200]) solos.push([`rocket turret @${x}`, { type: 'sentryShot', id: 9, kind: 'rocket', x }]);
  solos.push(['one cannon round', { type: 'shot', mode: 'mech', side: 1 }], ['ally hit @100', { type: 'allyHit', x: 100 }], ['ally down @150', { type: 'allyDown', allyType: 'trooper', x: 150 }],
    ['ally rocket @400', { type: 'explosion', x: 400, radius: ALLIES.launcher.splash, source: 'rocket', owner: 'ally' }],
    ['warning: shell @300', { type: 'telegraph', source: 'shell', x: 300, r: 100, t: 1.8 }], ['radio callout', { type: 'allyCallout', kind: 'contact', x: 100 }],
    ['station: enter', { type: 'resupplied', x: 100 }], ['station: empty', { type: 'supplyEnd', x: 100 }], ['turret gone', { type: 'sentryEnd', x: 100 }]);
  const at = (i) => 0.5 + i * SLOT;
  const { chs } = await perform(map, at(solos.length), [cued(solos.map(([, ev], i) => [at(i), { ...ev }]))], QUIET);
  return Object.fromEntries(solos.map(([name], i) => [name, measureShot(chs.map((d) => d.slice(at(i) * SR, (at(i) + SLOT) * SR)), SR)]));
}
