// What the HUD points at this frame, in one list: world markers, compass, radar and tactical map each draw it their own way.
// How a kind looks and how far it shows is in config/presentation/ui.ts TARGETS; where each comes from is in targets/, a file for each side of the battle.
import { HUD_COLORS } from '../../config/index.ts';
import { TARGETS, WORLD_HUD } from '../../config/presentation/ui.ts';
import { dist } from '../../core/math.ts';
import { createRemnants } from './remnants.ts';
import { sides, trains, gates, rally, objectives, blocks, signal, extraction, lift, escape } from './targets/goals.ts';
import { strikes, turrets, posts, allies, pickups } from './targets/support.ts';
import { bases, garrisons, stragglers, barriers, boss, giant, assault } from './targets/swarm.ts';
import { seconds } from './util.ts';
import type { World } from '../../sim/types.ts';
import type { Point } from '../../core/math.ts';

export interface Target extends Point, Omit<typeof PLAIN, 'of' | 'icon' | 'bar'> {
  kind: string;
  color: string;
  hgt: number;
  rot?: number;
  of: object | null;
  icon: { kind?: string; gun?: string } | null;
  bar: number | null;
}
type Warning = Point & { id?: number | string; t: number; hgt?: number; label: string; count?: boolean; far?: boolean };
type Threat = Omit<Required<Warning>, 'id' | 't' | 'far'> & Pick<Warning, 'id' | 'far'> & { until: number };
type Landing = Point & { color: string; label: string };
export type AddTarget = (kind: string, pointX: number, pointY: number, height?: number) => Target;
type Source = (world: World, add: AddTarget, remnants: ReturnType<typeof createRemnants>) => void;
type Pool = Target[] & { used: number };

const colors: Record<string, string> = HUD_COLORS;
const LOOKS = Object.fromEntries(Object.entries(TARGETS).map(([kind, look]) => [kind, { ...look, kind, color: colors[look.color] }]));
/** What a target has unless its source says otherwise. */
const PLAIN = {
  r: 0, half: 0, label: '', name: '', icon: null, marker: true, done: false, edge: false, far: false, urgent: false, strong: false, ring: false, noDistance: false, blip: 0,
  shape: 'diamond', bar: null, quiet: false, aimed: false, dot: false, low: false, foot: 0,
  of: null, // whose label it is, where many of a kind come and go
};

/** The sources, in drawing order: what matters most comes last and lies on top. */
const SOURCES = [
  strikes, posts, allies, turrets, pickups, bases, garrisons, sides, stragglers, trains, gates, barriers, rally, objectives, blocks, signal, extraction,
  lift, boss, giant, assault, escape,
];

/** The targets of one world, with the sources of whatever else puts marks up (`more`): {list, update(), warn(mark), clearWarning(id, x, y, r), setLanding(spot)}. */
export function createTargets(world: World, ...more: Source[]) {
  const sources = [...SOURCES, ...more];
  const remnants = createRemnants(world);
  const list: Target[] = [], pools: Record<string, Pool> = {}; // by kind: the n-th of a kind is the same object frame after frame, and {used: how many there are this frame}
  const warnings: Threat[] = []; // threats put up by events: {id, x, y, hgt, label, count, far, until}
  let landing: Landing | null = null;

  function add(kind: string, pointX: number, pointY: number, hgt = 0) {
    const pool = (pools[kind] ??= Object.assign([], { used: 0 }));
    const index = pool.used++;
    let target = pool[index];
    if (target) {
      Object.assign(target, PLAIN, LOOKS[kind]);
      target.x = pointX;
      target.y = pointY;
      target.hgt = hgt;
    } else {
      target = pool[index] = { ...PLAIN, ...LOOKS[kind], x: pointX, y: pointY, hgt };
    }
    list.push(target);
    return target;
  }

  /** It has words, and a larger label, only where it is not under the crosshair. */
  function placeLanding(landing: Landing) {
    const target = add('landing', landing.x, landing.y);
    target.color = landing.color;
    target.label = landing.label;
    target.strong = !!landing.label;
  }

  function addWarnings() {
    const player = world.player, { range, life } = WORLD_HUD.danger;
    for (const warning of warnings) {
      if (warning.until <= world.time) continue;
      const target = add('danger', warning.x, warning.y, warning.hgt);
      target.marker = warning.far || dist(player.x, player.y, warning.x, warning.y) < range;
      target.label = warning.count ? `${warning.label} ${seconds(warning.until - world.time - life)}` : warning.label;
    }
  }

  function warningNear(pointX: number, pointY: number, radius = WORLD_HUD.danger.clearRange) {
    let nearest: Threat | null = null, best = radius;
    for (const warning of warnings) {
      const distance = dist(warning.x, warning.y, pointX, pointY);
      if (distance < best) { best = distance; nearest = warning; }
    }
    return nearest;
  }

  return {
    list,
    update() {
      list.length = 0;
      for (const kind in pools) pools[kind].used = 0;
      for (const source of sources) source(world, add, remnants);
      if (landing) placeLanding(landing);
      addWarnings();
    },
    /** Mark a threat for t seconds, with a countdown unless `count` is false, and however far off with `far`. A known `id` replaces its earlier mark. */
    warn({ id, x: pointX, y: pointY, t: duration, label, hgt = 0, count = true, far = false }: Warning) {
      const now = world.time;
      for (let index = warnings.length - 1; index >= 0; index--) if (warnings[index].until <= now || (id !== undefined && warnings[index].id === id)) warnings.splice(index, 1);
      warnings.push({ id, x: pointX, y: pointY, hgt, label, count, until: now + duration + WORLD_HUD.danger.life });
    },
    /** Drop the mark of `id`, or the one nearest (x, y) within r. */
    clearWarning(id: Warning["id"], pointX?: number, pointY?: number, radius?: number) {
      const mark = (id !== undefined && warnings.find((warning) => warning.id === id)) || (pointX !== undefined && pointY !== undefined && warningNear(pointX, pointY, radius));
      if (mark) warnings.splice(warnings.indexOf(mark), 1);
    },
    /** Where a ready beacon would land: {x, y, color, label}, or null. */
    setLanding(spot: Landing | null) { landing = spot; },
  };
}
