// Loading: gets a world and its scene ready in slices behind the loading screen. What does not depend on the map (textures,
// post-processing programs, the shapes of the large machines that shots meet) is prepared while a menu is open, so a drop usually only has the map's own work left.
import { LOADING } from '../config/index.ts';
import { inBackground, runSliced } from '../core/tasks.ts';
import { buildShapes } from '../sim/combat.ts';
import { buildWorld } from '../sim/world.ts';
import { T } from '../text/index.ts';
import { expectedTime, noteTime } from './pace.ts';
import type { Perf } from '../core/perf.ts';
import type { SliceOptions } from '../core/tasks.ts';
import type { createRenderer } from '../render/renderer3d.ts';
import type { QualityName } from '../render/types.ts';
import type { createHud } from '../ui/hud.ts';
import type { createScreens } from '../ui/screens.ts';
import type { Audio } from '../ui/screens/kit.ts';
import type { LoadInfo, createLoadingScreen } from '../ui/loading.ts';
import type { World, WorldOptions } from '../sim/types.ts';
import type { MissionId } from '../config/index.ts';
import type { GameMap } from '../sim/terrain.ts';
import type { MissionResult } from '../sim/director.ts';

export interface Services {
  renderer: ReturnType<typeof createRenderer>;
  audio: Audio;
  hud: ReturnType<typeof createHud>;
  screens: ReturnType<typeof createScreens>;
  perf: Perf;
}
export interface Load {
  info: Omit<LoadInfo, 'expected'>;
  mapJob?: ReturnType<typeof inBackground<GameMap>>;
  onWon?(result: MissionResult): void;
}
type LoadingView = ReturnType<typeof createLoadingScreen>;

/** Creates the loader and starts preparing at once. */
export function createLoader({ renderer, audio, hud, screens, perf }: Services) {
  let preparing: ReturnType<typeof inBackground<void>>;
  function* ahead() {
    yield* renderer.prepare();
    yield* buildShapes();
  }
  const prepare = () => { preparing = inBackground(ahead(), LOADING.idleBudget); };
  prepare();

  /** Drop everything on the GPU and prepare anew for a quality preset. */
  async function reset(quality?: QualityName) {
    await preparing.stop();
    renderer.setQuality(quality);
    prepare();
  }

  /** Do a phase of a loading: work(how) -> promise. */
  function run<Result>(id: string, work: (how: SliceOptions) => Promise<Result>) {
    perf.phase(id);
    return work({ budget: LOADING.budget, onSlice: perf.phaseSlice });
  }

  /** What does not depend on the map first, then the scene of a world, stage by stage. */
  async function loadScene(world: World) {
    if (!renderer.intact()) await reset();
    await run('textures', (how) => preparing.join(how));
    for (const [id, steps] of renderer.buildScene(world)) await run(id, (how) => runSliced(steps, how));
    if (!renderer.intact()) throw new Error('the graphics context was lost while loading');
  }

  /** Show a loading screen while work(view, done) runs; it calls done() once everything is there. kind: 'drop' | 'redraw' (pace.ts). Resolves its result, or null once the player has dismissed a failure. */
  async function behindScreen<Result>(kind: 'drop' | 'redraw', info: Load['info'], work: (view: LoadingView, done: () => void) => Promise<Result>) {
    const view = screens.loading({ ...info, expected: expectedTime(kind) }), since = performance.now();
    try {
      return await work(view, () => { perf.phasesDone(); noteTime(kind, performance.now() - since); });
    } catch (err) {
      console.error(err);
      perf.phasesDone();
      await reset();
      await view.fail(T.screens.loading.why);
      return null;
    } finally {
      view.hide();
    }
  }

  return {
    /**
     * Build the world buildWorld(missionId, options) describes and its scene; resolves the world once the player has clicked to
     * drop, or null when loading failed. mapJob: an inBackground() job that builds options.map. onDrop() runs inside the click.
     */
    enter: (missionId: MissionId, options: WorldOptions, { info, mapJob, onDrop }: Load & { onDrop(): void }) => behindScreen('drop', info, async (view, done) => {
      const world = await run('map', async (how) => {
        const map = mapJob ? await mapJob.join(how) : options.map;
        const built = await runSliced(buildWorld(missionId, { ...options, map }), how);
        if (!built) throw new Error('Mission loading cancelled');
        await runSliced(hud.prepare(built), how);
        await runSliced(view.show(built), how);
        return built;
      });
      await loadScene(world);
      await run('sounds', (how) => runSliced(audio.prepare(), how));
      done();
      await view.ready(onDrop);
      return world;
    }),

    /** Switch the quality preset. */
    setQuality: reset,

    /** The benchmark borrows the renderer, never the mission, its loading record or its HUD. */
    async loadBenchmark(world: World, quality: QualityName, signal: AbortSignal, progress: (fraction: number) => void) {
      if (!renderer.intact(quality)) await reset(quality);
      const cancel = () => void preparing.stop();
      signal.addEventListener('abort', cancel);
      try {
        signal.throwIfAborted();
        await preparing.join({ budget: LOADING.budget, onProgress: (share) => progress(share * 0.3) });
        signal.throwIfAborted();
        const phases = renderer.buildScene(world);
        for (const [index, [, steps]] of phases.entries()) {
          const report = (share: number) => progress(0.3 + 0.7 * (index + share) / phases.length);
          report(0);
          await runSliced(steps, {
            cancelled: () => signal.aborted,
            onProgress: report,
          });
          signal.throwIfAborted();
        }
        if (!renderer.intact(quality, world)) throw new Error('Benchmark graphics context lost');
      } finally {
        signal.removeEventListener('abort', cancel);
      }
    },

    /** Make the scene of a paused mission's world again, for a quality preset. Resolves false on failure. */
    async rebuild(quality: QualityName, world: World) {
      await reset(quality);
      const info = { eyebrow: T.screens.loading.again, title: T.screens.loading.redraw };
      return !!(await behindScreen('redraw', info, async (view, done) => { await loadScene(world); done(); return true; }));
    },
  };
}
