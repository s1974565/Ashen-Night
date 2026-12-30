// The tide (sim/tide.js) as the eye sees it while it is out there: tens of thousands of plain bodies of the size, the colours and the lights that the machines have which
// they become at the door. One instanced draw; where each of them is follows in the shader from the clock of the tide.
import { ENEMIES, ENEMY_AI, TIDE, TIDE_LOOK as L, TRANCE, VISUALS } from '../config/index.js';
import { hash2 } from '../core/noise.js';
import { f4 } from './sky/haze.js';

const { cells: CELLS, reach: REACH } = L.ground, { listen: LISTEN } = VISUALS.enemyAnim;

/** A low hull with a comb of plates on six legs, front = +X, radius about 1 like the models (models/swarm.js); `tone`: how bright a corner is, `glow`: a corner of an eye, both of them around EYE; plain: the hull alone. */
const EYE = [0.7, 0.72, 0];
function bodyGeometry(THREE, plain) {
  const position = [], tone = [], glow = [];
  const tri = (shade, ...points) => { for (const p of points) { position.push(...p); tone.push(shade); glow.push(0); } };
  const quad = (shade, a, b, c, d) => { tri(shade, a, b, c); tri(shade, a, c, d); };
  const back = [[-0.95, 0.74, 0.1], [-0.45, 1.08, 0.3], [0.2, 0.92, 0.22], [0.9, 0.76, 0.12]], rim = [[-0.95, 0.5, 0.2], [-0.45, 0.6, 0.56], [0.2, 0.58, 0.44], [0.85, 0.52, 0.18]];
  for (let i = 0; i < 3; i++) quad([1.25, 1.1, 0.95][i], ...[[i, 1], [i + 1, 1], [i + 1, -1], [i, -1]].map(([k, s]) => [back[k][0], back[k][1], back[k][2] * s]));
  for (const side of [1, -1]) {
    const top = back.map(([x, y, z]) => [x, y, z * side]), out = rim.map(([x, y, z]) => [x, y, z * side]), under = rim.map(([x, , z]) => [x, 0.34, z * side * 0.5]);
    for (let i = 0; i < 3; i++) {
      quad([1, 0.85, 0.75][i], top[i], top[i + 1], out[i + 1], out[i]);
      if (!plain) quad(0.4, out[i], out[i + 1], under[i + 1], under[i]);
    }
    for (const [x, foot] of plain ? [] : [[0.25, 0.75], [-0.1, 0], [-0.4, -0.75]]) { // a leg goes up to its knee and down to the ground
      const knee = (x + foot) / 2;
      tri(0.7, [x, 0.72, 0.3 * side], [x + 0.05, 0.5, 0.3 * side], [knee, 0.98, 0.7 * side]);
      tri(0.6, [knee - 0.05, 0.98, 0.62 * side], [knee + 0.05, 0.94, 0.8 * side], [foot, 0, 1.05 * side]);
    }
  }
  for (const side of [-1, 1]) for (const [y, z] of [[-1, -1], [-1, 1], [1, 0]]) { position.push(side, y, z); tone.push(1); glow.push(1); } // two eyes
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geo.setAttribute('tone', new THREE.Float32BufferAttribute(tone, 1));
  geo.setAttribute('glow', new THREE.Float32BufferAttribute(glow, 1));
  return geo;
}

/** Step generator: heights of the ground all around the town as a texture. */
function* groundMap(THREE, heightAt, { x, y }) {
  const data = new Float32Array(CELLS * CELLS), step = (2 * REACH) / (CELLS - 1);
  for (let r = 0; r < CELLS; r++) {
    for (let c = 0; c < CELLS; c++) data[r * CELLS + c] = heightAt(x - REACH + c * step, y - REACH + r * step);
    if (r % 8 === 0) yield r / CELLS;
  }
  const map = new THREE.DataTexture(data, CELLS, CELLS, THREE.RedFormat, THREE.FloatType);
  map.needsUpdate = true;
  return map;
}

/** Per kind: [half length, height, lift off the ground], hull and light as linear colours. */
function kindsOf(THREE) {
  const sizes = [], hulls = [], lights = [];
  for (const type of TIDE.types) {
    const { radius, height, body, color, altitude } = ENEMIES[type], { scale = 1, palette } = VISUALS.enemies[type];
    sizes.push(new THREE.Vector3(radius * scale, height / 1.2, altitude ? (altitude[0] + altitude[1]) / 2 : 0));
    hulls.push(new THREE.Color(palette?.hull ?? body).multiplyScalar(VISUALS.material.bodyLift));
    lights.push(new THREE.Color(color).multiplyScalar(L.gain));
  }
  return { sizes, hulls, lights };
}

function tideMaterial(THREE, ground, plateau, { key }) {
  const { sizes, hulls, lights } = kindsOf(THREE), n = TIDE.types.length;
  const mat = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { clock: { value: 0 }, heard: { value: new THREE.Vector2(0, -1) }, trance: { value: new THREE.Vector4() } }]),
    vertexShader: `
      attribute float tone, glow;
      attribute vec4 way;    // where it set off (x, z) and its heading
      attribute vec3 body;   // clock at which it did, its kind, a number of its own
      attribute float alive;
      uniform float clock;
      uniform vec4 trance;   // the sound they listen to (sim/enemies/trance.js): where it comes from (x, z), how high over the field, its speed
      uniform vec2 heard;    // s since it set out, when it is over; below 0: there is none
      uniform vec3 listens;
      uniform vec3 sizes[${n}], hulls[${n}], lights[${n}], sun, sunDir, rim;
      uniform highp sampler2D ground;
      uniform vec2 middle;
      varying vec3 vColor;
      varying float vGlow;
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
        p.x += (1.0 - glow) * step_leg(p, step);
        p *= vec3(size.x, size.y, size.x);
        p.y += abs(sin(step)) * ${L.bob.toFixed(3)} * size.y + size.z;
        vec4 mvPosition = viewMatrix * vec4(at.x + way.z * p.x - way.w * p.z, groundAt(at) + p.y, at.y + way.w * p.x + way.z * p.z, 1.0);
        float far = max(-mvPosition.z, 1.0);
        mvPosition.xyz += glow * position.x * mat3(viewMatrix) * vec3(-way.w, 0.0, way.z) * size.x * 0.16;
        mvPosition.xy += glow * position.zy * max(size.x * 0.075, far * ${L.leastEye} * alive); // they never get too small to see
        vec3 up = normalize(vec3(way.z * p.x - way.w * p.z, size.y * 1.4, way.w * p.x + way.z * p.z) + 1e-4);
        vColor = mix(hulls[kind] * tone * (${L.shade.toFixed(3)} + sun * max(dot(up, sunDir), 0.0)) + rim * (0.25 + 0.75 * tone), lights[kind], glow);
        vColor = mix(vColor, listens * max(vColor.r, max(vColor.g, vColor.b)), stillness(at) * mix(${LISTEN.far.toFixed(2)}, 1.0, glow));
        vGlow = glow;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`.replace('void main() {', `
      float step_leg(vec3 p, float t) { return p.y < 0.05 ? sin(t + (p.x + p.z * 2.0) * 3.0) * 0.3 : 0.0; } // the feet run
      void main() {`),
    fragmentShader: `
      varying vec3 vColor;
      varying float vGlow;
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
export function* buildTide(ctx, world) {
  const { tide, map: { plateau } } = world;
  if (!tide) return null;
  const { THREE, quality } = ctx, geo = bodyGeometry(THREE, !quality.tess), n = TIDE.room, ground = yield* groundMap(THREE, ctx.heightAt, plateau);
  const way = new Float32Array(n * 4), body = new Float32Array(n * 3), alive = new Uint8Array(n);
  const own = (array, size) => new THREE.InstancedBufferAttribute(array, size).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('way', own(way, 4));
  geo.setAttribute('body', own(body, 3));
  geo.setAttribute('alive', own(alive, 1));
  for (let i = 0; i < n; i++) body[i * 3 + 2] = hash2(i, 3, 61);
  const mat = tideMaterial(THREE, ground, plateau, ctx.env.look), group = new THREE.Mesh(geo, mat);
  group.frustumCulled = false;
  let setOff = -1, lost = -1, ran = -1;

  /** The slots as the simulation has them now, where that has changed. */
  function read(t) {
    if (t.setOff !== setOff) {
      for (let i = 0; i < n; i++) {
        way[i * 4] = t.x0[i];
        way[i * 4 + 1] = t.y0[i];
        way[i * 4 + 2] = t.ux[i];
        way[i * 4 + 3] = t.uy[i];
        body[i * 3] = t.born[i];
        body[i * 3 + 1] = t.kind[i];
      }
      geo.attributes.way.needsUpdate = geo.attributes.body.needsUpdate = true;
    } else if (t.ran !== ran) {
      for (let i = 0; i < n; i++) body[i * 3] = t.born[i];
      geo.attributes.body.needsUpdate = true;
    }
    if (t.setOff !== setOff || t.lost !== lost) {
      alive.set(t.alive);
      geo.instanceCount = alive.lastIndexOf(1) + 1; // the lowest slots are given out first
      geo.attributes.alive.needsUpdate = true;
    }
    ({ setOff, lost, ran } = t);
  }
  return {
    group,
    update(w) {
      const t = w.tide, { trance: s } = w, { clock, trance, heard } = mat.uniforms;
      clock.value = t.clock;
      if (s) trance.value.set(s.x, s.y, s.z, s.speed);
      heard.value.set(s?.t ?? 0, s?.until ?? -1);
      group.visible = t.left > 0;
      if (t.left) read(t);
    },
    dispose() { geo.dispose(); mat.dispose(); ground.dispose(); },
  };
}
