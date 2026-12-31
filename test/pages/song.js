// The scene of the song on the last night (test/dev-song.mjs): the last ring as it is about to fall, the radio, the song, what comes after it, and the ark. Everything is the simulation's own doing but the strikes
// that a player would call and some of the beams after the song. Query: quality, at (s of the scene that pass before it is shown), start (song: from Echo's last word), still (stands still after that), yaw, pitch (degrees);
// window.__scene for the pictures.
import { flowOf } from '../../src/sim/kinds.ts';
import { createRenderer } from '../../src/render/renderer3d.ts';
import { createAudio } from '../../src/audio/index.ts';
import { createWorld, stepWorld, emptyInput } from '../../src/sim/world.ts';
import { spawnAlly } from '../../src/sim/allies.ts';
import { spawnEnemy } from '../../src/sim/enemies.ts';
import { sendTide } from '../../src/sim/tide.ts';
import { createLullaby } from '../../src/sim/director/lullaby.ts';
import { launchStrike } from '../../src/sim/calls.ts';
import { damageEnemy, damageSentry } from '../../src/sim/combat.ts';
import { runSliced } from '../../src/core/tasks.ts';
import { createRng } from '../../src/core/rng.ts';
import { smoothstep } from '../../src/core/math.ts';
import { ENEMIES, FINALE, LULLABY, RINGS } from '../../src/config/index.ts';
import { createRadio } from '../../src/ui/hud/radio.ts';
import { setLanguage } from '../../src/text/index.ts';
import workerCode from 'sound-worker';
import song from 'song-file';
import { query, number } from '../lib/scene.js';

const $ = (id) => document.getElementById(id), rad = (deg) => (deg * Math.PI) / 180;
const DT = 1 / 60, MOST_STEPS = 4, NORTH = -Math.PI / 2, BEFORE = 3, AFTER = 14; // s of the scene before the radio despairs and after the fleet is there
const LAST = RINGS.rows.length - 1, { stages } = FINALE, FLOOD = stages.find((s) => s.id === 'flood');
/** What a player does once the radio calls for everything: [s after that, strike, units ahead of the ring, aside]; 'giant' instead of a place: on the nearest one. */
const CALLS = [[1.2, 'barrage', 700, -260], [3.5, 'railgun', 'giant'], [6, 'airstrike', 950, 300], [8.5, 'sunlance', 'giant'], [11, 'cluster', 620, 420], [13.5, 'napalm', 760, -120], [16, 'barrage', 1000, 260]];
/** What the giants fire at once all are awake, one after another; the others go for whom they like. */
const AIMS = ['great', 'ally', 'gun', 'wall', 'gun', 'great', 'ally', 'gun', 'great', 'gun'], AIM = { every: 3.4, range: 2600, past: 60, w: 84, windup: 1.5, time: 1.8, dps: 200, rest: 99 };
const BACK = { far: 520, over: 34 };
const PARTS = { waiting: '마지막 줄', plea: '무전: 방법이 없음', lead: '메아리: 다들 졸릴 거야', hush: '보라색 빛이 퍼지고 소리가 잦아듦', song: '노래', waking: '하나씩 깨어남', beaten: '다시 밀림, 광선이 포탑을 노림', over: '함대 호출', fleet: '방주 도착' };

setLanguage('ko');
const world = createWorld(7, { seed: 3, giant: false }), { player: p, arena: { w, h } } = world, [MX, MY] = [RINGS.middle[0] * w, RINGS.middle[1] * h];
const view = { yaw: rad(number('yaw', -96)), pitch: rad(number('pitch', 5)), reduceShake: false }, input = emptyInput(), listener = { x: 0, y: 0, z: 0, yaw: NORTH };
const LOOK = { yaw: view.yaw, pitch: view.pitch };
const state = { start: query.get('start') ?? 'plea', time: 0, end: Infinity, runs: false, calls: [], radio: null };
const seat = [p.x, p.y];

/** The guns of the last ring and the great ones on the wall before it stand again; the others were left behind. */
function rearm() {
  world.sentries.length = 0;
  world.finale.rings.forEach(({ guns, great }, i) => {
    for (const s of [...guns, ...great]) {
      const stands = i === LAST || (i === LAST - 1 && great.includes(s));
      Object.assign(s, { hp: s.maxHp, ammo: s.maxAmmo, dead: !stands, end: null });
      if (stands) world.sentries.push(s);
    }
  });
}

/** Everything as it is a few seconds before the radio despairs. */
function set() {
  const rng = createRng(11), f = world.finale;
  for (const things of ['enemies', 'bigEnemies', 'allies', 'hazards', 'enemyShots', 'bullets', 'pendingBlasts', 'pickups', 'carriers', 'musters']) if (world[things]) world[things].length = 0;
  world.beacons.length = 0;
  Object.assign(world, { trance: null, lullaby: createLullaby(), boss: null, status: 'running', fleet: null, lifeline: true });
  Object.assign(f, { index: 2, stage: { ...FLOOD, events: [] }, events: [], lost: null, step: 0, held: 0, filled: false, over: false, t: FINALE.line.steps.song.from - BEFORE }); // hardly any of its guns stands: it is lost as soon as it may be
  if (state.start === 'song') Object.assign(world.lullaby, { state: 'plea', t: LULLABY.plea - 1 });
  rearm();
  Object.assign(p, { x: seat[0], y: seat[1], vx: 0, vy: 0, z: 0, hp: p.maxHp, mode: 'mech' });
  const { tide } = world;
  tide.alive.fill(0);
  Object.assign(tide, { left: 0, limit: 0, sends: [], free: Array.from(tide.alive, (_, i) => tide.alive.length - 1 - i), pace: 1 });
  const { mix } = flowOf(world, FLOOD.tide.formation);
  sendTide(world, { rate: 1100, mix, from: -0.9, to: 0.9 });
  sendTide(world, { n: 14000, over: 0.4, mix, from: -1, to: 1, r: 4700 });
  const front = RINGS.rows[LAST].r + 200;
  for (let i = 0; i < 1250; i++) {
    const a = rng.range(-0.62, 0.62), r = front + rng.next() ** 1.3 * 2700, e = spawnEnemy(world, rng.weighted(mix), MX + Math.sin(a) * r, MY - Math.cos(a) * r, { march: true, walked: true });
    e.facing = Math.PI / 2;
    e.vy = 100;
  }
  for (const [type, a, r] of [['colossus', -0.27, 900], ['colossus', 0.2, 1150], ['colossus', 0.46, 1700], ['colossus', -0.55, 1900], ['colossus', 0.06, 2600], ['massif', -0.1, 2500]]) {
    const giant = spawnEnemy(world, type, MX + Math.sin(a) * (front + r), MY - Math.cos(a) * (front + r), { walked: true });
    giant.facing = Math.PI / 2;
    for (const k in giant.cds) giant.cds[k] = 8 + rng.next() * 4; // they fight on once the song is over
  }
  for (let i = 0; i < 26; i++) spawnAlly(world, ['trooper', 'trooper', 'launcher', 'walker'][i % 4], seat[0] + (i - 12.5) * 62, seat[1] - 90 - (i % 3) * 45, { mode: 'hold', crew: true, face: NORTH });
  world.events.drain();
  Object.assign(view, LOOK);
  Object.assign(state, { time: 0, end: Infinity, calls: [], marked: [], aims: 0, aimAt: 0, lost: null, look: null, free: false, radio: createRadio(world) });
  for (let t = 0; t < 40; t++) { world.time += 1; state.radio.update([]); } // what the radio says as the night begins is long said
  $('radio').replaceChildren(state.radio.el);
}

const renderer = createRenderer($('game'), { quality: query.get('quality') || 'medium' }), audio = createAudio({ workerCode, song });
audio.setVolume({ music: 0.5 });

const nearest = (list, x, y) => list.reduce((a, b) => (!a || Math.hypot(b.x - x, b.y - y) < Math.hypot(a.x - x, a.y - y) ? b : a), null);

/** What a giant aims at next. */
function markOf(kind) {
  const [, { great }, { guns }] = world.finale.rings, stands = (s) => !s.dead && !state.marked.includes(s);
  if (kind === 'wall') return { x: MX + 420, y: MY - RINGS.rows[LAST - 1].r };
  return nearest({ great, gun: guns, ally: world.allies }[kind].filter(stands), p.x + 200, p.y - 300);
}

/** The beams of the giants, staged; a gun that one lies on blows up. */
function beams() {
  if (!['beaten', 'over'].includes(world.lullaby.state) || world.fleet?.firing) return;
  const giants = world.bigEnemies.filter((e) => !e.dead && !e.abroad && ENEMIES[e.type].boss);
  for (const e of giants) {
    const { mark } = e.burns ?? {};
    if (!mark || e.state !== 'beam') { if (e.burns?.shot) e.burns = null; continue; }
    if (e.st > AIM.time * 0.6 || mark.dead || !mark.def || mark.maxHp === undefined || !world.sentries.includes(mark)) continue;
    damageSentry(world, mark, mark.maxHp);
    world.events.emit('explosion', { x: mark.x, y: mark.y, radius: mark.kind === 'siege' ? 230 : 120, big: mark.kind === 'siege', source: 'structure', owner: 'swarm', lift: mark.up });
  }
  if (state.time < state.aimAt) return;
  const mark = markOf(AIMS[state.aims % AIMS.length]), e = mark && nearest(giants.filter((g) => g.state === 'move' && !g.burns), mark.x, mark.y);
  if (!e) return;
  state.marked.push(mark);
  state.aims++;
  state.aimAt = state.time + AIM.every;
  e.burns = { ...AIM, x: mark.x, y: mark.y, mark, wait: 0 };
}

/** The strikes that are due. */
function call() {
  while (state.calls.length && state.calls[0].at <= state.time) {
    const { id, ahead, aside } = state.calls.shift(), x = MX, y = MY - RINGS.rows[LAST].r;
    const giant = nearest(world.bigEnemies.filter((e) => !e.dead && ENEMIES[e.type].boss), x, y);
    if (ahead !== 'giant') launchStrike(world, id, x + aside, y - ahead, 0, -1);
    else if (giant) launchStrike(world, id, giant.x, giant.y, 0, -1);
  }
}

/** Step by step back toward the town once the song is over; a look back at the ark over the city as it comes; whoever turns the head looks where they like. */
function move() {
  if (state.lost !== null) p.y = seat[1] + BACK.far * smoothstep(0, BACK.over, state.time - state.lost);
  if (!state.look || state.free) return;
  const { from, up, to: [a, b], back: [c, d] } = state.look, t = state.time - from, k = smoothstep(a, b, t) * (1 - smoothstep(c, d, t));
  Object.assign(view, { yaw: LOOK.yaw + k * Math.PI, pitch: LOOK.pitch + k * up });
}

function step(heard) {
  state.time += DT;
  const far = 1500, ax = p.x + Math.cos(view.yaw) * far, ay = p.y + Math.sin(view.yaw) * far;
  Object.assign(p, { hp: p.maxHp, iframes: 1 });
  world.reinforce = 3;
  for (const e of world.enemies) if (!ENEMIES[e.type].boss && Math.hypot(e.x - p.x, e.y - p.y) < 210) damageEnemy(world, e, 30, e.x - p.x, e.y - p.y, 0, 'player'); // the player shoots what is at their feet
  call();
  beams();
  move();
  stepWorld(world, Object.assign(input, { yaw: view.yaw, pitch: view.pitch, ax, ay, tx: ax, ty: ay }), DT);
  Object.assign(listener, { x: p.x, y: p.y, z: p.z, yaw: view.yaw });
  for (const ev of world.events.drain()) {
    if (!ev.town) state.radio.once(ev.type);
    if (ev.type === 'lullaby') state.radio.rest(ev.t + ev.seconds);
    if (ev.type === 'lullabyCharge') state.calls = CALLS.map(([t, id, ahead, aside]) => ({ at: state.time + t, id, ahead, aside }));
    if (ev.type === 'stillComing') state.lost = state.time;
    if (ev.type === 'fleetSeen') state.look = { from: state.time, up: rad(14), to: [0, 3], back: [12, 15] };
    if (ev.type === 'fleetArrive') state.end = state.time + AFTER;
    renderer.handleEvent(ev);
    if (heard) audio.play(ev, listener);
  }
  state.radio.update([]);
}

function clock() {
  const { lullaby: l, trance, fleet } = world, sung = trance ? trance.t - LULLABY.hush : 0;
  const part = fleet?.firing ? 'fleet' : l.state !== 'sung' ? l.state : trance.t < 0 ? 'lead' : sung < 0 ? 'hush' : 'song';
  $('clock').textContent = `${state.time.toFixed(0)}초`;
  $('part').textContent = PARTS[part];
}

let last = 0, owed = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - (last || now)) / 1000);
  last = now;
  if (state.runs) {
    owed += dt;
    for (let n = 0; owed >= DT && n < MOST_STEPS; n++, owed -= DT) step(true);
    owed %= DT;
    if (state.time >= state.end) end();
  }
  renderer.frame(world, view, state.runs ? dt : 0);
  if (state.runs) audio.update(world, listener, dt); else audio.hold();
  clock();
}

/** From the start: with the click the sound may begin. */
function play() {
  audio.resume();
  set();
  $('cover').hidden = true;
  state.runs = true;
  audio.startMusic('combat');
}
function end() {
  state.runs = false;
  audio.stopMusic();
  $('cover').hidden = false;
  $('go').textContent = '다시 보기';
}

function controls() {
  $('again').onclick = $('go').onclick = () => { state.start = 'plea'; play(); };
  $('song').onclick = () => { state.start = 'song'; play(); };
  let held = null;
  const canvas = $('game');
  canvas.onpointerdown = (e) => { held = [e.clientX, e.clientY]; state.free = true; canvas.setPointerCapture(e.pointerId); };
  canvas.onpointerup = canvas.onpointercancel = () => { held = null; };
  canvas.onpointermove = (e) => {
    if (!held) return;
    view.yaw -= (e.clientX - held[0]) * 0.003;
    view.pitch = Math.max(-0.6, Math.min(1.1, view.pitch + (e.clientY - held[1]) * 0.003));
    held = [e.clientX, e.clientY];
  };
  new ResizeObserver(() => renderer.resize()).observe(canvas);
}

async function main() {
  [seat[0], seat[1]] = [MX + number('x', 130), MY - RINGS.rows[LAST].r + number('y', 190)];
  const tell = (k) => { $('load').style.width = `${Math.round(k * 100)}%`; }, how = (from, to) => ({ budget: 30, onProgress: (f) => tell(from + (to - from) * f) });
  set();
  await runSliced(renderer.prepare(), how(0, 0.25));
  const stages = renderer.buildScene(world);
  for (const [i, [, steps]] of stages.entries()) await runSliced(steps, how(0.25 + (i / stages.length) * 0.6, 0.25 + ((i + 1) / stages.length) * 0.6));
  await runSliced(audio.prepare(), how(0.85, 1));
  controls();
  world.gunsAwake = true;
  for (let t = number('at', 0.5); t > 0; t -= DT) step(false);
  $('wait').hidden = true;
  $('go').hidden = false;
  window.__scene = { world, view, state, renderer, step, play, frame: (dt) => { renderer.frame(world, view, dt); clock(); } };
  if (query.has('still')) { $('cover').hidden = true; clock(); renderer.frame(world, view, DT); renderer.frame(world, view, DT); } else requestAnimationFrame(frame);
  window.__info = { enemies: world.enemies.length, tide: world.tide.left, allies: world.allies.length };
}
main().catch((err) => {
  console.error(err);
  $('wait').textContent = '이 브라우저에서 3D 화면을 열지 못했어요. 컴퓨터의 Chrome에서 다시 열어 보세요.';
  window.__info = { failed: String(err.stack ?? err) };
});
