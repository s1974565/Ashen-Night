// The game's side of the strike viewer (test/dev-strikes.mjs): its own simulation and renderer on a flat piece of ground with a crowd that
// stands about, and any strike thrown from the cockpit. The page (strikes/page.html) runs this bundle once per picture, so that two sets
// of colours can play side by side; every strike in the config shows up by itself.
import { createRenderer } from '../../src/render/renderer3d.js';
import { createAudio } from '../../src/audio/index.js';
import { stepWorld, emptyInput } from '../../src/sim/world.js';
import { spawnEnemy } from '../../src/sim/enemies.js';
import { ENEMIES, FX, JOBS, STRIKES, SURFACE_ID } from '../../src/config/index.js';
import { setLanguage } from '../../src/text/index.js';
import { strikeIcon } from '../../src/ui/icons.js';
import { clamp } from '../../src/core/math.js';
import { bombard, callFleet } from '../../src/sim/fleet.js';
import { prepare, showWorld } from '../lib/scene.js';
import { stageWorld } from './stage/world.js';
import { PALETTES } from './strikes/palettes.js';
import workerCode from 'sound-worker';

const DT = 1 / 60, MOST_STEPS = 4, NORTH = -Math.PI / 2;
const REACH = [220, 1100]; // how near and how far a strike is thrown
const HOMESICK = 0.06; // share of the way back to its place that a machine goes in a step
const GONE_FOR = 5; // s until a new machine takes the place of a dead one

export const GROUNDS = [
  { id: 'night', name: '밤', surface: 'dirt', look: { biome: 'ashplain', time: 'night' } },
  { id: 'snow', name: '눈밭', surface: 'snow', look: { biome: 'frost', time: 'day' } },
  { id: 'day', name: '낮', surface: 'grass', look: { biome: 'farmland', time: 'day' } },
];

/** Where the crowd stands: [type, ahead, to the right], in rows with gaps, and a few big ones. */
const CROWD = [
  ...Array.from({ length: 60 }, (_, i) => [['mite', 'mite', 'beetle', 'mite', 'spitter', 'leaper'][i % 6], 360 + Math.floor(i / 12) * 85 + ((i * 37) % 40), ((i % 12) - 5.5) * 85 + ((i * 53) % 50)]),
  ['charger', 560, -210], ['charger', 640, 250], ['colossus', 960, 330],
];

setLanguage('ko');

const FLEET_CALL = { id: 'fleet', name: '함대', desc: '방주와 등대함 두 척, 비행기들이 와서 총공격을 퍼부어요', job: '마지막 밤', icon: strikeIcon({ kind: 'barrage' }), colors: Object.fromEntries(['now', ...PALETTES.map((p) => p.id)].map((id) => [id, STRIKES.barrage.color])) };

export const strikes = [...Object.entries(STRIKES).map(([id, { name, desc, job, color, kind, gun }]) => ({
  id, name, desc, job: JOBS[job]?.name ?? job, icon: strikeIcon({ kind, gun }), colors: { now: color, ...Object.fromEntries(PALETTES.map((p) => [p.id, p.colors[id] ?? color])) },
})), FLEET_CALL];
export const palettes = [...PALETTES.map(({ id, name }) => ({ id, name })), { id: 'now', name: '지금' }];

/** Before anything reads a colour. */
function wear(id) {
  const palette = PALETTES.find((p) => p.id === id);
  if (!palette) return;
  for (const [strike, color] of Object.entries(palette.colors)) if (STRIKES[strike]) STRIKES[strike].color = color;
  palette.apply?.(FX);
}

/** Starts on a canvas. palette, ground: ids. Resolves { call, frame, clear, resize, dispose, stats }. */
export async function start(canvas, { palette = 'now', ground = 'night', quality = 'medium' } = {}) {
  wear(palette);
  const { look, surface } = GROUNDS.find((g) => g.id === ground);
  const world = stageWorld({ map: 'flat', look, edit: (map) => map.surface.data.fill(SURFACE_ID[surface]) }), p = world.player;
  const places = CROWD.map(([type, ahead, side]) => ({ type, x: p.x + side, y: p.y - ahead, e: null, gone: 0 }));
  const audio = createAudio({ workerCode }), input = emptyInput(), listener = { x: p.x, y: p.y, z: 0, yaw: NORTH };
  world.mission = { ...world.mission, fleet: true };
  audio.setVolume({ music: 0, ambience: 0 });
  let acc = 0, next = null;

  /** The crowd is whole again, and nothing of theirs hits back. */
  function keepOrder(dt) {
    for (const s of places) {
      if (s.e && !s.e.dead) {
        s.e.x += (s.x - s.e.x) * HOMESICK;
        s.e.y += (s.y - s.e.y) * HOMESICK;
        continue;
      }
      if (s.e && (s.gone += dt) < GONE_FOR) continue;
      s.e = Object.assign(spawnEnemy(world, s.type, s.x, s.y), { facing: -NORTH });
      s.gone = 0;
    }
    const ours = new Set(places.map((s) => s.e));
    world.enemies = world.enemies.filter((e) => ours.has(e));
    world.bigEnemies = world.bigEnemies.filter((e) => ours.has(e));
    for (const things of ['hazards', 'enemyShots', 'carriers', 'musters', 'burrows']) world[things].length = 0;
    Object.assign(world, { status: 'running', boss: null, mechPending: false });
    p.hp = p.maxHp;
  }

  /** The point under the crosshair, no nearer and no farther than REACH. */
  function aim(yaw) {
    const hit = renderer.aimPoint(), far = clamp(hit ? Math.hypot(hit.x - p.x, hit.y - p.y) : REACH[1], ...REACH);
    return { x: p.x + Math.cos(yaw) * far, y: p.y + Math.sin(yaw) * far };
  }

  function step(view, heard) {
    const { x, y } = aim(view.yaw);
    Object.assign(input, { yaw: view.yaw, pitch: view.pitch, ax: x, ay: y, tx: x, ty: y, throwPressed: !!next });
    if (next) Object.assign(world.call, { ready: next, cooldowns: {} });
    next = null;
    stepWorld(world, input, DT);
    if (world.fleet?.firing) bombard(world, p.x, p.y - 400, 0, -1);
    keepOrder(DT);
    Object.assign(listener, { x: p.x, y: p.y, z: p.z, yaw: view.yaw });
    for (const ev of world.events.drain()) {
      renderer.handleEvent(ev);
      if (heard) audio.play(ev, listener);
    }
  }

  const renderer = createRenderer(canvas, { quality });
  await prepare(renderer);
  keepOrder(0);
  world.events.drain();
  p.aim = NORTH;
  await showWorld(renderer, world);
  return {
    /** Throws a strike at the crosshair with the next step. */
    call(id) { if (id === FLEET_CALL.id) callFleet(world); else next = id; },
    /** dt: seconds of the game that pass, 0 to stand still. */
    frame(view, dt, heard) {
      acc += dt;
      for (let n = 0; acc >= DT && n < MOST_STEPS; n++) {
        acc -= DT;
        step(view, heard);
      }
      acc %= DT;
      renderer.frame(world, view, dt);
      if (!heard) return;
      audio.resume();
      if (dt) audio.update(world, listener, dt);
      else audio.hold();
    },
    /** Takes away all that was called. */
    clear() {
      world.fleet = null;
      for (const things of ['beacons', 'strikes', 'fields', 'sentries', 'wings', 'allies', 'pickups', 'pendingBlasts', 'bullets']) world[things].length = 0;
      for (const s of places) { if (s.e) s.e.dead = true; s.gone = GONE_FOR; }
    },
    mute: () => audio.hold(),
    resize: () => renderer.resize(),
    dispose() { audio.dispose(); renderer.dispose(); },
    world,
  };
}
