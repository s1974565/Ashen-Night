import { DEFENCE } from '../../config/index.ts';
import { dist2 } from '../../core/math.ts';
import { alongGate, behindGate, besideGate, onWing, outsideGate } from '../../core/world/gate.ts';
import type { Defence, Structure } from '../director/types.ts';
import type { Deck } from '../terrain.ts';
import type { Ally, Pair, World } from '../types.ts';

const { deck: [, BACK], ramp, hill, wing } = DEFENCE.barrage;
const LANE = ramp.from + ramp.wide / 2, LANDING = BACK * 0.4;

/** Paired posts on the two wings and the bridge. The inner file looks across the face of the door. */
function fill(gate: Structure, allies: Ally[]) {
  const { half } = gate, edge = half + wing.from + 10, front = 16 - wing.front;
  const crew = allies.filter(ally => ally.ai.bridge === gate);
  const line = crew.filter(ally => ally.ai.role === 'line'), rockets = crew.filter(ally => ally.ai.role === 'rocket');
  const walkers = crew.filter(ally => ally.ai.role === 'heavy');
  // Keep occupied posts when another pod arrives. Send the closest available machine to each vacant place.
  function pair(rank: Ally[], along: number, behind: number) {
    for (const side of [-1, 1]) {
      if (!rank.length) return;
      const [x, y] = besideGate(gate, side * along, behind);
      const distance = ({ ai }: Ally) => dist2(ai.postX, ai.postY, x, y);
      const nearest = rank.reduce((a, b) => distance(a) <= distance(b) ? a : b);
      rank.splice(rank.indexOf(nearest), 1);
      Object.assign(nearest.ai, { postX: x, postY: y, think: 0 });
    }
  }
  pair(line, half * 0.4, 16);
  pair(line, edge, -92);
  pair(line, half + LANE, front);
  pair(line, edge, -55);
  pair(line, half + 56, front);
  pair(line, half * 0.85, 16);
  pair(line, half + 180, front);
  pair(line, edge, -126);
  pair(line, half * 0.16, 16);
  pair(line, half + 90, front);
  pair(line, half + 152, front);
  pair(line, half * 0.63, 16);
  pair(line, half + hill.wide - 18, -138);
  pair(rockets, half + 70, -108);
  pair(rockets, half * 0.48, 62);
  for (const x of [160, 114, 196]) pair(rockets, half + x, -108);
  for (const x of [90, 172]) pair(walkers, half + x, 22);

  // Larger forces fill rows behind the front ranks. Keep the passages through the piers clear.
  const reserve = [...line, ...rockets, ...walkers];
  for (const v of [100, 136]) for (let x = half - 20; x >= 16; x -= 32) pair(reserve, x, v);
  for (const v of [-76, -43, 108, 140, -12, 56]) for (let x = 64; x <= hill.wide - 15; x += 30) pair(reserve, half + x, v);
  for (let row = 0; reserve.length; row++) pair(reserve, half + LANE + (row % 3 - 1) * 34, hill.crest + (1 + Math.floor(row / 3)) * 34);
}

/** The bridge ends at a back rail. The raised wings have a drop along the front and sides. */
export function guardRail(ally: Ally, gate: Deck) {
  const { ox, oy } = ally.ai;
  const u = alongGate(gate, ally.x, ally.y), v = behindGate(gate, ally.x, ally.y);
  if (gate.whole && v > BACK - ally.radius && behindGate(gate, ox, oy) <= BACK && Math.abs(u) < gate.half) {
    [ally.x, ally.y] = besideGate(gate, u, BACK - ally.radius);
  }
  if (v >= 0 || onWing(Math.abs(u) - gate.half, v, ally.radius)) return;
  const oldU = alongGate(gate, ox, oy), oldV = behindGate(gate, ox, oy);
  if (onWing(Math.abs(oldU) - gate.half, v, ally.radius)) [ally.x, ally.y] = besideGate(gate, oldU, v);
  else if (onWing(Math.abs(u) - gate.half, oldV, ally.radius)) [ally.x, ally.y] = besideGate(gate, u, oldV);
  else { ally.x = ox; ally.y = oy; }
}

/** When the player goes out, followers on our side keep firing. Leave the line to follow inland. */
export function manBridges({ allies, player }: World, defence: Defence) {
  const { sites } = defence.stands[defence.index];
  const holding = defence.phase === 'hold' && sites[0].door;
  const nearest = (x: number, y: number) => sites.reduce((a, b) => dist2(x, y, a.x, a.y) <= dist2(x, y, b.x, b.y) ? a : b);
  const here = nearest(player.x, player.y);
  const outside = holding && outsideGate(here, player.x, player.y);
  let changed = false;
  for (const ally of allies) {
    const { ai } = ally;
    let gate;
    if (holding && !ai.back && !ai.boards && (ally.mode === 'hold' || ally.mode === 'follow')) {
      const near = ally.mode === 'hold' ? nearest(ai.postX, ai.postY) : nearest(ally.x, ally.y);
      const range = DEFENCE.rallied + (ai.bridge === near ? DEFENCE.rank : 0);
      if (!near.open && !outsideGate(near, ally.x, ally.y) && (ally.mode === 'hold' || outside ||
        (here === near && dist2(player.x, player.y, near.x, near.y) < range * range))) gate = near;
    }
    if (ai.bridge !== gate) {
      changed ||= !!gate;
      ai.bridge = gate;
      ai.think = 0;
    }
  }
  if (changed) for (const gate of sites) fill(gate, allies);
}

/** Round the front pier before moving between a wing tip and its landing. */
function roundPier(gate: Structure | Deck, side: number): Pair {
  return besideGate(gate, side * (gate.half + ramp.from + 12), -56);
}

/** From the riverbed round the abutment, climb the ramp, then cross between the piers. */
export function approachBridge(ally: Ally, gate: Structure): Pair {
  const { postX, postY } = ally.ai;
  const u = alongGate(gate, ally.x, ally.y), v = behindGate(gate, ally.x, ally.y);
  const to = alongGate(gate, postX, postY), depth = behindGate(gate, postX, postY);
  const side = Math.sign(u) || Math.sign(to), lane = side * (gate.half + LANE);
  const across = Math.abs(u) - gate.half, target = Math.abs(to) - gate.half;
  if (depth > BACK && to * side > 0 && across >= ramp.from) return [postX, postY];
  if (v > BACK && across < ramp.from) return besideGate(gate, lane, hill.crest + hill.back);
  if (v > BACK) return besideGate(gate, lane, LANDING);
  if (across >= 0) {
    if (target > 0 && to * side > 0) {
      if (depth < 0 && target < ramp.from && v > -40) return roundPier(gate, side);
      return [postX, postY];
    }
    if (v < 0 && across < ramp.from) return roundPier(gate, side);
    if (v < 32 || v > 102) return besideGate(gate, lane, LANDING);
    return besideGate(gate, side * (gate.half - ramp.from), LANDING);
  }
  if (target < 0) return [postX, postY];
  return besideGate(gate, Math.sign(to) * (gate.half + LANE), LANDING);
}

/** After a loss the central span drops, but anyone on a wing still needs to come down its ramp. */
export function leaveBridge(ally: Ally, gate: Deck): Pair {
  const u = alongGate(gate, ally.x, ally.y), v = behindGate(gate, ally.x, ally.y);
  const side = Math.sign(u) || ally.ai.side, across = Math.abs(u) - gate.half;
  if (v < 0 && across < ramp.from) return roundPier(gate, side);
  const lane = side * (gate.half + LANE);
  return besideGate(gate, lane, across < ramp.from ? LANDING : hill.crest + hill.back);
}
