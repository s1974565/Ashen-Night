// Dev page: the real renderer with a staged scene, for pictures (test/dev-stage.mjs). Query, all optional:
//   s        scenario, one of the tables in stage/*.js (their own parameters stand there); default: look
//   map      flat, sample, a night 1..7, or biome[:weather[:time[:size[:settlement]]]]; seed, biome, weather, intensity, time
//   q        quality; t: seconds that pass; frames: pictures drawn meanwhile; labels=0; mode=pilot
//   strip    columns of a contact sheet of the drawn frames, in place of the last one; from: seconds that pass before the first of them
//   x, y     the player's place; yaw, pitch, fov (degrees): the player's view; cam=X,Y,Z,X,Y,Z (three.js space): from, to
//   then     afterwards, in order: a quality to switch to, a night to load, dispose
import { createRenderer } from '../../src/render/renderer3d.ts';
import { updateStances } from '../../src/sim/enemies.ts';
import { createWorld, stepWorld, emptyInput } from '../../src/sim/world.ts';
import { RENDER } from '../../src/config/index.ts';
import { query, number, list, prepare, showWorld } from '../lib/scene.js';
import { stageWorld } from './stage/world.js';
import { createDirector } from './stage/director.js';
import { PLAY, nearest } from './stage/play.js';
import { UNITS } from './stage/units.js';
import { EFFECTS } from './stage/effects.js';
import { PROPS } from './stage/props.js';
import { GIANT } from './stage/giant.js';
import { SHIP_VIEWS } from './stage/ship.js';
import { DEFENDED } from './stage/defence.js';

const DT = 1 / 60, FAR = 500;
const SCENARIOS = { ...PLAY, ...UNITS, ...EFFECTS, ...PROPS, ...GIANT, ...SHIP_VIEWS, ...DEFENDED };
const rad = (degrees) => (degrees * Math.PI) / 180;

/** What the query says about the camera goes over what the scenario chose. */
function applyView(S) {
  const { p, view } = S;
  Object.assign(p, { x: number('x', p.x), y: number('y', p.y), mode: query.get('mode') || p.mode });
  if (query.has('yaw')) view.yaw = rad(number('yaw'));
  if (query.has('pitch')) view.pitch = rad(number('pitch'));
  if (query.has('fov')) view.fov = number('fov');
  if (!query.has('cam')) return;
  const cam = list('cam').map(Number);
  S.look(cam.slice(0, 3), cam.slice(3, 6));
}

/** The simulation, with a player who turns to the nearest machine. */
function stepLive({ world, p, view, target, fire }, input) {
  const enemy = nearest(world), to = target ?? enemy;
  if (to && fire) view.yaw = Math.atan2(to.y - p.y, to.x - p.x);
  const ax = p.x + Math.cos(view.yaw) * FAR, ay = p.y + Math.sin(view.yaw) * FAR;
  stepWorld(world, Object.assign(input, { ax, ay, tx: to?.x ?? ax, ty: to?.y ?? ay, yaw: view.yaw, pitch: view.pitch, fire: fire && !!enemy }), DT);
}

/** Without the simulation: things slide along their velocity, timers creep. */
function stepStill({ world, p, drift }) {
  world.time += DT;
  for (const o of [...world.enemies, ...world.allies]) { o.x += o.vx * DT * drift; o.y += o.vy * DT * drift; }
  p.x += p.vx * DT;
  p.y += p.vy * DT;
  p.walk += Math.hypot(p.vx, p.vy) * DT;
  for (const b of world.beacons) if (b.timer > 0.1) b.timer -= DT * 0.2;
  world.enemies = world.enemies.filter((e) => !e.dead);
  updateStances(world, DT);
}

/** A sheet over the page that takes a small copy of every drawn frame, with its time: keep(time). */
function contactSheet(canvas, frames, columns) {
  const sheet = document.createElement('canvas'), g = sheet.getContext('2d'), rows = Math.ceil(frames / columns);
  Object.assign(sheet, { width: canvas.width, height: canvas.height });
  sheet.style.cssText = 'position:absolute;inset:0;width:100%;height:100%';
  document.body.append(sheet);
  g.fillRect(0, 0, sheet.width, sheet.height);
  const w = sheet.width / columns, h = sheet.height / rows, crop = Math.min(1, (h / w) * (canvas.width / canvas.height));
  let n = 0;
  return (time) => {
    const x = (n % columns) * w, y = Math.floor(n++ / columns) * h, keep = canvas.height * crop;
    g.drawImage(canvas, 0, (canvas.height - keep) / 2, canvas.width, keep, x, y, w - 2, h - 2);
    g.fillStyle = '#fff';
    g.font = '12px monospace';
    g.fillText(`${time.toFixed(2)} s`, x + 6, y + 14);
  };
}

/** Runs the scenario and draws `frames` pictures of it, evenly from second `from` on; keep(time) sees each. Resolves the mean ms of one. */
function perform(S, renderer, frames, from, keep) {
  const steps = Math.max(1, Math.round(S.duration / DT)), first = Math.min(steps - 1, Math.round(from / DT)), input = emptyInput();
  const every = Math.max(1, Math.round((steps - first) / frames));
  let ms = 0, drawn = 0;
  for (let i = 1, last = 0; i <= steps; i++) {
    S.play(i * DT, DT);
    if (S.live) stepLive(S, input);
    else stepStill(S);
    for (const ev of S.world.events.drain()) renderer.handleEvent(ev);
    if (i < first || ((i - first) % every && i !== steps)) continue;
    const t = performance.now();
    renderer.frame(S.world, S.view, (i - last) * DT);
    ms += performance.now() - t;
    keep?.(i * DT);
    last = i;
    drawn++;
  }
  return ms / drawn;
}

function drawLabels({ labels }, renderer) {
  for (const { text, target, h } of labels) {
    const at = renderer.project(target.x, target.y, h);
    if (!at.visible || target.dead) continue;
    const div = document.createElement('div');
    div.textContent = text;
    div.style.cssText = `position:absolute;left:${at.x}px;top:${at.y + 12}px;color:#fff;font:12px monospace;transform:translate(-50%,0);text-shadow:0 0 3px #000`;
    document.body.append(div);
  }
}

/** Where to point the camera next. */
const landmarks = ({ water, zones, roads }) => ({
  water: water.map((w) => [w.kind, ...(w.poly || w.pts)[0].map(Math.round), w.level]),
  zones: zones.map((z) => [z.kind, Math.round(z.x), Math.round(z.y)]),
  roads: roads.map((r) => r.kind).join(','),
});

/** ?then=low,2,dispose: what a session does to a renderer after its first scene. */
async function carryOn(renderer, S) {
  for (const step of list('then')) {
    if (step === 'dispose') { renderer.dispose(); return; }
    if (RENDER.quality[step]) {
      renderer.setQuality(step);
      await prepare(renderer);
    } else S.world = createWorld(+step);
    await showWorld(renderer, S.world);
    renderer.frame(S.world, S.view, DT);
  }
}

async function main() {
  const name = query.get('s') || 'look', scenario = SCENARIOS[name];
  if (!scenario) throw new Error(`no scenario ${name}; there are ${Object.keys(SCENARIOS).join(', ')}`);
  const world = stageWorld(scenario), S = createDirector(world, number('t', scenario.seconds ?? 1));
  scenario.run?.(S);
  applyView(S);
  world.events.drain();
  const renderer = createRenderer(document.getElementById('c'), { quality: query.get('q') || 'medium', checkShaders: true });
  const started = performance.now();
  await prepare(renderer);
  await showWorld(renderer, world);
  const buildMs = Math.round(performance.now() - started);
  renderer.debugCamera(S.camera);
  const frames = number('frames', 6), columns = number('strip', 0);
  const keep = columns ? contactSheet(document.getElementById('c'), frames + 1, columns) : null;
  const frameMs = Math.round(perform(S, renderer, frames, number('from', 0), keep));
  if (query.get('labels') !== '0' && !keep) drawLabels(S, renderer);
  const { biome, weather, time } = world.map;
  const info = { buildMs, frameMs, ...renderer.stats(), enemies: world.enemies.length, player: [Math.round(S.p.x), Math.round(S.p.y)], biome, weather, time };
  if (name === 'look') Object.assign(info, landmarks(world.map));
  await carryOn(renderer, S);
  window.__info = info;
}
main();
