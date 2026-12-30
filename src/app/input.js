// Keyboard and mouse → per-step simulation input (first person): pointer-lock look, WASD, arrow strike codes,
// free-play extraction call (V) and perk picks (1/2/3 or a click on a card).
import { CONTROLS, SETTINGS, SOUND } from '../config/index.js';
import { clamp } from '../core/math.js';
import { load, store } from '../core/storage.js';
import { throwPoint } from '../sim/calls.js';
import { emptyInput } from '../sim/world.js';

const has = (keys, list) => list.some((k) => keys.has(k));
const ALL_BOUND = new Set([...Object.values(CONTROLS.move).flat(), ...Object.keys(CONTROLS.codes),
  ...CONTROLS.dash, ...CONTROLS.jump, ...CONTROLS.cancel, ...CONTROLS.pause, ...CONTROLS.map, ...CONTROLS.extract, ...CONTROLS.pick.flat()]);
/** Perk card index (0..2) for a key code, or -1. */
const pickOf = (code) => CONTROLS.pick.findIndex((keys) => keys.includes(code));

/** Fullscreen (optional) + pointer lock + keyboard lock. Must run inside a click handler. */
function lockDisplay(canvas, fullscreen) {
  const lockKeys = () => navigator.keyboard?.lock?.(CONTROLS.lockKeys).catch(() => {});
  canvas.requestPointerLock?.()?.catch?.(() => {});
  const root = document.documentElement;
  if (fullscreen && !document.fullscreenElement && root.requestFullscreen) {
    root.requestFullscreen({ navigationUI: 'hide' }).then(lockKeys, () => {});
  } else if (document.fullscreenElement) lockKeys();
}

/** Creates the input sampler for a canvas. See docs/ARCHITECTURE.md "Input". */
export function createInput(canvas) {
  const keys = new Set();
  const btn = { left: false, right: false };
  const state = { yaw: 0, pitch: 0, locked: false };
  const settings = { ...SETTINGS.defaults, ...SOUND.volume, ...load(SETTINGS.storageKey) };
  settings.swarm = clamp(settings.swarm, SETTINGS.swarm.min, SETTINGS.swarm.max); // what is stored may be from before these limits
  let codes = [], enabled = false, selfExit = false, lockAt = -1e9;
  let dashEdge = false, jumpEdge = false, leftEdge = false, rightEdge = false, cancelEdge = false, pauseEdge = false, extractEdge = false, pickEdge = -1;

  const letGo = () => { btn.left = btn.right = leftEdge = rightEdge = false; };
  const reset = () => {
    keys.clear();
    letGo();
    codes = [];
    dashEdge = jumpEdge = cancelEdge = extractEdge = false;
    pickEdge = -1;
  };

  function onKeyDown(e) {
    if (!enabled) return;
    if (ALL_BOUND.has(e.code)) e.preventDefault();
    if (CONTROLS.pause.includes(e.code)) { pauseEdge = true; return; }
    if (e.repeat) return;
    keys.add(e.code);
    const dir = CONTROLS.codes[e.code];
    if (dir) codes.push(dir);
    if (CONTROLS.dash.includes(e.code)) dashEdge = true;
    if (CONTROLS.jump.includes(e.code)) jumpEdge = true;
    if (CONTROLS.cancel.includes(e.code)) cancelEdge = true;
    if (CONTROLS.extract.includes(e.code)) extractEdge = true;
    const pick = pickOf(e.code);
    if (pick >= 0) pickEdge = pick;
  }

  /** A click on a HUD perk card (any element with data-pick) picks it; only reachable while the pointer is free. */
  function onClick(e) {
    const card = enabled && e.target.closest?.('[data-pick]');
    if (card) pickEdge = +card.dataset.pick;
  }

  function onMouseMove(e) {
    if (!state.locked) return;
    const k = CONTROLS.lookRadPerPx * settings.sensitivity;
    const max = CONTROLS.maxMovePx;
    state.yaw += clamp(e.movementX, -max, max) * k;
    state.pitch = clamp(state.pitch - clamp(e.movementY, -max, max) * k * (settings.invertY ? -1 : 1), CONTROLS.pitchMin, CONTROLS.pitchMax);
  }

  function onMouseDown(e) {
    if (!enabled || !state.locked) return;
    if (e.button === 0) { btn.left = true; leftEdge = true; }
    if (e.button === 2) { btn.right = true; rightEdge = true; }
  }

  function onMouseUp(e) {
    if (e.button === 0) btn.left = false;
    if (e.button === 2) btn.right = false;
  }

  function onLockChange() {
    state.locked = document.pointerLockElement === canvas;
    if (state.locked) return;
    letGo();
    if (selfExit || !enabled) { selfExit = false; return; }
    if (performance.now() - lockAt < CONTROLS.lockGrace) canvas.requestPointerLock?.()?.catch?.(() => {});
    else pauseEdge = true; // Esc in a browser that eats it, alt-tab, etc.
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  window.addEventListener('mousemove', onMouseMove);
  window.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);
  window.addEventListener('blur', reset);
  document.addEventListener('click', onClick);
  document.addEventListener('pointerlockchange', onLockChange);
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  const axis = (pos, neg) => (has(keys, pos) ? 1 : 0) - (has(keys, neg) ? 1 : 0);

  /** Build one simulation input. aimPoint: renderer's crosshair ground hit {x, y} or null. */
  function sample(player, aimPoint) {
    const inp = emptyInput();
    const c = Math.cos(state.yaw), s = Math.sin(state.yaw);
    const fw = axis(CONTROLS.move.forward, CONTROLS.move.back);
    const st = axis(CONTROLS.move.right, CONTROLS.move.left);
    const len = Math.hypot(fw, st) || 1;
    inp.mx = (fw * c - st * s) / len; // right on screen = (-sin yaw, cos yaw)
    inp.my = (fw * s + st * c) / len;
    inp.yaw = state.yaw;
    inp.pitch = state.pitch;
    inp.ax = player.x + c * CONTROLS.aimDist;
    inp.ay = player.y + s * CONTROLS.aimDist;
    ({ x: inp.tx, y: inp.ty } = throwPoint(player, state.yaw, aimPoint));
    inp.fire = btn.left || leftEdge; // a click counts though it was over before anybody looked
    inp.alt = btn.right || rightEdge;
    inp.firePressed = inp.throwPressed = leftEdge;
    inp.altPressed = rightEdge;
    inp.dash = dashEdge;
    inp.jump = jumpEdge;
    inp.cancel = cancelEdge;
    inp.codes = codes;
    inp.mapHeld = has(keys, CONTROLS.map); // HUD only (tactical map overlay)
    inp.extract = extractEdge;
    inp.pick = pickEdge;
    codes = [];
    dashEdge = jumpEdge = leftEdge = rightEdge = cancelEdge = extractEdge = false;
    pickEdge = -1;
    return inp;
  }

  return {
    sample,
    state,
    settings,
    /** Call from a click: pointer lock, plus fullscreen and, where there is one, the keyboard lock. */
    requestLock() { lockAt = performance.now(); lockDisplay(canvas, settings.fullscreen); },
    /** Release pointer lock, keyboard lock and fullscreen. */
    exitLock() {
      selfExit = state.locked;
      document.exitPointerLock?.();
      navigator.keyboard?.unlock?.();
      if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    },
    /** Enable for a running mission; disabling also frees the mouse cursor (fullscreen stays). */
    setEnabled(v) {
      enabled = v;
      pauseEdge = false;
      if (v) return;
      reset();
      if (state.locked) { selfExit = true; document.exitPointerLock?.(); }
    },
    /** True once after Esc/P or after losing pointer lock unexpectedly. */
    takePause() { const p = pauseEdge; pauseEdge = false; return p; },
    /** Merge and persist settings (sensitivity, invertY, fov, quality, reduceShake, fullscreen, volumes). */
    applySettings(patch) {
      Object.assign(settings, patch);
      store(SETTINGS.storageKey, settings);
    },
  };
}
