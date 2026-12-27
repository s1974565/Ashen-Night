// In-mission first-person HUD. The parts live in ui/hud/; each writes to the DOM only when a value changes, while markers,
// arcs, compass and radar follow the view each frame.
import { part } from '../core/tasks.js';
import { T } from '../text/index.js';
import { createBaseGuide } from './baseguide.js';
import { h } from './dom.js';
import { createApproaches } from './hud/approaches.js';
import { createCallTray } from './hud/calltray.js';
import { createCompass } from './hud/compass.js';
import { createDamageArcs } from './hud/damage.js';
import { createEventHandlers } from './hud/events.js';
import { createExtractPanel, createGroundRings } from './hud/extraction.js';
import { createFrame } from './hud/frame.js';
import { createHealth } from './hud/health.js';
import { createHoldGauge } from './hud/hold.js';
import { createLoads } from './hud/loads.js';
import { createMarkers } from './hud/markers.js';
import { createMissionPanel, createBossBar } from './hud/mission.js';
import { createPicks } from './hud/picks.js';
import { createRadar } from './hud/radar.js';
import { createRadio } from './hud/radio.js';
import { createReticle } from './hud/reticle.js';
import { createStatus } from './hud/status.js';
import { createSupport } from './hud/support.js';
import { createTacMap } from './hud/tacmap.js';
import { createTargets } from './hud/targets.js';
import { createThreatMeter } from './hud/threat.js';
import { createThrowAim } from './hud/throwaim.js';
import { createTitanStrip } from './hud/titan.js';
import { createBanner, createTitle } from './hud/titles.js';
import { createTutorial } from './hud/tutorial.js';

/** The HUD of one world, not on the page yet: {els, resize, prepare, update, handleEvent}. */
function createWorldHud(world) {
  const targets = createTargets(world), approaches = createApproaches(world); // what markers, compass, radar and map point at
  let W = 0, H = 0; // view size

  const bannerLine = createBanner(), title = createTitle(), extract = createExtractPanel(), titan = createTitanStrip(world);
  const frame = createFrame(), health = createHealth();
  const banner = (text, kind) => bannerLine.show(text, kind, world.time);
  const mission = createMissionPanel(world, extract.prompt, () => banner(T.hud.events.newRecord, 'win')), boss = createBossBar();
  const radio = createRadio(world), tutorial = createTutorial(world), picks = createPicks();
  const calls = createCallTray(), status = createStatus(banner), reticle = createReticle(), loads = createLoads(), support = createSupport(), hold = createHoldGauge();
  status.el.prepend(support.el); // grows upward from the armour bar

  const markerLayer = h('div', { class: 'hud-markers' }), arcLayer = h('div', { class: 'hud-arcs' });
  const ringLayer = h('div', { class: 'hud-rings', html: '<svg width="100%" height="100%" aria-hidden="true"></svg>' });
  const markers = createMarkers(markerLayer), arcs = createDamageArcs(arcLayer), rings = createGroundRings(ringLayer.firstChild);
  const aimThrow = createThrowAim(reticle, targets);

  const compassCanvas = h('canvas'), radarCanvas = h('canvas', { class: 'cv' }), mapCanvas = h('canvas');
  const compass = createCompass(compassCanvas), radar = createRadar(radarCanvas), tacMap = createTacMap(mapCanvas);
  const radarPanel = h('div', { class: 'hud-radar' }, radarCanvas), threat = createThreatMeter(radarPanel);
  radarPanel.append(threat.el, h('div', { class: 'maphint' }, h('kbd', {}, 'Tab'), ` ${T.hud.map}`));
  const mapPanel = h('div', { class: 'hud-tac hidden' },
    h('div', { class: 'tac-head' }, h('b', {}, world.map.name || world.mission.title), h('span', {}, T.hud.mapClose)), mapCanvas, createBaseGuide(world.map));
  let mapOpen = false;

  const handlers = createEventHandlers({ world, banner, notice: mission.notice, radio, title, targets, approaches, arcs, reticle, picks, health });

  function updateObjectives() {
    mission.update();
    extract.update(world);
    hold.update(world);
    picks.update(world, world.time);
  }

  function updateMaps(input, yaw) {
    compass(yaw, world.player.x, world.player.y, targets.list, approaches.list);
    radar.draw(world, yaw, targets.list, approaches.list);
    tacMap.update();
    if (mapOpen !== !!input.mapHeld) {
      mapOpen = !mapOpen;
      mapPanel.classList.toggle('hidden', !mapOpen);
    }
    if (mapOpen) tacMap.draw(world, yaw, targets.list, approaches.list);
  }

  return {
    els: [
      frame.el, ...health.els, ringLayer, markerLayer, arcLayer, loads.el, reticle.el, hold.el, mission.el,
      h('div', { class: 'hud-top' }, compassCanvas, titan.el, extract.el, boss.el),
      radarPanel, bannerLine.el, title.el, h('div', { class: 'hud-low' }, radio.el, tutorial.el, picks.el), calls.el, status.el, health.call,
      h('div', { class: 'hud-pause' }, h('kbd', {}, 'Esc'), ` ${T.hud.pause}`), mapPanel],
    resize(width, height) {
      W = width;
      H = height;
      tacMap.resize(W, H);
    },
    /** Step generator: the map layers (yields progress 0..1). */
    *prepare() {
      yield* part(radar.prepare(world.map), 0, 0.4);
      yield* part(tacMap.prepare(world.map), 0.4, 1);
    },
    update(input, project) {
      const now = world.time, yaw = input.yaw ?? world.player.aim;
      frame.update(world);
      boss.update(world);
      status.update(world, health.update(world));
      support.update(world);
      calls.update(world);
      aimThrow(world, input);
      reticle.update(world, now);
      loads.update(world, now);
      updateObjectives();
      arcs.update(world, yaw, now);
      targets.update();
      radio.update(targets.list);
      approaches.update();
      titan.update(yaw);
      if (project) {
        markers.update(world, yaw, project, W, H, targets.list);
        rings.update(world, targets.list, project);
      }
      updateMaps(input, yaw);
      threat.update(world);
      bannerLine.update(now);
      title.update(now);
      tutorial.update(input, yaw);
    },
    /** The battle is over: nothing warns any more, and the gauge shows how its place ended. */
    end() {
      health.update(world);
      hold.update(world);
      reticle.update(world, world.time);
      loads.update(world, world.time);
    },
    handleEvent(ev) {
      if (!ev.town) radio.once(ev.type); // a town's guns speak for themselves
      tutorial.handleEvent(ev);
      handlers[ev.type]?.(ev);
    },
  };
}

/** Creates the HUD inside root (#hud). See docs/ARCHITECTURE.md "Render, audio and ui entry points". */
export function createHud(root) {
  let world = null, hud = null, ready = null; // the mounted world and its HUD; the prepared {world, hud}
  const fit = (target) => target?.resize(root.clientWidth, root.clientHeight);
  window.addEventListener('resize', () => fit(hud ?? ready?.hud));

  return {
    /** Step generator, run while loading: elements and map layers for a world (yields progress 0..1). mount(world) then shows them. */
    *prepare(w) {
      ready = { world: w, hud: createWorldHud(w) };
      fit(ready.hud);
      yield* ready.hud.prepare();
    },
    /** Show the prepared HUD. */
    mount(w) {
      if (ready?.world !== w) throw new Error('hud.mount: run hud.prepare(world) first');
      ({ world, hud } = ready);
      ready = null;
      root.replaceChildren(...hud.els);
      root.classList.toggle('away', !!w.opening);
    },
    /** Per frame; out of sight during the opening drop. project(x, y, h) -> {x, y, visible} in CSS px (renderer). */
    update(w, input, project) {
      if (!hud || w !== world) return;
      root.classList.toggle('away', !!w.opening);
      hud.update(input, project);
    },
    /** Each frame between the end of the battle and clear(). */
    end() { hud?.end(); },
    /** Steady instead of pulsing warnings, with the setting that also calms the camera. */
    applySettings({ reduceShake }) { root.classList.toggle('calm', reduceShake); },
    /** Feed one simulation event (radio lines, markers, banners). */
    handleEvent(ev) { hud?.handleEvent(ev); },
    /** Remove everything (mission over). */
    clear() {
      root.replaceChildren();
      world = hud = null;
    },
  };
}
