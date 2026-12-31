import { ARMADA, BENCHMARK, ENEMY_AI, GAME, STRIKES, TIDE } from '../config/index.ts';
import { battleFrames, meetsTarget, nextVideoTrial, recommendVideo } from '../core/perf.ts';
import { scaled } from '../core/battle/heads.ts';
import { smoothstep } from '../core/math.ts';
import { runSliced } from '../core/tasks.ts';
import { buildWorld, emptyInput, stepWorld } from '../sim/world.ts';
import { prepareLastStand } from '../sim/director.ts';
import { fieldRoom, spawnEnemy } from '../sim/enemies.ts';
import { drawKind } from '../sim/kinds.ts';
import { sendTide, updateTide } from '../sim/tide.ts';
import { launchStrike } from '../sim/calls.ts';
import type { World } from '../sim/types.ts';
import type { VideoPreset, VideoTrial } from '../core/perf.ts';
import type { Services, createLoader } from './loading.ts';
import type { Settings } from '../ui/screens/settings.ts';

type Renderer = Services['renderer'];
type Progress = ReturnType<Services['screens']['benchmarkProgress']>;
type Preferences = Pick<Settings, 'fov' | 'reduceShake' | 'quality' | 'swarm' | 'master'>;

const { warmup, beforeFleet, afterBlast, ranks, horizon, giants, orders } = BENCHMARK;
const ARRIVAL = warmup + beforeFleet;
const BEACON = ARRIVAL + ARMADA.arrive;
const END = BEACON + STRIKES.armada.delay + ARMADA.ark.first + ARMADA.ark.delay + afterBlast;
const NORTH = -Math.PI / 2, PITCH = 0.04;
const nextFrame = () => new Promise<number>((resolve) => requestAnimationFrame(resolve));

/** Stage the missing minutes on a separate map. From here the fleet, squads, bosses and blast run on the mission clock. */
function* buildEncounter(swarm: number) {
  const world = yield* buildWorld(7, { seed: BENCHMARK.seed, swarm, giant: false });
  prepareLastStand(world);
  const { rng, player, fleet, finale } = world;
  const tide = finale?.flow;
  if (!fleet || !tide || !world.tide) throw new Error('Missing benchmark fleet or tide');
  const { mix, from, to } = tide;
  fleet.t0 = ARRIVAL;
  player.iframes = Infinity;
  player.aim = NORTH;
  for (const [type, east, north] of giants) {
    const giant = spawnEnemy(world, type, player.x + east, player.y - north, { walked: true });
    giant.facing = Math.atan2(north, -east);
  }
  const count = Math.floor(fieldRoom(world) * ranks.share);
  for (let index = 0; index < count; index++) {
    const ahead = ranks.near + rng.next() ** 1.3 * ranks.depth;
    const east = rng.range(-1, 1) * (200 + ahead * ranks.spread);
    const enemy = spawnEnemy(world, drawKind(world, mix), player.x + east, player.y - ahead, { march: true, walked: true });
    enemy.facing = -NORTH;
    enemy.vy = ENEMY_AI.march.speed;
    if (index % 200 === 0) yield;
  }
  // Fill the approach in bands, using the same clumps and mix that walk in during play.
  const spacing = (TIDE.far - horizon.near) / horizon.waves;
  for (let wave = 0; wave < horizon.waves; wave++) {
    sendTide(world, { n: scaled(horizon.attempts, swarm), over: TIDE.every, mix, from, to, r: horizon.near + wave * spacing });
    updateTide(world, TIDE.every);
    yield;
  }
  world.events.drain();
  return world;
}

function battleDriver(world: World) {
  const { player } = world;
  const input = emptyInput();
  input.yaw = NORTH;
  input.pitch = PITCH;
  input.fire = true;
  let nextOrder = 0, signalled = false;
  return () => {
    if (world.fleet?.firing && !signalled) {
      launchStrike(world, 'armada', player.x, player.y - 950, 0, -1);
      signalled = true;
    }
    const order = orders[nextOrder];
    if (order && world.time >= order[0]) {
      const [, id, east, north] = order;
      const target = id === 'railgun' ? world.bigEnemies.find((enemy) =>
        !enemy.dead && !enemy.abroad && (enemy.type === 'massif' || enemy.type === 'colossus')) : null;
      launchStrike(world, id, target?.x ?? player.x + east, target?.y ?? player.y - north, 0, -1);
      nextOrder++;
    }
    input.ax = input.tx = player.x;
    input.ay = input.ty = player.y - 1200;
    stepWorld(world, input, GAME.fixedDt);
  };
}

/** Record complete frames, including the time spent waiting for the GPU. Exclude preparation and hidden tabs. */
async function measure(renderer: Renderer, world: World, preset: VideoPreset, preferences: Preferences, progress: Progress, resized: () => boolean): Promise<VideoTrial> {
  const { signal } = progress;
  const step = battleDriver(world);
  const view = { yaw: NORTH, pitch: PITCH, fov: preferences.fov, reduceShake: preferences.reduceShake };
  const intervals: number[] = [];
  let simTotal = 0, workTotal = 0, cpuSamples = 0, gpuTotal = 0, gpuSamples = 0;
  let last = 0, accumulated = 0;
  const resetClock = () => { last = 0; };
  document.addEventListener('visibilitychange', resetClock);
  try {
    for (;;) {
      const now = await nextFrame();
      signal.throwIfAborted();
      if (document.hidden) continue;
      if (!renderer.intact(preset.quality, world)) throw new Error('Benchmark graphics context lost');
      if (resized()) throw new Error('Benchmark viewport changed');
      const elapsed = last ? now - last : 0;
      last = now;
      if (elapsed > 0 && world.time >= warmup) intervals.push(elapsed);
      if (world.time >= END) break;
      if (world.status !== 'running') throw new Error('Benchmark battle ended early');
      progress.update(0.4 + 0.6 * world.time / END);
      const dt = Math.min(GAME.maxFrame, elapsed / 1000);
      accumulated += dt;
      let steps = 0, simulation = 0;
      const start = performance.now();
      while (accumulated >= GAME.fixedDt && steps < GAME.maxStepsPerFrame) {
        accumulated -= GAME.fixedDt;
        const stepStart = performance.now();
        step();
        simulation += performance.now() - stepStart;
        steps++;
        for (const event of world.events.drain()) renderer.handleEvent(event);
      }
      accumulated %= GAME.fixedDt;
      // Look up at the incoming ships, then face the swarm again before the first drops.
      const look = smoothstep(ARRIVAL, ARRIVAL + 1, world.time) * (1 - smoothstep(BEACON - 2, BEACON - 1, world.time));
      view.yaw = NORTH + Math.PI * look;
      view.pitch = PITCH + 0.55 * look;
      renderer.frame(world, view, dt);
      if (world.time < warmup) continue;
      if (steps) {
        // Catch-up steps count in FPS, but shouldn't make a slow draw look like slow simulation.
        const stepMs = simulation / steps;
        simTotal += stepMs;
        workTotal += performance.now() - start - simulation + stepMs;
        cpuSamples++;
      }
      const gpuMs = renderer.gpuTime();
      if (gpuMs !== null && gpuMs > 0 && Number.isFinite(gpuMs)) {
        gpuTotal += gpuMs;
        gpuSamples++;
      }
    }
    if (!cpuSamples || !world.fleet?.ark.shots) throw new Error('Incomplete benchmark');
    progress.update(1);
    const sample = {
      ...battleFrames(intervals),
      simMs: simTotal / cpuSamples, workMs: workTotal / cpuSamples,
      gpuMs: gpuSamples ? gpuTotal / gpuSamples : null,
    };
    return { sample, preset };
  } finally {
    document.removeEventListener('visibilitychange', resetClock);
  }
}

export async function runBenchmark({ renderer, screens, audio }: Pick<Services, 'renderer' | 'screens' | 'audio'>, loader: ReturnType<typeof createLoader>, preferences: Preferences) {
  const progress = screens.benchmarkProgress();
  const { signal } = progress;
  audio.setVolume({ master: 0 });
  screens.setMissionView(true);
  const trials: VideoTrial[] = [];
  const { innerWidth, innerHeight, devicePixelRatio } = window;
  const resized = () => window.innerWidth !== innerWidth || window.innerHeight !== innerHeight || window.devicePixelRatio !== devicePixelRatio;
  try {
    for (let preset = nextVideoTrial(trials); preset; preset = nextVideoTrial(trials)) {
      progress.begin(trials.length + 1, preset);
      const world = await runSliced(buildEncounter(preset.swarm), { cancelled: () => signal.aborted });
      signal.throwIfAborted();
      if (!world) throw new Error('Missing benchmark world');
      progress.update(0.05);
      await loader.loadBenchmark(world, preset.quality, signal, (share) => progress.update(0.05 + share * 0.35));
      trials.push(await measure(renderer, world, preset, preferences, progress, resized));
    }
    renderer.clearScene();
  } catch (error) {
    if (!signal.aborted) console.warn('Benchmark stopped', error);
    const fallback = !signal.aborted && !resized() && trials.find(meetsTarget);
    await loader.setQuality(fallback ? fallback.preset.quality : preferences.quality);
    if (!fallback) trials.length = 0;
  } finally {
    screens.setMissionView(false);
    audio.setVolume({ master: preferences.master });
  }
  if (signal.aborted) return;
  if (!trials.length) { await screens.benchmarkFailed(); return; }
  const result = recommendVideo(trials);
  if (await screens.benchmarkResult(result, trials, preferences)) return result.preset;
}
