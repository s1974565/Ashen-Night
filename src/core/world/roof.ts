// The vault the swarm has grown over the pit (BREACH.roof): how high its underside and its back stand, both absolute. Shared by the simulation, on
// whose back strikes burst (sim/roof.ts, sim/reach.ts), and what draws it (render/roof.ts).
import { BREACH, BREACH_RECIPE } from '../../config/missions/breach.ts';
import { along } from './growth.ts';
import { smoothstep } from '../math.ts';
import { fbm } from '../noise.ts';

const { roof: roof, arena: [width] } = BREACH, { floor } = BREACH_RECIPE.special.pit;

const lines: { y: number; gates: { x: number }[] }[] = BREACH.lines;

/** Height of its underside above the floor at x: an arch from beyond one side of the arena to beyond the other. */
export function roofLift({ foot, rise, beyond }: { foot: number; rise: number; beyond: number }, width: number, x: number) {
  const offset = Math.min(1, Math.abs(2 * x - width) / (width + 2 * beyond));
  return foot + rise * Math.sqrt(1 - offset * offset);
}

/** The y each section of the roof reaches from and to, south to north: the first from before its wall, one from behind every other, the last out over the base. */
export const roofSections = lines.map(({ y }, index) => ({ from: index ? y - roof.behind : y + roof.ahead, to: lines[index + 1] ? lines[index + 1].y - roof.behind : roof.end }));

/**
 * The panels a section is made of, one for each gate of the wall before it, west to east: what hangs on the furnaces of that gate and comes down with them. {line, gate (its number in the
 * line), from, to, x0, x1 (its sides before they stray; the outer ones reach over the rim)}.
 */
export const roofPanels = roofSections.flatMap(({ from, to }, line) => lines[line].gates.map((gateConfig, gate, all) => ({
  line, gate, from, to, x0: gate ? (all[gate - 1].x + gateConfig.x) / 2 : -Infinity, x1: gate < all.length - 1 ? (all[gate + 1].x + gateConfig.x) / 2 : Infinity,
})));

/** How far south of its straight line the edge of every section lies at x, nothing in the middle (render/roof/material.ts has the same in GLSL). */
export const strays = (x: number) => roof.lip.waves.reduce(
  (sum, [by, over]) => sum + by * Math.sin((x - width / 2) / over),
  roof.lip.arc * Math.min(1.6, Math.abs((2 * x) / width - 1)) ** 2
);

/** No edge lies farther south of its line than this. */
export const STRAY = roof.lip.waves.reduce((sum, [by]) => sum + by, roof.lip.arc);

/** How far the tear between two panels of section `line` strays at y. */
const tornBy = (line: number, y: number) => (fbm(y / roof.torn.scale, line * 7.3, 47, 2) - 0.5) * roof.torn.by;

/** The number of the panel of section `line` that (x, y) lies in: where two meet they are torn. */
export function panelIn(line: number, x: number, y: number) {
  const offset = x + tornBy(line, y);
  return roofPanels.findIndex((panel) => panel.line === line && offset >= panel.x0 && offset < panel.x1);
}

/**
 * How far (x, y) lies inside panel `i` from its side to the west, to the east and to the south, in units, and from the north last: [w, e, s, n]. It lies in it where all of them are positive.
 */
export function insets(index: number, x: number, y: number) {
  const { line, from, to, x0, x1 } = roofPanels[index], offset = x + tornBy(line, y), depth = y - strays(x);
  return [offset - x0, x1 - offset, from - depth, depth - to];
}

/** The nearest way out from under panel `i`: {dx, dy (0, 0 outside of it), left: how far}, to be `beyond` its edge. Never north: the next wall is there; nor south where its own wall is in the way, under the first ones. */
export function wayOut(index: number, x: number, y: number, beyond = 0) {
  const all = insets(index, x, y).map((distance) => distance + beyond), { line, from } = roofPanels[index], wall = lines[line].y;
  if (Math.min(...all) <= 0) return { dx: 0, dy: 0, left: 0 };
  if (y < wall && wall < from) all[2] = Infinity;
  const left = Math.min(...all.slice(0, 3));
  const side = all.indexOf(left);
  return { dx: side === 0 ? -1 : side === 1 ? 1 : 0, dy: side === 2 ? 1 : 0, left };
}

/** The number of the panel over (x, y), whether it stands or not; -1 south of all of them. */
export function panelAt(x: number, y: number) {
  const depth = y - strays(x);
  const line = roofSections.findLastIndex((section) => depth < section.from);
  return line < 0 ? -1 : panelIn(line, x, y);
}

const arch = (x: number, y: number) => along(floor, y) + roofLift(roof, width, x);

/** Its underside over (x, y): bulges and hollows as in a cave. */
export const roofUnder = (x: number, y: number) => arch(x, y) + (fbm(x / 520, y / 520, 41, 2) - 0.5) * roof.rough;

/** Its back over (x, y): `thick` over the underside, knolls on it. */
export const roofOver = (x: number, y: number) => arch(x, y) + roof.thick[0] + (roof.thick[1] - roof.thick[0]) * smoothstep(0.25, 0.75, fbm(x / 300, y / 300, 43, 3));

/** The same without its knolls, for a quick look. */
export const roofBack = (x: number, y: number) => arch(x, y) + (roof.thick[0] + roof.thick[1]) / 2;

/** No part of it stands higher than this over ground as far north as y. */
export const roofMost = (y: number) => along(floor, y) + roof.foot + roof.rise + roof.thick[1];

/** How wide the stump of a pillar is at the share t of its height, as a share of its radius at the foot; what joined it to the ceiling goes on from `shaft`(0), the share t of the way up. */
export const waist = (progress: number) => 0.56 + 0.44 * (1 - progress) ** 3 + 0.05 * Math.sin(progress * 7);
export const shaft = (progress: number) => 0.6 - 0.16 * (1 - progress) ** 14 - 0.1 * Math.sin(progress * Math.PI) + 1.15 * progress ** 4;
