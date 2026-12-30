// What a giant of the swarm goes for, and where it stands to strike at it. It goes for one of two: the player, once they are near or have hurt it, or a gate of the line that is held (world.defence; without one, whoever senses.js
// picks). It walks there on ground it can walk on (nav/wide.js), stops, turns and strikes. Before a gate the first of them has the place at the gate itself and the others stand in rows behind it; one that walks up behind
// another waits. Where it gets no farther (a wall, a dome, another one) it stands and strikes from there, and thinks again.
// def.siege: {ahead: how far in front of the gate it stands, along: where beside its middle, near: within so much of that place, aim: rad off facing it}. hold: so near to whom it goes for it stops.
// On e: after ('player' | 'gate' | null: whom it goes for) until it thinks again (minds), row (its place in the rows), headway {x, y, t}, rests (it stands until then), leant (when something last held it).
import { ENEMIES, ENEMY_AI as AI } from '../../config/index.js';
import { alongGate, behindGate, besideGate } from '../../core/gate.js';
import { angleDiff, clamp, dist } from '../../core/math.js';
import { radiusOf } from './body.js';
import { lookAt } from './marks.js';
import { seen, steer } from './senses.js';

const S = AI.stands;

/** The gate (or, at the end, the core) of the held line that is nearest to it, or null. */
function wantedSite(world, e) {
  const d = world.defence;
  if (!d) return null;
  const up = d.stands[d.index].sites.filter((s) => s.hp > 0);
  return up.length ? up.reduce((a, b) => (Math.abs(b.x - e.x) < Math.abs(a.x - e.x) ? b : a)) : null;
}

/** Whom it goes for, for `minds` s at least: the player where there is no gate, else once they are near, or within `far` and have just hurt it. */
function choose(world, e, gate) {
  if (e.after === 'gate' && !gate) e.minds = 0;
  if (world.time < e.minds) return;
  const { player: p, time } = world, d = dist(p.x, p.y, e.x, e.y), hurt = time - e.foughtAt < S.grudge && d < S.far;
  const after = gate ? (p.mode !== 'dropping' && (d < S.near || hurt) ? 'player' : 'gate') : null;
  if (after !== e.after) e.row = null;
  e.after = after;
  e.minds = time + S.minds;
}

/** Those who stand before that gate, or are on their way there. */
const besiegers = (world, gate) => world.bigEnemies.filter((o) => !o.dead && !o.abroad && ENEMIES[o.type].strides && o.site === gate);

/** Its place in the rows before the gate: the first that nobody has. A giant that is larger than it takes that at the gate from it. */
function takePlace(world, e, gate) {
  if (e.site !== gate) e.row = null;
  e.site = gate;
  const others = besiegers(world, gate).filter((o) => o !== e), size = radiusOf(e);
  if (e.row !== null && !others.some((o) => o.row === e.row && radiusOf(o) > size)) {
    if (e.row === 0 || others.some((o) => o.row === 0)) return; // else the one at the gate has fallen, and the next steps up
  }
  const smaller = (o) => radiusOf(o) < size;
  e.row = 0;
  while (others.some((o) => o.row === e.row && !smaller(o))) e.row++;
}

/** Where that is: [x, y]. The first at the gate, then two at a time, `apart` from each other. */
function placeOf(world, e, gate, { ahead, along = 0 }) {
  const { row } = e;
  if (!row) return besideGate(gate, clamp(along, -gate.half, gate.half), -ahead);
  const deep = Math.ceil(row / 2), side = row % 2 ? -1 : 1, back = -ahead - deep * S.apart;
  return [side, -side, 0].map((k) => besideGate(gate, (k * S.apart) / 2, back)).find(([x, y]) => world.nav.wide.open(x, y)) ?? besideGate(gate, 0, back);
}

/** Another one is so near on the way it is about to go that it has to wait. Of two that are in each other's way the one that came first goes. */
function isBehind(world, e, ux, uy) {
  for (const o of world.bigEnemies) {
    if (o === e || o.dead || o.abroad || o.prowl || !ENEMIES[o.type].strides) continue;
    const dx = o.x - e.x, dy = o.y - e.y, d = Math.hypot(dx, dy), room = radiusOf(o) + radiusOf(e) + S.gap;
    if (d < room && dx * ux + dy * uy > d * S.inWay && !(o.waits === e && e.id < o.id)) return ((e.waits = o), true);
  }
  e.waits = null;
  return false;
}

/** Something has just stopped it, a wall or a dome: it strikes at that and leaves off pushing. */
export const leans = (world, e) => world.time - e.leant < S.leans;

/** It stands and turns to (x, y). */
function standAt(e, x, y) {
  steer.x = x - e.x;
  steer.y = y - e.y;
  steer.speed = 0;
  e.headway = null;
}

/** It walks that way, turning first and walking then. Where that brings it nowhere it stops for a while. */
function walk(world, e, def, [ux, uy], to) {
  const { time } = world;
  if (leans(world, e) || isBehind(world, e, ux, uy)) return void standAt(e, to.x, to.y);
  steer.x = ux;
  steer.y = uy;
  const ahead = Math.cos(angleDiff(e.facing, Math.atan2(uy, ux)));
  steer.speed = Math.max(S.turning, ahead);
  if (ahead < 0.7) return void (e.headway = null); // it still turns
  const from = (e.headway ??= { x: e.x, y: e.y, t: time });
  if (time - from.t < S.patience) return;
  if (dist(e.x, e.y, from.x, from.y) < def.speed * S.patience * S.least) {
    e.rests = time + S.rests;
    e.minds = 0;
  }
  e.headway = null;
}

/** What it does while it does not strike. Sets where it goes or turns (steer), what its strikes are for (seen), and e.siege once it stands at the gate and faces it. */
export function goFor(world, e, def) {
  const gate = wantedSite(world, e), { player: p, nav } = world;
  choose(world, e, gate);
  e.siege = null;
  if (e.after === 'player') lookAt(world, e, { t: p, kind: 'player' });
  else if (gate) lookAt(world, e, { t: gate, kind: 'site' });
  else e.site = null;
  const { x, y, d } = seen, beyond = gate && (e.after === 'gate' || behindGate(gate, p.x, p.y) > -gate.radius); // whom it cannot get at but through the gate
  if (world.time < e.rests) return void standAt(e, x, y);
  if (!beyond) {
    if (e.site) e.site = e.row = null;
    if (d < def.hold) return void standAt(e, x, y);
    return void walk(world, e, def, seen.kind === 'player' ? nav.wide.toPlayer(e.x, e.y) : nav.wide.toOurs(e.x, e.y), seen);
  }
  takePlace(world, e, gate);
  const [px, py] = placeOf(world, e, gate, def.siege), far = dist(px, py, e.x, e.y);
  if (far > def.siege.near) return void walk(world, e, def, nav.wide.to({ x: px, y: py }, e.x, e.y), seen);
  if (e.row) return void standAt(e, x, y);
  const u = clamp(alongGate(gate, e.x, e.y), -gate.half, gate.half), [gx, gy] = besideGate(gate, u);
  standAt(e, gx, gy);
  if (!gate.sealed && Math.abs(angleDiff(e.facing, Math.atan2(gy - e.y, gx - e.x))) < def.siege.aim) e.siege = gate;
}
