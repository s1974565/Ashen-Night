// The ground and the air of the swarm's bases (world.bases): burnt earth that creeps outward with embers in its cracks, a glow on it and in
// the haze that marks them from afar, the brighter and higher the larger they are, the dome over a core that furnaces shut off, and the chain
// of blasts when the core dies. The pylons are units/bases.js; both use the layout in render/bases.js, so that each blast goes off where a
// pylon falls.
import * as THREE from 'three';
import { ENEMIES, FX } from '../../config/index.js';
import { approach, TAU } from '../../core/math.js';
import { layoutOf } from '../bases.js';
import { createFalter } from '../screens.js';
import { count, emits, memo, pick, rand, rgb } from './util.js';
import { DECAL } from './decals.js';
import { DOME } from './domes.js';
import { MARK } from './marks.js';
import { FOG_PREMUL, PREMUL, withFog } from './glsl.js';

const B = FX.base, { nest: NEST } = ENEMIES, SCREEN = B.screen;

const CREEP_VERT = `
attribute vec2 aPolar;
varying vec2 vPolar; varying vec2 vWorld;
#include <fog_pars_vertex>
void main() {
  vPolar = aPolar; vWorld = position.xz;
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
// aPolar: (distance as a share of the radius, 0); uHeat: how much the cracks glow
const CREEP_FRAG = `
uniform sampler2D uNoise; uniform float uTime, uHeat; uniform vec3 uSoil, uEmber;
varying vec2 vPolar; varying vec2 vWorld;
#include <fog_pars_fragment>
void main() {
  vec4 wide = texture2D(uNoise, vWorld * ${(1 / B.creep.tile).toFixed(6)}), fine = texture2D(uNoise, vWorld * ${(3.7 / B.creep.tile).toFixed(6)} + 0.31);
  float edge = vPolar.x + (wide.r - 0.5) * 0.75 + (fine.a - 0.5) * 0.22; // tongues reach out between bare patches
  float cover = (1.0 - smoothstep(0.62, 0.86, edge)) * (0.8 + 0.2 * fine.r);
  if (cover < 0.01) discard;
  float crack = 1.0 - smoothstep(0.0, 0.05, abs(fine.r - 0.5) + 0.35 * abs(wide.a - 0.5));
  float breath = 0.65 + 0.35 * sin(uTime * 0.9 + wide.r * 14.0 - vPolar.x * 6.0); // the glow wanders out from the core
  float hot = crack * uHeat * breath * (1.0 - smoothstep(0.35, 0.8, edge));
  gl_FragColor = vec4(uSoil * (0.7 + 0.6 * fine.a) * cover + uEmber * hot, cover * ${B.creep.alpha.toFixed(2)});
  ${FOG_PREMUL}
}`;

/** One patch of creeping ground: a disc of rings that is laid over the terrain once a base takes it. */
function createCreep(scene, uniforms, ground) {
  const { rings, spokes, lift, soil, ember, reach } = B.creep, n = (rings + 1) * (spokes + 1);
  const geometry = new THREE.BufferGeometry(), position = new THREE.BufferAttribute(new Float32Array(n * 3), 3), polar = new Float32Array(n * 2), index = [];
  for (let i = 0, v = 0; i <= rings; i++) {
    for (let j = 0; j <= spokes; j++, v++) {
      polar[v * 2] = i / rings;
      if (i < rings && j < spokes) index.push(v, v + 1, v + spokes + 1, v + 1, v + spokes + 2, v + spokes + 1);
    }
  }
  geometry.setAttribute('position', position);
  geometry.setAttribute('aPolar', new THREE.BufferAttribute(polar, 2));
  geometry.setIndex(index);
  const heat = { value: 0 };
  const material = new THREE.ShaderMaterial({
    uniforms: withFog({ uNoise: uniforms.uNoise, uTime: uniforms.uTime, uHeat: heat, uSoil: { value: new THREE.Color(soil) },
      uEmber: { value: new THREE.Color(ember) } }),
    vertexShader: CREEP_VERT, fragmentShader: CREEP_FRAG, fog: true, ...PREMUL, toneMapped: true, polygonOffset: true,
    polygonOffsetFactor: -1, polygonOffsetUnits: -2,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.visible = false;
  mesh.renderOrder = -1; // under decals and marks
  scene.add(mesh);
  return {
    heat, free: true,
    lay({ x, y, r }) {
      this.free = false;
      for (let i = 0, v = 0; i <= rings; i++) {
        const d = (i / rings) * r * reach;
        for (let j = 0; j <= spokes; j++, v++) {
          const a = (j / spokes) * TAU, px = x + Math.cos(a) * d, pz = y + Math.sin(a) * d;
          position.setXYZ(v, px, ground(px, pz) + lift, pz);
        }
      }
      position.needsUpdate = true;
      geometry.computeBoundingSphere();
      mesh.visible = true;
    },
    dispose() { scene.remove(mesh); geometry.dispose(); material.dispose(); },
  };
}

/** The bases' effects on the shared toolkit; combat: the combat effects (for blasts). Returns {handlers, draw(world, dt), dispose}. */
export function createBaseEffects(fx, combat) {
  const { smokePuff, spark, sparkBurst, flash, dustRing, transient, streaks, marks, domes, decals, lights, em, ground } = fx;
  const patches = Array.from({ length: B.max }, () => createCreep(fx.scene, fx.U, ground));
  const known = new Map(); // base id -> what settle() makes
  const color = memo((css) => rgb(css));

  function settle(base) {
    const creep = patches.find((p) => p.free) ?? null;
    creep?.lay(base);
    // t: s since its core died, torn: s since its dome tore, lamps: the tops of the masts that shine from afar
    const s = { creep, glow: B.glow[base.state] ?? 1, t: 0, look: B.sizes[base.size] ?? B.sizes.medium,
      falter: createFalter(base.id), torn: Infinity, lamps: [] };
    if (s.look.lanterns) s.lamps = layoutOf(base).pylons.filter((p) => p.kind === 'mast');
    known.set(base.id, s);
    return s;
  }

  /** Embers and thin smoke that rise from the pit, and the light it throws into the haze. */
  function smoulder(base, s, dt) {
    const { x, y, r } = base, { light, column, embers } = s.look, y0 = ground(x, y), H = B.haze, [wx, wz] = fx.wind();
    const breath = s.glow * light * (1 + 0.1 * Math.sin(fx.now * 1.1 + base.id)), lift = fx.through(x, y0 + H.up, y, H.floor) * breath;
    streaks.glow(x, y0 + H.up, y, r * H.size, color(H.color), H.gain * lift);
    streaks.add(x, y0 + H.column * column, y, x, y0 + 30, y, r * H.width, color(H.color), H.columnGain * lift, 0); // fades toward its top
    marks.add(MARK.GLOW, x, y0 + B.creep.lift + FX.telegraph.lift, y, 0, r * B.ground.size, r * B.ground.size, 0, color(H.color), B.ground.gain * breath, 0, 0);
    for (const p of s.lamps) {
      if (p.fallAt < s.t) continue;
      const top = ground(p.x, p.y) + p.height;
      streaks.glow(p.x, top, p.y, p.height * B.lantern.size, color(H.ember), B.lantern.gain * s.glow * fx.through(p.x, top, p.y, H.floor));
    }
    for (let i = emits(H.embers * embers * em * s.glow * dt); i > 0; i--) {
      const a = Math.random() * TAU, d = r * Math.sqrt(Math.random()) * 0.9, px = x + Math.cos(a) * d, pz = y + Math.sin(a) * d, py = ground(px, pz);
      spark(px, py + 4, pz, wx + rand(-12, 12), pick(H.rise), wz + rand(-12, 12), color(H.ember), 1.8, rand(2.5, 5), 1.1, 0.4, -14, 0.5, 0.04, py);
    }
    for (let i = emits(H.smoke * em * (0.3 + 0.7 * s.glow) * dt); i > 0; i--) {
      const a = Math.random() * TAU, d = r * rand(0.1, 0.8), px = x + Math.cos(a) * d, pz = y + Math.sin(a) * d, py = ground(px, pz);
      smokePuff(px, py + 16, pz, wx * 0.6, rand(14, 30), wz * 0.6, color(H.soot), 24, rand(70, 130), rand(6, 10), 16, 0.4, 0, py, 0.35 * s.glow, null, 0.5);
    }
  }

  /** The dome over a core that is still shut off; once bared it flares up and is gone in shreds. */
  function dome({ id, x, y, core, lit, furnaces }, s, dt) {
    const shut = core?.screened;
    if (!shut && s.torn >= SCREEN.tear) return;
    const strength = s.falter(lit, furnaces.length, dt, fx.now), y0 = ground(x, y), r = NEST.radius * SCREEN.r, h = NEST.height * SCREEN.h;
    if (!shut) s.torn += dt;
    const k = shut ? strength : 1 + SCREEN.flare * Math.exp(-s.torn * 5);
    domes.add(x, y0, y, r, h, color(SCREEN.color), SCREEN.gain * k * fx.through(x, y0 + h, y, SCREEN.floor),
      DOME.SHIELD, id % 7, shut ? 0 : s.torn / SCREEN.tear);
  }

  /** Its last furnace is out: the dome bursts, sparks run off it on all sides. */
  function bare(ev) {
    const s = known.get(ev.id), y0 = ground(ev.x, ev.y), h = NEST.height * SCREEN.h, r = NEST.radius * SCREEN.r;
    if (!s) return;
    s.torn = 0;
    for (let i = count(SCREEN.sparks * em, 12); i > 0; i--) {
      const a = Math.random() * TAU, up = Math.random(), out = Math.sqrt(1 - up * up), c = Math.cos(a) * out, d = Math.sin(a) * out;
      spark(ev.x + c * r, y0 + up * h, ev.y + d * r, c * rand(60, 240), rand(-20, 160), d * rand(60, 240), color(SCREEN.color), 2,
        rand(0.7, 1.7), 1.8, 0.5, 240, 0.8, 0.05, y0 + 0.5);
    }
    flash(ev.x, y0 + h, ev.y, r * 1.6, color(B.haze.ember), 1.4, 0.3);
    transient('shock', ev.x, ev.y, y0, SCREEN.shock, 0.8, color(SCREEN.color), 0.4);
    transient('shockDome', ev.x, ev.y, y0, SCREEN.shock * 0.7, 0.6, color(SCREEN.color));
    lights.pulse(ev.x, y0 + h, ev.y, SCREEN.color, SCREEN.light, SCREEN.reach, 0.8);
  }

  /** The chain that runs outward from the dead core: each pylon bursts at its foot as it goes, the last blast is the pit itself. */
  function collapse(base, s, dt) {
    const F = B.fall, before = s.t;
    s.t += dt;
    for (const p of layoutOf(base).pylons) {
      if (p.fallAt < before || p.fallAt >= s.t) continue;
      combat.explosion(p.x, p.y, Math.min(F.most, p.height * F.blast), false, 'kill', p.height * 0.25);
      const y0 = ground(p.x, p.y);
      flash(p.x, y0 + p.height, p.y, 26, color(B.haze.ember), 1.6, 0.18);
      sparkBurst(p.x, y0 + p.height * 0.9, p.y, count(F.sparks * em), 260, color(B.haze.ember), 1.4, 1.8, 380, 0.05, y0);
      dustRing(p.x, p.y, y0, p.height * 0.7, count(F.dust * em, 4), fx.blastDust(fx.surface(p.x, p.y)));
    }
    if (before < F.last && s.t >= F.last) {
      const y0 = ground(base.x, base.y);
      combat.explosion(base.x, base.y, base.r * F.pit, true, 'kill', 20);
      dustRing(base.x, base.y, y0, base.r * 1.1, count(F.dust * 3 * em, 8), fx.blastDust(fx.surface(base.x, base.y)));
      transient('shock', base.x, base.y, y0, base.r * 1.8, 0.9, color(FX.explosion.ringColor), 0.3);
      sparkBurst(base.x, y0 + 60, base.y, count(F.fountain * em), 480, color(B.haze.ember), 2.8, 2.4, 260, 0.06, y0, -0.1);
      lights.pulse(base.x, y0 + 120, base.y, B.haze.color, 1.4, base.r * 5, 1.6);
      decals.add(base.x, fx.discGround(base.x, base.y, base.r * 0.6) + FX.decal.lift, base.y, base.r * 0.6, DECAL.SCORCH, fx.now);
    }
  }

  return {
    handlers: { coreBared: bare },
    draw(w, dt) {
      if (!w.bases) return;
      for (const base of w.bases) {
        const s = known.get(base.id) ?? settle(base), done = base.state === 'done';
        s.glow += ((B.glow[base.state] ?? 1) - s.glow) * approach(done && s.t < B.fall.last ? B.glow.hold : B.glow.ease, dt);
        if (s.creep) s.creep.heat.value = B.creep.heat * s.glow * s.look.light;
        if (s.glow > 0.02) smoulder(base, s, dt);
        dome(base, s, dt);
        if (done && s.glow > 0.02) collapse(base, s, dt);
      }
    },
    dispose() { for (const p of patches) p.dispose(); },
  };
}
