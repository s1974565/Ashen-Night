// Waiting for the GPU without blocking the page, and linking shader programs that way.
import { LOADING } from '../config/index.js';

const MAX_QUERIES = 4; // timer queries waiting for their answer

/**
 * Any query that needs an answer at once (readPixels, link status, uniform locations of a fresh program) freezes the page until
 * the driver has done everything issued so far, for seconds in Firefox. So slow work is issued, waited for with a fence (or, in
 * Chrome, the completion status of KHR_parallel_shader_compile), and only touched again after that.
 * fence()   promise: the GPU has finished everything issued so far.
 * read()    promise: the pixels of a render target, as renderer.readRenderTargetPixels() writes them.
 * link()    issue programs now; returns the steps that end when they can be drawn with.
 * linkAll() steps that link many programs, a few at a time.
 * failed    names of the programs the driver refused; what uses them stays invisible.
 * back()    promise: the context is there; rejects when the browser does not give a lost one back.
 */
export function createGpu(renderer) {
  const gl = renderer.getContext();
  const F = LOADING.fence;
  const parallel = renderer.extensions.has('KHR_parallel_shader_compile');
  const failed = new Set();
  let answers = true; // false once the GPU never reported back: then only the event loop paces the work

  /** Resolves when pending() turns false, looked at every few ms; `false` when that took longer than F.giveUp. */
  function until(pending) {
    const deadline = performance.now() + F.giveUp;
    return new Promise((resolve) => {
      const look = () => {
        if (!pending() || gl.isContextLost()) resolve(true);
        else if (performance.now() > deadline) resolve(false);
        else setTimeout(look, F.poll);
      };
      setTimeout(look, 0);
    });
  }

  async function fence() {
    const sync = answers && gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    if (!sync) return;
    answers = await until(() => gl.clientWaitSync(sync, 0, 0) === gl.TIMEOUT_EXPIRED);
    gl.deleteSync(sync);
  }

  async function read(target, width, height, pixels) {
    if (answers) await renderer.readRenderTargetPixelsAsync(target, 0, 0, width, height, pixels);
    else renderer.readRenderTargetPixels(target, 0, 0, width, height, pixels);
    return pixels;
  }

  async function back() {
    const deadline = performance.now() + F.giveUp;
    while (gl.isContextLost()) {
      if (performance.now() > deadline) throw new Error('the graphics context did not come back');
      await new Promise((resolve) => setTimeout(resolve, F.lostPoll));
    }
  }

  /** Programs fresh from the driver: note the ones it refused. */
  function settle(p) {
    // three.js asks for these at the first draw, and that answer waits for every draw queued before it: ask now
    p.getUniforms();
    p.getAttributes();
    if (gl.getProgramParameter(p.program, gl.LINK_STATUS) || gl.isContextLost()) return;
    failed.add(p.name);
    console.error(`shader program ${p.name}: ${gl.getProgramInfoLog(p.program)}`);
  }

  /**
   * meshes: objects as they will be drawn (one per program). camera, scene (its lights, fog and environment are part of the
   * programs) and target (render target, or null for the screen) as in the draw.
   */
  function link(meshes, { camera, scene = null, target = null }) {
    const previous = renderer.getRenderTarget();
    renderer.setRenderTarget(target);
    const materials = renderer.compile({ traverse: (f) => meshes.forEach(f), traverseVisible() {} }, camera, scene);
    renderer.setRenderTarget(previous);
    const programs = () => [...materials].flatMap((m) => [...(renderer.properties.get(m).programs?.values() ?? [])]);
    const linked = parallel && answers ? until(() => !programs().every((p) => p.isReady())).then((done) => { answers = done; }) : fence();
    return function* ready() {
      yield linked;
      programs().forEach(settle);
    };
  }

  const atOnce = LOADING.linkAtOnce[parallel ? 'parallel' : 'serial'];
  return {
    parallel, atOnce, failed, fence, read, back, link,
    * linkAll(meshes, how) {
      for (let i = 0; i < meshes.length; i += atOnce) {
        yield* link(meshes.slice(i, i + atOnce), how)();
        yield Math.min(1, (i + atOnce) / meshes.length);
      }
    },
  };
}

/** The name of the graphics device, as far as the browser tells it. */
export function gpuName(gl) {
  const name = gl.getParameter(gl.RENDERER); // Firefox gives the device here (made vague); Chrome says only "WebKit WebGL"
  const info = /^WebKit/.test(name) && gl.getExtension('WEBGL_debug_renderer_info');
  return info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : name;
}

/** GPU time per frame from timer queries; `ms` stays null where the browser has none (Firefox). */
export function createGpuTimer(gl) {
  const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  const waiting = [];
  const timer = { ms: null, begin() {}, end() {} };
  if (!ext) return timer;
  let open = null;
  gl.canvas.addEventListener('webglcontextrestored', () => { // queries of the lost context never answer
    waiting.length = 0;
    open = null;
    gl.getExtension('EXT_disjoint_timer_query_webgl2'); // off again until asked for
  });
  return Object.assign(timer, {
    begin() {
      if (waiting.length && gl.getQueryParameter(waiting[0], gl.QUERY_RESULT_AVAILABLE)) {
        const query = waiting.shift();
        if (!gl.getParameter(ext.GPU_DISJOINT_EXT)) timer.ms = gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6;
        gl.deleteQuery(query);
      }
      if (waiting.length > MAX_QUERIES) return;
      open = gl.createQuery();
      gl.beginQuery(ext.TIME_ELAPSED_EXT, open);
    },
    end() {
      if (!open) return;
      gl.endQuery(ext.TIME_ELAPSED_EXT);
      waiting.push(open);
      open = null;
    },
  });
}
