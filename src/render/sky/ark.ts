import type { ArkPose } from '../../core/flight/ark.ts';
import type * as Three from 'three';
import type { RenderContext, RenderEnv, WeatherFlash } from '../types.ts';
import type { Point } from '../../core/math.ts';
import type { World } from '../../sim/types.ts';
import type { BeaconLight } from '../models/ship.ts';
// The ark in the sky (config/fleet/ark.ts): 53 km of hull above everything that flies. It is drawn right after the dome and before the land and the city, in its own depth, blended
// into the sky by the air between, and then sealed: its pixels are put at the far end of the scene's depth, so that whatever comes later covers it and the stars do not.
import * as THREE from 'three';
import { ARK } from '../../config/index.ts';
import { aboardArk, arkAt, arkLook, beamEnd, laidBy, layOn } from '../../core/flight/ark.ts';
import { buildArk } from '../models/ark.ts';
import { SKY_NOISE } from './noise.ts';

const look = ARK.look, f3 = (posX: number) => posX.toFixed(3), TAU = Math.PI * 2;
const AFTER_CITY = -7.85; // render order
const SEAL = 0.886; // share of the far plane: behind the ships, before the stars

/** The place of a point: what turns with the barrel of the gun (aArk.z) goes where that is laid. */
const LAID = 'attribute vec3 aArk; uniform mat4 lay; vec3 laid() { return aArk.z > 0.5 ? (lay * vec4(position, 1.0)).xyz : position; }';

const linear = (hex: Three.ColorRepresentation, by = 1) => `vec3(${new THREE.Color(hex).multiplyScalar(by).toArray().map(f3).join(', ')})`;

/** Set as opaque, so that it is drawn with the dome, but blended. */
const blended = (options: Three.ShaderMaterialParameters) => new THREE.ShaderMaterial({
  fog: false, transparent: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor, ...options,
});

const hullMaterial = (uniforms: Record<string, Three.IUniform<unknown>>) => {
  const { light, windows } = look;
  return blended({
    uniforms, vertexColors: true, defines: { OCT: 3 },
    vertexShader: `${LAID} varying vec3 vN, vP, vCol; varying vec2 vArk;
      void main() { vN = aArk.z > 0.5 ? mat3(lay) * normal : normal; vP = laid(); vCol = color; vArk = aArk.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(vP, 1.0); }`,
    fragmentShader: `uniform vec3 keyDir, keyCol, skyCol, groundCol, lampCol, lampAt, eye; uniform float clarity, reach, power, time, lamp, veil; uniform mat3 turn; uniform vec2 below; uniform vec3 cloudCol;
      varying vec3 vN, vP, vCol; varying vec2 vArk;
      ${SKY_NOISE}
      vec3 unit(vec3 v) { return v * inversesqrt(max(dot(v, v), 1e-8)); }
      float plates(vec2 q, float vary) { // light and dark plates with seams, gone where they are smaller than a pixel
        vec2 wide = fwidth(q);
        q.x += 0.7 * skyHash(vec2(floor(q.y), 5.0));
        vec2 seam = step(fract(q), vec2(0.03, 0.05) + wide * 0.5);
        float near = 1.0 - smoothstep(0.25, 0.8, max(wide.x, wide.y));
        return (1.0 + near * vary * (skyHash(floor(q)) - 0.5)) * (1.0 - 0.3 * near * max(seam.x, seam.y));
      }
      float mean(float x, float at, float wide) { return mix(x, at, smoothstep(0.3, 1.0, wide)); }
      /**
       * Windows in decks and columns: decks size.y apart, each lit in stretches of its own brightness, with panes size.x apart. Whatever gets smaller than a pixel melts into its mean, column first,
       * so that from afar the decks are lines of light and then a glow, and nothing glitters. share: of the stretches that are lit.
       */
      float decks(vec2 p, vec2 size, float stretch, float share) {
        vec2 q = p / size, wide = fwidth(q);
        float row = floor(q.y), part = p.x / stretch + 7.3 * skyHash(vec2(row, 3.0)), hash = skyHash(vec2(floor(part), row)), e = fract(part);
        float lit = step(hash, share) * (0.45 + 0.8 * skyHash(vec2(floor(part) + 0.5, row))) * smoothstep(0.0, 0.03, e) * smoothstep(1.0, 0.97, e);
        float pane = mean(step(0.28, fract(q.x)), 0.72, wide.x), line = 1.0 - smoothstep(0.22 - 0.5 * min(wide.y, 0.44), 0.22 + 0.5 * min(wide.y, 0.44), abs(fract(q.y) - 0.5));
        return mean(lit * line, 0.85 * share * 0.44, wide.y) * pane;
      }
      /** Single rows of windows, apart from one another: never thinner than a pixel, only dimmer. */
      float portRow(vec2 p, float apart, float stretch) {
        float wide = fwidth(p.y), row = floor(p.y / apart), off = abs(p.y - (row + 0.3 + 0.4 * skyHash(vec2(row, 9.0))) * apart), thick = max(0.5, 0.75 * wide);
        float part = p.x / stretch + 5.7 * skyHash(vec2(row, 4.0)), e = fract(part), share = 0.35 + 0.6 * skyHash(vec2(floor(part), row + 0.5));
        float lit = step(skyHash(vec2(floor(part), row)), 0.42) * step(e, share) * (0.5 + 0.7 * skyHash(vec2(floor(part) + 0.7, row)));
        return lit * (1.0 - smoothstep(thick * 0.6, thick, off)) * min(1.0, 1.1 / thick) * mean(step(0.28, fract(p.x / 1.1)), 0.72, fwidth(p.x) / 1.1) * (1.0 - smoothstep(0.3, 0.6, wide / apart));
      }
      void main() {
        vec3 n = unit(vN), to = eye - vP, v = unit(to);
        float flat_ = step(0.7, abs(n.y));
        vec2 p = flat_ > 0.5 ? vP.xz : vec2(abs(n.x) > abs(n.z) ? vP.z : vP.x, vP.y);
        vec3 albedo = vCol * plates(p / vec2(38.0, 17.0), 0.14) * plates(p / vec2(7.3, 3.4), 0.1) * (0.82 + 0.36 * skyFbm(p * vec2(0.012, 0.05)));
        bool works = vArk.x > 1.5 && vArk.x < 2.5, armour = vArk.x > 2.5 && vArk.x < 3.5, glass = vArk.x > 3.5;
        if (works) { float h = skyHash(floor(p / vec2(4.0, 1.7))), near = 1.0 - smoothstep(0.4, 1.4, fwidth(p.y) / 1.7); albedo = vCol * mix(1.0, 0.4 + 1.5 * h * h, near) * 1.4; }
        vec3 light = keyCol * max(dot(n, keyDir), 0.0) * ${f3(light.key)} + mix(groundCol * ${f3(light.ground)}, skyCol * ${f3(light.sky)}, n.y * 0.5 + 0.5);
        vec3 tl = lampAt - vP; float d2 = dot(tl, tl) / ${f3(light.lampReach ** 2)};
        light += lampCol * max(dot(n, unit(tl)), 0.0) / (1.0 + d2 * d2) * ${f3(light.lamp)} * lamp;
        // a district after another wakes, from the bow aft
        float district = skyHash(floor(vP.xz / vec2(46.0, 40.0)) + 3.0), on = smoothstep(0.0, 0.08, power * 1.5 - (0.5 - vP.x / ${f3(ARK.length)}) - 0.4 * district);
        light += ${linear(windows.warm)} * (works ? 0.5 + 1.4 * skyNoise(vP.xz * 0.02) : 1.0) * vArk.y * vArk.y * ${f3(light.street)} * on;
        vec3 c = albedo * light + keyCol * pow(1.0 - max(dot(n, v), 0.0), 4.0) * ${f3(light.rim)};
        if (armour) { // decks behind the armour show as a few long rows of windows, in line with the hull
          c += ${linear(windows.warm, windows.gain)} * portRow(p, 8.4, 88.0) * on;
        } else if (glass) { // halls and decks behind glass, brighter in some quarters than in others
          float quarter = smoothstep(0.3, 0.72, skyNoise(p * vec2(0.016, 0.03) + 5.0));
          vec3 inside = mix(${linear(windows.warm)}, ${linear(windows.cool)}, 0.6 * smoothstep(0.6, 0.72, skyNoise(p * 0.02 + 40.0)));
          c = albedo * light * 0.5 + inside * on * (0.02 + 0.04 * quarter + (0.45 + 0.55 * quarter) * ${f3(windows.gain)} * decks(p, vec2(1.3, 2.9), 21.0, 0.35 + 0.45 * quarter));
        }
        // clouds below it: on a layer of the world, seen through from the eye
        vec3 ray = turn * -to;
        vec2 over = below + ray.xz * (${f3(look.clouds.height)} / max(ray.y, 1.0)) + vec2(time * ${f3(look.clouds.drift)}, 0.0);
        float cloud = smoothstep(${f3(look.clouds.from)}, ${f3(look.clouds.from + look.clouds.soft)}, skyFbm(over / ${f3(look.clouds.size)}) + veil) * ${f3(look.clouds.most)};
        c = mix(c, cloudCol, cloud);
        gl_FragColor = vec4(c, clarity * exp(-dot(to, to) / (reach * reach)));
        #include <colorspace_fragment>
      }`,
  });
};

/** Lit things of the hull; those of the gun (KIND.charge) by how far it has charged, from the far ends of its feeds to the barrel. */
const glowMaterial = (uniforms: Record<string, Three.IUniform<unknown>>) => blended({
  uniforms, vertexColors: true, depthWrite: false,
  vertexShader: `${LAID} uniform float charge, shot; varying vec3 vCol, vP;
    void main() { float way = smoothstep(0.0, 0.12, charge * 1.12 - (1.0 - aArk.y)); vCol = color * (aArk.x > 4.5 ? 0.05 + 0.65 * way * (0.35 + charge * charge) + 2.5 * shot : 1.0); vP = laid(); gl_Position = projectionMatrix * modelViewMatrix * vec4(vP, 1.0); }`,
  fragmentShader: 'uniform vec3 eye; uniform float clarity, reach; varying vec3 vCol, vP;\nvoid main() { vec3 to = eye - vP; gl_FragColor = vec4(vCol, sqrt(clarity * exp(-dot(to, to) / (reach * reach))));\n#include <colorspace_fragment>\n}',
});

const beaconMaterial = (uniforms: Record<string, Three.IUniform<unknown>>) => blended({
  uniforms, vertexColors: true, depthWrite: false, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
  vertexShader: `attribute vec3 blink; uniform float time, focal, pixels, seen; varying vec3 vCol;
    void main() {
      float on = blink.y > 0.0 ? mix(${f3(look.beacons.dim)}, 1.0, step(fract(time * blink.y + blink.z), ${f3(look.beacons.blinkOn)})) : 1.0;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      float px = blink.x * focal / max(gl_Position.w, 1.0), least = 1.6 * pixels;
      gl_PointSize = max(px, least);
      vCol = color * ${f3(look.beacons.gain)} * on * seen * mix(1.0, clamp(px / least, 0.0, 1.0), 0.5);
    }`,
  fragmentShader: 'varying vec3 vCol; void main() { float r = clamp(length(gl_PointCoord * 2.0 - 1.0), 0.0, 1.0), soft = 1.0 - r; gl_FragColor = vec4(soft * soft * soft * 0.5 + 1.0 - smoothstep(0.12, 0.38, r)); gl_FragColor.rgb *= vCol; gl_FragColor.a = min(1.0, gl_FragColor.a * 3.0);\n#include <colorspace_fragment>\n}',
});

const beamMaterial = (uniforms: Record<string, Three.IUniform<unknown>>) => blended({
  uniforms, depthWrite: false, side: THREE.DoubleSide, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
  vertexShader: `varying vec3 vN, vV; varying float vT; void main() { vec4 at = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vV = -at.xyz; vT = length(position) / ${f3(look.beam.length)}; gl_Position = projectionMatrix * at; }`,
  fragmentShader: `uniform vec3 lampCol; uniform float seen, lamp; varying vec3 vN, vV; varying float vT;
    void main() { float facing = abs(dot(vN, vV)) * inversesqrt(max(dot(vN, vN) * dot(vV, vV), 1e-8)), away = clamp(1.0 - vT, 0.0, 1.0); gl_FragColor = vec4(lampCol * facing * facing * away * away * seen * lamp * ${f3(look.beam.gain)}, 1.0);\n#include <colorspace_fragment>\n}`,
});

function beaconGeometry(list: BeaconLight[]) {
  const geometry = new THREE.BufferGeometry(), color = new THREE.Color(), set = (name: string, of: (light: BeaconLight) => number[]) => geometry.setAttribute(name, new THREE.Float32BufferAttribute(list.flatMap(of), 3));
  set('position', ([posX, posY, posZ]) => [posX, posY, posZ]);
  set('blink', ([, , , size, , rate, late]) => [size, rate, late]);
  set('color', ([, , , , name]) => color.set(look.beacons[name as keyof typeof look.beacons] as string).toArray());
  return geometry;
}

/** Made once per renderer: { group, build(), update(camera, time, flash) }; env.ark = { now: { x, y, z, yaw, pitch, stretch }, clear, power, seen, charge, shot, left (s to its next shot), mark, was (what the gun fires at, sim/fleet/ark.ts), gun (its mouth) } or null says how it is. */
export function createArk(ctx: RenderContext) {
  const { env } = ctx, group = new THREE.Group(), beams = new THREE.Group();
  group.name = 'ark'; group.visible = false; group.renderOrder = beams.renderOrder = -10; // among the sky's groups
  const c3 = (hex: Three.ColorRepresentation = 0) => ({ value: new THREE.Color(hex) }), num = (value = 0) => ({ value }), v3 = () => ({ value: new THREE.Vector3() });
  const uniforms = {
    keyDir: v3(), eye: v3(), lampAt: v3(), keyCol: c3(), skyCol: c3(), groundCol: c3(),
    lampCol: c3(look.palette.lamp), clarity: num(1), reach: num(look.clarity.reach), power: num(1), time: num(),
    lamp: num(1), focal: num(500), pixels: num(1), seen: num(1), charge: num(), shot: num(), veil: num(),
    turn: { value: new THREE.Matrix3() }, lay: { value: new THREE.Matrix4() },
    below: { value: new THREE.Vector2() }, cloudCol: c3()
  };
  const sealed = num(0.9999), away = new THREE.Vector3(), size = new THREE.Vector2(), size3 = new THREE.Vector3(), box = new THREE.Box3(), corner = new THREE.Vector3(), swing = new THREE.Quaternion(), back = new THREE.Quaternion(), order = new THREE.Euler(0, 0, 0, 'YZX'), whole = new THREE.Matrix4();
  let gun = [0, 0, 0], lamp = gun;
  const PIVOT = new THREE.Vector3(...ARK.barrel.pivot, 0), mouth = new THREE.Vector3(), about = new THREE.Matrix4(), bearing = new THREE.Euler(0, 0, 0, 'YZX'), end = {}, from = {}, to = {}, AHEAD = { turn: 0, dip: 0 };

  /** The barrel is laid on what it fires at, so that the beam leaves it in one line: on from where it was for the last shot, straight ahead before the first. */
  function layGun(ark: NonNullable<RenderEnv['ark']>, { x: posX, z: posZ }: { x: number; z: number }) {
    const { left = Infinity, mark, was } = ark, offset = laidBy(left), on = (
      at: Point | null | undefined, out: Partial<{ turn: number; dip: number }>
    ) => (at ? layOn(ark.now as ArkPose, beamEnd(at, posX, posZ, end), out) : AHEAD), start = on(was, from), localEnd = on(mark, to);
    uniforms.lay.value.makeRotationFromEuler(bearing.set(0, -THREE.MathUtils.lerp(start.turn, localEnd.turn, offset), -THREE.MathUtils.lerp(start.dip, localEnd.dip, offset)))
      .premultiply(about.makeTranslation(PIVOT)).multiply(about.makeTranslation(-PIVOT.x, -PIVOT.y, 0));
    ark.gun = aboardArk(ark.now as ArkPose, mouth.fromArray(gun).applyMatrix4(uniforms.lay.value).toArray(), ark.gun ?? {});
  }
  return {
    group,
    build() {
      if (group.children.length) return;
      const model = buildArk(), hull = hullMaterial(uniforms), depth = new THREE.ShaderMaterial({
        colorWrite: false, uniforms: { lay: uniforms.lay },
        vertexShader: `${LAID} void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(laid(), 1.0); }`,
        fragmentShader: 'void main() { gl_FragColor = vec4(1.0); }'
      });
      // it also marks the pixels as no open sky (alpha), or its lamps would throw shafts of light (GOD_RAYS in post.ts)
      const seal = blended({
        blendSrc: THREE.ZeroFactor, blendDst: THREE.OneFactor, blendDstAlpha: THREE.ZeroFactor,
        depthFunc: THREE.AlwaysDepth, uniforms: { sealed, lay: uniforms.lay },
        vertexShader: `${LAID} uniform float sealed; void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(laid(), 1.0); gl_Position.z = sealed * gl_Position.w; }`,
        fragmentShader: 'void main() { gl_FragColor = vec4(1.0); }'
      });
      hull.depthWrite = false;
      ({ gun, lamp } = model);
      uniforms.lampAt.value.fromArray(model.lamp);
      beams.position.fromArray(model.lamp);
      const cones = [0, Math.PI].map((turn) => new THREE.CylinderGeometry(
        look.beam.radius[1], look.beam.radius[0], look.beam.length, 24, 6, true
      ).translate(0, look.beam.length / 2, 0).rotateZ(-Math.PI / 2 - look.beam.tilt).rotateY(turn));
      const beam = beamMaterial(uniforms);
      const lights: BeaconLight[] = [...model.lights, [model.lamp[0] + 70, model.lamp[1], model.lamp[2], 230, 'lamp', 0, 0]];
      // so that the towers of the city, which are at the very back of the depth, cover it wherever they stand before it
      const open = new THREE.ShaderMaterial({
        colorWrite: false, depthFunc: THREE.AlwaysDepth, uniforms: { lay: uniforms.lay },
        vertexShader: `${LAID} void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(laid(), 1.0); gl_Position.z = gl_Position.w; }`,
        fragmentShader: 'void main() { gl_FragColor = vec4(1.0); }'
      });
      const parts: [Three.BufferGeometry, Three.Material][] = [
        [model.body, depth], [model.body, hull], [model.glow, glowMaterial(uniforms)],
        ...cones.map((geometry): [Three.BufferGeometry, Three.Material] => [geometry, beam]),
        [beaconGeometry(lights), beaconMaterial(uniforms)], [model.body, open], [model.body, seal]
      ];
      parts.forEach(([geometry, material], index) => {
        const part = index === 5 ? new THREE.Points(geometry, material) : new THREE.Mesh(geometry, material);
        part.renderOrder = material === seal ? AFTER_CITY : -9 + index * 0.05; part.frustumCulled = false;
        (index === 3 || index === 4 ? beams : group).add(part);
      });
      group.add(beams);
      model.body.computeBoundingBox(); box.copy(model.body.boundingBox!);
    },
    /** Where it is and how it looks by the clock of the world. held: the same as env.ark, for pictures. */
    place({ fleet, arena, time }: World, held: RenderEnv['ark']) {
      const localTime = fleet?.ark ? time - fleet.t0 : -1;
      if (held || localTime < 0) { env.ark = held; return; }
      env.ark ??= { now: { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 }, shot: 0 };
      arkAt(arena, localTime, env.ark.now);
      arkLook(fleet!.ark, localTime, env.ark);
      Object.assign(env.ark, { left: fleet!.ark.t, mark: fleet!.ark.mark, was: fleet!.ark.was });
    },
    update(camera: Three.PerspectiveCamera, time: number, flash: WeatherFlash) {
      const { ark } = env;
      group.visible = !!ark && group.children.length > 0;
      if (!ark || !group.visible) return;
      away.set(ark.now.x, ark.now.y, ark.now.z).sub(camera.position);
      swing.setFromEuler(order.set(0, ark.now.yaw, -ark.now.pitch)); back.copy(swing).invert();
      let reach = 0;
      for (let index = 0; index < 4; index++) reach = Math.max(
        reach,
        corner.set(index & 1 ? box.max.x : box.min.x, index & 2 ? box.max.y : box.min.y, 0).multiplyScalar(ARK.scale).applyQuaternion(swing).add(away).length()
      );
      const scale = Math.min(1, (camera.far * look.far) / (reach * 1.03));
      env.arkDrawn.value.set(away.length(), scale);
      layGun(ark, camera.position);
      ark.lamp = aboardArk(ark.now as ArkPose, lamp, ark.lamp ?? {});
      group.position.copy(camera.position).addScaledVector(away, scale);
      group.scale.set(scale * ARK.scale * (ark.now.stretch ?? 1), scale * ARK.scale, scale * ARK.scale);
      group.quaternion.copy(swing);
      uniforms.eye.value.copy(away).negate().applyQuaternion(back).divide(size3.set(ARK.scale * (ark.now.stretch ?? 1), ARK.scale, ARK.scale));
      uniforms.keyDir.value.copy(env.keyDir).applyQuaternion(back);
      const { key, hemi, fill } = env.lights, sky = fill.sky * look.light.fill;
      uniforms.keyCol.value.copy(key.color).multiplyScalar(key.intensity * (1 + flash.light));
      uniforms.skyCol.value.copy(hemi.color).multiplyScalar(sky); uniforms.groundCol.value.copy(hemi.groundColor).multiplyScalar(sky);
      uniforms.clarity.value = look.clarity.most * (ark.clear ?? 1); uniforms.reach.value = ark.reach ?? look.clarity.reach; uniforms.power.value = ark.power ?? 1; uniforms.seen.value = ark.seen ?? 1; uniforms.time.value = time; uniforms.charge.value = ark.charge ?? 0; uniforms.shot.value = ark.shot ?? 0; uniforms.veil.value = ark.veil ?? 0;
      uniforms.turn.value.setFromMatrix4(whole.makeRotationFromQuaternion(swing)); uniforms.below.value.set(camera.position.x, camera.position.z);
      uniforms.lamp.value = 1 - look.charge.dim * Math.min(1, 2 * (ark.charge ?? 0));
      uniforms.cloudCol.value.copy(uniforms.skyCol.value).multiplyScalar(look.light.cloud);
      beams.rotation.y = ((time / look.beam.period + (ark.phase ?? 0)) % 1) * TAU;
      const { near, far } = camera, at = far * SEAL;
      sealed.value = (far + near) / (far - near) - (2 * far * near) / ((far - near) * at);
      ctx.renderer.getDrawingBufferSize(size);
      uniforms.pixels.value = ctx.renderer.getPixelRatio();
      uniforms.focal.value = (group.scale.y * size.y) / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
    },
  };
}
