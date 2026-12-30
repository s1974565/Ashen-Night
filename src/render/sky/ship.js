// 등대, or another ship of its kind, over the battlefield: its hull lit by the sky's key light and its own lamp, veiled by the air of the map's weather, lights that
// glow through any of it, and the two slowly turning beams of the lamp. It stands at a fixed place of the arena (core/ship.js), and overhead
// while the player's machine lets go of it. What one design has other than the next goes in as uniforms, so that all ships share their programs.
import { ASHPALL, OPENING, RENDER, SHIP } from '../../config/index.js';
import { clamp, lerp } from '../../core/math.js';
import { aboard, shipAt } from '../../core/ship.js';
import { buildShipModel, shipLights } from '../models.js';
import { mergeParts } from '../../models/kit.js';
import { SKY_NOISE } from './noise.js';

const L = SHIP.look, G = SHIP.guns, J = SHIP.jump, GUNS = G.mounts.length + 1, WASHES = 4;
const f3 = (x) => x.toFixed(3), SPREAD = ASHPALL.ship.spread;

const TAU = Math.PI * 2;

/**
 * Moves the parts of the ship that move. aShip: x: 1 turns with the lamp; y: on turret y (the last is the rail gun),
 * and then z: what of it: 0 only turns, 1 and 2 are its barrels, thrown back by a shot, 3 is what else lifts with them.
 */
const POSED = `attribute vec4 aShip;
  uniform float spin; uniform vec4 guns[${GUNS}]; uniform vec3 mounts[${GUNS}], lampAt;
  void turn(inout vec2 v, float a) { float c = cos(a), s = sin(a); v = vec2(v.x * c + v.y * s, v.y * c - v.x * s); }
  void pose(inout vec3 p, inout vec3 n) {
    if (aShip.y > 0.5) {
      int i = int(aShip.y - 0.5);
      vec4 gun = guns[i];
      p -= mounts[i];
      if (aShip.z > 0.5) {
        p.z -= ${f3(G.recoil)} * (aShip.z < 1.5 ? gun.z : aShip.z < 2.5 ? gun.w : 0.0);
        turn(p.zy, gun.y); turn(n.zy, gun.y);
      }
      turn(p.xz, gun.x); turn(n.xz, gun.x);
      p += mounts[i];
    } else if (aShip.x > 0.5) {
      p.x -= lampAt.x;
      turn(p.xz, spin); turn(n.xz, spin);
      p.x += lampAt.x;
    }
  }`;

/**
 * Hull in ship space. It is drawn twice with the same program, depth first and then colour, so that a half-veiled hull never shows
 * its own far side; its alpha lets the real sky behind it through, which is what haze does to something far away.
 * aShip.w: 1 on walls with rooms behind them, whose windows are drawn here, 2 on open machinery.
 */
function hullMaterial(THREE, uniforms) {
  const { light: L1, panel: P, wisps: W, windows: O } = L, pane = new THREE.Color(O.color).multiplyScalar(O.gain).toArray();
  return new THREE.ShaderMaterial({
    defines: { OCT: 3 }, uniforms, vertexColors: true, transparent: true, fog: false,
    vertexShader: `varying vec3 vN; varying vec3 vP; varying vec3 vCol; varying vec4 vPlate;
      ${POSED}
      void main() {
        vCol = color; vPlate = vec4(abs(normal.x) > abs(normal.z) ? position.z : position.x, position.y + (abs(normal.y) > 0.7 ? position.z : 0.0), aShip.w, normal.y);
        vP = position; vN = normal;
        pose(vP, vN);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(vP, 1.0);
      }`,
    fragmentShader: `uniform vec3 keyDir, keyCol, skyCol, groundCol, lampCol, blastCol, bayCol, washCol, eye, lampAt, blastAt, bayAt; uniform vec4 washes[${WASHES}];
      uniform float clarity, cover, time, blast, lamp, soft;
      varying vec3 vN; varying vec3 vP; varying vec3 vCol; varying vec4 vPlate;
      ${SKY_NOISE}
      vec3 unit(vec3 v) { return v * inversesqrt(max(dot(v, v), 1e-8)); }
      vec3 glowFrom(vec3 at, float reach, vec3 n) {
        vec3 to = at - vP;
        float d2 = dot(to, to) / (reach * reach);
        return vec3(max(dot(n, unit(to)), 0.0) / (1.0 + d2 * d2));
      }
      void main() {
        vec3 n = unit(vN), v = unit(eye - vP);
        // plating: every plate a little lighter or darker, dark seams between them, both gone where a plate is smaller than a pixel
        vec2 q = vPlate.xy / vec2(${P.size.map(f3).join(', ')}), wide = fwidth(q);
        q.x += 0.7 * skyHash(vec2(floor(q.y), 5.0));
        float part = skyHash(floor(q) + 11.0); // some plates are halved, some doubled
        if (part < 0.3) q.x *= 2.0; else if (part < 0.5) q.y *= 2.0;
        vec2 seam = step(fract(q), vec2(${f3(P.seam)}, ${f3(P.seam * P.size[0] / P.size[1])}) + wide * 0.5);
        float near = 1.0 - smoothstep(0.25, 0.8, max(wide.x, wide.y));
        vec3 albedo = vCol * (1.0 + near * (${f3(P.vary)} * (skyHash(floor(q)) - 0.5))) * (1.0 - 0.24 * near * max(seam.x, seam.y));
        float sparks = 0.0;
        if (vPlate.z > 1.5) { // machinery between the plates: many small parts, a lamp here and there
          vec2 g = vPlate.xy / ${f3(L.works)}, tiny = fwidth(g), part = floor(g * vec2(0.4, 1.0));
          float sharp = 1.0 - smoothstep(0.4, 1.4, max(tiny.x, tiny.y)), r = skyHash(part);
          albedo = vCol * mix(1.0, 0.45 + 1.5 * r * r, sharp);
          sparks = mix(0.012, step(0.985, skyHash(floor(g) + 3.0)), sharp);
        }
        vec3 light = keyCol * max(dot(n, keyDir), 0.0) * ${f3(L1.key)} + mix(groundCol * ${f3(L1.ground)}, skyCol * ${f3(L1.sky)}, n.y * 0.5 + 0.5);
        light += lampCol * glowFrom(lampAt, ${f3(L1.lampReach)}, n) * ${f3(L1.lamp)} * lamp;
        light += blastCol * glowFrom(blastAt, ${f3(L1.blastReach)}, n) * ${f3(L1.blast)} * blast;
        light += bayCol * glowFrom(bayAt, ${f3(L1.bayReach)}, n) * ${f3(L1.bay)};
        for (int i = 0; i < ${WASHES}; i++) light += washCol * glowFrom(washes[i].xyz, washes[i].w, n) * ${f3(L1.wash)};
        float edge = 1.0 - max(dot(n, v), 0.0);
        vec3 c = albedo * light + keyCol * pow(edge, 4.0) * max(dot(n, keyDir) + 0.3, 0.0) * ${f3(L1.rim * 0.1)};
        c += vec3(${pane.map(f3).join(', ')}) * sparks;
        if (vPlate.z > 0.5 && vPlate.z < 1.5 && abs(vPlate.w) < 0.75) { // windows, melting into their mean light where they get smaller than a pixel
          vec2 w = vPlate.xy / vec2(${O.cell.map(f3).join(', ')}), small = fwidth(w), at = abs(fract(w) - 0.5) * 2.0, room = floor(w);
          vec2 in2 = 1.0 - smoothstep(vec2(${O.pane.map(f3).join(', ')}) - small, vec2(${O.pane.map(f3).join(', ')}) + small, at);
          float lit = step(skyHash(vec2(floor(room.x / 3.0), room.y) + 7.0), ${f3(O.lit)}) * (0.55 + 0.45 * skyHash(room));
          float blur = smoothstep(0.4, 1.2, max(small.x, small.y));
          c += vec3(${pane.map(f3).join(', ')}) * mix(in2.x * in2.y * lit, ${f3(O.lit * O.pane[0] * O.pane[1] * 0.78)}, blur);
        }
        float cloud = smoothstep(${f3(W.from)}, ${f3(W.from + W.soft)}, skyFbm(vP.xy * ${W.scale.toFixed(5)} + vec2(time * ${W.speed.toFixed(4)}, 3.0)));
        c *= 1.0 - soft; // through thick ash only its shadow
        gl_FragColor = vec4(c, clarity * (1.0 - cloud * cover * ${f3(W.most)}));
        #include <colorspace_fragment>
      }`,
  });
}

/**
 * Lamp, ports and strips of the ship: their light carries through haze better than the hull does. aShip.w: 1 brightens with the lamp, 2 with
 * the engines; on a barrel (y > 0) with its shots.
 */
const glowMaterial = (THREE, uniforms) => new THREE.ShaderMaterial({
  uniforms, vertexColors: true, transparent: true, depthWrite: false, fog: false,
  vertexShader: `varying vec3 vCol; uniform float lamp, push;
    ${POSED}
    void main() {
      vec3 p = position, n = normal;
      pose(p, n);
      float hot = aShip.y > 0.5 ? ${f3(L.heat)} * (aShip.z < 1.5 ? guns[int(aShip.y - 0.5)].z : guns[int(aShip.y - 0.5)].w) : 0.0;
      vCol = color * (aShip.w > 1.5 ? 1.0 + push : aShip.w > 0.5 ? lamp : 1.0 + hot);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
    }`,
  fragmentShader: 'uniform float panes; varying vec3 vCol; '
    + 'void main() { gl_FragColor = vec4(vCol, panes);\n#include <colorspace_fragment>\n}',
});

/** Position lights and the lamp's flare as points that never get smaller than a few pixels; haze spreads them into soft discs. */
function lightMaterial(THREE, uniforms) {
  const B = L.beacons;
  return new THREE.ShaderMaterial({
    uniforms, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    vertexShader: `attribute vec3 blink; uniform float time, haze, focal, pixels, lamp, flare, seen, soft; varying vec3 vCol;
      void main() {
        bool isLamp = blink.y < 0.0;
        float on = blink.y > 0.0 ? mix(${f3(B.dim)}, 1.0, step(fract(time * blink.y + blink.z), ${f3(B.blinkOn)})) : 1.0;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        if (isLamp) gl_Position = projectionMatrix * vec4((modelViewMatrix * vec4(position, 1.0)).xyz * (1.0 - 0.3 * soft), 1.0); // at the same place of the picture, but before the tower: its light is all around that
        float px = blink.x * focal / max(gl_Position.w, 1.0) * (1.0 + haze * ${f3(B.haze)}) * (isLamp ? (1.0 + flare * seen) * (1.0 + soft * ${f3(SPREAD - 1)}) : 1.0);
        float least = ${f3(B.minPx)} * pixels;
        gl_PointSize = max(px, least);
        vCol = color * ${f3(B.gain)} * on * (isLamp ? lamp + flare * seen : seen) * mix(1.0, clamp(px / least, 0.0, 1.0), 0.5);
      }`,
    fragmentShader: `uniform float soft; varying vec3 vCol;
      void main() {
        float r = clamp(length(gl_PointCoord * 2.0 - 1.0), 0.0, 1.0), rim = 1.0 - r;
        gl_FragColor = vec4(vCol * (rim * rim * rim * mix(0.5, rim * rim, soft) + (1.0 - smoothstep(0.12, 0.38, r)) * (1.0 - soft)), 1.0);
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
    fragmentShader: `uniform vec3 lampCol; uniform float haze, lamp, soft; varying vec3 vN; varying vec3 vV; varying float vT;
      void main() {
        float facing = abs(dot(vN, vV)) * inversesqrt(max(dot(vN, vN) * dot(vV, vV), 1e-8)), away = clamp(1.0 - vT, 0.0, 1.0);
        gl_FragColor = vec4(lampCol * facing * facing * away * away * lamp * mix(1.0, ${f3(ASHPALL.ship.beams)}, soft) * (${f3(B.gain)} + ${f3(B.haze)} * haze), 1.0);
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

function lightGeometry(THREE, design) {
  const lights = [[...design.ports.lamp[0], L.lampGlow, 'lamp', -1, 0], ...shipLights(design)], color = new THREE.Color();
  const geometry = new THREE.BufferGeometry();
  const set = (name, of) => geometry.setAttribute(name, new THREE.Float32BufferAttribute(lights.flatMap(of), 3));
  set('position', ([x, y, z]) => [x, y, z]);
  set('blink', ([, , , size, , rate, late]) => [size, rate, late]);
  set('color', ([, , , , name]) => color.set(L.beacons[name]).toArray());
  return geometry;
}

/** What the shaders take of a design. The lights of the guns and of the bays hang under them, out over the flank that the guns face. */
function fixed(THREE, { ports: { lamp: [lamp], bays }, guns: { mounts, rail, rest }, look }) {
  const V = (v) => new THREE.Vector3(...v), out = Math.sign(Math.cos(rest[0])), gun = mounts[mounts.length >> 1], bay = bays[bays.length >> 1];
  return {
    lampAt: { value: V(lamp) }, mounts: { value: [...mounts, rail.mount].map(V) }, blastAt: { value: V([gun[0], gun[1] - 90, gun[2] + 110 * out]) },
    bayAt: { value: V([bay[0], bay[1] - 50, bay[2] + 70 * out]) },
    washes: { value: Array.from({ length: WASHES }, (_, i) => new THREE.Vector4(...(look.washes[i] ?? [0, 0, 0, 1e-3]))) },
  };
}

/**
 * Made once per renderer for each ship: { group, build() (steps, once), setLook(look), update(camera, time, flash, pall: sky/ashpall.js) }. design: SHIP or one of FLEET.ships.
 * live says how it is now, and is live every frame: env.ship for our own, one of env.fleet.ships for the others (render/scenelook.js).
 */
export function createShip(ctx, design, live) {
  const { THREE, env } = ctx, [LAMP] = design.ports.lamp;
  const ends = [[design.ends.bow, 0], [design.ends.stern, 0], [LAMP[0], LAMP[1] + 150]]; // the last is its top; [x, y]
  const group = new THREE.Group(), beams = new THREE.Group();
  group.name = 'ship';
  beams.position.fromArray(LAMP);
  const c3 = (hex = 0) => ({ value: new THREE.Color(hex) }), num = (value = 0) => ({ value });
  const u = {
    keyDir: { value: new THREE.Vector3(0, 1, 0) }, eye: { value: new THREE.Vector3() }, keyCol: c3(), skyCol: c3(), groundCol: c3(),
    lampCol: c3(L.palette.lamp), blastCol: c3(L.palette.glow), bayCol: c3(L.palette.bay), washCol: c3(L.palette.wash),
    seen: num(1), clarity: num(1), panes: num(1), soft: num(), cover: num(), haze: num(), time: num(), blast: num(), lamp: num(1), push: num(), flare: num(), spin: num(), guns: { value: Array.from({ length: GUNS }, () => new THREE.Vector4()) }, focal: num(500), pixels: num(1),
    ...fixed(THREE, design),
  };
  const up = new THREE.Vector3(0, 1, 0), away = new THREE.Vector3(), size = new THREE.Vector2(), end = new THREE.Vector3();
  const at = { x: 0, y: 0, z: 0, yaw: 0 }; // where it is drawn
  const jumpLight = new THREE.Color(OPENING.jump.color), tint = new THREE.Color();
  let clarity = 1, cloudy = 0, density = 0;

  return {
    group,
    * build() {
      if (group.children.length) return;
      const model = yield* buildShipModel(design);
      const hull = hullMaterial(THREE, u), depth = hull.clone();
      depth.uniforms = u; // the same, not copies
      hull.depthWrite = depth.colorWrite = false;
      const parts = [
        new THREE.Mesh(model.body, depth), new THREE.Mesh(model.body, hull), new THREE.Mesh(model.glow, glowMaterial(THREE, u)),
        new THREE.Mesh(yield* beamGeometry(THREE), beamMaterial(THREE, u)), new THREE.Points(lightGeometry(THREE, design), lightMaterial(THREE, u)),
      ];
      parts.forEach((part, i) => {
        part.renderOrder = -7 + i * 0.1;
        part.frustumCulled = false;
        (i === 3 ? beams : group).add(part);
      });
      group.add(beams);
    },
    setLook(look) {
      const C = L.clarity, thick = look.fogDensity / RENDER.fog.density - 1;
      clarity = clamp(C.most * Math.exp(-C.fog * Math.max(0, thick)) * (1 - C.cloud * look.cloudy), C.least, C.most);
      cloudy = look.cloudy;
      density = look.fogDensity;
    },
    update(camera, time, flash, pall = null) {
      const { berth, now: ship, guns } = live;
      if (!ship) return;
      const { period, flare: [strength, sharp], charge } = L.lamp;
      shipAt(ship, berth, at);
      group.rotation.y = at.yaw;
      away.set(at.x, at.y, at.z).sub(camera.position);
      const far = away.length(), clear = berth.over ? Math.max(clarity, OPENING.berth.clarity * Math.exp(-((density * far) ** 2))) : clarity * live.clear * (env.ark ? 1 / L.clarity.most : 1); // before the ark, not before the sky
      const ash = pall?.ship(camera.position, at, time), through = ash?.through ?? 1, lampLeft = lerp(ash?.lamp ?? 1, 1, through);
      group.visible = berth.seen > 0;
      u.seen.value = berth.seen * through;
      u.clarity.value = berth.seen * lerp(ash?.shadow ?? 1, clear, through);
      u.panes.value = Math.sqrt(clamp(clear, 0, 1)) * berth.seen * through;
      u.soft.value = 1 - through;
      u.haze.value = Math.max(1 - through, 1 - Math.min(1, clear / L.clarity.most));
      u.cover.value = berth.over ? 0 : lerp(lerp(L.wisps.always, 1, cloudy), 1, u.soft.value);
      // where its far end would lie beyond the far plane it is drawn nearer and smaller, which looks the same
      const reach = Math.max(...ends.map(([x, y]) => aboard({ x: away.x, y: away.y, z: away.z, yaw: at.yaw }, [x * berth.stretch, y, 0], end).length()));
      const scale = Math.min(1, (camera.far * L.far) / reach);
      live.drawn.value.set(far, scale);
      group.position.copy(camera.position).addScaledVector(away, scale);
      group.scale.set(scale * SHIP.scale * berth.stretch, scale * SHIP.scale, scale * SHIP.scale);
      u.eye.value.copy(away).negate().applyAxisAngle(up, -at.yaw).divideScalar(SHIP.scale);
      u.keyDir.value.copy(env.keyDir).applyAxisAngle(up, -at.yaw);
      // the scene's lights as they are now, not the look's: a dawn dims the key light to nothing before it moves to the east
      const { key, hemi, fill } = env.lights, sky = fill.sky * L.light.fill;
      u.keyCol.value.copy(key.color).multiplyScalar(key.intensity * (1 + flash.light));
      u.skyCol.value.copy(hemi.color).multiplyScalar(sky);
      u.groundCol.value.copy(hemi.groundColor).multiplyScalar(sky * (berth.over ? OPENING.berth.light : 1));
      if (berth.glow) u.skyCol.value.add(tint.copy(jumpLight).multiplyScalar(berth.glow * J.light.hull));
      u.time.value = time;
      u.blast.value = Math.max(live.fire, berth.glow ?? 0);
      u.lamp.value = (1 + live.charge * charge + (berth.glow ?? 0) * J.light.lamp) * berth.seen * lampLeft;
      u.push.value = L.push * Math.max(Math.abs(ship.swing.v) / SHIP.swing.rate, 2 * berth.engines);
      guns.lay.forEach(({ yaw, down }, i) => u.guns.value[i].set(yaw, down, guns.kick[i * 2] ** 2, (guns.kick[i * 2 + 1] ?? 0) ** 2));
      beams.rotation.y = u.spin.value = ((time / period + (design.phase ?? 0)) % 1) * TAU;
      // a beam that sweeps across the viewer: the lamp flares up
      const toward = Math.abs(Math.cos(beams.rotation.y + Math.atan2(u.eye.value.z, u.eye.value.x)));
      u.flare.value = strength * toward ** sharp;
      ctx.renderer.getDrawingBufferSize(size);
      u.pixels.value = ctx.renderer.getPixelRatio();
      u.focal.value = (group.scale.y * size.y) / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
    },
  };
}
