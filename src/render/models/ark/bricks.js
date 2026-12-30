// What the ark is built with: thousands of plain blocks, plates and bodies written straight into one geometry. Each vertex carries `aArk`: what kind of
// surface it is on (KIND), how much of the light of the streets falls on it, and whether it turns with the barrel of the gun.
import * as THREE from 'three';

export const KIND = { plain: 0, rooms: 1, works: 2, armour: 3, gallery: 4, charge: 5 };
const FACES = [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]]; // of corners numbered by x + 2 y + 4 z

/** Seeded random numbers. */
export function dice(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

function layer() {
  const at = [], normal = [], color = [], ark = [];
  return {
    at, normal, color, ark,
    make() {
      const g = new THREE.BufferGeometry(), set = (name, list, n) => g.setAttribute(name, new THREE.Float32BufferAttribute(list, n));
      set('position', at, 3); set('normal', normal, 3); set('color', color, 3); set('aArk', ark, 3);
      return g;
    },
  };
}

export function createBricks(palette, gain) {
  const layers = { body: layer(), glow: layer() }, lights = [], colors = new Map();
  let turns = 0; // 1 for what is built while `turning`
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), mid = new THREE.Vector3();
  function paint(name, by = 1) {
    if (!colors.has(name)) colors.set(name, new THREE.Color(palette[name] ?? name));
    const { r, g, b: blue } = colors.get(name);
    return [r * by, g * by, blue * by];
  }
  /** A quad of points, turned to face away from `from`; street: light of the streets at each of its points. */
  function quad(L, p, from, tint, kind, street) {
    a.fromArray(p[2]).sub(b.fromArray(p[0])); b.fromArray(p[3]).sub(c.fromArray(p[1])); a.cross(b).normalize();
    mid.set(0, 0, 0); for (const q of p) mid.x += q[0] / 4, mid.y += q[1] / 4, mid.z += q[2] / 4;
    const out = a.dot(mid.sub(c.fromArray(from))) > 0, order = out ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
    if (!out) a.negate();
    for (const i of order) { L.at.push(...p[i]); L.normal.push(a.x, a.y, a.z); L.color.push(...tint); L.ark.push(kind, street[i], turns); }
  }
  /** A quad with a normal at each point. */
  function facet(p, n, { m = 'hull', shade = 1, kind = 0, street = 0, on = 'body' } = {}) {
    const L = layers[on], tint = paint(m, shade * (on === 'glow' ? gain[m] ?? 1 : 1));
    a.fromArray(p[2]).sub(b.fromArray(p[0])); b.fromArray(p[3]).sub(c.fromArray(p[1])); a.cross(b);
    for (const i of a.dot(b.fromArray(n[0]).add(c.fromArray(n[2]))) > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) { L.at.push(...p[i]); L.normal.push(...n[i]); L.color.push(...tint); L.ark.push(kind, street, turns); }
  }
  /** A body of eight corners, numbered by x + 2 y + 4 z. street: at its lower and its upper corners. */
  function hexa(p, { m = 'hull', shade = 1, kind = 0, street = [0, 0], on = 'body', skip = -1 } = {}) {
    const from = [0, 0, 0], tint = paint(m, shade * (on === 'glow' ? gain[m] ?? 1 : 1));
    for (const q of p) for (let i = 0; i < 3; i++) from[i] += q[i] / 8;
    FACES.forEach((f, i) => { if (i !== skip) quad(layers[on], f.map((j) => p[j]), from, tint, kind, f.map((j) => street[(j >> 1) & 1])); });
  }
  /** A block standing at (x, z) from y0 to y1, `w` along and `d` across; low, high: how wide it is there, as shares; yaw: turned about Y; lean: [x, z] of its upper end beside the lower. */
  function block(x, y0, y1, z, w, d, { low = 1, high = 1, yaw = 0, lean = [0, 0], ...o } = {}) {
    const k = Math.cos(yaw), s = Math.sin(yaw), p = [];
    for (let i = 0; i < 8; i++) {
      const up = (i >> 1) & 1, f = up ? high : low, u = (i & 1 ? 0.5 : -0.5) * w * f, v = (i >> 2 ? 0.5 : -0.5) * d * f;
      p.push([x + u * k + v * s + up * lean[0], up ? y1 : y0, z - u * s + v * k + up * lean[1]]);
    }
    hexa(p, o);
  }
  /** A beam from one point to another, `w` thick (or [w, h]). */
  function beam(p, q, w, o) {
    const [tw, th] = Array.isArray(w) ? w : [w, w], along = new THREE.Vector3(...q).sub(new THREE.Vector3(...p)).normalize();
    const side = new THREE.Vector3(0, 1, 0).cross(along); if (side.lengthSq() < 1e-4) side.set(1, 0, 0); side.normalize();
    const up = along.clone().cross(side), at = [];
    for (let i = 0; i < 8; i++) { const e = i & 1 ? q : p, u = ((i >> 1) & 1 ? 0.5 : -0.5) * th, v = (i >> 2 ? 0.5 : -0.5) * tw; at.push([e[0] + up.x * u + side.x * v, e[1] + up.y * u + side.y * v, e[2] + up.z * u + side.z * v]); }
    hexa(at, o);
  }
  /** What the makers of kit.js and plating.js make: geometry, as they list it. */
  function body(make, { m = 'hull', ship, shade = 1, at, rot, on = 'body', kind = ship?.[3] ?? 0, street = 0 } = {}) {
    let g = make(); if (g.index) g = g.toNonIndexed();
    if (rot) g.rotateZ(rot[2]).rotateY(rot[1]).rotateX(rot[0]);
    if (at) g.translate(...at);
    const L = layers[on], tint = paint(m, shade * (on === 'glow' ? gain[m] ?? 1 : 1)), { position: P, normal: N } = g.attributes;
    for (let i = 0; i < P.count; i++) { L.at.push(P.getX(i), P.getY(i), P.getZ(i)); L.normal.push(N.getX(i), N.getY(i), N.getZ(i)); L.color.push(...tint); L.ark.push(kind, street, turns); }
  }
  return {
    quad: (p, from, { m = 'hull', shade = 1, kind = 0, street = 0 } = {}) => quad(layers.body, p, from, paint(m, shade), kind, [street, street, street, street]),
    facet, hexa, block, beam, body, mirror(fn) { fn(1); fn(-1); },
    /** What fn builds turns with the barrel of the gun. */
    turning(fn) { turns = 1; fn(); turns = 0; },
    glow: (x, y0, y1, z, w, d, m, o) => block(x, y0, y1, z, w, d, { m, on: 'glow', ...o }),
    light: (at, size, color, rate = 0, late = 0) => lights.push([...at, size, color, rate, late]),
    make: () => ({ body: layers.body.make(), glow: layers.glow.make(), lights }),
  };
}
