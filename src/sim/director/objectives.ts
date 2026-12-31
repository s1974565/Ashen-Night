import type { Mods, World } from '../types.ts';
// The night's objective: what it puts on the map and when it is met. One entry per mission.objective; the HUD words them (ui/hud/goals.ts).
import { OUTER_LINE, STATION, STRONGPOINT, STRUCTURES } from '../../config/index.ts';
import { insidePolygon } from '../../core/geom.ts';
import { setupWard } from '../ward.ts';
import { addSentry } from '../sentries.ts';
import { addSite } from '../sites.ts';
import { takeCare, tend } from './care.ts';
import { convoyDone, setupConvoy, updateBlocks } from './convoy.ts';
import { breachDone, pitchFirstCamp, setupBreach } from './breach.ts';
import { manStand, setupDefence, updateDefence } from './defence.ts';
import { setupEndless } from './endless.ts';
import { finaleDone, manLine, setupFinale } from './finale.ts';
import { setupEvacuation, updateEvacuation } from './evacuation.ts';
import { setupExodus, updateExodus } from './exodus.ts';
import { updateAftermath } from './aftermath.ts';
import { keepRefuge, keepWall, manRampart, setupRampart, updateRampart } from './rampart.ts';
import { nestsLeft, setupNests, updateNests } from './nests.ts';
import { isAboard, setupSignal, updateSignal } from './signals.ts';
import { manWorks, setupWorks, updateWorks } from './works.ts';
import { setupTrains, updateTrains } from './train.ts';

const box = (x0: number, x1: number, y0: number, y1: number, object: { why: string; lasts?: boolean }) => ({ x: (x0 + x1) / 2, y: (y0 + y1) / 2, hw: (x1 - x0) / 2, hh: (y1 - y0) / 2, ...object });

/** A breach in the station perimeter ends protection outside the hall and platforms. */
function setupLine(world: World) {
  const { line, station } = world.map.anchors;
  if (!line || !station) return;
  const [hx, hy] = station;
  const xs = line.map(([x]) => x), ys = line.map(([, y]) => y);
  const [wide, from, to] = OUTER_LINE.hall;
  const x0 = Math.min(...xs) + OUTER_LINE.inset, x1 = Math.max(...xs) - OUTER_LINE.inset;
  const y0 = Math.min(...ys) + OUTER_LINE.inset, y1 = Math.max(...ys) - OUTER_LINE.inset;
  const west = hx + STATION.lines[0] - OUTER_LINE.beside;
  const east = hx + STATION.lines[STATION.lines.length - 1] + OUTER_LINE.beside;
  const many: Record<string, number> = OUTER_LINE.many;
  setupWard(world, {
    inside: (positionX: number, positionY: number) => insidePolygon(line, positionX, positionY),
    limit: { count: many[world.difficulty], time: OUTER_LINE.long, large: 1 }, event: 'stationBroken',
    cores: [
      box(x0, x1, y0, hy + from, { why: 'station' }), box(x0, west, hy + from, y1, { why: 'station' }), box(east, x1, hy + from, y1, { why: 'station' }),
      box(hx - wide, hx + wide, hy + from, hy + to, { why: 'station', lasts: true }), box(west, east, hy + to, y1, { why: 'platform', lasts: true }),
    ],
  });
}

/**
 * {setup(world, mods)?, man(world)?: whoever holds a post takes it, once the night's allies are there, update(world, dt)? until dawn, always(world, dt)? after it too,
 * met(world)?: the work is done that a night without a set length waits for}
 */
interface Objective {
  setup?(world: World, mods: Mods): void;
  man?(world: World): void;
  update?(world: World, deltaTime: number): void;
  always?(world: World, deltaTime: number): void;
  met?(world: World): boolean;
}

const OBJECTIVES: Record<string, Objective> = {
  rampart: {
    setup(world: World) {
      setupRampart(world);
      setupEvacuation(world);
    },
    man: manRampart,
    update(world: World, deltaTime: number) {
      updateRampart(world, deltaTime);
      updateEvacuation(world);
    },
    always(world: World, deltaTime: number) {
      keepWall(world, deltaTime);
      keepRefuge(world, deltaTime);
    },
  },
  defend: {
    setup(world: World) {
      if (world.map.anchors.works) return setupWorks(world);
      const kind = world.mission.defendTarget as Exclude<keyof typeof STRUCTURES, 'train' | 'relay'>, { name, radius, hp } = STRUCTURES[kind], { anchors } = world.map, { w: width, h: height } = world.arena;
      const [positionX, positionY] = anchors.structures?.[kind] || anchors.structure || [width / 2, height / 2 - 140];
      takeCare(addSite(world, { kind, name, x: positionX, y: positionY, radius, hp }), STRONGPOINT.care);
      for (const { gatling, ...mount } of world.map.strongpoint) {
        addSentry(world, gatling ? STRONGPOINT.gatling : STRONGPOINT.gun, mount.x, mount.y, { ...mount, town: true, place: name });
      }
      if (anchors.afield) world.heads = anchors.afield.map((coordinates) => [...coordinates]);
      setupTrains(world);
      setupExodus(world);
      setupLine(world);
    },
    man: (world: World) => { if (world.works) manWorks(world); },
    update(world: World, deltaTime: number) {
      if (world.works) return updateWorks(world, deltaTime);
      const [site] = world.structures;
      if (site.hp > 0) tend(world, site, deltaTime);
      updateTrains(world, deltaTime, site.hp > 0);
      updateExodus(world, deltaTime, site.hp > 0);
    },
    always: updateAftermath,
  },
  nests: {
    setup(world: World) {
      setupNests(world);
      if (world.map.signal) setupSignal(world);
    },
    update(world: World, deltaTime: number) {
      updateNests(world, deltaTime);
      if (world.signal) updateSignal(world, deltaTime, nestsLeft(world));
    },
    met: (world: World) => nestsLeft(world) === 0 && isAboard(world),
  },
  lines: { setup: setupDefence, man: manStand, update: updateDefence },
  breach: { setup: setupBreach, man: pitchFirstCamp, met: breachDone },
  convoy: { setup: setupConvoy, update: updateBlocks, met: convoyDone },
  finale: { setup: setupFinale, man: manLine, met: finaleDone },
  endless: { setup: setupEndless }, // free play ends with an extraction or a death
};

const objectiveOf = (world: World) => OBJECTIVES[world.mission.objective];

export const setupObjective = (world: World, mods: Mods) => objectiveOf(world).setup?.(world, mods);
export const manObjective = (world: World) => objectiveOf(world).man?.(world);
export const updateObjective = (world: World, deltaTime: number) => objectiveOf(world).update?.(world, deltaTime);
export const tendObjective = (world: World, deltaTime: number) => objectiveOf(world).always?.(world, deltaTime);
export const objectiveMet = (world: World) => !!objectiveOf(world).met?.(world);
