// The tide (sim/tide.ts) as the eye sees it while it is out there: tens of thousands of plain bodies of the size, the colours and the lights that the machines have which
// they become at the door. One instanced draw; where each of them is follows in the shader from the clock of the tide.
import type { World, Tide } from '../sim/types.ts';
import type { Point } from '../core/math.ts';
import type { RenderContext, ResolvedLook, HeightAt } from './types.ts';
import type * as Three from 'three';
import { ENEMIES, ENEMY_AI, TIDE, TIDE_LOOK as L, TRANCE, VISUALS } from '../config/index.ts';
import { prefixUploader } from './geometry.ts';
import { hash2 } from '../core/noise.ts';
import { f4 } from './sky/haze.ts';

const { cells: CELLS, reach: REACH } = L.ground, { listen: LISTEN } = VISUALS.enemyAnim;

/** A plated hull, front = +X. Each plate shares four corners. The eyes face the camera around EYE. */
const EYE = [0.7, 0.72, 0];
function bodyGeometry(THREE: typeof Three, low: boolean) {
  const position: number[] = [], tone: number[] = [], glow: number[] = [], corners: number[] = [];
  function quad(shade: number, first: number[], second: number[], third: number[], fourth: number[]) {
    const start = tone.length;
    corners.push(start, start + 1, start + 2, start, start + 2, start + 3);
    for (const point of [first, second, third, fourth]) {
      position.push(...point);
      tone.push(shade);
      glow.push(0);
    }
  }
  const back = [[-0.95, 0.74, 0.1], [-0.45, 1.08, 0.3], [0.2, 0.92, 0.22], [0.9, 0.76, 0.12]];
  const rim = [[-0.95, 0.5, 0.2], [-0.45, 0.6, 0.56], [0.2, 0.58, 0.44], [0.85, 0.52, 0.18]];
  const mirror = ([x, y, z]: number[]) => [x, y, -z];
  const sections = low ? [0, 1, 3] : [0, 1, 2, 3]; // keep the crest and both ends
  for (let index = 1; index < sections.length; index++) {
    const from = sections[index - 1], to = sections[index];
    quad([1.25, 1.1, 0.95][from], back[from], back[to], mirror(back[to]), mirror(back[from]));
  }
  for (const side of [1, -1]) {
    const top = side === 1 ? back : back.map(mirror), edge = side === 1 ? rim : rim.map(mirror);
    for (let index = 1; index < sections.length; index++) {
      const from = sections[index - 1], to = sections[index];
      quad([1, 0.85, 0.75][from], top[from], top[to], edge[to], edge[from]);
    }
  }
  for (const side of [-1, 1]) for (const [y, z] of [[-1, -1], [-1, 1], [1, 0]]) {
    corners.push(tone.length);
    position.push(side, y, z);
    tone.push(1);
    glow.push(1);
  }
  const geo = new THREE.InstancedBufferGeometry();
  geo.setIndex(corners);
  geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geo.setAttribute('tone', new THREE.Float32BufferAttribute(tone, 1));
  geo.setAttribute('glow', new THREE.Float32BufferAttribute(glow, 1));
  return geo;
}

/** Step generator: heights of the ground all around the town as a texture. */
function* groundMap(THREE: typeof Three, heightAt: HeightAt, { x: posX, y: posY }: Point) {
  const data = new Float32Array(CELLS * CELLS), step = (2 * REACH) / (CELLS - 1);
  for (let row = 0; row < CELLS; row++) {
    for (let column = 0; column < CELLS; column++) data[row * CELLS + column] = heightAt(posX - REACH + column * step, posY - REACH + row * step);
    if (row % 8 === 0) yield row / CELLS;
  }
  const map = new THREE.DataTexture(data, CELLS, CELLS, THREE.RedFormat, THREE.FloatType);
  map.needsUpdate = true;
  return map;
}

/** Per kind: [half length, height, lift off the ground], hull and light as linear colours. */
function kindsOf(THREE: typeof Three) {
  const sizes = [], hulls = [], lights = [];
  for (const type of TIDE.types) {
    const { radius, height, body, color, altitude } = ENEMIES[type], { scale = 1, palette } = VISUALS.enemies[type];
    sizes.push(new THREE.Vector3(radius * scale, height / 1.2, altitude ? (altitude[0] + altitude[1]) / 2 : 0));
    hulls.push(new THREE.Color(palette?.hull ?? body).multiplyScalar(VISUALS.material.bodyLift));
    lights.push(new THREE.Color(color).multiplyScalar(L.gain));
  }
  return { sizes, hulls, lights };
}

function tideMaterial(THREE: typeof Three, ground: Three.Texture, plateau: Point, { key }: ResolvedLook) {
  const { sizes, hulls, lights } = kindsOf(THREE), count = TIDE.types.length;
  const mat = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { clock: { value: 0 }, heard: { value: new THREE.Vector2(0, -1) }, trance: { value: new THREE.Vector4() } }]),
    vertexShader: `
      attribute float tone, glow;
      attribute vec4 way;    // where it set off (x, z) and its heading
      attribute vec3 body;   // clock at which it did, its kind, a number of its own
      attribute float alive;
      uniform float clock;
      uniform vec4 trance;   // the sound they listen to (sim/enemies/trance.ts): where it comes from (x, z), how high over the field, its speed
      uniform vec2 heard;    // s since it set out, when it is over; below 0: there is none
      uniform vec3 listens;
      uniform vec3 sizes[${count}], hulls[${count}], lights[${count}], sun, sunDir, rim;
      uniform highp sampler2D ground;
      uniform vec2 middle;
      varying vec3 vColor;
      #include <fog_pars_vertex>
      float groundAt(vec2 p) {
        vec2 g = clamp((p - middle + ${REACH.toFixed(1)}) * ${((CELLS - 1) / (2 * REACH)).toFixed(8)}, 0.0, ${(CELLS - 1.01).toFixed(2)}), f = fract(g);
        ivec2 i = ivec2(g);
        return mix(mix(texelFetch(ground, i, 0).r, texelFetch(ground, i + ivec2(1, 0), 0).r, f.x), mix(texelFetch(ground, i + ivec2(0, 1), 0).r, texelFetch(ground, i + ivec2(1, 1), 0).r, f.x), f.y);
      }
      float own(float k) { return fract(body.z * 61.8034 * k); }
      float stillness(vec2 at) { // as the simulation has it for a machine
        if (heard.y < 0.0) return 0.0;
        float reached = length(vec3(at - trance.xy, trance.z)) / trance.w + own(1.0) * ${f4(TRANCE.ragged)}, wakes = heard.y + own(5.0) * ${f4(TRANCE.stir)};
        return smoothstep(reached, reached + mix(${f4(TRANCE.slow[0])}, ${f4(TRANCE.slow[1])}, own(3.0)), heard.x) * (1.0 - smoothstep(wakes, wakes + ${f4(TRANCE.wake)}, heard.x));
      }
      void main() {
        int kind = int(body.y + 0.5);
        vec3 size = sizes[kind] * alive * (0.9 + 0.2 * body.z);
        float walked = (clock - body.x) * ${ENEMY_AI.march.speed.toFixed(1)}, step = walked * 0.09 + body.z * 40.0;
        vec2 at = way.xy + way.zw * walked;
        vec3 p = mix(position, vec3(${EYE.join(', ')}), glow);
        p *= vec3(size.x, size.y, size.x);
        p.y += abs(sin(step)) * ${L.bob.toFixed(3)} * size.y + size.z;
        vec4 mvPosition = viewMatrix * vec4(at.x + way.z * p.x - way.w * p.z, groundAt(at) + p.y, at.y + way.w * p.x + way.z * p.z, 1.0);
        float far = max(-mvPosition.z, 1.0);
        mvPosition.xyz += glow * position.x * mat3(viewMatrix) * vec3(-way.w, 0.0, way.z) * size.x * 0.16;
        mvPosition.xy += glow * position.zy * max(size.x * 0.075, far * ${L.leastEye} * alive); // they never get too small to see
        vec3 up = normalize(vec3(way.z * p.x - way.w * p.z * 2.0, size.y * 0.6, way.w * p.x + way.z * p.z * 2.0) + 1e-4);
        float facing = abs(dot(mat3(viewMatrix) * up, mvPosition.xyz)) / max(length(mvPosition.xyz), 1e-3);
        float edge = pow(clamp(1.0 - facing, 0.0, 1.0), ${VISUALS.material.rimPower.toFixed(1)});
        vec3 shell = hulls[kind] * tone * (${L.shade.toFixed(3)} + sun * max(dot(up, sunDir), 0.0));
        vColor = mix(shell + rim * edge, lights[kind], glow);
        vColor = mix(vColor, listens * max(vColor.r, max(vColor.g, vColor.b)), stillness(at) * mix(${LISTEN.far.toFixed(2)}, 1.0, glow));
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      varying vec3 vColor;
      #include <fog_pars_fragment>
      void main() {
        gl_FragColor = vec4(vColor, 1.0);
        #include <fog_fragment>
      }`,
    fog: true, side: THREE.DoubleSide,
  });
  const sun = new THREE.Color(key.color).multiplyScalar(key.intensity * L.lit), [dx, dy, dz] = key.dir;
  Object.assign(mat.uniforms, { sizes: { value: sizes }, hulls: { value: hulls }, lights: { value: lights }, ground: { value: ground },
    middle: { value: new THREE.Vector2(plateau.x, plateau.y) }, rim: { value: new THREE.Color(L.rim) }, listens: { value: new THREE.Color(LISTEN.color).multiplyScalar(LISTEN.gain) }, sun: { value: new THREE.Vector3(sun.r, sun.g, sun.b) }, sunDir: { value: new THREE.Vector3(dx, dy, dz) } });
  return mat;
}

/** Step generator: {group, update(world), dispose()} for a night with a tide, null for every other battle. */
export function* buildTide(ctx: RenderContext, world: World) {
  const { tide, map: { plateau } } = world;
  if (!tide) return null;
  if (!plateau) throw new Error('The tide needs a plateau');
  const { THREE, quality } = ctx, geo = bodyGeometry(THREE, quality.name === 'low'), room = TIDE.room;
  const ground = yield* groundMap(THREE, ctx.heightAt, plateau);
  const way = new Float32Array(room * 4), body = new Float32Array(room * 3), alive = new Uint8Array(room);
  const own = (array: Float32Array | Uint8Array, size: number) => new THREE.InstancedBufferAttribute(array, size).setUsage(THREE.DynamicDrawUsage);
  const paths = own(way, 4), bodies = own(body, 3), slots = own(alive, 1);
  geo.setAttribute('way', paths);
  geo.setAttribute('body', bodies);
  geo.setAttribute('alive', slots);
  geo.instanceCount = 0;
  const uploadWay = prefixUploader([paths]), uploadBody = prefixUploader([bodies]), uploadAlive = prefixUploader([slots]);
  for (let index = 0; index < room; index++) body[index * 3 + 2] = hash2(index, 3, 61);
  const mat = tideMaterial(THREE, ground, plateau, ctx.env.look), group = new THREE.Mesh(geo, mat);
  group.frustumCulled = false;
  let setOff = -1, lost = -1, ran = -1;

  /** The slots as the simulation has them now, where that has changed. */
  function read(wave: Tide) {
    const { limit } = wave;
    if (wave.setOff !== setOff) {
      for (let index = 0; index < limit; index++) {
        if (!wave.alive[index]) continue;
        way[index * 4] = wave.x0[index];
        way[index * 4 + 1] = wave.y0[index];
        way[index * 4 + 2] = wave.ux[index];
        way[index * 4 + 3] = wave.uy[index];
        body[index * 3] = wave.born[index];
        body[index * 3 + 1] = wave.kind[index];
      }
      uploadWay(limit);
      uploadBody(limit);
    } else if (wave.ran !== ran) {
      for (let index = 0; index < limit; index++) if (wave.alive[index]) body[index * 3] = wave.born[index];
      uploadBody(limit);
    }
    if (wave.setOff !== setOff || wave.lost !== lost) {
      alive.set(wave.alive.subarray(0, limit));
      geo.instanceCount = limit;
      uploadAlive(limit);
    }
    ({ setOff, lost, ran } = wave);
  }
  return {
    group,
    update(battle: World) {
      const { tide: wave, trance: signal } = battle, { clock, trance, heard } = mat.uniforms;
      if (!wave) throw new Error('The tide must exist while its scene is active');
      clock.value = wave.clock;
      if (signal) trance.value.set(signal.x, signal.y, signal.z, signal.speed);
      heard.value.set(signal?.t ?? 0, signal?.until ?? -1);
      group.visible = wave.left > 0;
      if (wave.left) read(wave);
      else geo.instanceCount = 0;
    },
    dispose() { geo.dispose(); mat.dispose(); ground.dispose(); },
  };
}
