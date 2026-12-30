// A browser tab without a browser: the page's elements (fixtures/dom.js), input events, pointer lock, storage, timers, and
// animation frames that come when the tool asks for them. The game's one script runs in node's own global scope.
import vm from 'node:vm';
import { Blob } from 'node:buffer';
import { Element, installDom } from '../../fixtures/dom.js';
import { AudioStandIn, WorkerStandIn } from './audio.mjs';
import { createGl } from './gl.mjs';

const VIEW = { innerWidth: 1600, innerHeight: 900, devicePixelRatio: 1 };
const HASTE = 10; // pauses in the menus pass this many times faster
const SCRIPT_NAME = 'game.js';

/** Splits a built page into its body's elements and its script. */
function readPage(html) {
  const from = html.lastIndexOf('<script>') + '<script>'.length;
  const elements = [...html.slice(html.indexOf('<body'), from).matchAll(/<(canvas|div) id="(\w+)"/g)].map(([, tag, id]) => ({ tag, id }));
  return { elements, script: html.slice(from, html.lastIndexOf('</script>')) };
}

/** Turns the places of a stack in the built script into source files: esbuild names each before its code. */
function createWhere(script) {
  const lines = script.split('\n');
  return (stack) => String(stack).replace(new RegExp(`${SCRIPT_NAME}:(\\d+)(?::\\d+)?`, 'g'), (place, n) => {
    for (let i = +n - 1; i >= 0; i--) if (/^\s*\/\/ \S+\.ts$/.test(lines[i])) return `${lines[i].trim().slice(3)} (+${n - 1 - i})`;
    return place;
  });
}

/**
 * Opens a built page. query: the address after "?"; storage: {key: value} there already; checks: look at every draw (glwatch.mjs).
 * released: the version that the page is told is out; there is no network without it. report(problem): thrown errors, rejected promises, console.error and what the checks find.
 */
export function openPage(html, { query = '', storage = {}, checks = true, released = null, report }) {
  const { elements, script } = readPage(html), where = createWhere(script);
  const { body, window } = installDom(), head = document.createElement('html'), ids = {};
  head.append(body);
  Object.assign(document, { documentElement: head, activeElement: body, getElementById: (id) => ids[id] ?? null, querySelector: (selector) => head.querySelector(selector), pointerLockElement: null, fullscreenElement: null, visibilityState: 'visible' });
  for (const { tag, id } of elements) body.append((ids[id] = Object.assign(document.createElement(tag), { id })));
  for (const [key, value] of Object.entries(storage)) localStorage.setItem(key, typeof value === 'string' ? value : JSON.stringify(value));

  const failed = (error) => report(where(error?.stack ?? error));
  process.on('uncaughtException', failed);
  process.on('unhandledRejection', failed);
  const warnings = new Set();
  console.error = (...args) => report(`console.error: ${args.map((a) => where(a?.stack ?? a)).join(' ')}`);
  console.warn = (...args) => warnings.add(args.join(' '));

  let gl = null, moment = 0, waiting = [], handles = 0, copied = '';
  const canvas = ids.game, plain = canvas.getContext;
  canvas.getContext = function getContext(kind, attributes) {
    if (kind !== 'webgl2') return kind === '2d' ? plain.call(this) : null;
    gl ??= createGl(canvas, { script, attributes: { alpha: true, depth: true, ...attributes }, checks, report });
    return gl.gl;
  };

  const lock = (element) => {
    document.pointerLockElement = element;
    setImmediate(() => document.dispatchEvent({ type: 'pointerlockchange' }));
  };
  Element.prototype.requestPointerLock = async function requestPointerLock() { lock(this); };
  document.exitPointerLock = () => { if (document.pointerLockElement) lock(null); };
  head.requestFullscreen = async () => { document.fullscreenElement = head; };
  document.exitFullscreen = async () => { document.fullscreenElement = null; };

  const { setTimeout: later, setInterval: every } = globalThis;
  const page = {
    matchMedia: () => ({ matches: false }),
    fetch: async () => { if (released) return Response.json({ version: released }); throw new TypeError('no network'); },
    ...VIEW, window, location: { search: query && `?${query}`, href: 'file:///game' }, AudioContext: AudioStandIn, Worker: WorkerStandIn, Blob,
    navigator: { userAgent: 'stand-in', hardwareConcurrency: 4, languages: [process.env.GAME_LANGUAGE ?? 'ko'], clipboard: { async writeText(text) { copied = text; } }, keyboard: { async lock() {}, unlock() {} } },
    requestAnimationFrame(f) { waiting.push({ id: ++handles, f }); return handles; },
    cancelAnimationFrame(id) { waiting = waiting.filter((w) => w.id !== id); },
    setTimeout: (f, ms, ...args) => later(f, ms / HASTE, ...args),
    setInterval: (f, ms, ...args) => every(f, ms / HASTE, ...args),
  };
  for (const [name, value] of Object.entries(page)) {
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    if (name !== 'window') window[name] = value;
  }

  /** Something the user does; true unless the page prevents what a browser would do with it. */
  const dispatch = (target, type, details = {}) => {
    try {
      return target.dispatchEvent({ type, bubbles: target !== window, ...details });
    } catch (error) {
      failed(error);
      return false;
    }
  };

  return {
    window, body, ids, dispatch, warnings, sound: AudioStandIn.opened,
    frames: 0, cost: 0, // frames so far, ms the page's own code took for the last one
    get copied() { return copied; },
    get counts() { return gl.counts; },
    start: () => new vm.Script(script, { filename: SCRIPT_NAME }).runInThisContext(),
    /** One animation frame, dt seconds after the last one. Resolves nothing: promises and timers get their turn with pause(). */
    frame(dt) {
      moment += dt * 1000;
      for (const context of AudioStandIn.opened) context.tick(dt);
      const now = waiting;
      waiting = [];
      if (!now.length) throw new Error('the page asks for no more animation frames');
      const from = performance.now();
      for (const { f } of now) try { f(moment); } catch (error) { failed(error); }
      this.cost = performance.now() - from;
      this.frames++;
    },
    /** Lets promises, messages and timers run. */
    pause: (ms = 0) => new Promise((resolve) => (ms ? later(resolve, ms) : setImmediate(resolve))),
  };
}
