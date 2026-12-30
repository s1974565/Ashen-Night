// The plain that a town on a plateau looks down on (map.plateau), beyond the field: low hills, woods and crooked fields, under haze that lies in its hollows. From up there
// an even land under an even haze looks like water.
import { RENDER } from '../../config/index.js';
import { clamp, smoothstep } from '../../core/math.js';
import { fbm } from '../../core/noise.js';
import { plainOf, plateauAt } from '../../core/plateau.js';
import { gridBounds } from '../../core/valley.js';

const F = RENDER.terrain.far, P = F.plain, f1 = (x) => x.toFixed(1), f4 = (x) => x.toFixed(4), range = (r) => r.map(f1).join(', ');

/** 0..1: how much of the land at (x, y) belongs to the plain and not to the plateau. */
const plainAt = (plateau, x, y) => 1 - smoothstep(...P.foot, plateauAt(plateau, x, y) - plainOf(plateau));

/** Is (x, y) on the plain, clear of the foot of the plateau? */
export const onPlain = (plateau, x, y) => plainAt(plateau, x, y) > 0.9;

/** How high its hills stand at (x, y), `d` units outside the field. */
export function hillsAt(plateau, x, y, d) {
  const H = P.hills, wide = fbm(x / H.size, y / H.size, 51, 3), high = H.near + (H.far - H.near) * smoothstep(...H.grow, d);
  return high * smoothstep(...H.shape, wide) * plainAt(plateau, x, y) * smoothstep(0, H.grow[0], d);
}

/** 0..1: how sure there is a wood at (x, y), `d` units outside the field; over 0.5 there is. By the field there are more, its own go on. */
export function woodAt(plateau, x, y, d) {
  const W = P.woods, more = W.beside[0] * (1 - smoothstep(0, W.beside[1], d));
  return clamp(0.5 + (fbm(x / W.size, y / W.size, 53, 4) + more - W.from) / W.soft, 0, 1) * plainAt(plateau, x, y);
}

/** Texture of the woods (r) and of what is plain at all (g) around the field; `area`: [x, y of its corner, 1 / its width, 1 / its height]. */
export function* plainMap(THREE, plateau, grid) {
  const { x0, y0, x1, y1 } = gridBounds(grid), n = P.map, w = x1 - x0 + 2 * F.reach, h = y1 - y0 + 2 * F.reach, data = new Uint8Array(n * n * 2);
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const x = x0 - F.reach + ((i + 0.5) / n) * w, y = y0 - F.reach + ((j + 0.5) / n) * h, d = Math.hypot(x - clamp(x, x0, x1), y - clamp(y, y0, y1));
      data[(j * n + i) * 2] = 255 * woodAt(plateau, x, y, d);
      data[(j * n + i) * 2 + 1] = 255 * plainAt(plateau, x, y);
    }
    if (j % 8 === 0) yield j / n;
  }
  const texture = new THREE.DataTexture(data, n, n, THREE.RGFormat);
  texture.magFilter = texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return { texture, area: [x0 - F.reach, y0 - F.reach, 1 / w, 1 / h] };
}

/** Uniforms of PLAIN_AIR and PLAIN_LAND; armPlain points them at a map. */
export const plainUniforms = (THREE) => ({
  pMap: { value: null }, pArea: { value: new THREE.Vector4() }, pFloor: { value: 0 },
  pTones: { value: P.tones.map((hex) => new THREE.Color(hex)) }, pWood: { value: new THREE.Color(P.woods.color) },
});

export function armPlain(uniforms, map, { texture, area }) {
  uniforms.pMap.value = texture;
  uniforms.pArea.value.set(...area);
  uniforms.pFloor.value = plainOf(map.plateau);
}

/** GLSL (after GIVES_WAY): `float clearAir(vec3 at, float d)`, the share of its own colour that the haze leaves the land at a point of the world, `d` units outside the field. */
export const PLAIN_AIR = `
  uniform float pFloor;
  float clearAir(vec3 at, float d) {
    float banks = awayNoise(at.xz / ${f1(P.haze.size)} + 7.0) * 0.65 + awayNoise(at.xz / ${f1(P.haze.size * 0.37)}) * 0.35;
    float air = ${f4(P.haze.hills)} * smoothstep(${range(P.haze.over)}, at.y - pFloor) + ${f4(P.haze.gaps)} * smoothstep(0.35, 0.65, banks);
    return air * smoothstep(0.0, ${f1(P.haze.from)}, d) * mix(1.0, ${f4(P.haze.last)}, smoothstep(${range(P.haze.far)}, d));
  }`;

/** GLSL (after GIVES_WAY): `vec3 plainLand(vec3 own, vec3 at, float d)`, the colour of the plain there, `own` right by the field. */
export const PLAIN_LAND = `
  uniform sampler2D pMap;
  uniform vec4 pArea;
  uniform vec3 pTones[${P.tones.length}], pWood;
  vec3 plainLand(vec3 own, vec3 at, float d) {
    vec2 land = texture2D(pMap, (at.xz - pArea.xy) * pArea.zw).rg;
    vec2 bent = at.xz + (vec2(awayNoise(at.xz / 2100.0), awayNoise(at.xz / 2100.0 + 40.0)) - 0.5) * ${f1(P.fields.crooked)};
    vec2 cell = mat2(0.94, 0.34, -0.34, 0.94) * bent / vec2(${range(P.fields.size)});
    cell.x = cell.x * (0.7 + 0.6 * awayHash(vec2(floor(cell.y), 1.0))) + awayHash(vec2(floor(cell.y), 2.0));
    vec2 lot = abs(fract(cell) - 0.5), thin = fwidth(cell);
    float tilled = smoothstep(0.3, 0.42, awayNoise(at.xz / ${f1(P.fields.farms)} + 21.0)), hedge = max(smoothstep(0.47 - thin.x, 0.49, lot.x), smoothstep(0.45 - thin.y, 0.48, lot.y));
    vec3 tone = pTones[int(awayHash(floor(cell) + 3.0) * ${f1(P.tones.length - 0.01)})];
    vec3 c = mix(own * (0.75 + 0.6 * awayNoise(at.xz / 260.0)), mix(tone, pWood, hedge * 0.8), tilled);
    float rag = (awayNoise(at.xz / 70.0) - 0.5) * 0.5;
    c = mix(c, pWood * (0.7 + 0.6 * awayNoise(at.xz / 45.0)), smoothstep(0.42, 0.58, land.r + rag));
    return mix(own, c, land.g * smoothstep(0.0, ${f1(P.begins)}, d));
  }`;
