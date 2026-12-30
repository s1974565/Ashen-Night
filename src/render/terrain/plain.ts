import type * as Three from 'three';
import type { GameMap, Grid, Plateau } from '../../sim/terrain.ts';
// The plain that a town on a plateau looks down on (map.plateau), beyond the field: low hills, woods and crooked fields, under haze that lies in its hollows. From up there
// an even land under an even haze looks like water.
import { RENDER } from '../../config/index.ts';
import { clamp, smoothstep } from '../../core/math.ts';
import { fbm } from '../../core/noise.ts';
import { plainOf, plateauAt } from '../../core/world/plateau.ts';
import { gridBounds } from '../../core/world/valley.ts';

interface PlainMap { texture: Three.DataTexture; area: [number, number, number, number] }

const far = RENDER.terrain.far, plain = far.plain, f1 = (posX: number) => posX.toFixed(1), f4 = (posX: number) => posX.toFixed(4), range = (radius: readonly number[]) => radius.map(f1).join(', ');

/** 0..1: how much of the land at (x, y) belongs to the plain and not to the plateau. */
const plainAt = (plateau: Plateau, posX: number, posY: number) => 1 - smoothstep(...plain.foot, plateauAt(plateau, posX, posY) - plainOf(plateau));

/** Is (x, y) on the plain, clear of the foot of the plateau? */
export const onPlain = (plateau: Plateau, posX: number, posY: number) => plainAt(plateau, posX, posY) > 0.9;

/** How high its hills stand at (x, y), `d` units outside the field. */
export function hillsAt(plateau: Plateau, posX: number, posY: number, depth: number) {
  const hills = plain.hills, wide = fbm(posX / hills.size, posY / hills.size, 51, 3), high = hills.near + (hills.far - hills.near) * smoothstep(...hills.grow, depth);
  return high * smoothstep(...hills.shape, wide) * plainAt(plateau, posX, posY) * smoothstep(0, hills.grow[0], depth);
}

/** 0..1: how sure there is a wood at (x, y), `d` units outside the field; over 0.5 there is. By the field there are more, its own go on. */
export function woodAt(plateau: Plateau, posX: number, posY: number, depth: number) {
  const woods = plain.woods, more = woods.beside[0] * (1 - smoothstep(0, woods.beside[1], depth));
  return clamp(0.5 + (fbm(posX / woods.size, posY / woods.size, 53, 4) + more - woods.from) / woods.soft, 0, 1) * plainAt(plateau, posX, posY);
}

/** Texture of the woods (r) and of what is plain at all (g) around the field; `area`: [x, y of its corner, 1 / its width, 1 / its height]. */
export function* plainMap(THREE: typeof Three, plateau: Plateau, grid: Grid) {
  const { x0, y0, x1, y1 } = gridBounds(grid), count = plain.map, width = x1 - x0 + 2 * far.reach, height = y1 - y0 + 2 * far.reach, data = new Uint8Array(count * count * 2);
  for (let row = 0; row < count; row++) {
    for (let index = 0; index < count; index++) {
      const posX = x0 - far.reach + ((index + 0.5) / count) * width, posY = y0 - far.reach + ((row + 0.5) / count) * height, distance = Math.hypot(posX - clamp(posX, x0, x1), posY - clamp(posY, y0, y1));
      data[(row * count + index) * 2] = 255 * woodAt(plateau, posX, posY, distance);
      data[(row * count + index) * 2 + 1] = 255 * plainAt(plateau, posX, posY);
    }
    if (row % 8 === 0) yield row / count;
  }
  const texture = new THREE.DataTexture(data, count, count, THREE.RGFormat);
  texture.magFilter = texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return { texture, area: [x0 - far.reach, y0 - far.reach, 1 / width, 1 / height] } satisfies PlainMap;
}

/** Uniforms of PLAIN_AIR and PLAIN_LAND; armPlain points them at a map. */
export const plainUniforms = (THREE: typeof Three) => ({
  pMap: { value: null as Three.DataTexture | null }, pArea: { value: new THREE.Vector4() }, pFloor: { value: 0 },
  pTones: { value: plain.tones.map((hex) => new THREE.Color(hex)) }, pWood: { value: new THREE.Color(plain.woods.color) },
});

export function armPlain(uniforms: ReturnType<typeof plainUniforms>, map: GameMap, { texture, area }: PlainMap) {
  uniforms.pMap.value = texture;
  uniforms.pArea.value.set(...area);
  uniforms.pFloor.value = plainOf(map.plateau);
}

/** GLSL (after GIVES_WAY): `float clearAir(vec3 at, float d)`, the share of its own colour that the haze leaves the land at a point of the world, `d` units outside the field. */
export const PLAIN_AIR = `
  uniform float pFloor;
  float clearAir(vec3 at, float d) {
    float banks = awayNoise(at.xz / ${f1(plain.haze.size)} + 7.0) * 0.65 + awayNoise(at.xz / ${f1(plain.haze.size * 0.37)}) * 0.35;
    float air = ${f4(plain.haze.hills)} * smoothstep(${range(plain.haze.over)}, at.y - pFloor) + ${f4(plain.haze.gaps)} * smoothstep(0.35, 0.65, banks);
    return air * smoothstep(0.0, ${f1(plain.haze.from)}, d) * mix(1.0, ${f4(plain.haze.last)}, smoothstep(${range(plain.haze.far)}, d));
  }`;

/** GLSL (after GIVES_WAY): `vec3 plainLand(vec3 own, vec3 at, float d)`, the colour of the plain there, `own` right by the field. */
export const PLAIN_LAND = `
  uniform sampler2D pMap;
  uniform vec4 pArea;
  uniform vec3 pTones[${plain.tones.length}], pWood;
  vec3 plainLand(vec3 own, vec3 at, float d) {
    vec2 land = texture2D(pMap, (at.xz - pArea.xy) * pArea.zw).rg;
    vec2 bent = at.xz + (vec2(awayNoise(at.xz / 2100.0), awayNoise(at.xz / 2100.0 + 40.0)) - 0.5) * ${f1(plain.fields.crooked)};
    vec2 cell = mat2(0.94, 0.34, -0.34, 0.94) * bent / vec2(${range(plain.fields.size)});
    cell.x = cell.x * (0.7 + 0.6 * awayHash(vec2(floor(cell.y), 1.0))) + awayHash(vec2(floor(cell.y), 2.0));
    vec2 lot = abs(fract(cell) - 0.5), thin = fwidth(cell);
    float tilled = smoothstep(0.3, 0.42, awayNoise(at.xz / ${f1(plain.fields.farms)} + 21.0)), hedge = max(smoothstep(0.47 - thin.x, 0.49, lot.x), smoothstep(0.45 - thin.y, 0.48, lot.y));
    vec3 tone = pTones[int(awayHash(floor(cell) + 3.0) * ${f1(plain.tones.length - 0.01)})];
    vec3 c = mix(own * (0.75 + 0.6 * awayNoise(at.xz / 260.0)), mix(tone, pWood, hedge * 0.8), tilled);
    float rag = (awayNoise(at.xz / 70.0) - 0.5) * 0.5;
    c = mix(c, pWood * (0.7 + 0.6 * awayNoise(at.xz / 45.0)), smoothstep(0.42, 0.58, land.r + rag));
    return mix(own, c, land.g * smoothstep(0.0, ${f1(plain.begins)}, d));
  }`;
