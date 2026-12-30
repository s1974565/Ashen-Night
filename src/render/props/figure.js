// A person on foot, for an instanced mesh: the shape, and the material that lets its legs and arms swing (evacuation.js,
// people.js, residents.js).
export const COATS = [0x3c4a5c, 0x6a4a3a, 0x55604a, 0x8a3a30, 0x9a8a6a, 0x2f3a3e, 0xb07a30, 0x6f7f86, 0x7a5a70, 0xc0b8a4];
const SKIN = [0xc89a7a, 0x9a6a4a, 0xe0b898], HAIR = 0x2a221e, TROUSERS = 0x2c3038;
const LIMB = { body: 0, left: 1, right: 2, armLeft: 3, armRight: 4, bag: 5, head: 6 };

/** Puts a shape together of which every vertex knows its limb and whether it is of the coat (and takes the colour of whoever wears it): {part(geometry, x, y, z, color, limb, coat), done()}. */
function shaper(THREE) {
  const pos = [], nrm = [], col = [], limb = [], c = new THREE.Color();
  const part = (geo, x, y, z, color, of, coat = 0) => {
    const g = geo.index ? geo.toNonIndexed() : geo;
    c.set(color);
    for (let i = 0; i < g.attributes.position.count; i++) {
      pos.push(g.attributes.position.getX(i) + x, g.attributes.position.getY(i) + y, g.attributes.position.getZ(i) + z);
      nrm.push(g.attributes.normal.getX(i), g.attributes.normal.getY(i), g.attributes.normal.getZ(i));
      col.push(c.r, c.g, c.b);
      limb.push(of, coat);
    }
    geo.dispose();
  };
  return { part, done() {
    const g = new THREE.BufferGeometry();
    for (const [name, list, n] of [['position', pos, 3], ['normal', nrm, 3], ['color', col, 3], ['limb', limb, 2]]) g.setAttribute(name, new THREE.Float32BufferAttribute(list, n));
    return g;
  } };
}

/** A figure 17 high, looking along +X; `helmet`: the colour of the hard hat it wears at work, with a vest that shines. */
export function figure(THREE, helmet = 0) {
  const { part, done } = shaper(THREE);
  const tube = (top, bottom, h, n = 7) => new THREE.CylinderGeometry(top, bottom, h, n);
  part(tube(1.75, 2.35, 7.4, 8).scale(0.78, 1, 1.12), 0, 10.6, 0, 0xffffff, LIMB.body, 1);
  part(new THREE.SphereGeometry(1.3, 8, 6), 0.15, 15.9, 0, SKIN[0], LIMB.head);
  part(new THREE.SphereGeometry(helmet ? 1.75 : 1.45, 8, 5, 0, Math.PI * 2, 0, Math.PI * (helmet ? 0.5 : 0.56)), helmet ? 0.1 : -0.15, helmet ? 16.2 : 16.05, 0, helmet || HAIR, LIMB.head);
  if (helmet) {
    part(tube(2.05, 2.05, 0.3, 8), 0.35, 16.2, 0, helmet, LIMB.head);
    for (const y of [9.4, 11.6]) part(tube(y > 10 ? 2.12 : 2.34, y > 10 ? 2.2 : 2.42, 0.75, 8).scale(0.8, 1, 1.13), 0, y, 0, 0xf4f6e0, LIMB.body);
  }
  for (const [s, leg, arm] of [[-1, LIMB.left, LIMB.armRight], [1, LIMB.right, LIMB.armLeft]]) {
    part(tube(1.05, 0.75, 7.8, 6), 0, 4.3, s * 1.05, TROUSERS, leg);
    part(new THREE.BoxGeometry(2.6, 0.9, 1.3), 0.5, 0.45, s * 1.05, 0x17181a, leg);
    part(tube(0.72, 0.58, 6.4, 6), 0, 10.7, s * 2.35, 0xffffff, arm, 1);
    part(new THREE.SphereGeometry(0.62, 5, 4), 0, 7.2, s * 2.35, SKIN[0], arm);
  }
  part(new THREE.BoxGeometry(5.4, 4, 1.9), 0, 4.8, 3.3, 0x5a4434, LIMB.bag);
  return done();
}

/** The same of a few boxes, for the many farther off; `bag`: only what it carried, left on the ground. */
export function plainFigure(THREE, bag = false, helmet = 0) {
  const { part, done } = shaper(THREE), box = (x, y, z) => new THREE.BoxGeometry(x, y, z);
  if (bag) {
    part(box(5.6, 4.2, 2.6), 0, 2.1, 0, 0xffffff, LIMB.body, 1);
    part(box(2, 1, 0.6), 0, 4.7, 0, 0x202020, LIMB.body);
    return done();
  }
  part(box(2.6, 7.2, 4.4), 0, 10.6, 0, 0xffffff, LIMB.body, 1);
  part(box(2.3, 2.8, 2.2), 0.1, 16, 0, SKIN[0], LIMB.head);
  part(helmet ? box(3.4, 1.4, 3.2) : box(2.5, 1.1, 2.5), helmet ? 0.1 : -0.1, 17, 0, helmet || HAIR, LIMB.head);
  for (const [s, leg] of [[-1, LIMB.left], [1, LIMB.right]]) part(box(1.7, 8, 1.7), 0, 4, s * 1.05, TROUSERS, leg);
  for (const [s, arm] of [[-1, LIMB.armRight], [1, LIMB.armLeft]]) part(box(1.3, 7, 1.3), 0, 10.4, s * 2.8, 0xffffff, arm, 1);
  part(box(5, 3.8, 1.8), 0, 4.8, 3.3, 0x5a4434, LIMB.bag);
  return done();
}

/** Up to `most` figures of one shape as instances, none of them yet: {mesh, gait (what walkingMaterial reads of each), n (how many are written for this frame), most}. */
export function crowdOf({ THREE, materials }, parent, geometry, most) {
  const gait = new THREE.InstancedBufferAttribute(new Float32Array(most * 3), 3).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('gait', gait);
  const mesh = new THREE.InstancedMesh(geometry, materials.keep('people', () => walkingMaterial(THREE)), most);
  mesh.setColorAt(0, new THREE.Color(0xffffff)); // makes the attribute, all white
  for (const a of [mesh.instanceMatrix, mesh.instanceColor]) a.setUsage(THREE.DynamicDrawUsage);
  mesh.name = 'people';
  mesh.castShadow = false;
  mesh.frustumCulled = false;
  parent.add(mesh);
  const crowd = { mesh, gait, n: 0, most };
  showCrowd(crowd);
  return crowd;
}

/** Shows those of a crowd that are written. */
export function showCrowd({ mesh, gait, n }) {
  mesh.count = n;
  mesh.visible = n > 0;
  if (n) mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = gait.needsUpdate = true;
}

/** A pram, its hood up, handle toward -X. */
export function pram(THREE) {
  const { part, done } = shaper(THREE), box = (x, y, z) => new THREE.BoxGeometry(x, y, z);
  part(box(9, 3.6, 5), 0, 6.4, 0, 0xffffff, LIMB.body, 1);
  part(new THREE.CylinderGeometry(2.7, 2.7, 5.1, 8, 1, false, 0, Math.PI).rotateX(Math.PI / 2), 2, 8.2, 0, 0xb8b8b8, LIMB.body, 1);
  part(box(6.4, 0.9, 4.2), -1, 8.3, 0, 0xd8d0c0, LIMB.body);
  for (const s of [-1, 1]) {
    part(box(5.4, 0.5, 0.5).rotateZ(-0.55), -6.4, 9.4, s * 2.2, 0x33363a, LIMB.body);
    for (const x of [-3.2, 3.2]) part(new THREE.CylinderGeometry(1.7, 1.7, 0.6, 9).rotateX(Math.PI / 2), x, 1.7, s * 2.5, 0x17181a, LIMB.body);
  }
  part(box(0.6, 0.6, 5), -8.7, 10.8, 0, 0x33363a, LIMB.body);
  return done();
}

/** Legs and arms swing about the hip and the shoulder: gait x: where in the step, y: how far, z: 1 carries a bag, 2 waves with an arm over the head,
 * 3 swings a hammer, 4 bends over a weld with both hands before it. In fear: 5 runs with its arms over its head, 6 runs as fast as it can, 7 has its hands to its head, 8 crouches. Waiting: 9 sits, 10 holds a child before it, 11 reaches up for a hand. */
function walkingMaterial(THREE) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 limb; attribute vec3 gait;\nmat2 swing(float a) { float s = sin(a), c = cos(a); return mat2(c, s, -s, c); }')
      .replace('#include <color_vertex>', '#include <color_vertex>\n#ifdef USE_INSTANCING_COLOR\n vColor.xyz = color.xyz * mix(vec3(1.0), instanceColor.xyz, limb.y);\n#endif')
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        float side = limb.x == 1.0 || limb.x == 3.0 ? 1.0 : -1.0, pivot = limb.x < 2.5 ? 8.2 : 13.6;
        mat2 turn = swing(limb.x > 0.5 && limb.x < 4.5 ? sin(gait.x) * gait.y * side * (limb.x == 4.0 && gait.z > 0.5 ? 0.15 : 1.0) : 0.0);
        if (gait.z > 1.5 && gait.z < 2.5 && limb.x == 4.0) turn = swing(2.3 + 0.5 * sin(gait.x * 3.0));
        bool arm = limb.x == 3.0 || limb.x == 4.0, leg = limb.x == 1.0 || limb.x == 2.0;
        float beat = fract(gait.x * 0.16), blow = beat < 0.7 ? smoothstep(0.0, 0.7, beat) : 1.0 - (beat - 0.7) / 0.3; // up slowly, down at once
        mat2 stride = turn;
        float bend = gait.z > 3.5 ? 0.62 : gait.z > 2.5 ? 0.42 - 0.3 * blow : gait.y > 0.7 ? 0.2 : 0.0;
        if (arm && gait.z > 3.5) turn = swing(1.25 + side * 0.12);
        else if (arm && gait.z > 2.5) turn = swing(0.75 + 1.7 * blow);
        bool fear = gait.z > 4.5 && gait.z < 6.5, low = gait.z > 7.5 && gait.z < 8.5;
        if (gait.z > 4.5) bend = fear ? 0.4 : low ? 0.85 : -0.12;
        if (arm && gait.z > 7.5) turn = swing(2.5);
        else if (arm && gait.z > 6.5) turn = swing(2.35 + 0.08 * sin(gait.x));
        else if (arm && gait.z > 5.5) turn = swing(0.45 + 1.35 * sin(gait.x) * side);
        else if (arm && gait.z > 4.5) turn = swing(2.55 + 0.6 * sin(gait.x * 0.9 + side * 1.1));
        bool sits = gait.z > 8.5 && gait.z < 9.5;
        if (gait.z > 8.5) {
          bend = gait.y > 0.7 ? 0.2 : 0.0;
          turn = sits && leg ? swing(1.42) : gait.z > 10.5 && limb.x == 4.0 ? swing(2.5) : arm && gait.z > 9.5 && gait.z < 10.5 ? swing(1.2 + side * 0.1) : stride;
        }
        float back = limb.x == 6.0 && fear ? 2.0 * smoothstep(0.35, 0.8, sin(gait.x * 0.13)) - 2.0 * smoothstep(0.35, 0.8, -sin(gait.x * 0.13)) : 0.0; // a look over the shoulder
        mat2 look = swing(back);
        objectNormal.xz = look * objectNormal.xz;
        mat2 lean = swing(leg ? 0.0 : -bend);
        objectNormal.xy = lean * turn * objectNormal.xy;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        if (limb.x == 6.0) transformed.xz = look * transformed.xz;
        transformed.y -= pivot; transformed.xy = turn * transformed.xy; transformed.y += pivot + abs(sin(gait.x)) * gait.y * 0.5;
        if (sits) transformed.y -= 5.6;
        if (!leg && bend != 0.0) { transformed.y -= 8.2; transformed.xy = lean * transformed.xy; transformed.y += 8.2; }
        if (low) transformed.y = leg ? transformed.y * 0.5 : transformed.y - 4.1;
        if (limb.x == 5.0) transformed *= step(0.5, gait.z) * step(gait.z, 1.5);`);
  };
  mat.customProgramCacheKey = () => 'people3';
  return mat;
}
