// Loading: gets a world and its scene ready in slices behind the loading screen. What does not depend on the map (textures,
// post-processing programs) is prepared while a menu is open, so a drop usually only has the map's own work left.
import { LOADING } from '../config/index.js';
import { inBackground, runSliced } from '../core/tasks.js';
import { buildWorld } from '../sim/world.js';

const FAILED = '전장을 불러오다가 문제가 생겼어요. 다시 시도해도 같으면 페이지를 새로 고치거나, 설정에서 화질을 바꿔 보세요.';

/** Creates the loader and starts preparing at once. */
export function createLoader({ renderer, audio, hud, screens, perf }) {
  let preparing;
  const prepare = () => { preparing = inBackground(renderer.prepare(), LOADING.idleBudget); };
  prepare();

  /** Drop everything on the GPU and prepare anew for a quality preset. */
  async function reset(quality) {
    await preparing.stop();
    renderer.setQuality(quality);
    prepare();
  }

  /** The phases of LOADING in `ids` as one bar on a loading screen: run(id, work(how) -> promise) for each in turn. */
  function progress(view, ids) {
    const phases = LOADING.phases.filter((p) => ids.includes(p.id));
    const total = phases.reduce((sum, p) => sum + p.weight, 0);
    let before = 0;
    return function run(id, work) {
      const { label, weight } = phases.find((p) => p.id === id), from = before;
      const onProgress = (f) => view.set((from + weight * f) / total, label);
      before += weight;
      perf.phase(id, label);
      onProgress(0);
      return work({ budget: LOADING.budget, onProgress, onSlice: perf.phaseSlice });
    };
  }

  /** Textures first, then the scene of a world, stage by stage. */
  async function loadScene(run, world) {
    if (!renderer.intact()) await reset();
    await run('textures', (how) => preparing.join(how));
    for (const [id, steps] of renderer.buildScene(world)) await run(id, (how) => runSliced(steps, how));
    if (!renderer.intact()) throw new Error('the graphics context was lost while loading');
  }

  /** Show a loading screen while work(view) runs. Resolves its result, or null once the player has dismissed a failure. */
  async function behindScreen(info, work) {
    const view = screens.loading(info);
    try {
      return await work(view);
    } catch (err) {
      console.error(err);
      perf.phasesDone();
      await reset();
      await view.fail(FAILED);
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
    enter: (missionId, options, { info, mapJob, onDrop }) => behindScreen(info, async (view) => {
      const run = progress(view, LOADING.phases.map((p) => p.id));
      const world = await run('map', async (how) => {
        const map = mapJob ? await mapJob.join(how) : options.map;
        const built = await runSliced(buildWorld(missionId, { ...options, map }), how);
        await runSliced(hud.prepare(built), how);
        return built;
      });
      await loadScene(run, world);
      await run('sounds', (how) => runSliced(audio.prepare(), how));
      perf.phasesDone();
      await view.ready(onDrop);
      return world;
    }),

    /** Switch the quality preset. */
    setQuality: reset,

    /** Make the scene of a paused mission's world again, for a quality preset. Resolves false on failure. */
    async rebuild(quality, world) {
      await reset(quality);
      const ids = LOADING.phases.map((p) => p.id).filter((id) => !['map', 'sounds'].includes(id));
      const info = { eyebrow: '다시 준비하는 중', title: '전장을 다시 그리고 있어요' };
      return !!(await behindScreen(info, async (view) => { await loadScene(progress(view, ids), world); perf.phasesDone(); return true; }));
    },
  };
}
