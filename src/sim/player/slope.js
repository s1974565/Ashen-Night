// Where the ground itself takes or stops the player: slopes too steep to walk (map.steep), edges one falls from, and the border of the field.
import { PLAYER } from '../../config/index.js';
import { clamp } from '../../core/math.js';
import { deckOver, heightAt, onBrow } from '../terrain.js';
import { dropFeet } from './jump.js';

const S = PLAYER.slope;

/** The field ends where the battle does. Event fieldEdge {x, y} as the player comes up against that. */
export function heldInField({ arena: { w, h }, events }, p) {
  const { x, y } = p, r = p.radius;
  p.x = clamp(x, r, w - r);
  p.y = clamp(y, r, h - r);
  const at = p.x !== x || p.y !== y;
  if (at && !p.atEdge) events.emit('fieldEdge', { x: p.x, y: p.y });
  p.atEdge = at;
}

/** The ground ends or rises steeply under a step, by `by`: one falls from there, or has so much less left to fall. steep: map.steep, where the least slope counts. */
export function overEdge(p, by, steep) {
  if (p.perch?.crest !== undefined) { p.z += by; return; } // its top is level, whatever the slope it stands in does
  if (by > S.edge) dropFeet(p, by);
  else if (by < -S.edge || (p.air && Math.abs(by) > (steep ? 0 : S.edge))) p.z = Math.max(0, p.z + by); // who steps from a low top onto high ground stands on that
}

const slopeAt = (map, x, y, d) => [(heightAt(map, x + d, y) - heightAt(map, x - d, y)) / (2 * d), (heightAt(map, x, y + d) - heightAt(map, x, y - d)) / (2 * d)];

/** One step over ground that may be too steep: up a face one only gets as far as the feet are high, along it always, and who stands on one slides down. */
export function onSlope(map, p, stood, dt) {
  const { walk: most, slide, probe } = S, x = p.x + p.vx * dt, y = p.y + p.vy * dt, up = heightAt(map, x, y) - stood;
  const [gx, gy] = slopeAt(map, x, y, probe), g = Math.hypot(gx, gy);
  let mx = p.vx * dt, my = p.vy * dt;
  p.slips = false;
  if (g > most && !(map.decks && deckOver(map.decks, x, y))) {
    const nx = gx / g, ny = gy / g, into = mx * nx + my * ny;
    if (into > 0 && (p.air || p.perch?.crest !== undefined ? p.z < up + 1 : true)) { mx -= nx * into; my -= ny * into; }
    p.slips = !p.air && !p.perch;
    if (p.slips) { mx -= nx * slide * dt; my -= ny * slide * dt; }
  }
  p.x += mx;
  p.y += my;
  p.high = onBrow(map, p.x, p.y);
}

/** Neither a dash that is over a face in one step nor a rock that pushes gets anybody on foot up what is too steep: they stay where they stood, at (x, y), `stood` high. */
export function keepBelow(map, p, x, y, stood) {
  if (p.air || p.perch || heightAt(map, p.x, p.y) - stood <= S.pushed * Math.hypot(p.x - x, p.y - y) + 1 || (map.decks && deckOver(map.decks, p.x, p.y))) return;
  p.x = x;
  p.y = y;
}
