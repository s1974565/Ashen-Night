// Loading: gets a world and its scene ready in slices behind the loading screen. What does not depend on the map (textures,
// post-processing programs, the shapes of the large machines that shots meet) is prepared while a menu is open, so a drop usually only has the map's own work left.
import { LOADING } from '../config/index.js';
import { inBackground, runSliced } from '../core/tasks.js';
import { buildShapes } from '../sim/combat.js';
import { buildWorld } from '../sim/world.js';
import { T } from '../text/index.js';
import { expectedTime, noteTime } from './pace.js';

/** Creates the loader and starts preparing at once. */
export function createLoader({ renderer, audio, hud, screens, perf }) {
  let preparing;
  function* ahead() {
    yield* renderer.prepare();
    yield* buildShapes();
  }
  const prepare = () => { preparing = inBackground(ahead(), LOADING.idleBudget); };
  prepare();

  /** Drop everything on the GPU and prepare anew for a quality preset. */
  async function reset(quality) {
    await preparing.stop();
    renderer.setQuality(quality);
    prepare();
  }

  /** Do a phase of a loading: work(how) -> promise. */
  function run(id, work) {
    perf.phase(id);
    return work({ budget: LOADING.budget, onSlice: perf.phaseSlice });
  }

  /** What does not depend on the map first, then the scene of a world, stage by stage. */
  async function loadScene(world) {
    if (!renderer.intact()) await reset();
    await run('textures', (how) => preparing.join(how));
    for (const [id, steps] of renderer.buildScene(world)) await run(id, (how) => runSliced(steps, how));
    if (!renderer.intact()) throw new Error('the graphics context was lost while loading');
  }

  /** Show a loading screen while work(view, done) runs; it calls done() once everything is there. kind: 'drop' | 'redraw' (pace.js). Resolves its result, or null once the player has dismissed a failure. */
  async function behindScreen(kind, info, work) {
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
    enter: (missionId, options, { info, mapJob, onDrop }) => behindScreen('drop', info, async (view, done) => {
      const world = await run('map', async (how) => {
        const map = mapJob ? await mapJob.join(how) : options.map;
        const built = await runSliced(buildWorld(missionId, { ...options, map }), how);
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

    /** Make the scene of a paused mission's world again, for a quality preset. Resolves false on failure. */
    async rebuild(quality, world) {
      await reset(quality);
      const info = { eyebrow: T.screens.loading.again, title: T.screens.loading.redraw };
      return !!(await behindScreen('redraw', info, async (view, done) => { await loadScene(world); done(); return true; }));
    },
  };
}
