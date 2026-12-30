import type * as Three from 'three';
// Windows and masonry of the prop fragment shader: glass panes with recesses and mapped interiors, brick, stone and panel
// walls, and the window grid of a facade.
import { PROPS } from '../../config/index.ts';
import { glslFloat, v3 } from './commonglsl.ts';

export function facadeGlsl(THREE: typeof Three) {
  const pattern = PROPS.pattern, room = pattern.room, WX = PROPS.weather;
  const wc = pattern.winColors.map((color) => v3(THREE, color));
  return /* glsl */`vec3 pWinColor(float h, float office) {
  float k = fract(h * 13.7) * 4.0;
  if (office > 0.5) k = 2.0 + k * 0.5;
  return k < 1.0 ? ${wc[0]} : k < 2.0 ? ${wc[1]} : k < 3.0 ? ${wc[2]} : ${wc[3]};
}
/** View direction in a wall's frame: x along the face (uv.x), y up, z out of the face (clamped above grazing). */
vec3 pViewT(vec3 n) {
  vec3 V = cameraPosition - vPW;
  V *= inversesqrt(max(dot(V, V), 1e-6));
  float tl = n.x * n.x + n.z * n.z;
  vec3 T = tl > 1e-4 ? vec3(n.z, 0.0, -n.x) * inversesqrt(tl) : vec3(1.0, 0.0, 0.0);
  return vec3(dot(V, T), V.y, max(dot(V, n), 0.08));
}
/**
 * Room behind the glass seen along vt from glass point g (x from the pane centre, y from the pane bottom).
 * room = (half width, floor y, ceiling y, depth). kind 0 home, 1 office, 2 shop. Returns emitted colour (unit light).
 */
vec3 pRoom(vec2 g, vec3 vt, vec4 room, float hsh, float kind) {
  vec3 d = vec3(-vt.x, -vt.y, vt.z);
  float dx = abs(d.x) < 1e-3 ? 1e-3 : d.x, dy = abs(d.y) < 1e-3 ? 1e-3 : d.y;
  float tx = ((dx > 0.0 ? room.x : -room.x) - g.x) / dx;
  float ty = ((dy > 0.0 ? room.z : room.y) - g.y) / dy;
  float tz = room.w / d.z;
  float t = min(tz, min(tx, ty));
  vec3 h = vec3(g, 0.0) + d * t;
  float hz = clamp(h.z / room.w, 0.0, 1.0);
  vec3 paint = mix(vec3(0.86, 0.76, 0.62), vec3(0.72, 0.76, 0.8), fract(hsh * 3.3)) * (0.75 + 0.4 * fract(hsh * 11.7));
  if (kind > 1.5) paint = vec3(0.9);
  vec3 c;
  if (t == tz) {
    c = paint * (0.62 + 0.38 * smoothstep(room.y, room.z, h.y));
    float fx = (fract(hsh * 5.7) - 0.5) * room.x * 1.2;
    float fh = room.y + (room.z - room.y) * (0.22 + 0.25 * fract(hsh * 8.1));
    c *= 1.0 - 0.8 * step(abs(h.x - fx), room.x * (0.18 + 0.3 * fract(hsh * 2.9))) * step(h.y, fh);
    if (kind > 1.5) c *= 0.75 + 0.25 * step(0.5, fract(h.y / 7.0));
    if (kind > 0.5 && kind < 1.5) c *= 0.8 + 0.2 * step(0.3, fract(h.x / 9.0));
  } else if (t == ty) {
    c = dy > 0.0 ? paint * (1.35 - 0.9 * smoothstep(0.0, room.x * 1.3, length(vec2(h.x, h.z - room.w * 0.5))))
                 : vec3(0.34, 0.25, 0.18) * (0.55 + 0.45 * hz);
  } else {
    c = paint * (0.5 + 0.35 * hz);
  }
  return c;
}
/**
 * Glass pane set into a wall: recess (jambs from parallax), mapped interior when lit, curtains or blinds, broken glass.
 * q: point on the wall plane (x from the pane centre, y from its bottom); hs: (half width, height).
 */
void pPane(vec2 q, vec2 hs, vec4 room, float hsh, float lit, float kind, float dmg, vec3 n, inout vec3 col, inout float rough, inout float metal, inout vec3 emit) {
  pNMask = 0.0;
#ifdef P_INTERIOR
  vec3 vt = pViewT(n);
  vec2 g = q - vt.xy / vt.z * ${glslFloat(room.recess)};
  if (abs(g.x) > hs.x || g.y < 0.0 || g.y > hs.y) {
    col *= g.y > hs.y ? 0.38 : g.y < 0.0 ? 0.92 : 0.62;
    rough = 0.9; metal = 0.0;
    return;
  }
#else
  vec3 vt = vec3(0.0, 0.0, 1.0);
  vec2 g = q;
#endif
  float broken = step(fract(hsh * 7.13), dmg * 1.15);
  float dirt = pN3(vec3(g * 0.35, hsh * 40.0));
  col = broken > 0.5 ? vec3(0.008) : vec3(0.025, 0.03, 0.036) * (0.8 + 0.4 * dirt);
  rough = broken > 0.5 ? 1.0 : 0.11 + 0.14 * dirt * dirt;
  metal = broken > 0.5 ? 0.0 : 0.25;
  // curtains (homes) and blinds (offices) at the glass, translucent when the room is lit
  float curt = 0.0;
  if (kind < 0.5 && fract(hsh * 5.1) < ${glslFloat(room.curtains)}) curt = step(hs.x * (0.15 + 0.75 * fract(hsh * 9.3)), abs(g.x));
  if (kind > 0.5 && kind < 1.5 && fract(hsh * 4.3) < ${glslFloat(room.blinds)}) curt = step(0.45, fract(g.y / 1.7)) * step(hs.y * (1.0 - fract(hsh * 6.1)), g.y);
  vec3 fabric = mix(vec3(0.95, 0.82, 0.62), mix(vec3(0.75, 0.35, 0.25), vec3(0.45, 0.55, 0.7), fract(hsh * 2.3)), step(0.6, fract(hsh * 8.7)));
  float on = lit * (1.0 - broken);
  vec3 L = pWinColor(hsh, kind > 0.5 && kind < 1.5 ? 1.0 : 0.0) * ${glslFloat(PROPS.window.intensity)} * mix(${glslFloat(room.spread[0])}, ${glslFloat(room.spread[1])}, fract(hsh * 17.31));
  if (fract(hsh * 31.1) < ${glslFloat(pattern.tvShare)} && kind < 0.5) L = mix(L * 0.4, vec3(0.4, 0.58, 1.0) * (0.45 + 0.4 * sin(uPTime * (7.0 + hsh * 9.0)) * pN3(vec3(uPTime * 3.0, hsh * 40.0, 0.0))), 0.7);
  if (fract(hsh * 91.7) < ${glslFloat(room.flicker)}) L *= step(0.25, pN3(vec3(uPTime * 9.0, hsh * 50.0, 1.0)));
  if (dmg > 0.35) L *= 0.6 + 0.4 * step(0.3, pN3(vec3(uPTime * 9.0, hsh * 50.0, 1.0)));
#ifdef P_INTERIOR
  vec3 inside = pRoom(g, vt, room, hsh, kind);
#else
  vec3 inside = vec3(0.6 + 0.3 * clamp(g.y / max(hs.y, 1.0), 0.0, 1.0));
#endif
  inside = mix(inside, fabric * 0.55, curt);
  col = mix(col, fabric * 0.25, curt * (1.0 - broken));
  emit += inside * L * on * (1.0 - 0.4 * curt * (1.0 - on));
  emit += inside * vec3(0.006, 0.007, 0.01) * (1.0 - on);
  if (dmg > 0.6) emit += vec3(1.0, 0.32, 0.06) * 2.4 * broken * step(fract(hsh * 3.7), (dmg - 0.6) * 2.0) * exp(-max(vPS.y, 0.0) / 40.0) * (0.6 + 0.4 * pN3(vec3(uPTime * 8.0, hsh * 30.0, 0.0)));
}
// Wall base patterns shared by the window facades
float pBrick(vec2 uv, inout vec3 col, float seed) {
  vec2 bs = vec2(${glslFloat(pattern.brick[0])}, ${glslFloat(pattern.brick[1])});
  float row = floor(uv.y / bs.y);
  float uu = uv.x / bs.x + 0.5 * mod(row, 2.0);
  float aa = pAA(uv, bs.y);
  float m = mix(0.82, smoothstep(0.2, 0.6, pEdge(vec2(fract(uu), fract(uv.y / bs.y)), bs)), aa);
  float id = mix(0.5, pH3(vec3(floor(uu), row, seed * 9.0)), aa);
  col = mix(col * 0.55, col * (0.8 + 0.36 * id), m);
  return m;
}
float pStone(vec2 uv, inout vec3 col, float seed) {
  vec2 sb = vec2(${glslFloat(pattern.stone[0])}, ${glslFloat(pattern.stone[1])});
  float row = floor(uv.y / sb.y);
  float wv = sb.x * (0.75 + 0.5 * pH3(vec3(row, seed, 3.0)));
  float uu = uv.x / wv + pH3(vec3(row, 1.0, seed));
  float aa = pAA(uv, sb.y);
  float m = mix(0.85, smoothstep(0.3, 1.1, pEdge(vec2(fract(uu), fract(uv.y / sb.y)), vec2(wv, sb.y))), aa);
  float id = mix(0.5, pH3(vec3(floor(uu), row, seed * 5.0)), aa);
  col = mix(col * 0.5, col * (0.72 + 0.45 * id), m);
  return m * (0.7 + 0.3 * id);
}
float pPanel(vec2 uv, vec2 ps, inout vec3 col, float seed) {
  vec2 q = uv / ps;
  float m = mix(0.9, smoothstep(0.4, 1.3, pEdge(fract(q), ps)), pAA(uv, min(ps.x, ps.y) * 0.25));
  col *= mix(0.55, 1.0, m) * (0.86 + 0.24 * pH3(vec3(floor(q), seed)));
  return m;
}
/** Facade window grid. P = (spacing, floor height, width, height), sill height; kind as pRoom; returns bump height. */
float pFacade(vec2 uv, float hu, float top, vec4 P, float sl, float seed, float kind, float dmg, vec3 n, inout vec3 col, inout float rough, inout float metal, inout vec3 emit) {
  float cx = floor(uv.x / P.x + 0.5), lx = uv.x - cx * P.x;
  float fl = floor(uv.y / P.y), ry = uv.y - fl * P.y;
  float fits = step(abs(cx * P.x) + P.z * 0.5 + 2.5, hu) * step(fl * P.y + sl + P.w + 2.0, top);
  vec2 q = vec2(lx, ry - sl);
  float open = fits * step(abs(q.x), P.z * 0.5) * step(0.0, q.y) * step(q.y, P.w);
  float frame = fits * step(abs(q.x), P.z * 0.5 + 1.3) * step(-1.8, q.y) * step(q.y, P.w + 1.3) * (1.0 - open);
  float hsh = pH3(vec3(cx, fl, pObjId()));
  float aa = smoothstep(${glslFloat(pattern.winAA[0])}, ${glslFloat(pattern.winAA[1])}, fwidth(uv.x) / P.x);
  bool curtainWall = kind > 2.5;
  float litP = uPLit;
  if (kind > 0.5) litP = step(pH3(vec3(fl, floor(vPS.w + 0.5) * 0.11, 3.0)), uPLit * ${glslFloat(pattern.officeFloors)}) * 0.85 + 0.03;
  float lit = step(hsh, litP) * step(dmg * 1.15, fract(hsh * 7.13));
  // rain streaks washing down from each sill: drips of uneven length
  float sLen = 5.0 + 16.0 * pN3(vec3(lx * 0.6, seed, fl * 1.7));
  float streak = fits * (1.0 - smoothstep(P.z * 0.5 - 0.5, P.z * 0.5 + 1.2, abs(q.x))) * step(q.y, -1.8)
    * (1.0 - smoothstep(0.0, sLen, -1.8 - q.y)) * smoothstep(0.3, 0.75, pN3(vec3(lx * 1.7, seed * 3.0, fl)));
  col *= 1.0 - ${glslFloat(WX.streaks * 1.4)} * streak * (1.0 - aa);
  vec3 fcol = curtainWall ? vec3(0.1, 0.11, 0.12) : col * 1.2 + 0.035;
  col = mix(col, fcol, frame * (1.0 - aa));
  if (curtainWall) { rough = mix(rough, 0.3, frame); metal = mix(metal, 0.6, frame); }
  vec3 avgEmit = pWinColor(0.5, kind) * ${glslFloat(PROPS.window.intensity * 0.5)} * litP * P.z * P.w / (P.x * P.y);
  if (open > 0.5 && aa < 0.99) {
    vec3 c2 = col; float r2 = rough, m2 = metal; vec3 e2 = vec3(0.0);
    pPane(q - vec2(0.0, 0.0), vec2(P.z * 0.5, P.w), vec4(max(P.x * 0.5, P.z * 0.5 + 1.0), -sl, P.y - sl, ${glslFloat(room.depth)}), hsh, lit, curtainWall ? 1.0 : kind, dmg, n, c2, r2, m2, e2);
    col = mix(c2, vec3(0.03), aa); rough = mix(r2, 0.2, aa); metal = mix(m2, 0.3, aa);
    emit += mix(e2, avgEmit / max(P.z * P.w / (P.x * P.y), 0.05), aa);
  } else {
    emit += avgEmit * aa;
    col = mix(col, col * 0.5, aa * 0.5 * P.z * P.w / (P.x * P.y));
  }
  return (1.0 - open) * (0.4 + 0.6 * frame);
}
`;
}
