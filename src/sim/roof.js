// The roof of the breakthrough: the swarm has grown a vault over the pit from rim to rim, metres thick, a section behind each of its walls, the first from well before its wall on, and in it a panel for every gate
// that the furnaces of that gate feed. While one stands, nothing gets through it from above: what comes down on it bursts on its back (sim/reach.js), and what the player's side
// sends for comes down under open sky beside it. A panel falls with its gate, or where one of the swarm's own that is too tall for it walks: it cracks for a while, gives way, and its pieces crush whoever
// is still under it (rooffall.js, world.falls). Whoever walks or shoots goes under it freely.
// world.roof: {up: [whether each of roofPanels (core/roof.js) stands], south: y of the edge of the southernmost that does, in the middle of the pit}, null once none does or where there was none. Events: roofHit {id, x, y, r}:
// something burst on it there, r wide, roofCrack {panel, x, y, t}: that panel is about to come down, from (x, y) on, t s until its first pieces lie, roofGroan {panel, x, y, n, of}: it cracks again, the n-th time of so many, roofFall {panel, x, y}: it gives way.
import { BREACH, ENEMIES } from '../config/index.js';
import { TAU } from '../core/math.js';
import { STRAY, panelAt, roofOver, roofPanels } from '../core/roof.js';
import { heightAt } from './terrain.js';

const { sky: SEARCH, fall: F, bursts } = BREACH.roof;

/** The panels that still stand. */
export const standing = ({ roof }) => (roof ? roofPanels.filter((_, i) => roof.up[i]) : []);

export function raiseRoof(world) {
  world.falls = [];
  world.roof = { up: roofPanels.map(() => true), south: roofPanels[0].from };
}

/** Does the roof stand over (x, y)? */
export const underRoof = ({ roof }, x, y) => roof !== null && y < roof.south + STRAY && roof.up[panelAt(x, y)] === true;

/** How high above the ground the back of the roof over (x, y) stands, 0 without one. */
export const roofTop = (world, x, y) => (underRoof(world, x, y) ? roofOver(x, y) - heightAt(world.map, x, y) : 0);

/** Something from above bursts on the roof at (x, y), for the eye and the ear alone. */
export function burstOnRoof(world, id, x, y, radius) {
  world.events.emit('explosion', { x, y, radius, big: false, source: id, owner: 'strike', lift: roofTop(world, x, y), roof: true });
  world.events.emit('roofHit', { id, x, y, r: radius });
}

/** How far from where it broke the pieces of a panel lie already, `t` s after its first crack. */
export const reach = (t) => (t - F.cracks - F.lands) * F.speed;

/** The panels that are coming down now: {panel, x, y (from where on), far (how far from there it goes), t (s since the first crack), met}, until the last piece lies. */
export const coming = (world) => world.falls;

/** The panels that will come down soon, though nothing shows it yet: over a gate that only its last furnace still holds shut, and where a massif is on its way to; as in world.falls. */
export function dueToFall({ breach, roof, falls, bigEnemies }) {
  if (!roof || !breach) return [];
  const due = [], add = (panel, x, y) => { if (roof.up[panel] && ![...falls, ...due].some((f) => f.panel === panel)) due.push({ panel, x, y, t: -Infinity }); };
  roofPanels.forEach(({ line, gate }, i) => {
    const { shield, dead, furnaces, x } = breach.lines[line].gates[gate];
    if (!shield && !dead && furnaces.filter((f) => !f.dead).length === 1) add(i, x, breach.lines[line].y);
  });
  for (const e of bigEnemies) if (!e.dead && bursts.includes(e.type)) {
    const ahead = ENEMIES[e.type].speed * (F.cracks + F.early), x = e.x + Math.cos(e.facing) * ahead, y = e.y + Math.sin(e.facing) * ahead;
    add(panelAt(x, y), x, y);
  }
  return due;
}

/** s until a panel that is coming down hits whoever stands at (x, y), with that fall: {fall, left}; null where none will. */
export function fallOver({ falls }, x, y) {
  const fall = falls.find((f) => panelAt(x, y) === f.panel), left = fall ? (Math.hypot(x - fall.x, y - fall.y) - reach(fall.t)) / F.speed : 0;
  return left > 0 ? { fall, left } : null;
}

/** Nothing hangs over (x, y) and nothing is about to come down there. */
export const isClear = (world, x, y) => !underRoof(world, x, y) && !fallOver(world, x, y);

/** The place nearest to (x, y) with open sky all around, on the player's side of the walls: [x, y]. */
export function underSky(world, x, y) {
  const { step, reach, room } = SEARCH, { arena: { w }, frontier } = world, free = (px, py) => [[0, 0], [room, 0], [-room, 0], [0, room], [0, -room]].every(([dx, dy]) => !underRoof(world, px + dx, py + dy));
  if (!world.roof || free(x, y)) return [x, y];
  for (let r = step; r < reach; r += step) for (let i = 0; i < 24; i++) {
    const a = Math.PI / 2 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * (TAU / 24), px = x + Math.cos(a) * r, py = y + Math.sin(a) * r;
    if (px > room && px < w - room && (frontier === null || py > frontier + room) && free(px, py)) return [px, py];
  }
  return [x, y];
}
