// In-mission first-person HUD. The parts live in ui/hud/; each writes to the DOM only when a value changes, while markers,
// arcs, compass and radar follow the view each frame.
import { part } from '../core/tasks.ts';
import { CONTROLS } from '../config/index.ts';
import { isQuiet } from '../sim/director.ts';
import { T } from '../text/index.ts';
import { createBaseGuide } from './baseguide.ts';
import { h, keyLabel } from './dom.ts';
import { createApproaches } from './hud/approaches.ts';
import { createCallTray } from './hud/calltray.ts';
import { createCompass } from './hud/compass.ts';
import { createDamageArcs } from './hud/damage.ts';
import { createEncounters } from './hud/encounters.ts';
import { createEventHandlers } from './hud/events.ts';
import { createExtractPanel, createGroundRings } from './hud/extraction.ts';
import { createFrame } from './hud/frame.ts';
import { createHealth } from './hud/health.ts';
import { createHoldGauge } from './hud/hold.ts';
import { createLoads } from './hud/loads.ts';
import { createMarkers } from './hud/markers.ts';
import { createMissionPanel, createBossBar, createShieldBar } from './hud/mission.ts';
import { createPicks } from './hud/picks.ts';
import { createRadar } from './hud/radar.ts';
import { createRadio } from './hud/radio.ts';
import { createReticle } from './hud/reticle.ts';
import { createStatus } from './hud/status.ts';
import { createSupport } from './hud/support.ts';
import { createTacMap } from './hud/tacmap.ts';
import { createTargets } from './hud/targets.ts';
import { createThreatMeter } from './hud/threat.ts';
import { createThrowAim } from './hud/throwaim.ts';
import { createBanner, createTitle } from './hud/titles.ts';
import { createWeakSpots } from './hud/weakspot.ts';
import { createTutorial } from './hud/tutorial.ts';
import type { ProjectedPoint } from '../render/types.ts';
import type { World, GameEvent, EventName, Input } from '../sim/types.ts';

export type Project = (pointX: number, pointY: number, height?: number, out?: Partial<ProjectedPoint>) => ProjectedPoint;

/** The HUD of one world, not on the page yet: {els, resize, prepare, update, handleEvent}. */
function createWorldHud(world: World) {
  const weakSpots = createWeakSpots(world), targets = createTargets(world, weakSpots.mark), approaches = createApproaches(world); // what markers, compass, radar and map point at
  let viewWidth = 0, viewHeight = 0; // view size

  const bannerLine = createBanner(), title = createTitle(), extract = createExtractPanel();
  const frame = createFrame(), health = createHealth();
  const banner = (text: string, kind: string) => bannerLine.show(text, kind, world.time);
  const mission = createMissionPanel(world, extract.prompt, () => banner(T.hud.events.newRecord, 'win')), boss = createBossBar(), shieldBar = createShieldBar();
  const radio = createRadio(world), tutorial = createTutorial(world), picks = createPicks();
  const calls = createCallTray(), status = createStatus(banner), reticle = createReticle(), loads = createLoads(), support = createSupport(), hold = createHoldGauge();
  status.el.prepend(support.el); // grows upward from the armour bar

  const markerLayer = h('div', { class: 'hud-markers' }), arcLayer = h('div', { class: 'hud-arcs' });
  const ringLayer = h('div', { class: 'hud-rings', html: '<svg width="100%" height="100%" aria-hidden="true"></svg>' });
  const markers = createMarkers(markerLayer), arcs = createDamageArcs(arcLayer), rings = createGroundRings(ringLayer.firstChild as SVGSVGElement);
  const aimThrow = createThrowAim(reticle, targets), encounters = createEncounters(world);

  const compassCanvas = h('canvas'), radarCanvas = h('canvas', { class: 'cv' }), mapCanvas = h('canvas');
  const compass = createCompass(compassCanvas), radar = createRadar(radarCanvas), tacMap = createTacMap(mapCanvas);
  const radarPanel = h('div', { class: 'hud-radar' }, radarCanvas), threat = createThreatMeter(radarPanel);
  radarPanel.append(threat.el, h('div', { class: 'maphint' }, h('kbd', {}, 'Tab'), ` ${T.hud.map}`));
  const mapPanel = h('div', { class: 'hud-tac hidden' },
    h('div', { class: 'tac-head' }, h('b', {}, world.map.name || world.mission.title), h('span', {}, T.hud.mapClose)), mapCanvas, createBaseGuide(world.map));
  let mapOpen = false;

  const handlers = createEventHandlers({ world, banner, notice: mission.notice, radio, title, targets, approaches, arcs, reticle, picks, health, weakSpots });

  const dispatch = <Name extends EventName>(event: GameEvent<Name>) => handlers[event.type]?.(event);

  function updateObjectives() {
    mission.update();
    extract.update(world);
    hold.update(world);
    picks.update(world, world.time);
  }

  function updateMaps(input: Input, yaw: number) {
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
      h('div', { class: 'hud-top' }, compassCanvas, extract.el, boss.el, shieldBar.el),
      radarPanel, bannerLine.el, title.el, h('div', { class: 'hud-low' }, radio.el, tutorial.el, picks.el), calls.el, status.el,
      h('div', { class: 'hud-dark' }), h('div', { class: 'hud-skip' }, h('kbd', {}, keyLabel(CONTROLS.jump[0])), ` ${T.hud.skipRide}`),
      h('div', { class: 'hud-pause' }, h('kbd', {}, 'Esc'), ` ${T.hud.pause}`), mapPanel],
    resize(width: number, height: number) {
      viewWidth = width;
      viewHeight = height;
      tacMap.resize(viewWidth, viewHeight);
    },
    /** Step generator: the map layers (yields progress 0..1). */
    *prepare() {
      yield* part(radar.prepare(world.map), 0, 0.4);
      yield* part(tacMap.prepare(world.map), 0.4, 1);
    },
    update(input: Input, project?: Project) {
      const now = world.time, yaw = input.yaw ?? world.player.aim;
      frame.update(world);
      boss.update(world);
      shieldBar.update(world);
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
      encounters.update();
      approaches.update();
      if (project) {
        markers.update(world, yaw, project, viewWidth, viewHeight, targets.list);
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
    handleEvent(ev: GameEvent) {
      if (!('town' in ev && ev.town)) radio.once(ev.type, { left: 'left' in ev ? ev.left?.toLocaleString() : undefined }); // a town's guns speak for themselves
      tutorial.handleEvent(ev);
      if (ev.type === 'kill') encounters.fell(ev.enemy);
      dispatch(ev);
    },
  };
}

/** Creates the HUD inside root (#hud). See docs/ARCHITECTURE.md "Render, audio and ui entry points". */
export function createHud(root: HTMLElement) {
  type WorldHud = ReturnType<typeof createWorldHud>;
  let mounted: World | null = null, hud: WorldHud | null = null;
  let ready: { world: World; hud: WorldHud } | null = null;
  const fit = (target: WorldHud | null | undefined) => target?.resize(root.clientWidth, root.clientHeight);
  /** What of it is to be seen now. */
  const step = (world: World) => {
    const riding = !!world.lift?.from;
    root.classList.toggle('away', !!world.opening || riding || !!world.ending);
    root.classList.toggle('lost', !!world.ending);
    root.classList.toggle('rest', !riding && isQuiet(world));
    root.classList.toggle('riding', riding && world.lift?.state === 'away' && world.lift.fade === 0);
    root.style.setProperty('--dark', String(world.lift?.fade ?? 0));
  };
  window.addEventListener('resize', () => fit(hud ?? ready?.hud));

  return {
    /** Step generator, run while loading: elements and map layers for a world (yields progress 0..1). mount(world) then shows them. */
    *prepare(world: World) {
      ready = { world, hud: createWorldHud(world) };
      fit(ready.hud);
      yield* ready.hud.prepare();
    },
    /** Show the prepared HUD. */
    mount(world: World) {
      if (ready?.world !== world) throw new Error('hud.mount: run hud.prepare(world) first');
      ({ world: mounted, hud } = ready);
      ready = null;
      root.replaceChildren(...hud.els);
      step(world);
    },
    /** Per frame; during the drop and the ride home only the radio is left of it, after the loss of a place the banner as well, and once the battle is over most of it steps back. project(x, y, h) -> {x, y, visible} in CSS px (renderer). */
    update(world: World, input: Input, project?: Project) {
      if (!hud || world !== mounted) return;
      step(world);
      hud.update(input, project);
    },
    /** Each frame between the end of the battle and clear(). */
    end() { hud?.end(); },
    /** Steady instead of pulsing warnings, with the setting that also calms the camera. */
    applySettings({ reduceShake }: { reduceShake: boolean }) { root.classList.toggle('calm', reduceShake); },
    /** Feed one simulation event (radio lines, markers, banners). */
    handleEvent(ev: GameEvent) { hud?.handleEvent(ev); },
    /** Remove everything (mission over). */
    clear() {
      root.classList.remove('away', 'lost', 'rest', 'riding');
      root.style.setProperty('--dark', '0');
      root.replaceChildren();
      mounted = hud = null;
    },
  };
}
