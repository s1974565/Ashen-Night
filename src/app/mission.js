// Playing one world: loading, the drop, fixed simulation steps, pause, and the way out.
import { CONTROLS, GAME } from '../config/index.js';
import { stepWorld } from '../sim/world.js';
import { startOpening } from '../sim/player.js';
import { missionResult } from '../sim/director.js';
import { angleTo } from '../core/math.js';
import { T } from '../text/index.js';

/** Closing or reloading the tab in the middle of a mission asks first. */
function confirmLeaving(e) {
  e.preventDefault();
  e.returnValue = true; // browsers of before 2023 ask only with this
}

/** Where the player looks at first: at the middle of the places the swarm comes from, where those are set. */
function firstLook({ heads, player: p }) {
  return heads ? angleTo(p.x, p.y, ...heads[heads.length >> 1]) : p.aim;
}

/** Creates the runner. loop: the app's frame loop state; openSettings() shows the settings and resolves once they are saved. */
export function createMissionRunner({ loop, renderer, loader, audio, hud, input, screens, perf, settings, openSettings }) {
  const listener = { x: 0, y: 0, z: 0, yaw: 0 };

  /** Run f and book its time under a section of the performance log. */
  function timed(section, f) {
    const from = performance.now();
    const out = f();
    perf.section(section, performance.now() - from);
    return out;
  }

  function dispatch(world) {
    listener.x = world.player.x;
    listener.y = world.player.y;
    listener.z = world.player.z;
    listener.yaw = input.state.yaw;
    const events = world.events.drain();
    for (const ev of events) if (ev.type in T.screens.perf.notes) perf.note(ev.type);
    timed('render', () => events.forEach((ev) => renderer.handleEvent(ev)));
    timed('audio', () => events.forEach((ev) => audio.play(ev, listener)));
    timed('ui', () => events.forEach((ev) => hud.handleEvent(ev)));
  }

  /** Load and play a world to its end; load: see loader.enter. Resolves {status: 'won'|'lost'|'restart'|'title', result}. */
  async function run(missionId, options, load) {
    loop.mode = 'loading';
    screens.setMissionView(true);
    renderer.resize();
    const takeSeat = () => { audio.resume(); input.requestLock(); };
    const world = await loader.enter(missionId, { ...options, swarm: settings.swarm }, { ...load, onDrop: takeSeat });
    const out = world ? await play(world, takeSeat) : { status: 'title' };
    screens.setMissionView(false);
    loop.mode = 'menu';
    return out;
  }

  function play(world, takeSeat) {
    let paused = false, acc = 0, ending = 0, unseated = 0, lastInput = null;
    const view = { yaw: 0, pitch: 0, fov: 0, reduceShake: false };
    input.state.yaw = firstLook(world);
    input.state.pitch = 0;
    startOpening(world, input.state.yaw);
    hud.mount(world);
    input.setEnabled(true);
    window.addEventListener('beforeunload', confirmLeaving);
    audio.startMusic('combat');
    perf.resume();

    /** Advance the simulation by dt in fixed steps; a page that cannot keep up slows down instead of piling up steps. */
    function advance(dt) {
      acc += dt;
      for (let n = 0; acc >= GAME.fixedDt && n < GAME.maxStepsPerFrame; n++) {
        acc -= GAME.fixedDt;
        timed('sim', () => {
          lastInput = input.sample(world.player, renderer.aimPoint());
          stepWorld(world, lastInput, GAME.fixedDt);
        });
        dispatch(world);
      }
      acc %= GAME.fixedDt;
    }

    /** Ask for the seat back when the pointer has been free for a moment (not while the lock is still being granted). */
    function promptForSeat(dt) {
      unseated = input.state.locked ? 0 : unseated + dt;
      if (unseated > CONTROLS.seatPromptAfter) screens.showLockPrompt(takeSeat);
      else screens.hideLockPrompt();
    }

    function draw(dt) {
      view.yaw = input.state.yaw;
      view.pitch = input.state.pitch;
      view.fov = settings.fov;
      view.reduceShake = settings.reduceShake;
      timed('render', () => renderer.frame(world, view, dt));
      if (world.status === 'running' && lastInput) timed('ui', () => hud.update(world, lastInput, renderer.project));
      timed('audio', () => (paused ? audio.hold() : audio.update(world, listener, dt)));
    }

    return new Promise((resolve) => {
      const finish = (status) => {
        window.removeEventListener('beforeunload', confirmLeaving);
        input.setEnabled(false);
        input.exitLock();
        screens.hideLockPrompt();
        hud.clear();
        loop.world = null;
        loop.onFrame = null;
        audio.stopMusic();
        resolve({ status, result: missionResult(world) });
      };

      /** The scene again, after a change of quality or a lost graphics context. */
      const rebuildScene = async () => {
        loop.mode = 'loading';
        const kept = await loader.rebuild(settings.quality, world);
        loop.mode = 'mission';
        perf.resume();
        return kept;
      };

      const pause = async () => {
        paused = true;
        input.setEnabled(false);
        screens.hideLockPrompt();
        for (;;) {
          const pick = await screens.pause();
          if (pick === 'controls') { await screens.controls(); continue; }
          if (pick === 'settings') { await openSettings(); world.swarm = settings.swarm; }
          if (['settings', 'resume'].includes(pick) && !renderer.intact(settings.quality)) {
            if (!(await rebuildScene())) return finish('title');
            continue;
          }
          if (pick === 'settings') continue;
          screens.clear();
          if (pick !== 'resume') return finish(pick);
          paused = false;
          unseated = 0;
          input.setEnabled(true);
          input.requestLock();
          return;
        }
      };

      loop.onFrame = (dt) => {
        const running = world.status === 'running', visible = renderer.intact();
        if (!paused && running && (input.takePause() || !visible)) { pause(); return; }
        if (!paused && running) {
          promptForSeat(dt);
          advance(dt);
        } else if (!paused) {
          screens.hideLockPrompt();
          hud.end();
          ending += dt;
          if (ending > GAME.endDelay) { finish(world.status === 'won' ? 'won' : 'lost'); return; }
        }
        if (visible) draw(paused ? 0 : dt);
      };
      loop.world = world;
      loop.mode = 'mission';
    });
  }

  return { run };
}
