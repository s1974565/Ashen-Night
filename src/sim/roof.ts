import type { Pair, World } from './types.ts';
import type { Point } from '../core/math.ts';
// The roof of the breakthrough: the swarm has grown a vault over the pit from rim to rim, metres thick, a section behind each of its walls, the first from well before its wall on, and in it a panel for every gate
// that the furnaces of that gate feed. While one stands, nothing gets through it from above: what comes down on it bursts on its back (sim/reach.ts), and what the player's side
// sends for comes down under open sky beside it. A panel falls with its gate, or where one of the swarm's own that is too tall for it walks: it cracks for a while, gives way, and its pieces crush whoever
// is still under it (rooffall.ts, world.falls). Whoever walks or shoots goes under it freely.
// world.roof: {up: [whether each of roofPanels (core/world/roof.ts) stands], south: y of the edge of the southernmost that does, in the middle of the pit}, null once none does or where there was none. Events: roofHit {id, x, y, r}:
// something burst on it there, r wide, roofCrack {panel, x, y, t}: that panel is about to come down, from (x, y) on, t s until its first pieces lie, roofGroan {panel, x, y, n, of}: it cracks again, the n-th time of so many, roofFall {panel, x, y}: it gives way.
import { BREACH, ENEMIES } from '../config/index.ts';
import { TAU } from '../core/math.ts';
import { STRAY, panelAt, roofOver, roofPanels } from '../core/world/roof.ts';
import { heightAt } from './terrain.ts';

const { sky: SEARCH, fall: FALL, bursts } = BREACH.roof;

/** The panels that still stand. */
export const standing = ({ roof }: World) => (roof ? roofPanels.filter((_, index) => roof.up[index]) : []);

export function raiseRoof(world: World) {
  world.falls = [];
  world.roof = { up: roofPanels.map(() => true), south: roofPanels[0].from };
}

/** Does the roof stand over (x, y)? */
export const underRoof = ({ roof }: World, worldX: number, worldY: number) => roof !== null && worldY < roof.south + STRAY && roof.up[panelAt(worldX, worldY)] === true;

/** How high above the ground the back of the roof over (x, y) stands, 0 without one. */
export const roofTop = (world: World, worldX: number, worldY: number) => (underRoof(world, worldX, worldY) ? roofOver(worldX, worldY) - heightAt(world.map, worldX, worldY) : 0);

/** Something from above bursts on the roof at (x, y), for the eye and the ear alone. */
export function burstOnRoof(world: World, id: string, worldX: number, worldY: number, radius: number) {
  world.events.emit('explosion', { x: worldX, y: worldY, radius, big: false, source: id, owner: 'strike', lift: roofTop(world, worldX, worldY), roof: true });
  world.events.emit('roofHit', { id, x: worldX, y: worldY, r: radius });
}

/** How far from where it broke the pieces of a panel lie already, `t` s after its first crack. */
export const reach = (elapsed: number) => (elapsed - FALL.cracks - FALL.lands) * FALL.speed;

/** The panels that are coming down now: {panel, x, y (from where on), far (how far from there it goes), t (s since the first crack), met}, until the last piece lies. */
export const coming = (world: World) => world.falls;

/** The panels that will come down soon, though nothing shows it yet: over a gate that only its last furnace still holds shut, and where a massif is on its way to; as in world.falls. */
export function dueToFall({ breach, roof, falls, bigEnemies }: World) {
  if (!roof || !breach) return [];
  const due: (Point & { panel: number; t: number })[] = [], add = (panel: number, worldX: number, worldY: number) => { if (roof.up[panel] && ![...falls, ...due].some((fall) => fall.panel === panel)) due.push({ panel, x: worldX, y: worldY, t: -Infinity }); };
  roofPanels.forEach(({ line, gate }, index) => {
    const { shield, dead, furnaces, x: worldX } = breach.lines[line].gates[gate];
    if (!shield && !dead && furnaces.filter((furnace) => !furnace.dead).length === 1) add(index, worldX, breach.lines[line].y);
  });
  for (const enemy of bigEnemies) if (!enemy.dead && bursts.includes(enemy.type)) {
    const ahead = ENEMIES[enemy.type].speed * (FALL.cracks + FALL.early), worldX = enemy.x + Math.cos(enemy.facing) * ahead, worldY = enemy.y + Math.sin(enemy.facing) * ahead;
    add(panelAt(worldX, worldY), worldX, worldY);
  }
  return due;
}

/** s until a panel that is coming down hits whoever stands at (x, y), with that fall: {fall, left}; null where none will. */
export function fallOver({ falls }: World, worldX: number, worldY: number) {
  const fall = falls.find((otherFall) => panelAt(worldX, worldY) === otherFall.panel), left = fall ? (Math.hypot(worldX - fall.x, worldY - fall.y) - reach(fall.t)) / FALL.speed : 0;
  return left > 0 ? { fall, left } : null;
}

/** Nothing hangs over (x, y) and nothing is about to come down there. */
export const isClear = (world: World, worldX: number, worldY: number) => !underRoof(world, worldX, worldY) && !fallOver(world, worldX, worldY);

/** The place nearest to (x, y) with open sky all around, on the player's side of the walls: [x, y]. */
export function underSky(world: World, worldX: number, worldY: number): Pair {
  const { step, reach, room } = SEARCH, { arena: { w: width }, frontier } = world, free = (px: number, py: number) => [[0, 0], [room, 0], [-room, 0], [0, room], [0, -room]].every(([dx, dy]) => !underRoof(world, px + dx, py + dy));
  if (!world.roof || free(worldX, worldY)) return [worldX, worldY];
  for (let radius = step; radius < reach; radius += step) for (let index = 0; index < 24; index++) {
    const angle = Math.PI / 2 + (index % 2 ? 1 : -1) * Math.ceil(index / 2) * (TAU / 24), px = worldX + Math.cos(angle) * radius, py = worldY + Math.sin(angle) * radius;
    if (px > room && px < width - room && (frontier === null || py > frontier + room) && free(px, py)) return [px, py];
  }
  return [worldX, worldY];
}
