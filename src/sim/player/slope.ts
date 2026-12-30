import type { Player, World } from '../types.ts';
import type { GameMap } from '../terrain.ts';
// Where the ground itself takes or stops the player: slopes too steep to walk (map.steep), edges one falls from, and the border of the field.
import { PLAYER } from '../../config/index.ts';
import { clamp } from '../../core/math.ts';
import { deckOver, heightAt, onBrow } from '../terrain.ts';
import { dropFeet } from './jump.ts';

const SLOPE = PLAYER.slope;

/** The field ends where the battle does. Event fieldEdge {x, y} as the player comes up against that. */
export function heldInField({ arena: { w: width, h: height }, events }: World, player: Player) {
  const { x: worldX, y: worldY } = player, radius = player.radius;
  player.x = clamp(worldX, radius, width - radius);
  player.y = clamp(worldY, radius, height - radius);
  const at = player.x !== worldX || player.y !== worldY;
  if (at && !player.atEdge) events.emit('fieldEdge', { x: player.x, y: player.y });
  player.atEdge = at;
}

/** The ground ends or rises steeply under a step, by `by`: one falls from there, or has so much less left to fall. steep: map.steep, where the least slope counts. */
export function overEdge(player: Player, by: number, steep: boolean) {
  if (player.perch?.crest !== undefined) { player.z += by; return; } // its top is level, whatever the slope it stands in does
  if (by > SLOPE.edge) dropFeet(player, by);
  else if (by < -SLOPE.edge || (player.air && Math.abs(by) > (steep ? 0 : SLOPE.edge))) player.z = Math.max(0, player.z + by); // who steps from a low top onto high ground stands on that
}

const slopeAt = (map: GameMap, worldX: number, worldY: number, probe: number) => [
  (heightAt(map, worldX + probe, worldY) - heightAt(map, worldX - probe, worldY)) / (2 * probe),
  (heightAt(map, worldX, worldY + probe) - heightAt(map, worldX, worldY - probe)) / (2 * probe)
];

/** One step over ground that may be too steep: up a face one only gets as far as the feet are high, along it always, and who stands on one slides down. */
export function onSlope(map: GameMap, player: Player, stood: number, dt: number) {
  const { walk: most, slide, probe } = SLOPE, worldX = player.x + player.vx * dt, worldY = player.y + player.vy * dt, up = heightAt(map, worldX, worldY) - stood;
  const [gx, gy] = slopeAt(map, worldX, worldY, probe), gradient = Math.hypot(gx, gy);
  let mx = player.vx * dt, my = player.vy * dt;
  player.slips = false;
  if (gradient > most && !(map.decks && deckOver(map.decks, worldX, worldY))) {
    const nx = gx / gradient, ny = gy / gradient, into = mx * nx + my * ny;
    if (into > 0 && (player.air || player.perch?.crest !== undefined ? player.z < up + 1 : true)) { mx -= nx * into; my -= ny * into; }
    player.slips = !player.air && !player.perch;
    if (player.slips) { mx -= nx * slide * dt; my -= ny * slide * dt; }
  }
  player.x += mx;
  player.y += my;
  player.high = onBrow(map, player.x, player.y);
}

/** Neither a dash that is over a face in one step nor a rock that pushes gets anybody on foot up what is too steep: they stay where they stood, at (x, y), `stood` high. */
export function keepBelow(map: GameMap, player: Player, worldX: number, worldY: number, stood: number) {
  if (player.air || player.perch || heightAt(map, player.x, player.y) - stood <= SLOPE.pushed * Math.hypot(player.x - worldX, player.y - worldY) + 1 || (map.decks && deckOver(map.decks, player.x, player.y))) return;
  player.x = worldX;
  player.y = worldY;
}
