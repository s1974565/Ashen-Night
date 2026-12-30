import type * as Three from 'three';
// Draws all of the capital in one program: premultiplied colour, so walls cover what is behind them while glow, lights and beams add to it.
// It stands beyond the far plane: its depth is pinned to the very back, and the land drawn after it covers its foot.
import { CAPITAL, RENDER } from '../../../config/index.ts';
import { risingGLSL } from '../../groundglsl.ts';
import { FAR_ROADS, FAR_ROADS_NOW } from '../../terrain/farroads.ts';
import { HAZE, f4, hazeGLSL } from '../haze.ts';
import { SKY_NOISE } from '../noise.ts';

const capital = RENDER.sky.capital, lights = capital.lights, window = capital.window;
const RADIUS = CAPITAL.radius / capital.unit, PER = 0.1 / capital.unit; // of the plan's units: to the wall, in a unit of the scene

/** A direction (x, z) of the world in the city's plan. */
const IN_PLAN = 'uniform vec2 turn; vec2 inPlan(vec2 d) { return vec2(d.x * turn.x - d.y * turn.y, d.x * turn.y + d.y * turn.x); }';

export function capitalMaterial(THREE: typeof Three, fogColor: Three.IUniform<Three.Color>) {
  const kinds = Object.values(lights.kinds), color = (hex: number, offset = 1) => ({ value: new THREE.Color(hex).multiplyScalar(offset) });
  const vec = (inputColor: number) => `vec3(${new THREE.Color(inputColor).toArray().map(f4).join(', ')})`;
  return new THREE.ShaderMaterial({
    defines: { OCT: 3 },
    uniforms: {
      ...HAZE, ...FAR_ROADS_NOW, fogCol: fogColor, time: { value: 0 }, away: { value: 1e5 }, dark: { value: 0 }, shows: { value: 1 }, city: { value: 1 }, turn: { value: new THREE.Vector2(1, 0) }, low: { value: 0 }, landA: color(0), landB: color(0), woodCol: color(0), farmed: { value: 0 }, flows: { value: 0 }, ranges: { value: 0 }, quarry: { value: 0 }, arena: { value: new THREE.Vector2(1, 1) }, river: { value: Array.from(
        { length: capital.land.river.points }, () => new THREE.Vector3()
      ) }, bright: { value: 1 }, // bright: aloftGain of the eye; flows: does a river run out there (0, 1); ranges: how much of the mountains around the field go on out there (0..1); quarry: do the terraces of an open mine run out there (0, 1); arena: size of the battlefield (units); river: the course of the one that runs out of the field instead [x, y, half its width] (m); city: is there one at all (0, 1), away: units to its middle; dark 0..1: the east without power; turn: cos and sin of how far its plan is turned in the world; keyDir: in its plan; low: height of the plain around it (m); landA, landB, woodCol: its fields and woods, farmed: whether these are fields (0, 1)
      keyDir: { value: new THREE.Vector3(0, 1, 0) }, keyCol: color(0), skyCol: color(0), base: color(capital.color),
    },
    vertexShader: `
      attribute vec4 cityA, cityB; attribute vec3 way;
      uniform float time, away, dark, low;
      ${IN_PLAN}
      varying vec4 vA, vB; varying vec3 vRay, vN, vCol; varying float vHigh, vOn;
      float hash1(float n) { return fract(sin(n) * 43758.5453); }
      const vec3 HUE[${kinds.length}] = vec3[](${kinds.map((offset) => vec(offset.color)).join(', ')});
      const float GAIN[${kinds.length}] = float[](${kinds.map((offset) => f4(offset.gain)).join(', ')});
      void main() {
        vA = cityA; vB = cityB; vN = way; vHigh = position.y; vCol = vec3(1.0); vOn = 1.0;
        int part = int(cityB.x + 0.5);
        vec3 p = position;
        if (part == 1) {
          int code = int(cityB.z + 0.5);
          float s = cityB.y;
          if (code == 1) vOn = 0.12 + 0.88 * smoothstep(0.55, 0.75, sin(time * (1.3 + s * 0.5) + s * 40.0));
          else if (code == 2) { float t = fract(time * 0.012 + s); p += way * t; vOn = smoothstep(0.0, 0.06, t) * smoothstep(1.0, 0.94, t); }
          else if (code == 3) { float t = time * (0.02 + s * 0.02) + s * 30.0; p += way * vec3(sin(t), sin(t * 0.7), cos(t)); vOn = 0.35 + 0.65 * step(0.8, fract(time * 0.7 + s * 9.0)); }
          else if (code == 4) { float beat = floor(time * 6.0 + s * 50.0), burst = floor(beat / 90.0 + s * 7.0); vOn = step(0.86, hash1(burst + s * 91.0)) * step(0.72, hash1(beat + s * 17.0)) * step(mod(beat, 90.0), 14.0); }
          else if (code == 5) vOn = 0.7 + 0.3 * sin(time * 5.0 + s * 60.0) * sin(time * 2.3 + s * 20.0);
          vOn *= cityB.w > 1.5 ? dark : cityB.w > 0.5 ? 1.0 - dark : 1.0;
          int hue = int(cityA.w + 0.5);
          vCol = HUE[hue] * GAIN[hue];
          vHigh = p.y;
        }
        float off = (length(p.xz) - ${f4(RADIUS)}) * ${f4(capital.unit)};
        if (part == 5) vA.xy = p.xz * ${f4(capital.unit)};
        if (part == 5 || (part == 0 && off > 40.0)) p.y += low / ${f4(capital.unit)} * smoothstep(0.0, ${f4(capital.land.slope)}, off); // it stands on a rise of the plain
        vec4 world = modelMatrix * vec4(p, 1.0);
        vec4 mv = viewMatrix * world;
        if (part == 1) mv.xy += cityA.xy * cityA.z * ${capital.pixel.toFixed(6)} * length(mv.xyz) * 1.6 * step(0.001, vOn);
        if (part == 2) {
          float s = cityB.y, lean = sin(time * (0.05 + s * 0.05) + s * 60.0) * 0.75;
          vec3 up = vec3(sin(lean), cos(lean), 0.0), side = vec3(up.y, -up.x, 0.0);
          p += up * cityA.y * cityA.z + side * cityA.x * (${(capital.pixel * PER).toFixed(6)} * length(mv.xyz) + cityA.y * cityA.z * cityA.w);
          world = modelMatrix * vec4(p, 1.0); mv = viewMatrix * world; vHigh = p.y;
        }
        vRay = world.xyz - cameraPosition;
        // the wall bends away from us: there it is lost in the haze instead of ending at a corner
        if (part < 2 && length(position.xz) > ${f4(RADIUS * 0.985)}) {
          float bend = smoothstep(${capital.wall.bend.map(f4).join(', ')}, dot(normalize(position.xz), -normalize(inPlan(vRay.xz))));
          if (part == 0) vCol = vec3(bend); else vOn *= bend;
        }
        gl_Position = projectionMatrix * mv;
        gl_Position.z = gl_Position.w * 0.999999;
      }`,
    fragmentShader: `
      uniform vec3 fogCol, keyDir, keyCol, skyCol, base;
      uniform float time, away, dark, shows;
      ${IN_PLAN}
      uniform vec3 landA, landB, woodCol; uniform float farmed, flows, ranges, bright, quarry, city; uniform vec2 arena; uniform vec3 river[${capital.land.river.points}];
      varying vec4 vA, vB; varying vec3 vRay, vN, vCol; varying float vHigh, vOn;
      ${hazeGLSL()}
      ${SKY_NOISE}
      ${risingGLSL('skyRising', 'skyHash')}
      ${FAR_ROADS}
      const vec3 WARM = ${vec(capital.warm)}, COOL = ${vec(capital.cool)}, NEON = ${vec(capital.neon)}, GLOW = ${vec(capital.glow.color)}, HIGH = ${vec(capital.glow.high)};
      /**
       * What shines out of a face, as cities look from kilometres away: every building has a brightness of its own, and in it soft floors
       * (offices, cool), columns (homes, warm) or a few floors in the dark; single windows only shade that. Finer than a pixel it is its mean.
       */
      vec3 windows(vec2 at, float seed, float lit, float top) {
        vec2 pitch = vec2(${f4(window.pitch[0])}, ${f4(window.pitch[1])}) * (away * ${f4(PER)} + vN.y) * ${capital.pixel.toFixed(8)};
        vec2 g = at / pitch, px = fwidth(g), id = floor(g), f = abs(fract(g) - 0.5);
        float kind = skyHash(vec2(seed * 57.0, 3.1)), level = skyHash(vec2(seed * 91.0, 7.7));
        float office = step(kind, 0.36), dark = step(0.78, kind), homes = 1.0 - office - dark;
        vec2 fine = 1.0 - smoothstep(vec2(0.3), vec2(0.8), px);
        vec2 gap = 1.0 - smoothstep(vec2(0.24), vec2(0.5), f) * fine * 0.6;
        float floors = skyHash(vec2(id.y * 0.173, seed * 41.0)), columns = skyHash(vec2(id.x * 0.291, seed * 23.0)), one = skyHash(id * 0.137 + seed * 71.0);
        float zone = skyNoise(at / vec2(420.0, 640.0) + seed * 300.0);
        float row = mix(0.5, mix(0.35, 1.0, floors), fine.y), column = mix(0.5, mix(0.3, 1.0, smoothstep(0.25, 0.6, columns)), fine.x), window = mix(0.75, 0.5 + 0.5 * one, min(fine.x, fine.y));
        float some = mix(0.12, smoothstep(0.86, 0.9, floors), fine.y);
        float field = office * row * smoothstep(0.1, 0.5, zone) + homes * column * smoothstep(0.2, 0.75, zone) * 0.75 + dark * some * 0.9;
        vec3 hue = office * mix(WARM, COOL, 0.45 + 0.5 * level) + homes * WARM + dark * mix(WARM, COOL, level);
        vec3 light = hue * field * window * gap.x * gap.y * (0.35 + 1.3 * level * level * level);
        // the crown of some, lit from below
        float crown = step(0.62, skyHash(vec2(seed * 13.0, 9.3))) * smoothstep(0.075, 0.02, (top - at.y) / top);
        return (light + mix(WARM, vec3(1.0, 0.95, 0.88), level) * crown * 0.7) * lit * 2.0;
      }
      /** How far a point of the land lies beside the river that runs out of the field; less than 0: in it. */
      float riverOff(vec2 at) {
        float off = 1e6;
        for (int i = 1; i < ${capital.land.river.points}; i++) {
          vec2 a = river[i - 1].xy, ab = river[i].xy - a;
          float t = clamp(dot(at - a, ab) / max(dot(ab, ab), 1.0), 0.0, 1.0);
          off = min(off, length(at - a - ab * t) - mix(river[i - 1].z, river[i].z, t));
        }
        return off;
      }
      /** The tree that has its place at a point: x: is this its crown, y: how light it is there, z: does its shadow lie there, w: 0..1, by which it is decided whether it stands. */
      vec4 crown(vec2 at, float px) {
        at += 9.0 * (vec2(skyNoise(at / 15.0), skyNoise(at / 15.0 + 9.0)) - 0.5); // in no rows
        vec2 g = mat2(0.88, 0.47, -0.47, 0.88) * at / ${f4(capital.land.trees)};
        g.x += 0.5 * mod(floor(g.y), 2.0) + 0.3 * sin(g.y * 0.7);
        vec2 id = floor(g), off = fract(g) - 0.5 - 0.5 * (vec2(skyHash(id * 0.31 + 1.0), skyHash(id * 0.47 + 6.0)) - 0.5), light = normalize(mat2(0.88, 0.47, -0.47, 0.88) * keyDir.xz + 1e-4);
        float size = 0.17 + 0.17 * skyHash(id * 0.59 + 3.0), soft = px / ${f4(capital.land.trees)} + 0.04, rough = 0.09 * skyNoise(g * 7.0), far = length(off);
        return vec4(1.0 - smoothstep(size - soft, size + soft, far + rough), (0.7 + 0.6 * skyHash(id * 0.83 + 2.0)) * (1.0 + 0.9 * dot(off, light) / size), 1.0 - smoothstep(size - soft, size + soft * 2.0, length(off + light * size * 0.9)), skyHash(id * 0.67 + 9.0));
      }
      /** The land from above: fields, woods, the roads that leave the field and a few farms, under a layer of mist one looks down into. */
      vec4 landBelow(vec3 air) {
        vec2 at = vA.xy, way = inPlan(vRay.xz) * 0.1, eye = at - way;
        float flatly = length(way), len = length(vRay) * 0.1, high = -vRay.y * 0.1;
        vec2 n = way / max(flatly, 1e-3);
        float b = dot(eye, n), q = b * b - dot(eye, eye) + ${f4(CAPITAL.radius ** 2)};
        if (city > 0.5 && b < 0.0 && q > 0.0 && -b - sqrt(q) < flatly - 1.0) discard; // the city stands there, or before it
        float px = max(fwidth(at.x), fwidth(at.y)), sharp = 1.0 - smoothstep(0.15, 0.6, px / ${f4(capital.land.field[1])}), close = 1.0 - smoothstep(0.3, 1.0, px / ${f4(capital.land.patch)}), soft = 0.02 + min(0.2, px / ${f4(capital.land.woods * 0.5)});
        float grove = skyFbm(at / ${f4(capital.land.woods)} + 3.7) * 0.88 + skyNoise(at / 42.0) * 0.12;
        // how far beyond the battlefield, along a border torn to and fro
        vec2 out2 = abs(vRay.xz + cameraPosition.xz - arena * 0.5) - arena * 0.5;
        float beyond = (length(max(out2, 0.0)) + min(max(out2.x, out2.y), 0.0)) * 0.1, torn = beyond + (skyFbm(at / ${f4(capital.land.border.size)} + 5.0) - 0.47) * ${f4(capital.land.border.torn)}, wood = smoothstep(0.5 - soft, 0.5 + soft, grove - 0.3 * (1.0 - smoothstep(${capital.land.clear.map(f4).join(', ')}, torn)));
        // far from the battlefield there are farms: crooked rows of fields, each of a shade of its own
        float farms = farmed * smoothstep(0.36, 0.42, skyFbm(at / ${f4(capital.land.farms[0])} + 21.0)) * smoothstep(${capital.land.farms.slice(1).map(f4).join(', ')}, torn);
        vec2 bent = at + (vec2(skyNoise(at / ${f4(capital.land.crooked[0])}), skyNoise(at / ${f4(capital.land.crooked[0])} + 40.0)) - 0.5) * ${f4(capital.land.crooked[1] * 2)};
        vec2 cell = mat2(0.94, 0.34, -0.34, 0.94) * bent / vec2(${capital.land.field.map(f4).join(', ')});
        cell.x = cell.x * (0.7 + 0.6 * skyHash(vec2(floor(cell.y) * 0.37, 1.0))) + skyHash(vec2(floor(cell.y) * 0.53, 2.0));
        float tone = mix(0.5, skyHash(floor(cell) * 0.37), sharp), spots = mix(0.4, smoothstep(0.34, 0.7, skyFbm(at / ${f4(capital.land.patch)} + 8.0) + 0.12 * (skyNoise(at / 6.0) - 0.5)), close);
        float few = exp(-max(torn, 0.0) / ${f4(capital.land.border.trees)}); // 1 by the battlefield, whose bare spots stand out more and which has more trees
        float seen = 1.0 - smoothstep(0.3, 0.7, px / ${f4(capital.land.trees)});
        vec4 tree = seen > 0.0 ? crown(at, px) : vec4(0.0, 1.0, 0.0, 1.0), under = seen > 0.0 && wood > 0.0 ? crown(mat2(0.8, 0.6, -0.6, 0.8) * at * 1.31 + 57.0, px * 1.31) : tree; // in a wood they stand in two layers
        vec3 meadow = mix(landA * (0.9 - 0.25 * few), landB * (1.05 + 0.3 * few), spots) * (0.62 + 0.76 * skyFbm(at / 240.0));
        vec3 c = mix(mix(meadow, mix(landA, landB, tone) * mix(1.0, 0.75 + 0.5 * skyHash(floor(cell) * 0.71 + 2.0), sharp), farms * 0.85), woodCol * mix(1.0, 0.45 + 0.45 * tree.x * tree.y + 0.45 * under.x * under.y + 0.4 * (skyNoise(at / 31.0) - 0.5), seen), wood);
        // what stands on the field goes on past its border, sparser and sparser: single trees, or broken rock and the terraces of the mine
        float dense = (0.05 + 0.6 * few) * smoothstep(0.34, 0.62, skyFbm(at / 58.0 + 11.0)) * max(farmed, quarry) * (1.0 - wood), stands = step(tree.w, dense);
        c *= 1.0 - mix(dense * 0.4, stands * tree.z * 0.55, seen); // its shadow
        c = mix(c, mix(woodCol, landA * 0.6, quarry) * mix(0.8, tree.y, seen), mix(dense * 0.45, stands * tree.x, seen));
        c *= mix(1.0, mix(${f4(capital.land.border.tone)}, 1.0, smoothstep(0.0, ${f4(capital.land.border.over)}, torn)), farmed);
        if (quarry > 0.0) {
          float level = skyFbm(at / 210.0) * 4.5 + torn / ${f4(capital.land.border.terrace)}, lip = abs(fract(level) - 0.5), thin = clamp(fwidth(level), 0.1, 0.5);
          float runs = quarry * (1.0 - smoothstep(0.0, ${f4(capital.land.border.runs)}, torn)) * smoothstep(0.27, 0.42, skyFbm(at / 130.0 + 17.0));
          c *= 1.0 + runs * (1.3 * (1.0 - smoothstep(0.0, thin, lip)) - 0.55 * (1.0 - smoothstep(0.0, thin * 1.6, abs(fract(level + 0.2) - 0.5))));
        }
        vec3 falls = skyCol * bright * ${f4(capital.land.light[0])} + keyCol * max(keyDir.y, 0.0) * ${f4(capital.land.light[1])};
        if (ranges > 0.0 && hzH.w > 0.0) { // the mountains around the field run on, lower and lower, where a river leaves it to both sides of that
          float beside = flows > 0.5 ? riverOff(at) : 1e5, high = ranges * ${f4(capital.land.ranges.high)} * smoothstep(${capital.land.ranges.off.map(f4).join(', ')}, beside - 0.12 * max(beyond, 0.0) + 420.0 * (skyFbm(at / 260.0 + 6.0) - 0.45)) * (1.0 - smoothstep(${capital.land.ranges.out.map(f4).join(', ')}, beyond + 900.0 * (skyFbm(at / 1500.0 + 2.0) - 0.5)));
          vec2 r = at / ${f4(capital.land.ranges.size)}, rise = vec2(0.0), slope = vec2(0.0);
          mat2 turned = mat2(1.0);
          float amp = 1.0, fine = px / ${f4(capital.land.ranges.size)};
          for (int i = 0; i < 7; i++) { // the steeper the ground is already, the less there is of anything finer: valleys and backs with ribs down their sides
            vec2 k = turned * skyRising(r).yz * amp * (1.0 - smoothstep(0.12, 0.35, fine));
            slope += k;
            rise += k / (1.0 + dot(slope, slope));
            amp *= 0.43; fine *= 2.0;
            r = mat2(1.6, -1.2, 1.2, 1.6) * r + vec2(3.1, 7.7);
            turned = turned * mat2(1.6, 1.2, -1.2, 1.6);
          }
          rise *= high / ${f4(capital.land.ranges.size)};
          float up = inversesqrt(1.0 + dot(rise, rise)), lit = max(dot(vec3(-rise.x, 1.0, -rise.y) * up, normalize(keyDir)), 0.0) / max(normalize(keyDir).y, 0.2);
          vec3 range = mix(landA * ${f4(capital.land.ranges.dark)}, landA * 1.05, smoothstep(${capital.land.ranges.rock.map(f4).join(', ')}, up + 0.35 * (skyNoise(at / 23.0) - 0.5))) * (0.35 + 0.65 * min(lit, 1.6));
          c = mix(c, range, smoothstep(0.0, 60.0, high) * 0.95);
        }
        c *= falls;
        float shine;
        vec4 road = farRoads(vRay.xz + cameraPosition.xz, shine);
        c = mix(c, falls * road.rgb, road.a * hzH.w); // from the ground those of the far terrain are seen, which lies higher
        shine *= hzH.w * hzH.w;
        if (flows > 0.5 && hzH.w > 0.0) { // the river winds on through it, seen only from above
          float off = riverOff(at), rim = max(fwidth(off), 0.5), water = 1.0 - smoothstep(-rim - 5.0, rim + 5.0, off + 4.0 * (skyFbm(at / 30.0) - 0.5));
          c = mix(c * (1.0 - 0.45 * exp(-max(off, 0.0) / 14.0)), (air * 0.55 + skyCol * 0.12) * (0.8 + 1.1 * smoothstep(0.55, 0.8, skyNoise(at / vec2(70.0, 34.0)))), water * mix(0.88, 0.3, smoothstep(${capital.land.river.fades.map(f4).join(', ')}, len)));
        }
        vec3 light = WARM * (shine * ${f4(capital.land.lamps)});
        vec2 farm = at / ${f4(capital.land.farm[0])}, id = floor(farm), spot = (fract(farm) - 0.2 - 0.6 * vec2(skyHash(id * 0.71), skyHash(id * 0.37 + 5.0))) * ${f4(capital.land.farm[0])};
        vec2 w = fwidth(at), big = max(vec2(4.0), w * 0.8);
        spot /= big;
        light += mix(WARM, COOL, 0.6 * step(0.8, skyHash(id * 0.9 + 1.0))) * step(skyHash(id * 0.53 + 2.0), ${f4(capital.land.farm[1])}) * (1.0 - wood) * exp(-dot(spot, spot)) * 4.0 / sqrt(big.x * big.y)
          * (1.0 - smoothstep(0.2, 0.5, max(w.x, w.y) / ${f4(capital.land.farm[0])})) * ${f4(capital.land.farm[2])};
        // outside the wall its streets run out into the fields, the denser the nearer
        float near = city > 0.5 ? max(length(at) - ${f4(CAPITAL.radius)}, 0.0) : 1e5, power = 1.0 - 0.8 * dark * smoothstep(-300.0, 400.0, at.x), town = exp(-near / ${f4(capital.land.streets[0])});
        vec2 street = at / ${f4(capital.land.streets[1])}, no = floor(street), lamp = (fract(street) - 0.25 - 0.5 * vec2(skyHash(no * 0.67 + 3.0), skyHash(no * 0.41 + 9.0))) * ${f4(capital.land.streets[1])};
        vec2 fine = max(vec2(3.0), w * 0.8);
        float some = step(skyHash(no * 0.83 + 4.0), town * 0.9), blur = smoothstep(0.25, 0.7, max(w.x, w.y) / ${f4(capital.land.streets[1])});
        light += WARM * power * mix(some * exp(-dot(lamp / fine, lamp / fine)) * 3.0 / sqrt(fine.x * fine.y), town * 0.13, blur) * ${f4(capital.land.streets[2])};
        // the mist: thicker in the hollows; one looks through little of it straight down and through much of it far out
        float hollow = skyFbm(at / 620.0 + vec2(time * 0.003, 0.0)), deep = min(len, len * ${f4(capital.land.layer)} / max(high, 1.0));
        float mist = exp(-${f4(capital.land.mist)} * deep * smoothstep(0.34, 0.6, hollow) * 2.5);
        vec3 top = air * (0.6 + 0.9 * smoothstep(0.3, 0.8, hollow)) + GLOW * power * exp(-near / 1100.0) * 0.16;
        float through = exp(-len / (${f4(capital.land.far)} * bright));
        return vec4((mix(top, c, mist) + light * (0.35 + 0.65 * mist)) * through + air * (1.0 - through), 1.0);
      }
      void main() {
        int part = int(vB.x + 0.5);
        float len = length(vRay), high = max(vHigh, 0.0);
        vec3 d = vRay / len;
        vec3 air = ashHaze(d, fogCol);
        float side = part == 0 || part == 2 ? 1.0 - vB.w * dark : 1.0;
        float thick = ${f4(capital.haze)} * len / away * (0.45 + 0.55 * exp(-high / 2600.0)) + 0.5 * exp(-high / 330.0);
        float through = exp(-thick), shine = exp(-thick * ${f4(1 - capital.lift)});
        // its own light in the haze between the towers, less over the half without power
        float east = smoothstep(-500.0, 900.0, inPlan(vRay.xz).x * 0.1);
        float power = 1.0 - 0.8 * dark * east;
        vec3 lit = air + GLOW * ${f4(capital.glow.air)} * power * exp(-high / 2400.0);
        if (part == 5) {
          gl_FragColor = landBelow(air);
        } else if (part == 0) {
          float sun = max(dot(vec3(sin(vN.x), 0.0, cos(vN.x)), keyDir), 0.0);
          vec3 c = base * (skyCol * (0.6 + 0.4 * pow(sin(vN.x), 2.0)) + keyCol * sun);
          c *= 0.8 + 0.4 * skyHash(vec2(vB.y * 91.0, 2.0));
          c *= 1.0 + ${f4(capital.dark.uneven)} * (skyHash(vec2(vB.y * 53.0, 6.0)) * 2.0 - 1.0) * vB.w * dark;
          float top = abs(vN.z), bare = vA.w > 2.5 ? smoothstep(${f4(capital.arms[0])}, ${f4(capital.arms[1])}, vA.y) : vN.z < 0.0 ? smoothstep(${f4(capital.spire[0])}, ${f4(capital.spire[1])}, vA.y / top) : 0.0;
          vec2 at = vA.w > 2.5 ? vec2(fract(vA.x * 0.1) * 4000.0, vA.y) : vA.xy;
          vec3 glow = windows(at, vB.y, vB.z * mix(1.0, ${f4(capital.dark.left)}, vB.w * dark), vN.z < 0.0 || vA.w > 2.5 ? 1e6 : top) * ${f4(window.gain)} * (1.0 - bare);
          glow += WARM * exp(-high / ${f4(capital.street.height)}) * ${f4(capital.street.gain)} * side * (vA.w < -0.5 ? ${f4(capital.street.outside)} : step(vA.w, 1.5)); // the streets between them, from below
          if (vA.w > 0.5 && vA.w < 1.5) { // the bright decks of the great ones
            float at = vA.y / ${f4(window.storey)} + 0.5, w = fwidth(at), off = abs(fract(at) - 0.5), deck = (1.0 - smoothstep(0.06, 0.06 + max(w, 0.04), off)) / max(1.0, w / 0.2);
            glow += mix(WARM, COOL, 0.8 * step(0.5, fract(vB.y * 7.0))) * deck * ${f4(window.deck)} * side * (1.0 - bare) * (0.35 + 0.65 * skyHash(vec2(floor(at), vB.y)));
          }
          if (vA.w > 2.5) { // the arms of the Lantern: smooth, with the light of its flame on them and one thin line along an edge
            vec2 to = vec2(vA.z, vA.y - ${f4(capital.flame * capital.tall)}) / 900.0;
            float face = floor(vA.x / 9.9), line = abs(mod(vA.x, 10.0) - 0.5), w = fwidth(vA.x);
            glow += WARM * bare * 0.42 / (1.0 + dot(to, to) * 2.2);
            glow += mix(WARM, vec3(1.0), 0.4) * bare * step(abs(face - (vA.z < 0.0 ? 3.0 : 1.0)), 0.5) * (1.0 - smoothstep(0.25, 0.5, line)) * 0.5 / max(1.0, w * 1.2);
          } else if (vA.w > 1.5) { // the wall: buttresses, and lamps along a gallery under its crown
            c *= 0.7 + 0.5 * smoothstep(0.1, 0.16, abs(fract(vA.x / ${f4(capital.wall.lamps * 1.5)}) - 0.5));
            float w = fwidth(vA.x / ${f4(capital.wall.lamps)}), lamp = 1.0 - smoothstep(0.12, 0.12 + max(w, 0.05), abs(fract(vA.x / ${f4(capital.wall.lamps)}) - 0.5));
            glow += WARM * lamp / max(1.0, w * 2.0) * step(abs(vA.y - ${f4(capital.wall.height * 0.76)}), 16.0) * 0.8 * side;
          }
          if (vA.w < 2.5) glow += WARM * vA.z * 1.1 * mix(side, 1.0, step(0.99, vA.z));
          gl_FragColor = vec4(mix(lit, c, through) + glow * shine, 1.0) * vCol.x;
        } else if (part == 1) {
          float r = length(vA.xy), edge = 1.0 - smoothstep(0.6, 1.0, r);
          float core = vB.z > 5.5 ? 1.5 * exp(-dot(vA.xy * vec2(11.0, 6.0), vA.xy * vec2(11.0, 6.0))) + 0.22 * exp(-r * 4.5) * edge : exp(-r * r * 7.0) * edge;
          vec3 c = vCol * core * vOn * shine * step(r, 1.0);
          gl_FragColor = vec4(c, clamp(max(c.r, c.g) * 2.0, 0.0, 1.0)); // a light covers what is behind it: open sky would send out rays of its own (post.ts)
        } else if (part == 2) {
          float across = 1.0 - vA.x * vA.x;
          gl_FragColor = vec4(COOL * across * across * (1.0 - vA.y) * (1.0 - vA.y) * ${f4(lights.beam.gain)} * side * shine, 0.0);
        } else if (part == 3) {
          float rag = 0.55 + 0.9 * skyFbm(vec2(vA.x * 9.0 + vB.y * 40.0 + time * 0.004, vA.y * 1.6 + vB.y * 9.0));
          float a = clamp(vA.z * exp(-vA.y * vA.y * 3.2) * (1.0 - vA.x * vA.x) * rag, 0.0, 0.92) * smoothstep(1.0, 0.8, abs(vA.y));
          gl_FragColor = vec4((lit + mix(GLOW, HIGH, smoothstep(1500.0, 7000.0, high)) * power * 0.07) * a, a);
        } else {
          vec2 q = vec2(vA.x, vA.y);
          float cloud = 0.45 + 1.1 * skyFbm(vec2(vA.x * 5.0 + time * 0.003, vA.y * 9.0));
          float g = pow(max(1.0 - dot(q, q), 0.0), 2.0) * mix(1.0, cloud, smoothstep(-0.5, 0.2, vA.y));
          gl_FragColor = vec4(mix(GLOW, HIGH, smoothstep(-0.15, 0.5, vA.y)) * g * ${f4(capital.glow.gain)} * power, 0.0);
        }
        gl_FragColor *= shows;
        #include <colorspace_fragment>
      }`,
    side: THREE.DoubleSide, depthWrite: false, fog: false,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  });
}
