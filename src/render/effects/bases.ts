// The ground and the air of the swarm's bases (world.bases): burnt earth that creeps outward with embers in its cracks, a glow on it and in
// the haze that marks them from afar, the brighter and higher the larger they are, the dome over a core that furnaces shut off, and the chain
// of blasts when the core dies. The pylons are units/bases.ts; both use the layout in render/bases.ts, so that each blast goes off where a
// pylon falls.
import type { Pylon } from '../bases.ts';
import type { World } from '../../sim/types.ts';
import type { HeightAt, Ev, Base, Disc } from '../types.ts';
import type { Toolkit, Uniforms } from './toolkit.ts';
import type { Combat } from './combat.ts';
import type * as Three from 'three';
import * as THREE from 'three';
import { ENEMIES, FX } from '../../config/index.ts';
import { approach, TAU } from '../../core/math.ts';
import { layoutOf } from '../bases.ts';
import { createFalter } from '../screens.ts';
import { count, emits, memo, pick, rand, rgb } from './util.ts';
import { DECAL } from './decals.ts';
import { DOME } from './domes.ts';
import { MARK } from './marks.ts';
import { FOG_PREMUL, PREMUL, withFog } from './glsl.ts';

const baseLook = FX.base, { nest: NEST } = ENEMIES, SCREEN = baseLook.screen;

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
  vec4 wide = texture2D(uNoise, vWorld * ${(1 / baseLook.creep.tile).toFixed(6)}), fine = texture2D(uNoise, vWorld * ${(3.7 / baseLook.creep.tile).toFixed(6)} + 0.31);
  float edge = vPolar.x + (wide.r - 0.5) * 0.75 + (fine.a - 0.5) * 0.22; // tongues reach out between bare patches
  float cover = (1.0 - smoothstep(0.62, 0.86, edge)) * (0.8 + 0.2 * fine.r);
  if (cover < 0.01) discard;
  float crack = 1.0 - smoothstep(0.0, 0.05, abs(fine.r - 0.5) + 0.35 * abs(wide.a - 0.5));
  float breath = 0.65 + 0.35 * sin(uTime * 0.9 + wide.r * 14.0 - vPolar.x * 6.0); // the glow wanders out from the core
  float hot = crack * uHeat * breath * (1.0 - smoothstep(0.35, 0.8, edge));
  gl_FragColor = vec4(uSoil * (0.7 + 0.6 * fine.a) * cover + uEmber * hot, cover * ${baseLook.creep.alpha.toFixed(2)});
  ${FOG_PREMUL}
}`;

/** One patch of creeping ground: a disc of rings that is laid over the terrain once a base takes it. */
function createCreep(scene: Three.Scene, uniforms: Uniforms, ground: HeightAt) {
  const { rings, spokes, lift, soil, ember, reach } = baseLook.creep, amount = (rings + 1) * (spokes + 1);
  const geometry = new THREE.BufferGeometry(), position = new THREE.BufferAttribute(new Float32Array(amount * 3), 3), polar = new Float32Array(amount * 2), index = [];
  for (let slot = 0, row = 0; slot <= rings; slot++) {
    for (let stepIndex = 0; stepIndex <= spokes; stepIndex++, row++) {
      polar[row * 2] = slot / rings;
      if (slot < rings && stepIndex < spokes) index.push(row, row + 1, row + spokes + 1, row + 1, row + spokes + 2, row + spokes + 1);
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
    lay({ x: posX, y: posY, r: radius }: Disc) {
      this.free = false;
      for (let slot = 0, row = 0; slot <= rings; slot++) {
        const distance = (slot / rings) * radius * reach;
        for (let stepIndex = 0; stepIndex <= spokes; stepIndex++, row++) {
          const angle = (stepIndex / spokes) * TAU, px = posX + Math.cos(angle) * distance, pz = posY + Math.sin(angle) * distance;
          position.setXYZ(row, px, ground(px, pz) + lift, pz);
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
export function createBaseEffects(fx: Toolkit, combat: Combat) {
  const { smokePuff, spark, sparkBurst, flash, dustRing, transient, streaks, marks, domes, decals, lights, em, ground } = fx;
  const patches = Array.from({ length: baseLook.max }, () => createCreep(fx.scene, fx.U, ground));
  type BaseState = ReturnType<typeof settle>;
  const known = new Map<number, BaseState>(); // base id -> what settle() makes
  const color = memo((css: string) => rgb(css));

  function settle(base: Base) {
    const creep = patches.find((point) => point.free) ?? null;
    creep?.lay(base);
    // t: s since its core died, torn: s since its dome tore, lamps: the tops of the masts that shine from afar
    const state = { creep, glow: baseLook.glow[base.state as keyof typeof baseLook.glow] ?? 1, t: 0, look: baseLook.sizes[base.size as keyof typeof baseLook.sizes] ?? baseLook.sizes.medium,
      falter: createFalter(base.id), torn: Infinity, lamps: [] as Pylon[] };
    if (state.look.lanterns) state.lamps = layoutOf(base).pylons.filter((pylon) => pylon.kind === 'mast');
    known.set(base.id, state);
    return state;
  }

  /** Embers and thin smoke that rise from the pit, and the light it throws into the haze. */
  function smoulder(base: Base, state: BaseState, dt: number) {
    const { x: posX, y: posY, r: radius } = base, { light, column, embers } = state.look, y0 = ground(posX, posY), hazeLook = baseLook.haze, [wx, wz] = fx.wind();
    const breath = state.glow * light * (1 + 0.1 * Math.sin(fx.now * 1.1 + base.id)), lift = fx.through(posX, y0 + hazeLook.up, posY, hazeLook.floor) * breath;
    streaks.glow(posX, y0 + hazeLook.up, posY, radius * hazeLook.size, color(hazeLook.color), hazeLook.gain * lift);
    streaks.add(posX, y0 + hazeLook.column * column, posY, posX, y0 + 30, posY, radius * hazeLook.width, color(hazeLook.color), hazeLook.columnGain * lift, 0); // fades toward its top
    marks.add(
      MARK.GLOW, posX, y0 + baseLook.creep.lift + FX.telegraph.lift, posY, 0, radius * baseLook.ground.size,
      radius * baseLook.ground.size, 0, color(hazeLook.color), baseLook.ground.gain * breath, 0, 0
    );
    for (const lamp of state.lamps) {
      if (lamp.fallAt < state.t) continue;
      const top = ground(lamp.x, lamp.y) + lamp.height;
      streaks.glow(lamp.x, top, lamp.y, lamp.height * baseLook.lantern.size, color(hazeLook.ember), baseLook.lantern.gain * state.glow * fx.through(lamp.x, top, lamp.y, hazeLook.floor));
    }
    for (let index = emits(hazeLook.embers * embers * em * state.glow * dt); index > 0; index--) {
      const angle = Math.random() * TAU, distance = radius * Math.sqrt(Math.random()) * 0.9, px = posX + Math.cos(angle) * distance, pz = posY + Math.sin(angle) * distance, py = ground(px, pz);
      spark(px, py + 4, pz, wx + rand(-12, 12), pick(hazeLook.rise), wz + rand(-12, 12), color(hazeLook.ember), 1.8, rand(2.5, 5), 1.1, 0.4, -14, 0.5, 0.04, py);
    }
    for (let index = emits(hazeLook.smoke * em * (0.3 + 0.7 * state.glow) * dt); index > 0; index--) {
      const angle = Math.random() * TAU, distance = radius * rand(0.1, 0.8), px = posX + Math.cos(angle) * distance, pz = posY + Math.sin(angle) * distance, py = ground(px, pz);
      smokePuff(px, py + 16, pz, wx * 0.6, rand(14, 30), wz * 0.6, color(hazeLook.soot), 24, rand(70, 130), rand(6, 10), 16, 0.4, 0, py, 0.35 * state.glow, null, 0.5);
    }
  }

  /** The dome over a core that is still shut off; once bared it flares up and is gone in shreds. */
  function dome({ id, x: posX, y: posY, core, lit, furnaces }: Base, state: BaseState, dt: number) {
    const shut = core?.screened;
    if (!shut && state.torn >= SCREEN.tear) return;
    const strength = state.falter(lit, furnaces.length, dt, fx.now), y0 = ground(posX, posY), radius = NEST.radius * SCREEN.r, height = NEST.height * SCREEN.h;
    if (!shut) state.torn += dt;
    const gain = shut ? strength : 1 + SCREEN.flare * Math.exp(-state.torn * 5);
    domes.add(posX, y0, posY, radius, height, color(SCREEN.color), SCREEN.gain * gain * fx.through(posX, y0 + height, posY, SCREEN.floor),
      DOME.SHIELD, id % 7, shut ? 0 : state.torn / SCREEN.tear);
  }

  /** Its last furnace is out: the dome bursts, sparks run off it on all sides. */
  function bare(ev: Ev<'coreBared'>) {
    const state = known.get(ev.id), y0 = ground(ev.x, ev.y), height = NEST.height * SCREEN.h, radius = NEST.radius * SCREEN.r;
    if (!state) return;
    state.torn = 0;
    for (let index = count(SCREEN.sparks * em, 12); index > 0; index--) {
      const angle = Math.random() * TAU, up = Math.random(), out = Math.sqrt(1 - up * up), cosine = Math.cos(angle) * out, sine = Math.sin(angle) * out;
      spark(ev.x + cosine * radius, y0 + up * height, ev.y + sine * radius, cosine * rand(60, 240), rand(-20, 160), sine * rand(60, 240), color(SCREEN.color), 2,
        rand(0.7, 1.7), 1.8, 0.5, 240, 0.8, 0.05, y0 + 0.5);
    }
    flash(ev.x, y0 + height, ev.y, radius * 1.6, color(baseLook.haze.ember), 1.4, 0.3);
    transient('shock', ev.x, ev.y, y0, SCREEN.shock, 0.8, color(SCREEN.color), 0.4);
    transient('shockDome', ev.x, ev.y, y0, SCREEN.shock * 0.7, 0.6, color(SCREEN.color));
    lights.pulse(ev.x, y0 + height, ev.y, SCREEN.color, SCREEN.light, SCREEN.reach, 0.8);
  }

  /** The chain that runs outward from the dead core: each pylon bursts at its foot as it goes, the last blast is the pit itself. */
  function collapse(base: Base, state: BaseState, dt: number) {
    const fallLook = baseLook.fall, before = state.t;
    state.t += dt;
    for (const pylon of layoutOf(base).pylons) {
      if (pylon.fallAt < before || pylon.fallAt >= state.t) continue;
      combat.explosion(pylon.x, pylon.y, Math.min(fallLook.most, pylon.height * fallLook.blast), false, 'kill', pylon.height * 0.25);
      const y0 = ground(pylon.x, pylon.y);
      flash(pylon.x, y0 + pylon.height, pylon.y, 26, color(baseLook.haze.ember), 1.6, 0.18);
      sparkBurst(pylon.x, y0 + pylon.height * 0.9, pylon.y, count(fallLook.sparks * em), 260, color(baseLook.haze.ember), 1.4, 1.8, 380, 0.05, y0);
      dustRing(pylon.x, pylon.y, y0, pylon.height * 0.7, count(fallLook.dust * em, 4), fx.blastDust(fx.surface(pylon.x, pylon.y)));
    }
    if (before < fallLook.last && state.t >= fallLook.last) {
      const y0 = ground(base.x, base.y);
      combat.explosion(base.x, base.y, base.r * fallLook.pit, true, 'kill', 20);
      dustRing(base.x, base.y, y0, base.r * 1.1, count(fallLook.dust * 3 * em, 8), fx.blastDust(fx.surface(base.x, base.y)));
      transient('shock', base.x, base.y, y0, base.r * 1.8, 0.9, color(FX.explosion.ringColor), 0.3);
      sparkBurst(base.x, y0 + 60, base.y, count(fallLook.fountain * em), 480, color(baseLook.haze.ember), 2.8, 2.4, 260, 0.06, y0, -0.1);
      lights.pulse(base.x, y0 + 120, base.y, baseLook.haze.color, 1.4, base.r * 5, 1.6);
      decals.add(base.x, base.y, base.r * 0.6, DECAL.SCORCH, fx.now);
    }
  }

  return {
    handlers: { coreBared: bare },
    draw(world: World, dt: number) {
      if (!world.bases) return;
      for (const base of world.bases) {
        const state = known.get(base.id) ?? settle(base), done = base.state === 'done';
        state.glow += ((baseLook.glow[base.state as keyof typeof baseLook.glow] ?? 1) - state.glow) * approach(done && state.t < baseLook.fall.last ? baseLook.glow.hold : baseLook.glow.ease, dt);
        if (state.creep) state.creep.heat.value = baseLook.creep.heat * state.glow * state.look.light;
        if (state.glow > 0.02) smoulder(base, state, dt);
        dome(base, state, dt);
        if (done && state.glow > 0.02) collapse(base, state, dt);
      }
    },
    dispose() { for (const patche of patches) patche.dispose(); },
  };
}
