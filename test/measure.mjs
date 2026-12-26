// Load and combat measurement of a built page in headless Chromium. It wraps WebGL before the page starts: programs linked,
// calls that make the CPU wait for the GPU, and when they happen. env: FRAMES per scene, LOAD_ONLY, MUTE (no audio clock),
// DRY (combat skips the drawing itself, so hundreds of frames give the CPU cost of warm code), HORDE = machines added to the
// crowd, ASSAULT = machines in a one-sided assault measured from its announcement until it has all climbed out.
// usage: PLAYWRIGHT=… CHROME=… node test/measure.mjs <dist/index.html> [query] [quality] [out.json]
import path from 'node:path';
import fs from 'node:fs';
import { launch, openTab, WITH_SOUND } from './lib/browser.mjs';
import { withWrap } from './lib/webgl.mjs';
import { presetQuality } from './page.mjs';

const [file = 'dist/index.html', query = 'skirmish=township:rain:night&seed=3', quality = 'medium', out = ''] = process.argv.slice(2);
const DRY = !!process.env.DRY;
const FRAMES = +(process.env.FRAMES || (DRY ? 600 : 16));

/** Runs in the page before any game code. */
function hook(wrap) {
  const M = (window.__m = { links: [], sync: {}, long: [], draws: 0 });
  new PerformanceObserver((l) => l.getEntries().forEach((e) => M.long.push([Math.round(e.startTime), Math.round(e.duration)]))).observe({ entryTypes: ['longtask'] });
  wrap('linkProgram', function (o, a) { M.links.push(Math.round(performance.now())); return o.apply(this, a); });
  // each of these waits for all queued GPU work in Firefox (no KHR_parallel_shader_compile there)
  for (const n of ['readPixels', 'getProgramParameter', 'getProgramInfoLog', 'getShaderInfoLog', 'getShaderParameter', 'getError', 'getBufferSubData', 'finish']) {
    wrap(n, function (o, a) {
      if (n === 'readPixels' && typeof a[6] === 'number') return o.apply(this, a); // into a pixel buffer: does not wait
      const t = performance.now();
      const r = o.apply(this, a);
      const s = (M.sync[n] ||= { n: 0, ms: 0, max: 0 });
      const d = performance.now() - t;
      s.n++; s.ms += d; s.max = Math.max(s.max, d);
      return r;
    });
  }
  for (const n of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'multiDrawElementsWEBGL']) wrap(n, function (o, a) { M.draws++; return M.dry ? undefined : o.apply(this, a); });
}

/** Drives combat by hand: each frame's CPU cost is timed on its own, the GPU is drained outside the timing. */
async function combat({ frames, dry, horde, assault }) {
  const M = window.__m, a = window.__ashen, L = a.loop, w = L.world, gl = document.getElementById('game').getContext('webgl2');
  M.dry = dry;
  a.input.settings.sensitivity = 0;
  a.input.state.locked = true;
  const real = L.onFrame;
  L.onFrame = () => {};
  const R = a.renderer, drawFrame = R.frame.bind(R), on = R.handleEvent.bind(R);
  let render = 0, skip = false;
  R.frame = (...x) => { if (skip) return; const t = performance.now(); drawFrame(...x); render += performance.now() - t; };
  R.handleEvent = (e) => { const t = performance.now(); on(e); render += performance.now() - t; };
  const drain = async () => { gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); await new Promise((r) => setTimeout(r, 0)); };
  const step = async (dt = 1 / 60) => {
    a.input.state.locked = true;
    w.player.hp = Math.max(w.player.hp, 500); // outlives any number of frames
    const n0 = M.links.length, d0 = M.draws, t = performance.now();
    render = 0;
    real(dt);
    const ms = performance.now() - t, wait = performance.now();
    await drain();
    return { ms, render, other: ms - render, gpu: performance.now() - wait, links: M.links.length - n0, draws: M.draws - d0 };
  };
  const mean = (l, k) => l.reduce((s, x) => s + x[k], 0) / (l.length || 1);
  const quantile = (l, q) => l.map((x) => x.ms).sort((p, r) => p - r)[Math.ceil(l.length * q) - 1];
  const sum = (l) => ({ frames: l.length, cpu: +mean(l, 'ms').toFixed(2), render: +mean(l, 'render').toFixed(2), simHudAudio: +mean(l, 'other').toFixed(2),
    p99Cpu: +quantile(l, 0.99).toFixed(1), maxCpu: +quantile(l, 1).toFixed(1), gpuWait: +mean(l, 'gpu').toFixed(0), draws: Math.round(mean(l, 'draws')), links: l.reduce((s, x) => s + x.links, 0) });
  const run = async (n, dt) => { const l = []; for (let i = 0; i < n; i++) l.push(await step(dt)); return l; };
  /** Advances the simulation without drawing. */
  const fast = async (sec) => { skip = true; for (let t = 0; t < sec; t += 1 / 12) { w.player.hp = Math.max(w.player.hp, 500); real(1 / 12); if (Math.round(t * 12) % 24 === 0) await new Promise((r) => setTimeout(r, 0)); } skip = false; };
  const res = {}, note = (what) => console.info(`[measure] ${what}`);
  await run(3);
  res.quiet = sum(await run(Math.ceil(frames / 2)));
  note(`quiet ${JSON.stringify(res.quiet)}`);
  const p = w.player;
  const at = (d) => [p.x + Math.cos(p.aim) * d, p.y + Math.sin(p.aim) * d];
  a.explode(...at(220), 90, 60);
  res.firstExplosion = sum(await run(4));
  a.explode(...at(260), 90, 60);
  res.secondExplosion = sum(await run(4));
  note('explosions');
  res.strikes = {};
  for (const id of w.call.loadout) {
    const [x, y] = at(320);
    w.beacons.push({ id, x, y, tx: x, ty: y, dirX: 1, dirY: 0, landed: true, timer: 0.02, t: 0 });
    const l = [];
    for (let i = 0; i < 8; i++) l.push(await step(1 / 12));
    res.strikes[id] = sum(l);
    note(id);
  }
  await fast(40);
  if (horde) {
    w.packs.pool = horde;
    await fast(12); // a pack takes its time to climb out
  }
  res.enemies = w.enemies.length;
  note(`${res.enemies} enemies`);
  const c = await run(frames);
  res.crowd = sum(c);
  if (assault) {
    Object.assign(w.endless, { phase: 'push', t: 60, assaults: [60] });
    await run(1);
    w.assault.n = assault;
    const l = [];
    while (w.assault) l.push(await step(1 / 30));
    res.assault = { ...sum(l), enemies: w.enemies.length };
  }
  return res;
}

const browser = await launch(...(process.env.MUTE ? [] : [WITH_SOUND]));
const { page, errors } = await openTab(browser, { width: 480, height: 270, warnings: true });
page.on('console', (m) => { if (m.text().startsWith('[measure]')) console.error(new Date().toISOString().slice(11, 19), m.text()); });
await presetQuality(page, quality);
await page.addInitScript(withWrap(hook));
const cdp = await page.context().newCDPSession(page);
await cdp.send('Profiler.enable');
await cdp.send('Profiler.setSamplingInterval', { interval: 1000 });
await cdp.send('Profiler.start');
const t0 = Date.now();
await page.goto('file://' + path.resolve(file) + '?' + query);
// loaded: the drop prompt is up or the mission runs
await page.waitForFunction(() => document.querySelector('.overlay.loading.asking, .overlay.loading.failed')
  || (window.__ashen?.loop.world && window.__ashen.loop.onFrame && window.__ashen.renderer.stats().calls > 5), null, { polling: 50 });
const loadMs = Date.now() - t0;
console.error(`loaded in ${loadMs} ms`);
const { profile } = await cdp.send('Profiler.stop');
const load = await page.evaluate(() => {
  const M = window.__m, long = M.long.map((x) => x[1]).sort((a, b) => b - a);
  return { longest: long[0] || 0, over50: long.length, over500: long.filter((x) => x > 500).length, blockedMs: long.reduce((s, x) => s + x, 0), top: long.slice(0, 6), links: M.links.length, sync: structuredClone(M.sync), phases: window.__ashen.perf?.phases?.() };
});
await page.evaluate(() => { window.__m.sync = {}; document.querySelector('.overlay.loading .btn')?.click(); });
await page.waitForFunction(() => window.__ashen.loop.world?.player.mode === 'mech', null, { polling: 50 });

/** Inclusive CPU milliseconds per function name of interest. */
function inclusive(prof) {
  const byId = new Map(prof.nodes.map((n) => [n.id, n])), parent = new Map();
  for (const n of prof.nodes) for (const c of n.children || []) parent.set(c, n.id);
  const ms = {};
  prof.samples.forEach((id, i) => {
    const dt = prof.timeDeltas[i] / 1000, seen = new Set();
    for (let k = id; k; k = parent.get(k)) { const f = byId.get(k).callFrame; if (f.functionName) seen.add(f.functionName); }
    for (const n of seen) ms[n] = (ms[n] || 0) + dt;
  });
  return Object.entries(ms).filter(([, v]) => v > 15).sort((a, b) => b[1] - a[1]).slice(0, 70).map(([k, v]) => [k, Math.round(v)]);
}
const fight = process.env.LOAD_ONLY ? null : await page.evaluate(combat, { frames: FRAMES, dry: DRY, horde: +(process.env.HORDE || 0), assault: +(process.env.ASSAULT || 0) });
const syncCombat = await page.evaluate(() => { const s = window.__m.sync; delete s.readPixels; return s; }); // readPixels there is the probe's own
await browser.close();
const result = { file, query, quality, loadMs, load, fight, syncCombat, errors: errors.slice(0, 8), profile: inclusive(profile) };
if (out) fs.writeFileSync(out, JSON.stringify(result, null, 1));
const { profile: prof, ...rest } = result;
console.log(JSON.stringify(rest, null, 1));
console.log(prof.map(([k, v]) => `${k} ${v}`).join(' | '));
