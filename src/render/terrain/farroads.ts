import type { Point, Arena } from '../../core/math.ts';
import type { GameMap } from '../../sim/terrain.ts';
// Roads, railways and rivers beyond the battlefield: every one that leaves it (map.roads, map.water) goes on from where its ribbon (render/roads.ts) ends, in the same direction, to the gate of the capital or out to the horizon.
// They are painted per pixel by one piece of GLSL that both drawings of that land share: the far terrain (farland.ts) and what eyes high above it see in its place (sky/capital/material.ts).
import { CAPITAL, RENDER } from '../../config/index.ts';
import { capitalAt } from '../../core/world/capital.ts';
import { smoothstep } from '../../core/math.ts';
import { channels } from '../look.ts';

type Road = ReturnType<typeof roadsOut>[number];

const sceneRoads = RENDER.terrain.far.roads, MOST = sceneRoads.most, ENDLESS = 1e7;
const KINDS = RENDER.roads.kinds, NONE = [0, 0, 0, 0];

/** Where the gate of the capital is that the roads lead to (sky/capital/plan.ts), [x, y]; null without a capital. */
function gateOf({ capital, arena }: GameMap) {
  if (!capital) return null;
  const [posX, posY] = capitalAt({ capital, arena })!, wall = CAPITAL.radius * 10;
  return [posX - Math.sin(capital.turn) * wall, posY - Math.cos(capital.turn) * wall];
}

const outside = ({ w: width, h: height }: Arena, posX: number, posY: number) => posX < 0 || posY < 0 || posX > width || posY > height;

/** How much of a ribbon is left at (x, y), 0..1: over its last stretch out there this road takes over from it. */
export function ribbonLeft({ pts }: { pts: number[][] }, arena: Arena, posX: number, posY: number) {
  let left = 1;
  for (const [ex, ey] of [pts[0], pts.at(-1)!]) if (outside(arena, ex, ey)) left = Math.min(left, Math.hypot(posX - ex, posY - ey) / (sceneRoads.under * 0.8));
  return left;
}

/** Both ends of a road that lie outside the arena: { kind, half, x, y, dx, dy (the way it runs out) }. */
function endsOf({ kind, half, pts }: { pts: number[][]; kind: string; half: number }, { w: width, h: height }: Arena) {
  return [pts, [...pts].reverse()].filter(([[posX, posY]]) => outside({ w: width, h: height }, posX, posY)).map((run) => {
    const [posX, posY] = run[0], [px, py] = run.find(([qx, qy]) => Math.hypot(posX - qx, posY - qy) >= sceneRoads.under) ?? run.at(-1)!, length = Math.hypot(posX - px, posY - py) || 1;
    return { kind, half, dx: (posX - px) / length, dy: (posY - py) / length, x: px, y: py };
  });
}

/**
 * The roads that leave a map, and its rivers but for the one that flows through a landscape of its own (map.outflow), broad ones first: { kind, half, x, y: where it begins, ax, ay: its axis, bend: how steeply it sets out from that, length, sway: how far it winds, lit: 0..1 }.
 * One that sets out toward the capital ends at its gate; tracks side by side stay so.
 */
export function roadsOut(map: GameMap) {
  const rivers = map.outflow ? [] : (map.water ?? []).filter((width) => width.kind === 'river'), ends = [...(map.roads ?? []), ...rivers].flatMap((way) => endsOf(way, map.arena)), gate = gateOf(map), first: Record<string, Point> = {};
  return ends.map(({ kind, half, x: posX, y: posY, dx, dy }) => {
    let ax = dx, ay = dy, length = ENDLESS, bend = 0;
    if (gate && kind !== 'river') {
      const lead = (first[`${kind} ${Math.round(dx)} ${Math.round(dy)}`] ??= { x: posX, y: posY }), tx = gate[0] - lead.x, ty = gate[1] - lead.y, localLength = Math.hypot(tx, ty), along = (tx * dx + ty * dy) / localLength;
      if (along > sceneRoads.toCity) [ax, ay, length, bend] = [tx / localLength, ty / localLength, localLength, (tx * dy - ty * dx) / localLength / along];
    }
    const home = length < ENDLESS;
    return { kind, half, x: posX, y: posY, ax, ay, bend, length, sway: sceneRoads.sway[home ? 1 : 0], lit: home && kind !== 'rail' ? 1 : 0 };
  }).sort((inputFirst, second) => second.half - inputFirst.half).slice(0, MOST);
}

/** How far beside its axis a road is, `u` units along it. */
export const swayAt = ({ bend, length, sway }: Road, along: number) => bend * along * Math.exp(-((Math.max(0, along - sceneRoads.under) / sceneRoads.ease) ** 2))
  + sway * Math.sin(along / sceneRoads.wave) * smoothstep(0, sceneRoads.settle, along) * (1 - smoothstep(length - sceneRoads.settle, length, along));

/** How far a place is from the middle of the nearest of them (units). */
export function offRoads(roads: Road[], posX: number, posY: number) {
  let least = Infinity;
  for (const radius of roads) {
    const along = (posX - radius.x) * radius.ax + (posY - radius.y) * radius.ay;
    if (along > 0 && along < radius.length) least = Math.min(least, Math.abs((posY - radius.y) * radius.ax - (posX - radius.x) * radius.ay - swayAt(radius, along)));
  }
  return least;
}

const rows = () => ({ value: new Float32Array(MOST * 4) });
/** The live uniforms of FAR_ROADS, one value for every material that has it. */
export const FAR_ROADS_NOW = { frFrom: rows(), frRuns: rows(), frLooks: rows() };

/** Points the uniforms at a map. */
export function armFarRoads(map: GameMap) {
  const roads = roadsOut(map);
  for (let index = 0; index < MOST; index++) {
    const road = roads[index], channelsForRoad = road && channels(KINDS[road.kind as keyof typeof KINDS]?.color ?? sceneRoads.water).map((across) => (across / 255) ** 2.2 * sceneRoads.tone[road.kind as keyof typeof sceneRoads.tone]);
    FAR_ROADS_NOW.frFrom.value.set(road ? [road.x, road.y, road.ax, road.ay] : NONE, index * 4);
    FAR_ROADS_NOW.frRuns.value.set(road ? [road.bend, road.length, road.sway, road.half] : NONE, index * 4);
    FAR_ROADS_NOW.frLooks.value.set(road ? [...channelsForRoad, road.lit] : NONE, index * 4);
  }
}

const f1 = (posX: number) => posX.toFixed(1), f4 = (posX: number) => posX.toFixed(4);

/**
 * GLSL: `vec4 farRoads(vec2 p, out float shine)` at a place of the world (x, z): the colour of the road there and how much of the ground it covers; shine: how much light of its lamps lies there.
 * A road narrower than a pixel is drawn as wide as one and fainter, and its lamps are no dots but light that runs along it, hardly brighter under each: so it is a line at any distance.
 */
export const FAR_ROADS = `
  uniform vec4 frFrom[${MOST}], frRuns[${MOST}], frLooks[${MOST}];
  float frSway(vec4 run, float u) {
    float turned = max(u - ${f1(sceneRoads.under)}, 0.0) / ${f1(sceneRoads.ease)};
    return run.x * u * exp(-turned * turned) + run.z * sin(u / ${f1(sceneRoads.wave)}) * smoothstep(0.0, ${f1(sceneRoads.settle)}, u) * (1.0 - smoothstep(run.y - ${f1(sceneRoads.settle)}, run.y, u));
  }
  vec4 farRoads(vec2 p, out float shine) {
    vec2 px = dFdx(p), py = dFdy(p);
    vec4 all = vec4(0.0);
    shine = 0.0;
    for (int i = 0; i < ${MOST}; i++) {
      vec4 from = frFrom[i], run = frRuns[i], look = frLooks[i];
      if (run.w <= 0.0) break;
      vec2 off = p - from.xy, axis = from.zw;
      float u = dot(off, axis);
      if (u < 0.0 || u > run.y) continue;
      float at = frSway(run, u), lean = (frSway(run, u + 8.0) - at) / 8.0, slant = inversesqrt(1.0 + lean * lean);
      float side = abs(dot(off, vec2(-axis.y, axis.x)) - at) * slant;
      vec2 across = (vec2(-axis.y, axis.x) - lean * axis) * slant, along = vec2(across.y, -across.x);
      float w = abs(dot(px, across)) + abs(dot(py, across)), wide = max(run.w, w * 0.7);
      float cover = (1.0 - smoothstep(wide - w * 0.6 - run.w * 0.12, wide + w * 0.6, side)) * pow(run.w / wide, ${f4(sceneRoads.faint)});
      all.rgb = mix(all.rgb, look.rgb, cover / max(all.a + cover * (1.0 - all.a), 1e-4));
      all.a += cover * (1.0 - all.a);
      if (look.w > 0.0) {
        float gap = (abs(dot(px, along)) + abs(dot(py, along))) / ${f1(sceneRoads.lamps.every)}, reach = run.w * ${f4(sceneRoads.lamps.reach)}, lit = max(reach, w * 0.8);
        shine += look.w * smoothstep(${f1(sceneRoads.lamps.from[0])}, ${f1(sceneRoads.lamps.from[1])}, u) * exp(-side * side / (lit * lit)) * pow(reach / lit, ${f4(sceneRoads.lamps.faint)})
          * (1.0 + ${f4(sceneRoads.lamps.pools)} * cos(u * ${f4((2 * Math.PI) / sceneRoads.lamps.every)}) * (1.0 - smoothstep(0.1, 0.35, gap)));
      }
    }
    return all;
  }`;
