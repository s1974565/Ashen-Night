// Steep ground as eyes high above it see it: ribs and gullies that run down the faces, and the snow that lies in them. Close by the library's textures do that work; from far up nothing of them is left, and a
// mountain would hang there like a cloth.
import { RENDER } from '../../config/index.ts';
import { risingGLSL } from '../groundglsl.ts';
import { f4 } from '../sky/haze.ts';

const faces = RENDER.terrain.faces, range = (radius: readonly number[]) => radius.map(f4).join(', ');

/**
 * GLSL. `vec4 faceRelief(vec3 p, vec3 n, float px)`: at the point p of the world whose normal is n, seen with px units to a pixel: how much its ribs tilt the normal (world), and w: 0 in the bottom of a gully, 1 on a rib.
 * `faceShade(k)`: what light that leaves; `faceSnow(k, up)`: how much snow lies there on ground as level as `up` (its normal's y); `faceDim(up)`: how light that is. hash: the name of the shader's lattice hash.
 */
export const facesGLSL = (hash: string) => `
  ${risingGLSL('faceNoise', hash)}
  vec2 faceRibs(vec2 q, float px) { // across the face, up it -> how high its ribs stand, how fast that rises across it
    q.x += (faceNoise(q / vec2(${range(faces.bend.size)})).x - 0.5) * ${f4(faces.bend.by)};
    vec2 sum = vec2(0.0);
    vec3 k;
    ${faces.ribs.map(([wide, long, share], index) => `k = faceNoise(q / vec2(${f4(wide)}, ${f4(long)}) + ${f4(index * 7.3)});
    k.x = 2.0 * k.x - 1.0;
    sum += ${f4(share)} * mix(vec2(1.0 - abs(k.x), -2.0 * k.y * clamp(k.x * 6.0, -1.0, 1.0) / ${f4(wide)}), vec2(0.55, 0.0), smoothstep(0.15, 0.45, px / ${f4(wide)}));`).join('\n    ')}
    return sum;
  }
  vec4 faceRelief(vec3 p, vec3 n, float px) {
    float side = smoothstep(0.3, 0.7, n.z * n.z / max(n.x * n.x + n.z * n.z, 1e-4));
    vec2 x = side < 1.0 ? faceRibs(p.zy, px) : vec2(0.0), z = side > 0.0 ? faceRibs(p.xy, px) : vec2(0.0);
    return vec4(-${f4(faces.deep)} * vec3(z.y * side, 0.0, x.y * (1.0 - side)), mix(x.x, z.x, side));
  }
  float faceShade(float k) { return mix(${range(faces.shade)}, smoothstep(0.25, 0.8, k)); }
  float faceSnow(float k, float up) { return smoothstep(${range(faces.snow)}, up + (0.55 - k) * ${f4(faces.holds)}); }
  float faceDim(float up) { return mix(${f4(faces.dim[2])}, 1.0, smoothstep(${f4(faces.dim[0])}, ${f4(faces.dim[1])}, up)); }`;
