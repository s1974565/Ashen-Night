// What the HUD points at this frame, in one list: world markers, compass, radar and tactical map each draw it their own way.
// How a kind looks and how far it shows is in config/ui.js TARGETS; where each comes from is in targets/, a file for each side of the battle.
import { HUD_COLORS } from '../../config/index.js';
import { TARGETS, WORLD_HUD } from '../../config/ui.js';
import { dist } from '../../core/math.js';
import { createRemnants } from './remnants.js';
import { sides, trains, gates, rally, objectives, blocks, signal, extraction, lift, escape } from './targets/goals.js';
import { strikes, turrets, posts, allies, pickups } from './targets/support.js';
import { bases, garrisons, stragglers, barriers, boss, giant, assault } from './targets/swarm.js';
import { seconds } from './util.js';

const LOOKS = Object.fromEntries(Object.entries(TARGETS).map(([kind, look]) => [kind, { ...look, kind, color: HUD_COLORS[look.color] }]));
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
export function createTargets(world, ...more) {
  const remnants = createRemnants(world);
  const list = [], pools = {}; // by kind: the n-th of a kind is the same object frame after frame, and {used: how many there are this frame}
  const warnings = []; // threats put up by events: {id, x, y, hgt, label, count, far, until}
  let landing = null;

  function add(kind, x, y, hgt = 0) {
    const pool = (pools[kind] ??= Object.assign([], { used: 0 })), t = Object.assign((pool[pool.used++] ??= {}), PLAIN, LOOKS[kind]);
    t.x = x;
    t.y = y;
    t.hgt = hgt;
    list.push(t);
    return t;
  }

  /** It has words, and a larger label, only where it is not under the crosshair. */
  function placeLanding() {
    const t = add('landing', landing.x, landing.y);
    t.color = landing.color;
    t.label = landing.label;
    t.strong = !!landing.label;
  }

  function addWarnings() {
    const p = world.player, { range, life } = WORLD_HUD.danger;
    for (const w of warnings) {
      if (w.until <= world.time) continue;
      const t = add('danger', w.x, w.y, w.hgt);
      t.marker = w.far || dist(p.x, p.y, w.x, w.y) < range;
      t.label = w.count ? `${w.label} ${seconds(w.until - world.time - life)}` : w.label;
    }
  }

  function warningNear(x, y, r = WORLD_HUD.danger.clearRange) {
    let nearest = null, best = r;
    for (const w of warnings) {
      const d = dist(w.x, w.y, x, y);
      if (d < best) { best = d; nearest = w; }
    }
    return nearest;
  }

  return {
    list,
    update() {
      list.length = 0;
      for (const kind in pools) pools[kind].used = 0;
      for (const source of [...SOURCES, ...more]) source(world, add, remnants);
      if (landing) placeLanding();
      addWarnings();
    },
    /** Mark a threat for t seconds, with a countdown unless `count` is false, and however far off with `far`. A known `id` replaces its earlier mark. */
    warn({ id, x, y, t, label, hgt = 0, count = true, far = false }) {
      const now = world.time;
      for (let i = warnings.length - 1; i >= 0; i--) if (warnings[i].until <= now || (id !== undefined && warnings[i].id === id)) warnings.splice(i, 1);
      warnings.push({ id, x, y, hgt, label, count, until: now + t + WORLD_HUD.danger.life });
    },
    /** Drop the mark of `id`, or the one nearest (x, y) within r. */
    clearWarning(id, x, y, r) {
      const mark = (id !== undefined && warnings.find((w) => w.id === id)) || (x !== undefined && warningNear(x, y, r));
      if (mark) warnings.splice(warnings.indexOf(mark), 1);
    },
    /** Where a ready beacon would land: {x, y, color, label}, or null. */
    setLanding(spot) { landing = spot; },
  };
}
