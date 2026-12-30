// Roads, railways and rivers beyond the battlefield: every one that leaves it (map.roads, map.water) goes on from where its ribbon (render/roads.js) ends, in the same direction, to the gate of the capital or out to the horizon.
// They are painted per pixel by one piece of GLSL that both drawings of that land share: the far terrain (farland.js) and what eyes high above it see in its place (sky/capital/material.js).
import { CAPITAL, RENDER } from '../../config/index.js';
import { capitalAt } from '../../core/capital.js';
import { smoothstep } from '../../core/math.js';
import { channels } from '../look.js';

const R = RENDER.terrain.far.roads, MOST = R.most, ENDLESS = 1e7;
const KINDS = RENDER.roads.kinds, NONE = [0, 0, 0, 0];

/** Where the gate of the capital is that the roads lead to (sky/capital/plan.js), [x, y]; null without a capital. */
function gateOf({ capital, arena }) {
  if (!capital) return null;
  const [x, y] = capitalAt({ capital, arena }), wall = CAPITAL.radius * 10;
  return [x - Math.sin(capital.turn) * wall, y - Math.cos(capital.turn) * wall];
}

const outside = ({ w, h }, x, y) => x < 0 || y < 0 || x > w || y > h;

/** How much of a ribbon is left at (x, y), 0..1: over its last stretch out there this road takes over from it. */
export function ribbonLeft({ pts }, arena, x, y) {
  let left = 1;
  for (const [ex, ey] of [pts[0], pts.at(-1)]) if (outside(arena, ex, ey)) left = Math.min(left, Math.hypot(x - ex, y - ey) / (R.under * 0.8));
  return left;
}

/** Both ends of a road that lie outside the arena: { kind, half, x, y, dx, dy (the way it runs out) }. */
function endsOf({ kind, half, pts }, { w, h }) {
  return [pts, [...pts].reverse()].filter(([[x, y]]) => outside({ w, h }, x, y)).map((run) => {
    const [x, y] = run[0], [px, py] = run.find(([qx, qy]) => Math.hypot(x - qx, y - qy) >= R.under) ?? run.at(-1), l = Math.hypot(x - px, y - py) || 1;
    return { kind, half, dx: (x - px) / l, dy: (y - py) / l, x: px, y: py };
  });
}

/**
 * The roads that leave a map, and its rivers but for the one that flows through a landscape of its own (map.outflow), broad ones first: { kind, half, x, y: where it begins, ax, ay: its axis, bend: how steeply it sets out from that, length, sway: how far it winds, lit: 0..1 }.
 * One that sets out toward the capital ends at its gate; tracks side by side stay so.
 */
export function roadsOut(map) {
  const rivers = map.outflow ? [] : (map.water ?? []).filter((w) => w.kind === 'river' && w.pts), ends = [...(map.roads ?? []), ...rivers].flatMap((way) => endsOf(way, map.arena)), gate = gateOf(map), first = {};
  return ends.map(({ kind, half, x, y, dx, dy }) => {
    let ax = dx, ay = dy, length = ENDLESS, bend = 0;
    if (gate && kind !== 'river') {
      const lead = (first[`${kind} ${Math.round(dx)} ${Math.round(dy)}`] ??= { x, y }), tx = gate[0] - lead.x, ty = gate[1] - lead.y, l = Math.hypot(tx, ty), along = (tx * dx + ty * dy) / l;
      if (along > R.toCity) [ax, ay, length, bend] = [tx / l, ty / l, l, (tx * dy - ty * dx) / l / along];
    }
    const home = length < ENDLESS;
    return { kind, half, x, y, ax, ay, bend, length, sway: R.sway[home ? 1 : 0], lit: home && kind !== 'rail' ? 1 : 0 };
  }).sort((a, b) => b.half - a.half).slice(0, MOST);
}

/** How far beside its axis a road is, `u` units along it. */
export const swayAt = ({ bend, length, sway }, u) => bend * u * Math.exp(-((Math.max(0, u - R.under) / R.ease) ** 2))
  + sway * Math.sin(u / R.wave) * smoothstep(0, R.settle, u) * (1 - smoothstep(length - R.settle, length, u));

/** How far a place is from the middle of the nearest of them (units). */
export function offRoads(roads, x, y) {
  let least = Infinity;
  for (const r of roads) {
    const u = (x - r.x) * r.ax + (y - r.y) * r.ay;
    if (u > 0 && u < r.length) least = Math.min(least, Math.abs((y - r.y) * r.ax - (x - r.x) * r.ay - swayAt(r, u)));
  }
  return least;
}

const rows = () => ({ value: new Float32Array(MOST * 4) });
/** The live uniforms of FAR_ROADS, one value for every material that has it. */
export const FAR_ROADS_NOW = { frFrom: rows(), frRuns: rows(), frLooks: rows() };

/** Points the uniforms at a map. */
export function armFarRoads(map) {
  const roads = roadsOut(map);
  for (let i = 0; i < MOST; i++) {
    const r = roads[i], c = r && channels(KINDS[r.kind]?.color ?? R.water).map((v) => (v / 255) ** 2.2 * R.tone[r.kind]);
    FAR_ROADS_NOW.frFrom.value.set(r ? [r.x, r.y, r.ax, r.ay] : NONE, i * 4);
    FAR_ROADS_NOW.frRuns.value.set(r ? [r.bend, r.length, r.sway, r.half] : NONE, i * 4);
    FAR_ROADS_NOW.frLooks.value.set(r ? [...c, r.lit] : NONE, i * 4);
  }
}

const f1 = (x) => x.toFixed(1), f4 = (x) => x.toFixed(4);

/**
 * GLSL: `vec4 farRoads(vec2 p, out float shine)` at a place of the world (x, z): the colour of the road there and how much of the ground it covers; shine: how much light of its lamps lies there.
 * A road narrower than a pixel is drawn as wide as one and fainter, and its lamps are no dots but light that runs along it, hardly brighter under each: so it is a line at any distance.
 */
export const FAR_ROADS = `
  uniform vec4 frFrom[${MOST}], frRuns[${MOST}], frLooks[${MOST}];
  float frSway(vec4 run, float u) {
    float turned = max(u - ${f1(R.under)}, 0.0) / ${f1(R.ease)};
    return run.x * u * exp(-turned * turned) + run.z * sin(u / ${f1(R.wave)}) * smoothstep(0.0, ${f1(R.settle)}, u) * (1.0 - smoothstep(run.y - ${f1(R.settle)}, run.y, u));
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
      float cover = (1.0 - smoothstep(wide - w * 0.6 - run.w * 0.12, wide + w * 0.6, side)) * pow(run.w / wide, ${f4(R.faint)});
      all.rgb = mix(all.rgb, look.rgb, cover / max(all.a + cover * (1.0 - all.a), 1e-4));
      all.a += cover * (1.0 - all.a);
      if (look.w > 0.0) {
        float gap = (abs(dot(px, along)) + abs(dot(py, along))) / ${f1(R.lamps.every)}, reach = run.w * ${f4(R.lamps.reach)}, lit = max(reach, w * 0.8);
        shine += look.w * smoothstep(${f1(R.lamps.from[0])}, ${f1(R.lamps.from[1])}, u) * exp(-side * side / (lit * lit)) * pow(reach / lit, ${f4(R.lamps.faint)})
          * (1.0 + ${f4(R.lamps.pools)} * cos(u * ${f4((2 * Math.PI) / R.lamps.every)}) * (1.0 - smoothstep(0.1, 0.35, gap)));
      }
    }
    return all;
  }`;
