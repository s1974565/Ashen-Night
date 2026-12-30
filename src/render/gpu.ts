// Waiting for the GPU without blocking the page, and linking shader programs that way.
import type * as Three from 'three';
import { Object3D } from 'three';
import { LOADING } from '../config/index.ts';

interface LinkOptions {
  camera: Three.Camera;
  scene?: Three.Scene;
  target?: Three.WebGLRenderTarget | null;
}
interface GpuProgram {
  name: string;
  program: WebGLProgram;
  getUniforms(): unknown;
  getAttributes(): unknown;
  isReady(): boolean;
}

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
export function createGpu(renderer: Three.WebGLRenderer) {
  const context = renderer.getContext();
  if (!('fenceSync' in context)) throw new Error('WebGL2 is not available');
  const gl = context;
  const fenceLook = LOADING.fence;
  const parallel = renderer.extensions.has('KHR_parallel_shader_compile');
  const failed = new Set<string>();
  let answers = true; // false once the GPU never reported back: then only the event loop paces the work

  /** Resolves when pending() turns false, looked at every few ms; `false` when that took longer than F.giveUp. */
  function until(pending: () => boolean) {
    const deadline = performance.now() + fenceLook.giveUp;
    return new Promise<boolean>((resolve) => {
      const look = () => {
        if (!pending() || gl.isContextLost()) resolve(true);
        else if (performance.now() > deadline) resolve(false);
        else setTimeout(look, fenceLook.poll);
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

  async function read<Pixels extends Three.TypedArray>(target: Three.WebGLRenderTarget, width: number, height: number, pixels: Pixels) {
    if (answers) await renderer.readRenderTargetPixelsAsync(target, 0, 0, width, height, pixels);
    else renderer.readRenderTargetPixels(target, 0, 0, width, height, pixels);
    return pixels;
  }

  async function back() {
    const deadline = performance.now() + fenceLook.giveUp;
    while (gl.isContextLost()) {
      if (performance.now() > deadline) throw new Error('the graphics context did not come back');
      await new Promise<void>((resolve) => setTimeout(resolve, fenceLook.lostPoll));
    }
  }

  /** Programs fresh from the driver: note the ones it refused. */
  function settle(program: GpuProgram) {
    // three.js asks for these at the first draw, and that answer waits for every draw queued before it: ask now
    program.getUniforms();
    program.getAttributes();
    if (gl.getProgramParameter(program.program, gl.LINK_STATUS) || gl.isContextLost()) return;
    failed.add(program.name);
    console.error(`shader program ${program.name}: ${gl.getProgramInfoLog(program.program)}`);
  }

  /**
   * meshes: objects as they will be drawn (one per program). camera, scene (its lights, fog and environment are part of the
   * programs) and target (render target, or null for the screen) as in the draw.
   */
  function link(meshes: Three.Object3D[], { camera, scene, target = null }: LinkOptions) {
    // Compile just this batch. Reparenting it would disturb the live scene.
    const batch = new Object3D();
    batch.traverse = (visit) => meshes.forEach(visit);
    const previous = renderer.getRenderTarget();
    renderer.setRenderTarget(target);
    let materials: Set<Three.Material>;
    try {
      materials = renderer.compile(batch, camera, scene);
    } finally {
      renderer.setRenderTarget(previous);
    }
    const programs = new Set<GpuProgram>();
    for (const material of materials) {
      const state = renderer.properties.get(material);
      if (state && typeof state === 'object' && 'programs' in state && state.programs instanceof Map) {
        for (const program of state.programs.values()) programs.add(program);
      }
    }
    const pending = () => {
      for (const program of programs) if (!program.isReady()) return true;
      return false;
    };
    const linked = parallel && answers ? until(pending).then((done) => { answers = done; }) : fence();
    return function* ready() {
      yield linked;
      programs.forEach(settle);
    };
  }

  const atOnce = LOADING.linkAtOnce[parallel ? 'parallel' : 'serial'];
  return {
    gl, parallel, atOnce, failed, fence, read, back, link,
    * linkAll(meshes: Three.Object3D[], how: LinkOptions) {
      for (let index = 0; index < meshes.length; index += atOnce) {
        yield* link(meshes.slice(index, index + atOnce), how)();
        yield Math.min(1, (index + atOnce) / meshes.length);
      }
    },
  };
}

/** The name of the graphics device, as far as the browser tells it. */
export function gpuName(gl: WebGL2RenderingContext) {
  const name = gl.getParameter(gl.RENDERER); // Firefox gives the device here (made vague); Chrome says only "WebKit WebGL"
  const info = /^WebKit/.test(name) && gl.getExtension('WEBGL_debug_renderer_info');
  return info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : name;
}

/** GPU time per frame from timer queries; `ms` stays null where the browser has none (Firefox). */
export function createGpuTimer(gl: WebGL2RenderingContext) {
  const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  const waiting: WebGLQuery[] = [];
  const timer: { ms: number | null; begin(): void; end(): void; dispose(): void } = { ms: null, begin() {}, end() {}, dispose() {} };
  if (!ext) return timer;
  let open: WebGLQuery | null = null;
  function restored() { // queries of the lost context never answer
    waiting.length = 0;
    open = null;
    gl.getExtension('EXT_disjoint_timer_query_webgl2'); // off again until asked for
  }
  gl.canvas.addEventListener('webglcontextrestored', restored);
  return Object.assign(timer, {
    dispose() {
      gl.canvas.removeEventListener('webglcontextrestored', restored);
      timer.end();
      for (const query of waiting) gl.deleteQuery(query);
      waiting.length = 0;
    },
    begin() {
      const query = waiting[0];
      if (query && gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) {
        waiting.shift();
        if (!gl.getParameter(ext.GPU_DISJOINT_EXT)) timer.ms = gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6;
        gl.deleteQuery(query);
      }
      if (waiting.length > MAX_QUERIES) return;
      open = gl.createQuery();
      if (open) gl.beginQuery(ext.TIME_ELAPSED_EXT, open);
    },
    end() {
      if (!open) return;
      gl.endQuery(ext.TIME_ELAPSED_EXT);
      waiting.push(open);
      open = null;
    },
  });
}
