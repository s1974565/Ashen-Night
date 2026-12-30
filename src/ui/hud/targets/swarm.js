// The swarm: its bases and gates, what is dug in around its nests, who is left after dawn, its largest and its assaults.
// Each source takes (world, add(kind, x, y, height)) and fills in the targets it is given (hud/targets.js).
import { ENEMIES, HUD_COLORS, RAMPART } from '../../../config/index.js';
import { BASE_UI, DAWN_UI, FURNACE_UI, GARRISON_UI, MAPVIEW, TARGETS, WORLD_HUD } from '../../../config/ui.js';
import { angleDiff, angleTo, dist, dist2 } from '../../../core/math.js';
import { bosses, burning, eachLeft, fieldBases, giantAfar, markedGiant, strikeWanted, walking } from '../../../sim/director.js';
import { stillHeld } from '../../../sim/sites.js';
import { T } from '../../../text/index.js';
import { codeText } from '../../dom.js';
import { gathering, retreating } from '../gates.js';
import { assaultSpots, enemyTop, healthLeft, isBuried, seconds } from '../util.js';

/** A machine that is about to hurt the player: its label turns into a warning, with an arrow while it is out of view. */
function warnOf(t, text) {
  t.urgent = t.edge = true;
  t.color = HUD_COLORS.danger;
  t.label = text;
}

/** The radio wants this strike on it, with its own `words`: its mark has that one's picture, colour and arrows. */
function callFor(t, def, words) {
  t.icon = def;
  t.color = def.color;
  t.strong = true;
  t.label = `${words} ${codeText(def.code)}`;
}

/** Mark the furnaces of `owner` (a gate of the swarm's or a base) that still burn and can be hit. */
function markFurnaces(p, { furnaces }, add) {
  for (const f of furnaces) {
    if (f.dead || f.sheltered || f.screened) continue;
    const t = add('furnace', f.x, f.y, enemyTop(f));
    t.marker = dist(p.x, p.y, f.x, f.y) < FURNACE_UI.near;
    t.label = `${ENEMIES[f.type].name} ${healthLeft(f)}%`;
  }
}

/** In a breakthrough: the bases before the wall that stands, or the large one behind the last. */
const isGoal = (w, base) => !!w.breach && fieldBases(w).includes(base);

const shieldLabel = ({ name, shield }) => T.hud.marks.shield(name, healthLeft(shield));

/** A base's name and what is left of what stands in the way: its shield, its furnaces, its core. */
function baseLabel(b) {
  const { name, core, shield } = b;
  if (shield) return shieldLabel(b);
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

export function bases(w, add) {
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
      if (core?.screened && dist(p.x, p.y, b.x, b.y) < BASE_UI.near) markFurnaces(p, b, add);
    }
  }
}

/** What is dug in around the nests: thorn towers, and mines only where the player is about to walk; one of those has its name. */
export function garrisons(w, add) {
  const p = w.player;
  let nearest = null, best = Infinity;
  for (const { members } of w.garrisons) {
    for (const e of members) {
      if (e.dead || e.type === 'furnace' || !TARGETS[e.type]) continue; // furnaces: with what they feed
      const d = dist(p.x, p.y, e.x, e.y), buried = isBuried(e);
      if (buried && d > GARRISON_UI.mineAimed) continue;
      const t = add(e.type, e.x, e.y, enemyTop(e)), { name } = ENEMIES[e.type];
      if (e.type === 'gland') {
        t.marker = d < GARRISON_UI.glandNear;
        t.label = `${name} ${healthLeft(e)}%`;
        continue;
      }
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
}

/** The machines that are left after dawn, so that nobody has to search for them: groups with their number, the last ones one by one. The arrow leads to the nearest. */
export function stragglers(w, add, remnants) {
  const p = w.player, single = w.dawn?.left <= DAWN_UI.markLast;
  if (!w.dawn?.left || (w.mission.sweeps && !single)) return; // the fleet looks for the others
  let nearest = null, best = Infinity;
  const mark = (x, y, h, label) => {
    const t = add('straggler', x, y, h), d = dist2(p.x, p.y, x, y);
    t.label = label;
    if (d < best) { best = d; nearest = t; }
  };
  if (single) eachLeft(w, (x, y, e) => { if (!e?.objective) mark(x, y, e ? enemyTop(e) + (e.z || 0) : DAWN_UI.h, ''); });
  if (!single) for (const { x, y, n } of remnants()) mark(x, y, DAWN_UI.h, T.hud.marks.stragglers(n));
  if (!nearest) return;
  nearest.edge = true;
  nearest.label ||= T.hud.marks.straggler;
}

/**
 * The gates of the swarm's walls: bars on the radar, with their furnaces once their shield is gone; an arrow leads to the nearest one. Those still
 * shut in a broken wall are no goal any more: only a bar, and their furnaces.
 */
export function barriers(w, add) {
  const p = w.player;
  let nearest = null, best = Infinity;
  for (const g of w.barriers) {
    if (g.dead) continue;
    const t = add('barrier', g.x, g.y, WORLD_HUD.screen.h);
    t.half = g.half;
    t.rot = g.rot;
    if (g.sealed) {
      t.color = HUD_COLORS.sealed;
      t.blip = 0;
      t.far = t.marker = false;
      continue;
    }
    t.name = g.name;
    if (!g.shield) markFurnaces(p, g, add);
    if (stillHeld(w, g)) {
      t.far = t.marker = false;
      continue;
    }
    const d = dist(p.x, p.y, g.x, g.y);
    t.label = g.shield ? shieldLabel(g) : T.hud.marks.furnacesLeft(g.name, burning(g));
    if (d < best) { best = d; nearest = t; }
  }
  if (nearest) nearest.edge = !gathering(w);
}

export function boss(w, add) {
  const p = w.player;
  for (const b of w.lift?.waits ? walking(w) : bosses(w)) { // while one keeps the carrier up there, each of them counts
    // a giant's head is out of sight from close by: its marker slides down its body to stay in view
    const t = add('boss', b.x, b.y, Math.min(enemyTop(b), WORLD_HUD.tall.from + dist(p.x, p.y, b.x, b.y) * WORLD_HUD.tall.climb));
    t.name = t.label = ENEMIES[b.type].name;
    t.r = ENEMIES[b.type].radius;
    if (b === markedGiant(w)) callFor(t, w.arsenal[RAMPART.cutters.strike], T.hud.marks.callBarrage);
  }
  const d = strikeWanted(w);
  if (d) callFor(add('prey', d.x, d.y, WORLD_HUD.rally.h), w.arsenal[RAMPART.prelude.drill.strike], T.hud.marks.callHere);
}

/** The giant beyond the border. */
export function giant(w, add) {
  const e = giantAfar(w);
  if (!e) return;
  const t = add('titan', e.x, e.y, enemyTop(e));
  t.name = t.label = ENEMIES[e.type].name;
}

export function assault(w, add) {
  const s = w.assault;
  if (!s || retreating(w)) return;
  const spots = assaultSpots(w);
  const name = w.horde ? T.hud.marks.horde : T.hud.marks.pack, time = s.phase === 'warn' ? ` · ${seconds(s.t)}` : '';
  for (const [i, [x, y]] of spots.entries()) {
    const t = add('assault', x, y, WORLD_HUD.danger.assaultH);
    t.label = `${name}${time}`;
    t.edge = i === spots.length >> 1; // they lie on one side: one arrow is enough
  }
}
