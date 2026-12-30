// The ash over the canyon of the nests (map.pall, config/ashpall.js): one haze from the floor of the valley up to where it ends. The haze that every material shares draws it (sky/haze.js, hzLid);
// this says how thick it is where the eye is, and what of the city, the stars and the ship comes through it. For an eye over it it also has a face: soft billows in the haze's own
// colour, with the ship's lamp wandering over them. They are gone long before the eye comes down to them.
import { ASHPALL } from '../../config/index.js';
import { ashAt, ashBetween, ashOver, throughAsh } from '../../core/ashpall.js';
import { lerp, smoothstep } from '../../core/math.js';
import { valueNoise } from '../../core/noise.js';
import { HAZE, f4 } from './haze.js';
import { SKY_NOISE } from './noise.js';

const { low: LOW, top: TOP, sea: SEA, ship: SHIP, murk: MURK } = ASHPALL;

/** A disc around the eye whose rings stand closer the nearer they are. */
function disc(THREE) {
  const { rings, spokes } = SEA, at = [0, 0, 0], index = [];
  for (let r = 1; r <= rings; r++) for (let s = 0; s < spokes; s++) {
    const a = (s / spokes) * Math.PI * 2, d = (r / rings) ** 2.4;
    at.push(Math.cos(a) * d, 0, Math.sin(a) * d);
    const row = 1 + (r - 1) * spokes, next = (s + 1) % spokes;
    if (r === 1) index.push(0, row + next, row + s);
    else index.push(row + s - spokes, row + next, row + s, row + s - spokes, row + next - spokes, row + next);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setIndex(index);
  return g;
}

function seaMaterial(THREE) {
  const c = (hex) => ({ value: new THREE.Color(hex) });
  return new THREE.ShaderMaterial({
    defines: { OCT: 4 }, fog: true, side: THREE.DoubleSide,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      time: { value: 0 }, eye: { value: new THREE.Vector3() }, shown: { value: 0 }, keyDir: { value: new THREE.Vector3(0, 1, 0) },
      lampCol: c(SEA.lamp.color), lamp: { value: new THREE.Vector4(0, 0, SEA.lamp.r, 0) },
    }]),
    vertexShader: `uniform vec3 eye; uniform float time; varying vec2 vAt;
      #include <fog_pars_vertex>
      ${SKY_NOISE}
      float swell(vec2 p) { return skyFbm(p / ${f4(SEA.scale)} + vec2(${f4(SEA.drift[0] / SEA.scale)}, ${f4(SEA.drift[1] / SEA.scale)}) * time); }
      void main() {
        vec3 p = position * ${f4(SEA.reach)} + vec3(eye.x, 0.0, eye.z);
        vAt = p.xz;
        p.y = ${f4(SEA.level)} + (swell(p.xz) - 0.5) * ${f4(SEA.billow)};
        p.y += (eye.y - p.y) * ${f4(SEA.rim)} * pow(length(position), 4.0); // so that no land shows between its end and the sky
        vec4 mvPosition = viewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        gl_Position.z = min(gl_Position.z, gl_Position.w * 0.99999); // it goes on beyond the far plane
        #include <fog_vertex>
      }`,
    fragmentShader: `uniform vec3 keyDir, lampCol; uniform vec4 lamp; uniform float time, shown; varying vec2 vAt;
      #include <fog_pars_fragment>
      ${SKY_NOISE}
      float puff(vec2 p) {
        vec2 q = p / ${f4(SEA.scale)} + vec2(${f4(SEA.drift[0] / SEA.scale)}, ${f4(SEA.drift[1] / SEA.scale)}) * time;
        float wide = skyFbm(q), c = skyFbm(q * 3.1 + vec2(wide * 1.7, time * 0.012)) * 2.0 - 1.0;
        return wide * 0.8 + (1.0 - c * c) * 0.2; // rounded heads that run into one another
      }
      void main() {
        const float e = ${f4(SEA.scale * 0.08)};
        float away = length(vFogRay), h = puff(vAt), hx = puff(vAt + vec2(e, 0.0)), hz = puff(vAt + vec2(0.0, e));
        vec3 n = normalize(vec3((h - hx) * ${f4(SEA.billow * 2.2)}, e, (h - hz) * ${f4(SEA.billow * 2.2)}));
        vec3 air = ashHaze(vFogRay / max(away, 1.0), fogColor);
        float crest = smoothstep(0.3, 0.8, h), plain = shown * exp(-away / ${f4(SEA.far)});
        float relief = (dot(n, keyDir) - keyDir.y) * 1.4 + (crest - 0.5) * 0.6; // about 0 in the mean
        vec2 off = (vAt - lamp.xy) / lamp.z;
        float glow = exp(-dot(off, off) * 1.2) * lamp.w * (0.35 + 1.1 * crest);
        vec3 c = air * (1.0 + ${f4(SEA.relief)} * plain * clamp(relief, -1.0, 1.0)) + lampCol * glow * shown;
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

/**
 * Made once per renderer: { group, arm(map, usual fog density) once per map, tint(look), update(camera, time, usual fog density) -> its mean density from the eye down to the ground, which is what everything without a haze of its own fades by;
 * lid: what lies straight over the eye, as sky/dome.js takes it (0: nothing); far: share of the city's light that reaches the eye; ship(eye, at, time): what of the ship at a place does, or null }.
 */
export function createAshPall(ctx) {
  const { THREE, env } = ctx, group = new THREE.Group(), material = seaMaterial(THREE), u = material.uniforms;
  const mesh = new THREE.Mesh(disc(THREE), material), L = SEA.lamp, seen = {};
  let on = false, mid = [0, 0], density = 0;
  mesh.frustumCulled = false;
  mesh.name = group.name = 'ashpall';
  group.add(mesh);
  group.visible = false;
  return {
    group, on: false, lid: 0, far: 1,
    arm(map, usual) {
      this.on = on = !!map.pall;
      group.visible = on; // so that its program is linked with the others while the battle loads
      mid = map.anchors?.player ?? mid;
      this.lid = on ? ashOver(0) * usual : 0;
      this.far = on ? 0 : 1;
      HAZE.hzMurk.value.x = 0;
      Object.assign(HAZE.hzLid.value, { x: LOW, y: TOP, z: 0, w: 1 });
    },
    tint(look) { u.keyDir.value.set(...look.key.dir); },
    update(camera, time, usual) {
      if (!on) return usual;
      const { x, y, z } = camera.position, below = ashBetween(0, y);
      density = usual;
      this.lid = ashOver(y) * usual;
      this.far = throughAsh(ashAt(y) * ASHPALL.city, usual);
      HAZE.hzMurk.value.x = MURK.share * smoothstep(...MURK.from, y) * (1 - this.far);
      Object.assign(HAZE.hzLid.value, { z: usual, w: below });
      const shown = u.shown.value = smoothstep(...SEA.from, y - SEA.level);
      mesh.visible = shown > 0;
      if (shown) {
        u.eye.value.set(x, y, z);
        u.time.value = time;
        const a = time * L.rate[0], b = time * L.rate[1], { berth } = env.ship, ahead = berth.over ? 1 : 0;
        // it searches the sea ahead of the bow, where the player hangs and looks
        u.lamp.value.set(mid[0] + Math.cos(berth.yaw) * L.ahead + Math.sin(a * 2 + 0.6) * L.wander, mid[1] - Math.sin(berth.yaw) * L.ahead + Math.sin(b * 2) * L.wander, L.r, L.gain * ahead);
      }
      return usual * below;
    },
    /** through: share of it that shows as ever; shadow, lamp: what is left of its hull and of its lamp where nothing does, as thicker and thinner ash drifts by. */
    ship(eye, at, time) {
      if (!on) return null;
      const drift = (seed) => smoothstep(0.25, 0.75, valueNoise(time / SHIP.time, seed));
      seen.through = throughAsh(ashBetween(eye.y, at.y) * Math.hypot(at.x - eye.x, at.y - eye.y, at.z - eye.z), density);
      seen.shadow = lerp(...SHIP.shadow, drift(3));
      seen.lamp = lerp(...SHIP.lamp, drift(8));
      return seen;
    },
    dispose() { mesh.geometry.dispose(); material.dispose(); },
  };
}
