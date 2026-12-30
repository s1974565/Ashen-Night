// What the night is about, for the player: where to go, what to hold, break or lead home, and the ways out.
// Each source takes (world, add(kind, x, y, height)) and fills in the targets it is given (hud/targets.js).
import { CARRIER, CONVOY, ENEMIES, HUD, HUD_COLORS, TRAIN } from '../../../config/index.js';
import { OBJECTIVE_UI, TRAIN_UI, WORLD_HUD } from '../../../config/ui.js';
import { clamp, dist } from '../../../core/math.js';
import { wayOut } from '../../../core/roof.js';
import { clock } from '../../../core/text.js';
import { scutesLeft } from '../../../sim/combat.js';
import { convoyLeft, runLeft } from '../../../sim/director.js';
import { fallOver } from '../../../sim/roof.js';
import { T } from '../../../text/index.js';
import { activeExtract } from '../extraction.js';
import { gathering, retreating, standOf, troubleOf, underAttack } from '../gates.js';
import { isFarFromRally } from '../goals.js';
import { enemyTop, healthLeft, percentLeft, seconds, stageOf } from '../util.js';

/** What the night is about, and what still stands in the way: the shield over it, its scutes, then its own strength. */
function nestLabel({ mother }, e) {
  const name = ENEMIES[e.type].name;
  if (mother?.nest === e && mother.shield) return T.hud.marks.shield(name, healthLeft(mother.shield));
  if (!e.scutes) return name;
  const left = scutesLeft(e);
  return left === e.scutes.length ? T.hud.marks.scutes(name, left) : `${name} ${healthLeft(e)}%`;
}

export function sides(w, add) {
  for (const s of w.sides ?? []) {
    if (s.state !== 'active') continue;
    const t = add('side', s.x, s.y, OBJECTIVE_UI.sideHeight);
    t.r = s.r || 0;
    t.name = s.name || T.hud.marks.side;
    if (s.holding) continue; // the gauge over the crosshair says it (hold.js)
    t.label = s.progress > 0 ? `${t.name} ${percentLeft(s.progress)}%` : t.name;
    if (s.t > 0) t.label += ` · ${clock(Math.ceil(s.t))}`;
  }
}

/** The evacuation trains at their platforms, with what is left of their hull. */
export function trains(w, add) {
  const p = w.player;
  for (const t of w.trains) {
    if (t.hp <= 0 || t.state === 'away') continue;
    const at = clamp(p.y, t.y - t.half * 0.7, t.y + t.half * 0.7), m = add('train', t.x, at, TRAIN_UI.height), trouble = stageOf(t, TRAIN.warnAt);
    m.marker = true;
    m.label = T.hud.marks.train(healthLeft(t));
    m.bar = t.hp / t.maxHp;
    m.edge = trouble > 0 && t.calm < TRAIN_UI.calm;
    if (trouble) m.color = HUD_COLORS[trouble > 1 ? 'danger' : 'low'];
  }
}

/** The gates of the line that is held: bars on radar and map; an arrow leads only to one that needs help. */
export function gates(w, add) {
  for (const s of w.structures) {
    if (!s.half || s.hp <= 0 || s.sealed) continue;
    const t = add('site', s.x, s.y, WORLD_HUD.gate.h), trouble = troubleOf(s);
    t.half = s.half;
    t.rot = s.rot;
    t.name = s.name;
    t.label = `${s.name} ${healthLeft(s)}%`;
    t.edge = trouble > 0 || underAttack(s);
    if (trouble) t.color = HUD_COLORS[trouble > 1 ? 'danger' : 'low'];
  }
}

/** Where everybody falls back to or gathers; behind a wall that was broken through it stays as the place reinforcements drop. */
export function rally(w, add) {
  if (retreating(w)) {
    const { name } = standOf(w), t = add('rally', ...w.rally, WORLD_HUD.rally.h);
    t.name = name;
    t.label = w.defence.waits ? T.hud.marks.doorWaits : `${T.hud.marks.fallBack(name)} · ${seconds(runLeft(w))}`;
  } else if (w.breach && w.rally) {
    const lull = gathering(w), t = add(lull ? 'rally' : 'camp', ...w.rally, WORLD_HUD.rally.h);
    t.name = T.hud.marks.rally;
    if (lull) t.label = `${t.name} · ${seconds(w.breach.lull)}`;
  } else if (w.rampart && !w.dawn && w.rally) {
    const t = add(isFarFromRally(w) ? 'rally' : 'camp', ...w.rally, WORLD_HUD.rally.h);
    t.name = t.label = w.prelude?.stage === 'way' ? T.hud.marks.wall : T.hud.marks.rally;
  }
}

export function objectives(w, add) {
  for (const s of w.structures) {
    if (s.hp <= 0 || s.sealed || s.half) continue;
    add('site', s.x, s.y, s.radius * HUD.marker.headroom).label = `${s.name} ${healthLeft(s)}%`;
  }
  convoyLeft(w).forEach((c, i) => { // the first one stands for all of them; another gets a label once it is in trouble
    const t = add('truck', c.x, c.y, c.radius * 2), trouble = stageOf(c, CONVOY.care.warnAt) > 0;
    t.name = c.name;
    if (trouble) t.label = `${c.name} ${healthLeft(c)}%`;
    else if (!i) t.label = T.hud.marks.trucks;
    t.edge = t.far = !i || trouble;
    t.marker = !i || trouble;
  });
  for (const e of w.enemies) if (e.objective && !e.dead) add('prey', e.x, e.y, enemyTop(e)).label = nestLabel(w, e);
}

/** The house that the distress signal comes from, once it can be found. */
export function signal({ signal: s }, add) {
  if (s?.state !== 'open') return;
  const t = add('signal', s.x, s.y, OBJECTIVE_UI.sideHeight);
  t.r = s.r;
  t.name = T.hud.marks.signal;
  if (!s.holding) t.label = t.name; // else the gauge over the crosshair says it (hold.js)
}

/** What still lies over the convoy's road: every heap on radar and map; the first of the next block has its name, what is left of it and the arrow. */
export function blocks(w, add) {
  for (const { name, index, heaps } of w.convoy?.blocks ?? []) {
    let first = index === w.convoy.index;
    for (const e of heaps) {
      if (e.dead) continue;
      const t = add('block', e.x, e.y, enemyTop(e));
      t.half = ENEMIES.heap.radius;
      t.rot = e.facing + Math.PI / 2;
      t.name = name;
      t.marker = t.edge = first;
      t.label = `${name} ${healthLeft(e)}%`;
      first = false;
    }
  }
}

export function extraction(w, add) {
  const e = activeExtract(w);
  if (!e) return;
  const t = add('extract', e.x, e.y, OBJECTIVE_UI.lzHeight);
  t.r = e.r || OBJECTIVE_UI.extractRadius;
  t.name = T.hud.marks.landing;
  if (!e.holding) t.label = e.state === 'inbound' ? `${t.name} · ${seconds(e.t)}` : T.hud.marks.boarding(percentLeft(e.board));
}

/** The carrier that waits to take the player home; how near it is to taking hold is on the gauge (hold.js). */
export function lift(w, add) {
  if (!w.lift || w.lift.from) return;
  const { x, y, r, state, waits, holding, carrier } = w.lift, o = add('lift', x, y, OBJECTIVE_UI.liftHeight);
  o.r = r;
  o.name = T.hud.marks.lift;
  if (!holding) o.label = state === 'coming' && !waits ? `${o.name} · ${seconds(CARRIER.arrive - carrier.t)}` : o.name;
}

/** The way out from under a roof that is coming down on the player. */
export function escape(w, add) {
  const { x, y } = w.player, over = fallOver(w, x, y);
  if (!over) return;
  const { dx, dy, left } = wayOut(over.fall.panel, x, y), t = add('escape', x + dx * (left + OBJECTIVE_UI.outside), y + dy * (left + OBJECTIVE_UI.outside), OBJECTIVE_UI.sideHeight);
  t.label = T.hud.marks.escape;
}
