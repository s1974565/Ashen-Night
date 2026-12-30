import type * as Three from 'three';
// What the ark is built with: thousands of plain blocks, plates and bodies written straight into one geometry. Each vertex carries `aArk`: what kind of
// surface it is on (KIND), how much of the light of the streets falls on it, and whether it turns with the barrel of the gun.
import * as THREE from 'three';

import type { BeaconLight } from '../ship.ts';
export type Bricks = ReturnType<typeof createBricks>;
type Layer = ReturnType<typeof layer>;
export interface Facet { m?: string; kind?: number; shade?: number; on?: 'body' | 'glow'; street?: number }
export interface Block extends Omit<Facet, 'street'> { street?: number[]; skip?: number; low?: number; high?: number; yaw?: number; lean?: number[] }
interface BrickBody extends Facet { ship?: number[]; rot?: number[]; at?: [number, number, number] }

export const KIND = { plain: 0, rooms: 1, works: 2, armour: 3, gallery: 4, charge: 5 };
const FACES = [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]]; // of corners numbered by x + 2 y + 4 z

/** Seeded random numbers. */
export function dice(seed: number) {
  let side = seed >>> 0;
  return () => { side = (side + 0x6d2b79f5) | 0; let mixed = Math.imul(side ^ (side >>> 15), 1 | side); mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed; return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296; };
}

function layer() {
  const at: number[] = [], normal: number[] = [], color: number[] = [], ark: number[] = [];
  return {
    at, normal, color, ark,
    make() {
      const geometry = new THREE.BufferGeometry(), set = (name: string, list: number[], count: number) => geometry.setAttribute(name, new THREE.Float32BufferAttribute(list, count));
      set('position', at, 3); set('normal', normal, 3); set('color', color, 3); set('aArk', ark, 3);
      return geometry;
    },
  };
}

export function createBricks(palette: Record<string, Three.ColorRepresentation>, gain: Record<string, number>) {
  const layers = { body: layer(), glow: layer() }, lights: BeaconLight[] = [], colors = new Map<string, THREE.Color>();
  let turns = 0; // 1 for what is built while `turning`
  const start = new THREE.Vector3(), vector = new THREE.Vector3(), localVector = new THREE.Vector3(), mid = new THREE.Vector3();
  function paint(name: string, by = 1) {
    if (!colors.has(name)) colors.set(name, new THREE.Color(palette[name] ?? name));
    const { r: radius, g: geometry, b: blue } = colors.get(name)!;
    return [radius * by, geometry * by, blue * by];
  }
  /** A quad of points, turned to face away from `from`; street: light of the streets at each of its points. */
  function quad(inputLayer: Layer, point: number[][], from: readonly number[], tint: readonly number[], kind: number, street: readonly number[]) {
    start.fromArray(point[2]).sub(vector.fromArray(point[0])); vector.fromArray(point[3]).sub(localVector.fromArray(point[1])); start.cross(vector).normalize();
    mid.set(0, 0, 0); for (const nextPoint of point) mid.x += nextPoint[0] / 4, mid.y += nextPoint[1] / 4, mid.z += nextPoint[2] / 4;
    const out = start.dot(mid.sub(localVector.fromArray(from))) > 0, order = out ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
    if (!out) start.negate();
    for (const index of order) { inputLayer.at.push(...point[index]); inputLayer.normal.push(start.x, start.y, start.z); inputLayer.color.push(...tint); inputLayer.ark.push(kind, street[index], turns); }
  }
  /** A quad with a normal at each point. */
  function facet(point: number[][], count: number[][], { m: material = 'hull', shade = 1, kind = 0, street = 0, on = 'body' }: Facet = {}) {
    const localLayer = layers[on], tint = paint(material, shade * (on === 'glow' ? gain[material] ?? 1 : 1));
    start.fromArray(point[2]).sub(vector.fromArray(point[0])); vector.fromArray(point[3]).sub(localVector.fromArray(point[1])); start.cross(vector);
    for (const index of start.dot(vector.fromArray(count[0]).add(localVector.fromArray(count[2]))) > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) { localLayer.at.push(...point[index]); localLayer.normal.push(...count[index]); localLayer.color.push(...tint); localLayer.ark.push(kind, street, turns); }
  }
  /** A body of eight corners, numbered by x + 2 y + 4 z. street: at its lower and its upper corners. */
  function hexa(point: number[][], { m: material = 'hull', shade = 1, kind = 0, street = [0, 0], on = 'body', skip = -1 }: Block = {}) {
    const from = [0, 0, 0], tint = paint(material, shade * (on === 'glow' ? gain[material] ?? 1 : 1));
    for (const nextPoint of point) for (let index = 0; index < 3; index++) from[index] += nextPoint[index] / 8;
    FACES.forEach((face, index) => { if (index !== skip) quad(
      layers[on], face.map((component) => point[component]), from, tint, kind,
      face.map((component) => street[(component >> 1) & 1])
    ); });
  }
  /** A block standing at (x, z) from y0 to y1, `w` along and `d` across; low, high: how wide it is there, as shares; yaw: turned about Y; lean: [x, z] of its upper end beside the lower. */
  function block(posX: number, y0: number, y1: number, posZ: number, width: number, depth: number, { low = 1, high = 1, yaw = 0, lean = [0, 0], ...object }: Block = {}) {
    const cosine = Math.cos(yaw), sine = Math.sin(yaw), points = [];
    for (let index = 0; index < 8; index++) {
      const up = (index >> 1) & 1, factor = up ? high : low, along = (index & 1 ? 0.5 : -0.5) * width * factor, across = (index >> 2 ? 0.5 : -0.5) * depth * factor;
      points.push([posX + along * cosine + across * sine + up * lean[0], up ? y1 : y0, posZ - along * sine + across * cosine + up * lean[1]]);
    }
    hexa(points, object);
  }
  /** A beam from one point to another, `w` thick (or [w, h]). */
  function beam(point: readonly number[], nextPoint: readonly number[], width: number | number[], inputBlock?: Block) {
    const [tw, th] = Array.isArray(width) ? width : [width, width], along = new THREE.Vector3(...nextPoint).sub(new THREE.Vector3(...point)).normalize();
    const side = new THREE.Vector3(0, 1, 0).cross(along); if (side.lengthSq() < 1e-4) side.set(1, 0, 0); side.normalize();
    const up = along.clone().cross(side), at: number[][] = [];
    for (let index = 0; index < 8; index++) { const endpoint = index & 1 ? nextPoint : point, localAlong = ((index >> 1) & 1 ? 0.5 : -0.5) * th, across = (index >> 2 ? 0.5 : -0.5) * tw; at.push([endpoint[0] + up.x * localAlong + side.x * across, endpoint[1] + up.y * localAlong + side.y * across, endpoint[2] + up.z * localAlong + side.z * across]); }
    hexa(at, inputBlock);
  }
  /** What the makers of kit.ts and plating.ts make: geometry, as they list it. */
  function body(make: () => Three.BufferGeometry, { m: material = 'hull', ship, shade = 1, at, rot, on = 'body', kind = ship?.[3] ?? 0, street = 0 }: BrickBody = {}) {
    let geometry = make(); if (geometry.index) geometry = geometry.toNonIndexed();
    if (rot) geometry.rotateZ(rot[2]).rotateY(rot[1]).rotateX(rot[0]);
    if (at) geometry.translate(...at);
    const localLayer = layers[on], tint = paint(material, shade * (on === 'glow' ? gain[material] ?? 1 : 1)), { position, normal } = geometry.attributes;
    for (let index = 0; index < position.count; index++) { localLayer.at.push(
      position.getX(index), position.getY(index), position.getZ(index)
    ); localLayer.normal.push(normal.getX(index), normal.getY(index), normal.getZ(index)); localLayer.color.push(...tint); localLayer.ark.push(kind, street, turns); }
  }
  return {
    quad: (
      point: number[][], from: number[], { m: material = 'hull', shade = 1, kind = 0, street = 0 }: Facet = {}
    ) => quad(layers.body, point, from, paint(material, shade), kind, [street, street, street, street]),
    facet, hexa, block, beam, body, mirror(fn: (side: number) => void) { fn(1); fn(-1); },
    /** What fn builds turns with the barrel of the gun. */
    turning(fn: () => void) { turns = 1; fn(); turns = 0; },
    glow: (
      posX: number, y0: number, y1: number, posZ: number, width: number, depth: number, material: string,
      inputBlock?: Block
    ) => block(posX, y0, y1, posZ, width, depth, { m: material, on: 'glow', ...inputBlock }),
    light: (at: readonly number[], size: number, color: string, rate = 0, late = 0) => lights.push([...at, size, color, rate, late] as BeaconLight),
    make: () => ({ body: layers.body.make(), glow: layers.glow.make(), lights }),
  };
}
