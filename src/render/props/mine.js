// The open-pit mine (sim/worldgen/pit.js): the great mouth in its head wall with the shell of growth that shuts it (mouthseal.js lets it fall), the
// bucket-wheel excavator that dug it all and the haul trucks. Worn out and left standing for years: rust under faded yellow, most lamps dead.
import { PROPS } from '../../config/index.js';
import { lerp } from '../../core/math.js';
import { HALF_PI, chance, ladder, lattice, pane, pick, range, truss } from './parts.js';

const M = PROPS.mine, SIDES = [-1, 1], TAU = Math.PI * 2;
const YELLOW = 0xb08a42, FADED = 0x8c7a56, SOOT = { tint: 0x2a2624 }, SMALL = { cast: false };

/** A lamp of the company's: dead, about to die (it flickers) or still burning. */
function oldLamp(b, x, y, z, size, burning = 0.35) {
  const r = b.rand();
  if (r < burning) b.lamp(x, y, z, size, { haloScale: 7, intensity: 0.8, distance: 1.2 });
  else b.add(r < burning + 0.25 ? 'neon' : 'glass', b.U.ball6, x, y, z, size, size * 0.7, size, { ...SMALL, tint: r < burning + 0.25 ? 0xffc27a : 0x6a6660, seed: r < burning + 0.25 ? 0.1 : undefined });
}

/**
 * The gate of the mine, its front toward +X: a concrete portal between buttresses, a tunnel on steel sets that goes down into the dark with rails on its
 * floor, a glow far inside, the head frame on top. The tunnel runs on behind the footprint, where worldgen leaves the ground cut out.
 */
export function greatMouth(b, { W, D, H }) {
  const k = H / M.mouth.block;
  b.scaled(k, () => portal(b, { W: W / k, D: D / k, H: H / k }));
}

function portal(b, { W, D, H }) {
  const { half, height, deep } = M.mouth, back = -W - deep, stone = { tint: 0x8d8272 };
  b.add('soil', b.U.plane, (W + back) / 2, 0.6, 0, W - back + 80, half * 2, 1, { rx: -HALF_PI, cast: false, tint: 0x9a8472 });
  for (const s of SIDES) {
    b.box('concrete', 0, -8, s * (half + D) / 2, W * 2, H * 0.86, D - half, stone);
    for (const [out, wide, up] of [[26, 46, 0.62], [48, 34, 0.38]]) b.box('concreteDark', W + out / 2, -8, s * (half + 34), out, H * up, wide, stone);
    b.box('concrete', -8, H * 0.86 - 8, s * (half + D) / 2, W * 1.5, H * 0.1, (D - half) * 0.8, stone);
    b.box('charred', (back - W) / 2, 0, s * (half + 4), W - back - W * 2 + 4, height, 8, SOOT); // tunnel walls
    b.box('charred', 0, 0, s * (half - 1), W * 2 - 4, height, 3, { ...SOOT, cast: false });
  }
  b.box('concrete', 0, height, 0, W * 2, H - height - 14, half * 2 + 6, { ...stone, closed: true });
  b.box('concreteDark', W + 5, height - 4, 0, 16, 26, half * 2 + 60, stone);
  b.box('hazard', W + 14, height + 2, 0, 1.4, 9, half * 2 + 30, { ...SMALL, tint: 0xa89a80 });
  b.box('concreteDark', 0, H - 16, 0, W * 2 + 22, 16, D * 1.62, stone);
  b.box('charred', back / 2 - W / 2, height, 0, -back - W + 6, 14, half * 2 + 10, { ...SOOT, closed: true });
  b.add('charred', b.U.plane, back, height / 2, 0, half * 2, height, 1, { ry: HALF_PI, tint: 0x030202, cast: false });
  // steel sets: every one a little darker than the one before it
  for (let x = W - 8, i = 0; x > back + 20; x -= M.mouth.sets, i++) {
    const tint = [0xffffff, 0xb0a8a0, 0x7a706a, 0x4a423e, 0x2c2624][Math.min(4, i)];
    for (const s of SIDES) b.box('rust', x, 0, s * (half - 9), 11, height - 8, 11, { tint, cast: i < 2 });
    b.box('rust', x, height - 16, 0, 12, 12, half * 2 - 8, { tint, cast: i < 2 });
    for (const s of SIDES) b.beam('rust', x, height - 60, s * (half - 14), x, height - 14, s * (half - 62), 8, { tint, cast: false });
    if (i % 2) oldLamp(b, x, height - 24, (i % 4 - 2) * 40, 4, 0.2);
  }
  // what is down there: no more than a glow, low over the floor
  b.add('fireGlow', b.U.ball, back + 26, 6, 0, 30, 52, half * 1.5, { ...SMALL, glow: M.mouth.glow, tint: 0xff8a50 });
  b.light(-W, 40, 0, 0xff6a30, 1.1, 1.3, true);
  for (const z of [-40, 40]) {
    for (const s of SIDES) b.beam('rust', back + 40, 1.6, z + s * 9, W + 210, 1.6, z + s * 9, 1.8, SMALL);
    for (let x = back + 46; x < W + 200; x += 15) if (chance(b, 0.86)) b.box('timber', x, 0, z + range(b, -2, 2), 4.5, 1.4, 27, { ...SMALL, ry: range(b, -0.08, 0.08) });
  }
  for (const [z, burn] of [[-half - 30, 1], [-half * 0.35, 0], [half * 0.35, 0.3], [half + 30, 0.6]]) oldLamp(b, W + 20, height + 34, z, 6, burn);
  // head frame over the shaft behind it
  const top = H + 150;
  lattice(b, 'rust', 38, 16, H - 10, top, 5, 2.2);
  for (const s of SIDES) {
    b.add('metalDark', b.U.torus, 0, top + 12, s * 11, 60, 60, 12);
    b.beam('rust', -W * 0.9, H - 8, s * 46, -6, top, s * 14, 6);
  }
  b.box('corrugated', -W * 0.2, H, D * 0.42, 74, 46, 92, { tint: 0x7a6a58 });
  b.add('roofMetal', b.U.gable, -W * 0.2, H + 55, D * 0.42, 80, 18, 98, { tint: 0x6a5444 });
  b.blink(0, top + 44, 0, 4);
}

/** The growth across the mouth: ribs of flesh from floor to lintel with a skin between them that breathes light. In the mouth's own frame. */
export function sealModel(b, W, H) {
  const k = H / M.mouth.block;
  b.scaled(k, () => seal(b, W / k));
}

function seal(b, W) {
  const { half, height } = M.mouth, x = W - 2;
  const skins = 9, step = (half * 2) / skins;
  for (let i = 0; i < skins; i++) {
    const z = -half + step * (i + 0.5);
    b.add('broodGlow', b.U.ball6, x + 4 - Math.abs(i - 4) * 2, height * range(b, 0.4, 0.52), z, 22, height * range(b, 1.02, 1.18), step * 1.45,
      { ...SMALL, tint: pick(b, M.seal.skins), glow: range(b, ...M.seal.glow) });
  }
  for (let i = 0; i <= skins + 3; i++) {
    const z = lerp(-half, half, i / (skins + 3)) + range(b, -12, 12), lean = range(b, -46, 46), thick = range(b, 9, 20);
    b.beam('sinew', x + 12, -6, z, x + range(b, 16, 30), height * 0.52, z + lean * 0.5, thick, { geo: b.U.pole, tint: M.seal.flesh });
    b.beam('sinew', x + 22, height * 0.5, z + lean * 0.5, x + 8, height + 12, z + lean, thick * 0.85, { geo: b.U.pole, tint: M.seal.flesh });
  }
  for (let i = 0; i < 9; i++) {
    const y = height * range(b, 0.12, 0.95), a = range(b, -1, 0.2) * half, c = Math.min(half, a + range(b, 0.5, 1.2) * half);
    b.beam('sinew', x + 24, y, a, x + 20, y + range(b, -40, 40), c, range(b, 5, 10), { geo: b.U.pole, tint: 0x8a5a4a, cast: false });
  }
  for (const s of SIDES) for (let i = 0; i < 3; i++) {
    b.add('chitin', b.U.cone, x + 26, height * (0.2 + i * 0.32), s * (half - 6), 30, 110, 34, { rx: s * 1.15, tint: 0xd8c0b0 });
  }
}

/**
 * What one sees looking down the tunnel: sheets of darkness across it, one behind the other, for no haze and no evening gets in there, and between them the
 * light of whatever lies deeper, low over the floor and fading upward.
 */
export function mouthShade({ THREE, materials }, { x, y, rot, hw, height }, base) {
  const k = height / M.mouth.block, { half, height: high, deep, shade } = M.mouth, pos = [], glow = [], idx = [], back = hw + deep * k;
  const sheet = (t, light) => {
    const u = hw - t * (hw + back - 8), n = pos.length / 3;
    pos.push(u, -10, -half * k, u, -10, half * k, u, high * k, half * k, u, high * k, -half * k);
    glow.push(-1, 0, light, 1, 0, light, 1, 1, light, -1, 1, light);
    idx.push(...[0, 1, 2, 0, 2, 3].map((v) => v + n));
  };
  shade.lights.forEach((l) => sheet(...l)); // from the back
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aGlow', new THREE.Float32BufferAttribute(glow, 3));
  g.setIndex(idx);
  const mesh = new THREE.Mesh(g, materials.keep('mouthShade', () => new THREE.ShaderMaterial({
    uniforms: { uDark: { value: new THREE.Color(shade.color) }, uLight: { value: new THREE.Color(shade.light) } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, premultipliedAlpha: true,
    vertexShader: 'attribute vec3 aGlow; varying vec3 vGlow; void main() { vGlow = aGlow; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 uDark, uLight; varying vec3 vGlow;
      void main() {
        float d = length(vec2(vGlow.x * 0.8, vGlow.y * 1.25)), a = ${shade.alpha.toFixed(2)};
        gl_FragColor = vec4(uDark * a + uLight * vGlow.z * exp(-d * d * 3.2), a);
      }`,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  })));
  mesh.position.set(x, base, y);
  mesh.rotation.y = -rot;
  mesh.renderOrder = -2;
  mesh.name = 'props:mouthshade';
  return mesh;
}

/** Bucket-wheel excavator, wheel toward +X: crawlers, a turning deck with its house, the wheel boom and the counterweight on cables from a mast. */
export function excavator(b, { W, D, H }) {
  const k = W / M.digger.W;
  b.scaled(k, () => digger(b, { W: M.digger.W, D: D / k, H: H / k }));
}

function digger(b, { W, D, H }) {
  const deck = 74, mast = H, tip = [W - 78, 118], tail = [-W + 60, 168], Y = { tint: YELLOW }, F = { tint: FADED };
  for (const s of SIDES) for (const x of [-72, 74]) {
    b.box('metalDark', x, 2, s * (D - 26), 120, 26, 40, { tint: 0x9a8a7a });
    for (const e of SIDES) b.add('metalDark', b.U.cyl, x + e * 60, 15, s * (D - 26), 26, 40, 26, { rx: HALF_PI, tint: 0x8a7a6c });
    b.box('rubber', x, 27, s * (D - 26), 122, 3, 44, { ...SMALL, tint: 0x6a5a50 });
  }
  b.box('rust', 0, 28, 0, 210, 20, D * 1.5);
  b.cyl('rust', 0, 48, 0, 62, 24, { tint: 0xb09a80 });
  b.box('paint', -16, deck, 0, 210, 18, D * 1.15, Y);
  b.box('corrugated', -52, deck + 18, 0, 120, 52, D * 0.92, F);
  b.add('roofMetal', b.U.gable, -52, deck + 78, 0, 126, 16, D * 0.96, { tint: 0x7a5a44 });
  b.box('paint', 74, deck + 20, D * 0.4, 38, 40, 34, Y);
  for (const [px, pz, ry, nx, nz] of [[93, D * 0.4, HALF_PI, 1, 0], [74, D * 0.4 + 17, 0, 0, 1]]) pane(b, px, deck + 34, pz, 26, 18, ry, nx, nz, { frameTint: 0x6a5a40 });
  // the wheel boom, long since sunk to the ground, and the wheel
  for (const s of SIDES) {
    truss(b, 'rust', 40, deck + 50, s * 21, tip[0], tip[1] + 14, s * 13, 32, 11, 3);
    truss(b, 'rust', -40, deck + 62, s * 25, tail[0], tail[1], s * 20, 26, 9, 2.8);
    b.beam('metalDark', 12, mast, s * 8, tip[0] - 26, tip[1] + 18, s * 12, 2.2);
    b.beam('metalDark', 12, mast, s * 8, tail[0] + 10, tail[1] + 4, s * 18, 2.2);
    b.beam('paint', 34, deck + 18, s * 40, 12, mast, s * 9, 9, Y);
    b.beam('paint', -78, deck + 60, s * 40, 12, mast, s * 9, 8, Y);
  }
  for (let i = 1; i < 5; i++) b.beam('rust', lerp(34, 12, i / 5), lerp(deck + 18, mast, i / 5), -lerp(40, 9, i / 5), lerp(34, 12, i / 5), lerp(deck + 18, mast, i / 5), lerp(40, 9, i / 5), 4);
  b.beam('rubber', 40, deck + 40, 0, tip[0] - 20, tip[1] + 4, 0, 20, { depth: 3, cast: false });
  b.box('concrete', tail[0] + 4, tail[1] - 44, 0, 74, 46, 66, { tint: 0x8a7c6a });
  const R = M.wheel.r, [wx, wy] = [tip[0] + 14, R - 14];
  b.add('rust', b.U.torus, wx, wy, 0, R * 2, R * 2, 60);
  b.add('metalDark', b.U.cyl, wx, wy, 0, 34, 52, 34, { rx: HALF_PI });
  for (let i = 0; i < M.wheel.buckets; i++) {
    const a = (i / M.wheel.buckets) * TAU + 0.1, c = Math.cos(a), s = Math.sin(a);
    if (i % 2) b.beam('rust', wx, wy, 0, wx + c * R * 0.8, wy + s * R * 0.8, 0, 8);
    b.box('metalDark', wx + c * (R + 6), wy + s * (R + 6) - 11, 0, 30, 22, 34, { rz: a, tint: 0xb0987c, closed: true });
  }
  // the belt that threw the spoil aside
  for (const s of SIDES) truss(b, 'rust', -30, deck + 34, -D * 0.5 + s * 9, -150, deck + 60, -D * 2.3 + s * 9, 16, 7, 2.2);
  b.beam('rubber', -30, deck + 36, -D * 0.5, -150, deck + 62, -D * 2.3, 16, { depth: 3 });
  ladder(b, 26, D * 0.5, 0, deck + 18, { w: 5 });
  for (const [x, y, z] of [[90, deck + 64, D * 0.4], [tip[0] - 30, tip[1] + 24, 14], [tail[0], tail[1] + 8, 0], [-110, deck + 74, 30]]) oldLamp(b, x, y, z, 5, 0.4);
  b.blink(12, mast + 6, 0, 4);
}

// ---------- decor ----------

const model = (name, lod, make, o = {}) => ({ name, lod, cast: true, variant: (k) => `v${Math.floor(k.rnd.next() * 3)}`, model: (b) => make(b, false), low: (b) => make(b, true), ...o });

/** A mast with a bank of floodlights that looks down along +X; most of them are dead, a few flicker. */
export const floodmast = {
  ...model('floodmast', 'tree', (b, low) => {
    const { height: h } = M.mast;
    b.box('concreteDark', 0, -6, 0, 26, 14, 26, { tint: 0x9a8a78 });
    if (low) b.cyl('rust', 0, 0, 0, 4, h);
    else lattice(b, 'rust', 9, 5, 6, h, 6, 1.4);
    b.box('metalDark', 4, h - 2, 0, 6, 5, 62, { tint: 0x8a7a68 });
    b.box('metalDark', 4, h + 15, 0, 6, 5, 62, { tint: 0x8a7a68 });
    for (const y of [2, 19]) for (let i = 0; i < 4; i++) b.box('metalDark', 11, h + y - 4, -23 + i * 15.3, 9, 11, 11, { rz: -0.4, closed: true, cast: false, tint: 0x6a5a4c });
  }),
  extras(b, k) {
    const { height, burning, color } = M.mast, r = k.rnd.next();
    if (r > burning) return;
    const h = height * k.s, dying = r > burning * 0.6;
    for (let i = 0; i < 4; i++) {
      if (k.rnd.next() < 0.4) continue;
      const y = h + (2 + 17 * (i % 2)) * k.s, z = (-23 + i * 15.3) * k.s;
      b.add(dying ? 'neon' : 'lamp', b.U.box, 16 * k.s, y, z, 2, 9 * k.s, 9 * k.s, { rz: -0.4, cast: false, tint: color, ...(dying && { seed: 0.1 }) });
      if (!dying) b.halo(18 * k.s, y, z, 46, color, 0.5);
    }
    if (dying) return;
    b.light(120, h * 0.5, 0, color, 1.3, 1.6);
    b.coneTo(18, h, 0, 210, 0, 0, 120);
  },
};

/** What has grown over something left behind: strands thrown across it, plates on its back, sacs that glow under them. About as large as a haul truck. */
export const shroud = model('shroud', 'vehicle', (b, low) => {
  const S = M.shroud, n = low ? 5 : 9;
  for (let i = 0; i < n; i++) {
    const x = range(b, -46, 46), top = range(b, 44, 62), lean = range(b, -20, 20), t = range(b, 5, 10);
    for (const s of SIDES) {
      const foot = range(b, 34, 56);
      b.beam('sinew', x, -4, s * foot, x + lean * 0.5, top * 0.62, s * 29, t, { geo: b.U.pole, tint: pick(b, S.flesh) });
      b.beam('sinew', x + lean * 0.5, top * 0.6, s * 29, x + lean, top, 0, t * 0.8, { geo: b.U.pole, tint: pick(b, S.flesh), cast: false });
    }
  }
  for (let i = 0; i < (low ? 3 : 6); i++) {
    const w = range(b, 26, 46);
    b.add('chitin', b.U.dome, range(b, -40, 40), range(b, 38, 50), range(b, -16, 16), w, range(b, 14, 26), w * 0.8, { rx: range(b, -0.3, 0.3), ry: range(b, 0, TAU), rz: range(b, -0.3, 0.3), tint: pick(b, S.plates) });
  }
  for (let i = 0; i < (low ? 2 : 5); i++) {
    const w = range(b, 9, 17), s = pick(b, SIDES);
    b.add('broodGlow', b.U.ball6, range(b, -44, 44), range(b, 14, 46), s * range(b, 26, 32), w, w * 1.3, w, { cast: false, glow: S.glow, tint: S.sac });
  }
  b.add('resin', pick(b, b.U.blobs), 0, 0, 0, 130, 5, 104, { cast: false });
});

/** A trunk of strands that has crept up something 260 high and leans on it, its back to +X: over the benches, round silos and legs of steel. */
export const vine = model('vine', 'tree', (b, low) => {
  const S = M.shroud, n = low ? 4 : 7;
  for (let i = 0; i < n; i++) {
    let x = range(b, -60, -20), y = -10, z = range(b, -60, 60), t = range(b, 13, 24);
    const steps = low ? 3 : 5, rise = 250 * range(b, 0.6, 1) / steps;
    for (let k = 0; k < steps; k++) {
      const nx = x + range(b, 10, 34), ny = y + rise, nz = z * 0.8 + range(b, -26, 26);
      b.beam('sinew', x, y, z, nx, ny, nz, t, { geo: b.U.pole, tint: pick(b, S.flesh), cast: k < 2 });
      if (!low && k === 1 + (i % 3)) b.add('broodGlow', b.U.ball6, nx - 8, ny, nz, t * 1.5, t * 2.1, t * 1.5, { cast: false, glow: S.glow, tint: S.sac });
      [x, y, z, t] = [nx, ny, nz, t * 0.8];
    }
  }
  for (let i = 0; i < (low ? 2 : 4); i++) {
    const w = range(b, 50, 90);
    b.add('chitin', b.U.dome, range(b, -40, 10), range(b, -4, 60), range(b, -60, 60), w, w * 0.5, w * 0.8, { ry: range(b, 0, TAU), rz: -0.5, tint: pick(b, S.plates) });
  }
  b.add('resin', pick(b, b.U.blobs), -40, 0, 0, 170, 6, 150, { cast: false });
});

export const MINE_DECOR = { floodmast, shroud, vine };

/** Haul truck: a cab beside the engine, a great dump body, wheels as high as a man. Modelled at 92 x 52 x 50. */
export function haulTruck(b, low) {
  b.box('metalDark', 0, 12, 0, 84, 8, 26);
  b.box('paint', 30, 14, 0, 26, 16, 44, { paint: true });
  b.box('paint', 33, 30, 11, 18, 14, 18, { paint: true });
  if (!low) {
    b.add('glass', b.U.plane, 42.6, 37, 11, 15, 8, 1, { ry: HALF_PI, rough: 0.1, metal: 0.4, cast: false });
    b.box('metalDark', 43.4, 13, 0, 1.6, 12, 30, SMALL);
    for (const s of SIDES) b.box('paint', 44, 26, s * 19, 2, 1.4, 6, { paint: true, cast: false });
  }
  b.beam('paint', -44, 26, 0, 20, 30, 0, 9, { depth: 46, paint: true });
  for (const s of SIDES) b.beam('paint', -42, 34, s * 22.5, 16, 40, s * 22.5, 18, { depth: 3, paint: true });
  b.beam('paint', 15, 30, 0, 21, 50, 0, 3, { depth: 47, paint: true });
  b.beam('paint', 20, 49, 0, 44, 51, 0, 3, { depth: 44, paint: true });
  for (const [x, zs] of [[27, [21]], [-24, [16, 23]]]) for (const s of SIDES) for (const z of zs) {
    b.add('rubber', b.U.cyl, x, 12, s * z, 25, 9, 25, { rx: HALF_PI });
    if (!low) b.add('metalDark', b.U.cyl8, x, 12, s * (z + 4.8), 12, 1, 12, { rx: HALF_PI, cast: false });
  }
}
