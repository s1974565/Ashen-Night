// 등대 over the battlefield: its hull lit by the sky's key light and its own lamp, veiled by the air of the map's weather, lights that
// glow through any of it, and the two slowly turning beams of the lamp. It stands at a fixed place of the arena (core/ship.js), and overhead
// while the player's machine lets go of it.
import { OPENING, RENDER, SHIP } from '../../config/index.js';
import { clamp, lerp } from '../../core/math.js';
import { shipAt, shipOver } from '../../core/ship.js';
import { buildShipModel, shipLights } from '../models.js';
import { mergeParts } from '../models/kit.js';
import { SKY_NOISE } from './noise.js';

const L = SHIP.look, LAMP = SHIP.ports.lamp[0];
const vec3 = (v) => `vec3(${v.map((x) => x.toFixed(3)).join(', ')})`;
const f3 = (x) => x.toFixed(3);

/**
 * Hull in ship space. It is drawn twice with the same program, depth first and then colour, so that a half-veiled hull never shows
 * its own far side; its alpha lets the real sky behind it through, which is what haze does to something far away.
 */
function hullMaterial(THREE, uniforms) {
  const { light: G, panel: P, wisps: W } = L;
  const guns = SHIP.ports.guns, blastAt = guns[guns.length >> 1];
  return new THREE.ShaderMaterial({
    defines: { OCT: 3 }, uniforms, vertexColors: true, transparent: true, fog: false,
    vertexShader: `varying vec3 vN; varying vec3 vP; varying vec3 vCol;
      void main() { vN = normal; vP = position; vCol = color; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform vec3 keyDir, keyCol, skyCol, groundCol, lampCol, blastCol, eye;
      uniform float clarity, cover, time, blast, lamp;
      varying vec3 vN; varying vec3 vP; varying vec3 vCol;
      ${SKY_NOISE}
      vec3 unit(vec3 v) { return v * inversesqrt(max(dot(v, v), 1e-8)); }
      vec3 glowFrom(vec3 at, float reach, vec3 n) {
        vec3 to = at - vP;
        float d2 = dot(to, to) / (reach * reach);
        return vec3(max(dot(n, unit(to)), 0.0) / (1.0 + d2 * d2));
      }
      void main() {
        vec3 n = unit(vN), v = unit(eye - vP);
        // plating: every plate a little lighter or darker, dark seams between them
        vec2 q = vec2(vP.x, vP.y + vP.z) / vec2(${P.size.map(f3).join(', ')}), seam = step(fract(q), vec2(${f3(P.seam)}));
        vec3 albedo = vCol * (1.0 + ${f3(P.vary)} * (skyHash(floor(q)) - 0.5)) * (1.0 - 0.5 * max(seam.x, seam.y));
        vec3 light = keyCol * max(dot(n, keyDir), 0.0) * ${f3(G.key)} + mix(groundCol * ${f3(G.ground)}, skyCol * ${f3(G.sky)}, n.y * 0.5 + 0.5);
        light += lampCol * glowFrom(${vec3(LAMP)}, ${f3(G.lampReach)}, n) * ${f3(G.lamp)} * lamp;
        light += blastCol * glowFrom(${vec3([blastAt[0], blastAt[1] - 60, blastAt[2] + 60])}, ${f3(G.blastReach)}, n) * ${f3(G.blast)} * blast;
        float edge = 1.0 - max(dot(n, v), 0.0);
        vec3 c = albedo * light + keyCol * pow(edge, 4.0) * max(dot(n, keyDir) + 0.3, 0.0) * ${f3(G.rim * 0.1)};
        float cloud = smoothstep(${f3(W.from)}, ${f3(W.from + W.soft)}, skyFbm(vP.xy * ${W.scale.toFixed(5)} + vec2(time * ${W.speed.toFixed(4)}, 3.0)));
        gl_FragColor = vec4(c, clarity * (1.0 - cloud * cover * ${f3(W.most)}));
        #include <colorspace_fragment>
      }`,
  });
}

/** Lamp, ports and strips of the ship: their light carries through haze better than the hull does. */
const glowMaterial = (THREE, uniforms) => new THREE.ShaderMaterial({
  uniforms, vertexColors: true, transparent: true, depthWrite: false, fog: false,
  vertexShader: 'varying vec3 vCol; void main() { vCol = color; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: 'uniform float clarity; varying vec3 vCol; '
    + 'void main() { gl_FragColor = vec4(vCol, sqrt(clamp(clarity, 0.0, 1.0)));\n#include <colorspace_fragment>\n}',
});

/** Position lights and the lamp's flare as points that never get smaller than a few pixels; haze spreads them into soft discs. */
function lightMaterial(THREE, uniforms) {
  const B = L.beacons;
  return new THREE.ShaderMaterial({
    uniforms, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    vertexShader: `attribute vec3 blink; uniform float time, haze, focal, pixels, lamp, flare; varying vec3 vCol;
      void main() {
        bool isLamp = blink.y < 0.0;
        float on = blink.y > 0.0 ? mix(${f3(B.dim)}, 1.0, step(fract(time * blink.y + blink.z), ${f3(B.blinkOn)})) : 1.0;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        float px = blink.x * focal / max(gl_Position.w, 1.0) * (1.0 + haze * ${f3(B.haze)}) * (isLamp ? 1.0 + flare : 1.0);
        float least = ${f3(B.minPx)} * pixels;
        gl_PointSize = max(px, least);
        vCol = color * ${f3(B.gain)} * on * (isLamp ? lamp + flare : 1.0) * mix(1.0, clamp(px / least, 0.0, 1.0), 0.5);
      }`,
    fragmentShader: `varying vec3 vCol;
      void main() {
        float r = clamp(length(gl_PointCoord * 2.0 - 1.0), 0.0, 1.0), soft = 1.0 - r;
        gl_FragColor = vec4(vCol * (soft * soft * soft * 0.5 + 1.0 - smoothstep(0.12, 0.38, r)), 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

/** The lamp's beams: brightest at the lamp, soft at their edges, thicker the more there is in the air to light up. */
function beamMaterial(THREE, uniforms) {
  const B = L.lamp;
  return new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
    vertexShader: `varying vec3 vN; varying vec3 vV; varying float vT;
      void main() {
        vec4 at = modelViewMatrix * vec4(position, 1.0);
        vN = normalMatrix * normal; vV = -at.xyz; vT = length(position) / ${f3(B.length)};
        gl_Position = projectionMatrix * at;
      }`,
    fragmentShader: `uniform vec3 lampCol; uniform float haze, lamp; varying vec3 vN; varying vec3 vV; varying float vT;
      void main() {
        float facing = abs(dot(vN, vV)) * inversesqrt(max(dot(vN, vN) * dot(vV, vV), 1e-8)), away = clamp(1.0 - vT, 0.0, 1.0);
        gl_FragColor = vec4(lampCol * facing * facing * away * away * lamp * (${f3(B.gain)} + ${f3(B.haze)} * haze), 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

/** Two cones back to back from the origin along ±X, tilted down. */
function* beamGeometry(THREE) {
  const { length, radius, tilt } = L.lamp;
  return yield* mergeParts([0, Math.PI].map((turn) => new THREE.CylinderGeometry(radius[1], radius[0], length, 20, 6, true).toNonIndexed()
    .translate(0, length / 2, 0).rotateZ(-Math.PI / 2 - tilt).rotateY(turn)));
}

function lightGeometry(THREE) {
  const lights = [[...LAMP, L.lampGlow, 'lamp', -1, 0], ...shipLights()], color = new THREE.Color();
  const geometry = new THREE.BufferGeometry();
  const set = (name, of) => geometry.setAttribute(name, new THREE.Float32BufferAttribute(lights.flatMap(of), 3));
  set('position', ([x, y, z]) => [x, y, z]);
  set('blink', ([, , , size, , rate, late]) => [size, rate, late]);
  set('color', ([, , , , name]) => color.set(L.beacons[name]).toArray());
  return geometry;
}

/**
 * Made once per renderer: { group, build() (steps, once), setLook(look, arena), update(camera, time, flash), dispose() }.
 * ctx.env.ship = { fire, charge, berth } is what the effects make of it: gun flashes on its belly and the lamp feeding the sunlance, 0..1.
 */
export function createShip(ctx) {
  const { THREE, env } = ctx;
  const group = new THREE.Group(), beams = new THREE.Group();
  group.name = 'ship';
  beams.position.fromArray(LAMP);
  const c3 = (hex = 0) => ({ value: new THREE.Color(hex) }), num = (value = 0) => ({ value });
  const u = {
    keyDir: { value: new THREE.Vector3(0, 1, 0) }, eye: { value: new THREE.Vector3() }, keyCol: c3(), skyCol: c3(), groundCol: c3(),
    lampCol: c3(L.palette.lamp), blastCol: c3(L.palette.glow), clarity: num(1), cover: num(), haze: num(), time: num(), blast: num(),
    lamp: num(1), flare: num(), focal: num(500), pixels: num(1),
  };
  const up = new THREE.Vector3(0, 1, 0), away = new THREE.Vector3(), size = new THREE.Vector2();
  const at = { x: 0, y: 0, z: 0, yaw: 0 }; // where it is drawn
  let place = null, clarity = 1, cloudy = 0;

  return {
    group,
    * build() {
      if (group.children.length) return;
      const model = yield* buildShipModel();
      const hull = hullMaterial(THREE, u), depth = hull.clone();
      hull.depthWrite = depth.colorWrite = false;
      const parts = [
        new THREE.Mesh(model.body, depth), new THREE.Mesh(model.body, hull), new THREE.Mesh(model.glow, glowMaterial(THREE, u)),
        new THREE.Mesh(yield* beamGeometry(THREE), beamMaterial(THREE, u)), new THREE.Points(lightGeometry(THREE), lightMaterial(THREE, u)),
      ];
      parts.forEach((part, i) => {
        part.renderOrder = -7 + i * 0.1;
        part.frustumCulled = false;
        (i === 3 ? beams : group).add(part);
      });
      group.add(beams);
    },
    setLook(look, arena) {
      const C = L.clarity, thick = look.fogDensity / RENDER.fog.density - 1;
      place = shipOver(arena);
      clarity = clamp(C.most * Math.exp(-C.fog * Math.max(0, thick)) * (1 - C.cloud * look.cloudy), C.least, C.most);
      cloudy = look.cloudy;
    },
    update(camera, time, flash) {
      if (!place) return;
      const { period, flare: [strength, sharp], charge } = L.lamp;
      const { berth } = env.ship;
      shipAt(place, berth, at);
      group.rotation.y = at.yaw;
      u.clarity.value = lerp(clarity, OPENING.berth.clarity, berth.k);
      u.haze.value = 1 - Math.min(1, u.clarity.value / L.clarity.most);
      u.cover.value = cloudy * (1 - berth.k);
      // beyond the far plane it is drawn nearer and smaller, which looks the same
      away.set(at.x, at.y, at.z).sub(camera.position);
      const scale = Math.min(1, (camera.far * L.far) / away.length());
      group.position.copy(camera.position).addScaledVector(away, scale);
      group.scale.setScalar(scale * SHIP.scale);
      u.eye.value.copy(away).negate().applyAxisAngle(up, -at.yaw).divideScalar(SHIP.scale);
      u.keyDir.value.copy(env.keyDir).applyAxisAngle(up, -at.yaw);
      // the scene's lights as they are now, not the look's: a dawn dims the key light to nothing before it moves to the east
      const { key, hemi, fill } = env.lights, sky = fill.sky * L.light.fill;
      u.keyCol.value.copy(key.color).multiplyScalar(key.intensity * (1 + flash.light));
      u.skyCol.value.copy(hemi.color).multiplyScalar(sky);
      u.groundCol.value.copy(hemi.groundColor).multiplyScalar(sky);
      u.time.value = time;
      u.blast.value = env.ship.fire;
      u.lamp.value = 1 + env.ship.charge * charge;
      beams.rotation.y = (time / period) * Math.PI * 2;
      // a beam that sweeps across the viewer: the lamp flares up
      const toward = Math.abs(Math.cos(beams.rotation.y + Math.atan2(u.eye.value.z, u.eye.value.x)));
      u.flare.value = strength * toward ** sharp;
      ctx.renderer.getDrawingBufferSize(size);
      u.pixels.value = ctx.renderer.getPixelRatio();
      u.focal.value = (group.scale.x * size.y) / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
    },
  };
}
