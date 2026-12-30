// Keyboard and mouse → per-step simulation input (first person): pointer-lock look, WASD, arrow strike codes,
// free-play extraction call (V) and perk picks (1/2/3 or a click on a card).
import { CONTROLS, SETTINGS, SOUND } from '../config/index.ts';
import { clamp } from '../core/math.ts';
import { load, store } from '../core/storage.ts';
import { throwPoint } from '../sim/calls.ts';
import { emptyInput } from '../sim/world.ts';
import { isElement } from '../ui/dom.ts';
import type { Player, Input } from '../sim/types.ts';
import type { Point } from '../core/math.ts';
import type { Settings } from '../ui/screens/settings.ts';

interface KeyboardLock { lock(keys: readonly string[]): Promise<void>; unlock(): void }
declare global {
  interface Navigator { readonly keyboard?: KeyboardLock }
}

const directions: Readonly<Record<string, string | undefined>> = CONTROLS.codes;
const has = (keys: Set<string>, list: readonly string[]) => list.some((code) => keys.has(code));
const MOVEMENT = new Set(Object.values(CONTROLS.move).flat());
const ALL_BOUND = new Set([...MOVEMENT, ...Object.keys(CONTROLS.codes),
  ...CONTROLS.dash, ...CONTROLS.jump, ...CONTROLS.cancel, ...CONTROLS.pause, ...CONTROLS.map, ...CONTROLS.extract, ...CONTROLS.pick.flat()]);

// Physical codes work even with key="Process". Only fall back when the input method omitted the code.
const koreanKeys: Readonly<Record<string, string>> = {
  'ㅈ': 'KeyW', 'ㅉ': 'KeyW', 'ㅁ': 'KeyA', 'ㄴ': 'KeyS', 'ㅇ': 'KeyD',
  'ㅌ': 'KeyX', 'ㅍ': 'KeyV', 'ㅡ': 'KeyM', 'ㅔ': 'KeyP', 'ㅖ': 'KeyP',
};
function controlCode({ code, key, keyCode }: KeyboardEvent): string {
  if (code && code !== 'Unidentified' && code !== 'Process') return code;
  if (keyCode >= 65 && keyCode <= 90) return 'Key' + String.fromCharCode(keyCode);
  if (!key) return '';
  if (key === ' ') return 'Space';
  if (key === 'Shift') return 'ShiftLeft';
  if (/^[a-z]$/i.test(key)) return 'Key' + key.toUpperCase();
  if (/^[1-3]$/.test(key)) return 'Digit' + key;
  return koreanKeys[key] ?? key;
}
/** Perk card index (0..2) for a key code, or -1. */
const pickOf = (code: string) => CONTROLS.pick.findIndex((keys) => keys.includes(code));

/** Fullscreen (optional) + pointer lock + keyboard lock. Must run inside a click handler. */
function lockDisplay(canvas: HTMLCanvasElement, fullscreen: boolean) {
  const lockKeys = () => navigator.keyboard?.lock?.(CONTROLS.lockKeys).catch(() => {});
  canvas.requestPointerLock?.()?.catch?.(() => {});
  const root = document.documentElement;
  if (fullscreen && !document.fullscreenElement && root.requestFullscreen) {
    root.requestFullscreen({ navigationUI: 'hide' }).then(lockKeys, () => {});
  } else if (document.fullscreenElement) lockKeys();
}

/** Creates the input sampler for a canvas. See docs/ARCHITECTURE.md "Input". */
export function createInput(canvas: HTMLCanvasElement) {
  const keys = new Set<string>();
  const btn = { left: false, right: false };
  const state = { yaw: 0, pitch: 0, locked: false };
  const settings: Settings = { ...SETTINGS.defaults, ...SOUND.volume, ...load<Partial<Settings>>(SETTINGS.storageKey) };
  settings.swarm = clamp(settings.swarm, SETTINGS.swarm.min, SETTINGS.swarm.max); // what is stored may be from before these limits
  let codes: string[] = [], enabled = false, selfExit = false, lockAt = -1e9;
  let dashEdge = false, jumpEdge = false, leftEdge = false, rightEdge = false, cancelEdge = false, pauseEdge = false, extractEdge = false, pickEdge = -1;

  const reset = () => {
    keys.clear();
    btn.left = btn.right = leftEdge = rightEdge = false;
    codes = [];
    dashEdge = jumpEdge = cancelEdge = extractEdge = false;
    pickEdge = -1;
  };

  function onKeyDown(event: KeyboardEvent) {
    if (!enabled) return;
    if (isElement(event.target) && event.target.closest('input, textarea, [contenteditable="true"]')) return;
    const code = controlCode(event);
    if (!ALL_BOUND.has(code)) return;
    event.preventDefault();
    if (CONTROLS.pause.includes(code)) { pauseEdge = true; return; }
    if (event.repeat && !MOVEMENT.has(code)) return;
    keys.add(code);
    const dir = directions[code];
    if (dir) codes.push(dir);
    if (CONTROLS.dash.includes(code)) dashEdge = true;
    if (CONTROLS.jump.includes(code)) jumpEdge = true;
    if (CONTROLS.cancel.includes(code)) cancelEdge = true;
    if (CONTROLS.extract.includes(code)) extractEdge = true;
    const pick = pickOf(code);
    if (pick >= 0) pickEdge = pick;
  }

  /** A click on a HUD perk card (any element with data-pick) picks it; only reachable while the pointer is free. */
  function onClick(event: MouseEvent) {
    if (!enabled || !isElement(event.target)) return;
    const pick = event.target.closest('[data-pick]')?.getAttribute('data-pick');
    if (pick != null) pickEdge = Number(pick);
  }

  function onMouseMove(event: MouseEvent) {
    if (!state.locked) return;
    const movementScale = CONTROLS.lookRadPerPx * settings.sensitivity;
    const max = CONTROLS.maxMovePx;
    state.yaw += clamp(event.movementX, -max, max) * movementScale;
    state.pitch = clamp(state.pitch - clamp(event.movementY, -max, max) * movementScale * (settings.invertY ? -1 : 1), CONTROLS.pitchMin, CONTROLS.pitchMax);
  }

  function onMouseDown(event: MouseEvent) {
    if (!enabled || !state.locked) return;
    if (event.button === 0) { btn.left = true; leftEdge = true; }
    if (event.button === 2) { btn.right = true; rightEdge = true; }
  }

  function onMouseUp(event: MouseEvent) {
    if (event.button === 0) btn.left = false;
    if (event.button === 2) btn.right = false;
  }

  function onLockChange() {
    state.locked = document.pointerLockElement === canvas;
    if (state.locked) {
      if (enabled) canvas.focus({ preventScroll: true });
      return;
    }
    reset();
    if (selfExit || !enabled) { selfExit = false; return; }
    if (performance.now() - lockAt < CONTROLS.lockGrace) canvas.requestPointerLock?.()?.catch?.(() => {});
    else pauseEdge = true; // Esc in a browser that eats it, alt-tab, etc.
  }

  window.addEventListener('keydown', onKeyDown, true);
  window.addEventListener('keyup', (event) => keys.delete(controlCode(event)), true);
  window.addEventListener('mousemove', onMouseMove);
  window.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);
  window.addEventListener('blur', reset);
  document.addEventListener('click', onClick);
  document.addEventListener('pointerlockchange', onLockChange);
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  const axis = (pos: readonly string[], neg: readonly string[]) => (has(keys, pos) ? 1 : 0) - (has(keys, neg) ? 1 : 0);

  /** Build one simulation input. aimPoint: renderer's crosshair ground hit {x, y} or null. */
  function sample(player: Player, aimPoint: Point | null) {
    const input: Input = emptyInput();
    const cosYaw = Math.cos(state.yaw), sinYaw = Math.sin(state.yaw);
    const forward = axis(CONTROLS.move.forward, CONTROLS.move.back);
    const strafe = axis(CONTROLS.move.right, CONTROLS.move.left);
    const length = Math.hypot(forward, strafe) || 1;
    input.mx = (forward * cosYaw - strafe * sinYaw) / length; // right on screen = (-sin yaw, cos yaw)
    input.my = (forward * sinYaw + strafe * cosYaw) / length;
    input.yaw = state.yaw;
    input.pitch = state.pitch;
    input.ax = player.x + cosYaw * CONTROLS.aimDist;
    input.ay = player.y + sinYaw * CONTROLS.aimDist;
    ({ x: input.tx, y: input.ty } = throwPoint(player, state.yaw, aimPoint));
    input.fire = btn.left || leftEdge; // a click counts though it was over before anybody looked
    input.alt = btn.right || rightEdge;
    input.firePressed = input.throwPressed = leftEdge;
    input.altPressed = rightEdge;
    input.dash = dashEdge;
    input.jump = jumpEdge;
    input.cancel = cancelEdge;
    input.codes = codes;
    input.mapHeld = has(keys, CONTROLS.map); // HUD only (tactical map overlay)
    input.extract = extractEdge;
    input.pick = pickEdge;
    codes = [];
    dashEdge = jumpEdge = leftEdge = rightEdge = cancelEdge = extractEdge = false;
    pickEdge = -1;
    return input;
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
    setEnabled(active: boolean) {
      enabled = active;
      pauseEdge = false;
      if (active) {
        canvas.focus({ preventScroll: true });
        return;
      }
      reset();
      if (state.locked) { selfExit = true; document.exitPointerLock?.(); }
    },
    /** True once after Esc/P or after losing pointer lock unexpectedly. */
    takePause() { const paused = pauseEdge; pauseEdge = false; return paused; },
    /** Merge and persist settings (sensitivity, invertY, fov, quality, reduceShake, fullscreen, volumes). */
    applySettings(patch: Partial<Settings>) {
      Object.assign(settings, patch);
      store(SETTINGS.storageKey, settings);
    },
  };
}
