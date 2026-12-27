// What the HUD points at this frame, in one list: world markers, compass, radar and tactical map each draw it their own way.
// How a kind looks and how far it shows is in config/ui.js TARGETS; here is where each comes from.
import { ENEMIES, HUD, HUD_COLORS, STRIKES } from '../../config/index.js';
import { BASE_UI, DAWN_UI, FURNACE_UI, GARRISON_UI, MAPVIEW, OBJECTIVE_UI, SUPPORT_UI, TARGETS, WORLD_HUD } from '../../config/ui.js';
import { angleDiff, angleTo, dist, dist2 } from '../../core/math.js';
import { clock } from '../../core/text.js';
import { callsUnderWay } from '../../sim/calls.js';
import { bosses, burning, fieldBases, giantDueIn, isLeft } from '../../sim/director.js';
import { stillShut } from '../../sim/sites.js';
import { T } from '../../text/index.js';
import { ammoText, callTime, hurtText } from './support.js';
import { gathering, retreating, standOf, troubleOf, underAttack } from './gates.js';
import { activeExtract } from './extraction.js';
import { assaultCounts, assaultSpots, enemyTop, healthLeft, isBuried, percentLeft } from './util.js';

const LOOKS = Object.fromEntries(Object.entries(TARGETS).map(([kind, look]) => [kind, { ...look, kind, color: HUD_COLORS[look.color] }]));
/** What a target has unless its source says otherwise. */
const PLAIN = {
  r: 0, half: 0, label: '', name: '', icon: null, marker: true, done: false, edge: false, far: false, urgent: false, strong: false, blip: 0,
  shape: 'diamond',
};

const seconds = (t) => T.hud.seconds(Math.max(0, Math.ceil(t)));

/** A machine that is about to hurt the player: its label turns into a warning, with an arrow while it is out of view. */
function warnOf(t, text) {
  t.urgent = t.edge = true;
  t.color = HUD_COLORS.danger;
  t.label = text;
}

/** Mark the furnaces of `owner` (a gate of the swarm's or a base) that still burn. */
function markFurnaces(p, { furnaces }, add) {
  for (const f of furnaces) {
    if (f.dead) continue;
    const t = add('furnace', f.x, f.y, enemyTop(f));
    t.marker = dist(p.x, p.y, f.x, f.y) < FURNACE_UI.near;
    t.label = `${ENEMIES.furnace.name} ${healthLeft(f)}%`;
  }
}
/** In a breakthrough: the bases before the wall that stands, or the large one behind the last. */
const isGoal = (w, base) => !!w.breach && fieldBases(w).includes(base);

/** A base's name and what is left of what stands in the way: its shield, its furnaces, its core. */
function baseLabel(b) {
  const { name, core, shield } = b;
  if (shield) return T.hud.marks.shield(name, healthLeft(shield));
  if (core?.screened) return T.hud.marks.furnacesLeft(name, burning(b));
  return core ? `${name} ${healthLeft(core)}%` : name;
}

/** How far a mine is, if that is near enough to name it: at the player's feet, or a little farther under the crosshair. */
function nameable(p, e) {
  const d = dist(p.x, p.y, e.x, e.y), { mineNear, mineAimed, aimSlack } = GARRISON_UI;
  if (d < mineNear) return d;
  const off = Math.abs(angleDiff(p.aim, angleTo(p.x, p.y, e.x, e.y)));
  return d < mineAimed && off < Math.PI / 2 && d * Math.sin(off) < aimSlack ? d : Infinity;
}

/** The sources, in drawing order: what matters most comes last and lies on top. Each calls add(kind, x, y, height) and fills in the target it returns. */
const SOURCES = [
  /** Beacons in the air and those of others, then the player's calls with the time they still take. */
  function strikes(w, add) {
    for (const b of w.beacons) if (!b.landed || b.brings) add('beacon', b.tx, b.ty).color = STRIKES[b.id]?.color ?? HUD_COLORS.objective;
    for (const { def, x, y, left, coming } of callsUnderWay(w)) {
      const t = add('beacon', x, y);
      t.color = def.color;
      t.marker = true;
      t.label = callTime(left, coming);
    }
  },
  function turrets(w, add) {
    for (const s of w.sentries) {
      if (s.town) continue;
      const t = add('turret', s.x, s.y, SUPPORT_UI.turretHeight);
      t.label = ammoText(s) + hurtText(s);
      t.icon = s.def;
    }
  },
  /** The guns of the settlements; on the map only the first of each place has its name. */
  function posts(w, add) {
    const p = w.player;
    let place = null;
    for (const s of w.sentries) {
      if (!s.place) continue;
      const t = add('post', s.x, s.y, SUPPORT_UI.turretHeight);
      t.marker = dist(p.x, p.y, s.x, s.y) < SUPPORT_UI.postNear;
      t.label = T.hud.marks.townGun(s.def.name) + hurtText(s);
      if (s.place !== place) t.name = T.hud.marks.townGuns;
      ({ place } = s);
    }
  },
  function pickups(w, add) {
    for (const k of w.pickups) {
      if (k.kind === 'mech') add('mech', k.x, k.y, SUPPORT_UI.mechHeight).label = T.hud.marks.mech;
      if (k.kind !== 'resupply') continue;
      const t = add('station', k.x, k.y, SUPPORT_UI.stationHeight);
      t.label = seconds(k.life);
      t.icon = k.def;
      t.r = k.def.radius;
    }
    if (w.respawn) add('respawn', w.respawn.x, w.respawn.y, SUPPORT_UI.respawnHeight).label = T.hud.marks.respawn;
  },
  function bases(w, add) {
    const p = w.player;
    for (const b of w.bases ?? []) {
      const t = add('base', b.x, b.y, b.core ? enemyTop(b.core) : BASE_UI.height), { core, shield } = b;
      ({ shape: t.shape, blip: t.blip, color: t.color } = MAPVIEW.bases[b.size]);
      t.name = b.name;
      t.done = b.state === 'done';
      if (t.done) t.far = t.marker = false;
      else {
        t.r = shield?.r ?? b.r;
        t.edge = isGoal(w, b);
        t.marker = t.edge || dist(p.x, p.y, b.x, b.y) < BASE_UI.near;
        t.label = baseLabel(b);
        if (!shield && core?.screened && dist(p.x, p.y, b.x, b.y) < BASE_UI.near) markFurnaces(p, b, add);
      }
    }
  },
  /** What is dug in around the nests: thorn towers, and mines only where the player is about to walk; one of those has its name. */
  function garrisons(w, add) {
    const p = w.player;
    let nearest = null, best = Infinity;
    for (const { members } of w.garrisons) {
      for (const e of members) {
        if (e.dead || e.type === 'furnace' || !LOOKS[e.type]) continue; // furnaces: with what they feed
        const d = dist(p.x, p.y, e.x, e.y), buried = isBuried(e);
        if (buried && d > GARRISON_UI.mineAimed) continue;
        const t = add(e.type, e.x, e.y, enemyTop(e)), { name } = ENEMIES[e.type];
        if (!buried) {
          t.marker = d < GARRISON_UI.thornNear;
          t.label = name;
          if (t.marker && e.state !== 'idle' && e.tk === 'player') warnOf(t, T.hud.marks.firing(name));
          continue;
        }
        t.marker = false;
        if (d > GARRISON_UI.mineRadar) t.blip = 0;
        if (e.state === 'fuse') {
          t.marker = true;
          warnOf(t, T.hud.marks.blowing(name));
          continue;
        }
        const reach = nameable(p, e);
        if (reach < best) { best = reach; nearest = t; }
      }
    }
    if (!nearest) return;
    nearest.marker = true;
    nearest.label = ENEMIES.mine.name;
  },
  function sides(w, add) {
    for (const s of w.sides ?? []) {
      if (s.state !== 'active') continue;
      const t = add('side', s.x, s.y, OBJECTIVE_UI.sideHeight);
      t.r = s.r || 0;
      t.name = s.name || T.hud.marks.side;
      if (s.holding) continue; // the gauge over the crosshair says it (hold.js)
      t.label = s.progress > 0 ? `${t.name} ${percentLeft(s.progress)}%` : t.name;
      if (s.t > 0) t.label += ` · ${clock(Math.ceil(s.t))}`;
    }
  },
  /** The last machines after dawn, so that nobody has to search for them; only the nearest has a label and an arrow. */
  function stragglers(w, add) {
    if (!w.dawn || w.dawn.left > DAWN_UI.markLast) return;
    const p = w.player;
    let nearest = null, best = Infinity;
    for (const e of w.enemies) {
      if (!isLeft(e) || e.objective) continue;
      const t = add('straggler', e.x, e.y, enemyTop(e) + (e.z || 0)), d = dist2(p.x, p.y, e.x, e.y);
      if (d < best) { best = d; nearest = t; }
    }
    if (!nearest) return;
    nearest.edge = true;
    nearest.label = T.hud.marks.straggler;
  },
  /** The gates of the line that is held: bars on radar and map; an arrow leads only to one that needs help. */
  function gates(w, add) {
    for (const s of w.structures) {
      if (!s.half || s.hp <= 0 || s.sealed) continue;
      const t = add('site', s.x, s.y, WORLD_HUD.gate.h), trouble = troubleOf(s);
      t.half = s.half;
      t.name = s.name;
      t.label = `${s.name} ${healthLeft(s)}%`;
      t.edge = trouble > 0 || underAttack(s);
      if (trouble) t.color = HUD_COLORS[trouble > 1 ? 'danger' : 'low'];
    }
  },
  /**
   * The gates of the swarm's walls: bars on the radar, with their furnaces at the wall that stands; an arrow leads to the nearest one. Those still
   * shut in a broken wall are no goal any more: only a bar, and their furnaces.
   */
  function barriers(w, add) {
    const p = w.player;
    let nearest = null, best = Infinity;
    for (const g of w.barriers) {
      if (g.dead) continue;
      const t = add('barrier', g.x, g.y, WORLD_HUD.screen.h);
      t.half = g.half;
      if (g.sealed) {
        t.color = HUD_COLORS.sealed;
        t.blip = 0;
        t.far = t.marker = false;
        continue;
      }
      t.name = g.name;
      if (stillShut(w, g)) {
        t.far = t.marker = false;
        markFurnaces(p, g, add);
        continue;
      }
      const d = dist(p.x, p.y, g.x, g.y);
      t.label = T.hud.marks.furnacesLeft(g.name, burning(g));
      if (d < best) { best = d; nearest = t; }
      markFurnaces(p, g, add);
    }
    if (nearest) nearest.edge = !gathering(w);
  },
  /** Where everybody falls back to or gathers; behind a wall that was broken through it stays as the place reinforcements drop. */
  function rally(w, add) {
    if (retreating(w)) {
      const { name } = standOf(w), t = add('rally', ...w.rally, WORLD_HUD.rally.h);
      t.name = name;
      t.label = `${T.hud.marks.fallBack(name)} · ${seconds(w.defence.total - w.defence.t)}`;
    } else if (w.breach && w.rally) {
      const lull = gathering(w), t = add(lull ? 'rally' : 'camp', ...w.rally, WORLD_HUD.rally.h);
      t.name = T.hud.marks.rally;
      if (lull) t.label = `${t.name} · ${seconds(w.breach.lull)}`;
    }
  },
  function objectives(w, add) {
    for (const s of w.structures) {
      if (s.hp <= 0 || s.sealed || s.half) continue;
      add('site', s.x, s.y, s.radius * HUD.marker.headroom).label = `${s.name} ${healthLeft(s)}%`;
    }
    for (const t of w.trucks) if (t.state === 'driving') add('truck', t.x, t.y, t.radius * 2).label = `${T.hud.marks.truck} ${healthLeft(t)}%`;
    for (const e of w.enemies) if (e.objective && !e.dead) add('prey', e.x, e.y, enemyTop(e)).label = ENEMIES[e.type]?.name || T.hud.marks.prey;
  },
  function extraction(w, add) {
    const e = activeExtract(w);
    if (!e) return;
    const t = add('extract', e.x, e.y, OBJECTIVE_UI.lzHeight);
    t.r = e.r || OBJECTIVE_UI.extractRadius;
    t.name = T.hud.marks.landing;
    if (!e.holding) t.label = e.state === 'inbound' ? `${t.name} · ${seconds(e.t)}` : T.hud.marks.boarding(percentLeft(e.board));
  },
  function boss(w, add) {
    const p = w.player;
    for (const b of bosses(w)) {
      // a giant's head is out of sight from close by: its marker slides down its body to stay in view
      const t = add('boss', b.x, b.y, Math.min(enemyTop(b), WORLD_HUD.tall.from + dist(p.x, p.y, b.x, b.y) * WORLD_HUD.tall.climb));
      t.name = t.label = ENEMIES[b.type].name;
      t.r = ENEMIES[b.type].radius;
    }
  },
  function giant(w, add) {
    const due = giantDueIn(w);
    if (due === null) return;
    const e = w.giant.enemy, t = add('titan', e.x, e.y, enemyTop(e));
    t.name = ENEMIES[e.type].name;
    t.label = `${t.name} ${seconds(due)}`;
  },
  function assault(w, add) {
    const s = w.assault;
    if (!s || retreating(w)) return;
    const spots = assaultSpots(w), counts = assaultCounts(w);
    const name = w.horde ? T.hud.marks.horde : T.hud.marks.pack, time = s.phase === 'warn' ? ` · ${seconds(s.t)}` : '';
    for (const [i, [x, y]] of spots.entries()) {
      const t = add('assault', x, y, WORLD_HUD.danger.assaultH);
      t.label = `${name} ${counts[i]}${time}`;
      t.edge = i === spots.length >> 1; // they lie on one side: one arrow is enough
    }
  },
];

/** The targets of one world: {list, update(), warn(mark), clearWarning(id, x, y, r), setLanding(spot)}. */
export function createTargets(world) {
  const list = [], pool = []; // pool: the same objects frame after frame
  const warnings = []; // threats put up by events: {id, x, y, hgt, label, count, until}
  let landing = null;

  function add(kind, x, y, hgt = 0) {
    const t = Object.assign((pool[list.length] ??= {}), PLAIN, LOOKS[kind]);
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
      t.marker = dist(p.x, p.y, w.x, w.y) < range;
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
      for (const source of SOURCES) source(world, add);
      if (landing) placeLanding();
      addWarnings();
    },
    /** Mark a threat for t seconds, with a countdown unless `count` is false. A known `id` replaces its earlier mark. */
    warn({ id, x, y, t, label, hgt = 0, count = true }) {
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
