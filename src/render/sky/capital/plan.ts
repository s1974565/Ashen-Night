// What the capital is made of, as plain data for the 3D horizon (mesh.ts) and the 2D backdrop: always the same city.
// Measured in units of RENDER.sky.capital.unit metres; x east, z south (away from the viewer, who stands in the north), y up.
//   masses, outside (the wall, on the ground there)  [{x, z, rings [{y, x, z, w, d}] (outlines from the foot up, w wide and d deep), seed, lit, glow, arm (of the Lantern: bare above its body, lit by the flame)}]
//   lights  [{x, y, z, kind, seed, way?}]     beams [{x, y, z, seed}]
import { CAPITAL, RENDER } from '../../../config/index.ts';
import { clamp, lerp } from '../../../core/math.ts';
import { hash2 } from '../../../core/noise.ts';

export type Ring = ReturnType<typeof ring>;
export interface Mass {
  x: number; z: number; seed: number; lit: number; glow: number; rings: Ring[];
  great?: boolean; low?: boolean; arm?: boolean; wide?: boolean; outside?: boolean; wall?: boolean;
}
type Landmark = [keyof typeof DESIGNS, number, number, number];

const capital = RENDER.sky.capital, RADIUS = CAPITAL.radius / capital.unit, [SPREAD_X, SPREAD_Z] = capital.spread;

const ring = (posY: number, posX: number, width: number, distance = width, posZ = 0) => ({ y: posY, x: posX, w: width, d: distance, z: posZ });
/** Steps going up: [width, height of its top, taper]. */
function terraces(steps: number[][], deep = 0.8) {
  const rings = [];
  let posY = 0;
  for (const [width, top, taper = 0.94] of steps) {
    rings.push(ring(posY, 0, width, width * deep), ring(top, 0, width * taper, width * taper * deep));
    posY = top;
  }
  return rings;
}

/** The great ones by hand, each as outlines around its own middle, back to front. */
const DESIGNS = {
  // the Lantern: three blades around a shaft of light, on terraces a whole quarter lives on
  lantern: [
    { arm: true, rings: [ring(1000, 130, 560), ring(3200, 90, 400), ring(4900, 290, 270), ring(6100, 170, 160), ring(7250, 0, 30)] },
    { rings: [ring(1200, 0, 150), ring(4500, 0, 110)], glow: 1 },
    { arm: true, rings: [ring(900, -600, 660), ring(2100, -400, 460), ring(3800, -370, 350), ring(4750, -650, 260), ring(5750, -560, 180), ring(6650, -80, 40)] },
    { arm: true, rings: [ring(900, 630, 620), ring(2100, 450, 430), ring(3800, 410, 320), ring(4700, 670, 240), ring(5550, 600, 170), ring(6300, 210, 40)] },
    { rings: terraces([[4600, 280, 0.97], [3700, 640, 0.95], [2700, 1150, 0.92], [1750, 1700, 0.82]]) },
  ],
  mountain: [{ rings: terraces([[3300, 460], [2650, 1150], [2000, 1900], [1380, 2650], [800, 3300], [280, 3850, 0.6]]) }],
  slabs: [
    { rings: [ring(0, -640, 760, 440), ring(3100, -580, 640, 390), ring(4000, -500, 370, 300)] },
    { rings: [ring(0, 660, 820, 440), ring(2700, 610, 670, 390), ring(3350, 560, 440, 300)] },
    ...[[1230, 130], [2000, 105], [2700, 90]].map(([posY, height]) => ({ rings: [ring(posY, 0, 940, 120), ring(posY + height, 0, 940, 120)], glow: 0.2 })),
  ],
  sail: [{ rings: [ring(0, 0, 1400, 400), ring(800, -50, 1240, 370), ring(1600, -180, 980, 320), ring(2400, -420, 650, 260), ring(3000, -720, 290, 180), ring(3300, -900, 60)] }],
  needle: [
    { rings: [ring(0, 0, 520), ring(1700, 0, 330), ring(3500, 0, 170), ring(4700, 0, 24)] },
    ...[[1400, 960], [2200, 720], [2900, 500]].map(([posY, width]) => ({ rings: [ring(posY, 0, width * 0.55), ring(posY + 75, 0, width), ring(posY + 140, 0, width * 0.9)], glow: 0.15 })),
  ],
  gate: [
    { rings: [ring(0, -950, 650, 490), ring(1400, -770, 560, 460), ring(2150, -400, 650, 430), ring(2500, -90, 590, 400)] },
    { rings: [ring(0, 950, 650, 490), ring(1400, 770, 560, 460), ring(2150, 400, 650, 430), ring(2750, 60, 510, 370), ring(3100, 30, 90)] },
  ],
  steps: [{ rings: terraces([[1900, 560], [1380, 1350], [950, 2000], [480, 2550]]) }],
  bastion: [{ rings: terraces([[3000, 330], [2300, 760], [1500, 1180], [700, 1560]]) }],
  blade: [{ rings: [ring(0, 0, 600), ring(1400, 0, 520), ring(2300, 90, 330), ring(2700, 130, 90)] }],
};

/** Where they stand: design, x, z from the middle of the high quarter (before `spread`), size (below 0: mirrored). */
const GREAT = ([
  ['lantern', 0, 0, 1], ['mountain', -5200, 2400, 1.25], ['slabs', 4700, 1500, 1.3], ['sail', -9400, 3000, 1.35], ['needle', 2500, -1500, 1.15], ['gate', 8900, 2600, 1.3],
  ['steps', -2700, -2900, 1.2], ['bastion', 6600, -3400, 1.35], ['blade', -7100, -2300, 1.5], ['needle', -3100, 5200, 1.35], ['mountain', 7000, 6800, -1.3], ['slabs', -11600, 800, -1],
  ['blade', 11300, -400, -1.3], ['steps', 3300, 6200, -1.9], ['sail', 1900, -5600, -0.9], ['gate', -7300, 7300, 1.5], ['blade', -1500, 2600, 1.6], ['bastion', -4400, -5200, -1.1],
  ['needle', 12600, 4200, -1.1], ['slabs', 9600, 8400, 1.35], ['mountain', -13600, 5200, 1], ['blade', 4900, -6200, 1.15], ['steps', -10200, -4600, 1.3], ['sail', 14600, 1200, 1.1],
] as Landmark[]).map(([id, posX, posZ, size], index): Landmark => {
  const top = Math.max(...DESIGNS[id].flatMap(({ rings }) => rings.map(({ y: posY }) => posY))); // none comes near the Lantern
  return [
    id, posX * SPREAD_X, capital.middle + posZ * SPREAD_Z,
    index ? Math.sign(size) * Math.min(Math.abs(size) * capital.great[0], (capital.great[1] * (0.8 + 0.2 * hash2(index, 0, 73))) / top) : size
  ];
});

function great() {
  return GREAT.flatMap(([id, posX, posZ, size], geometry) => DESIGNS[id].map(({ rings, glow = 0, arm = false }: { rings: Ring[]; glow?: number; arm?: boolean }, index) => {
    const scale = Math.abs(size);
    return { x: posX, z: posZ - index * 2, seed: hash2(geometry, index, 5), lit: capital.lit.great, glow, arm, great: true,
      rings: rings.map((position) => ({ y: position.y * scale * capital.tall, x: posX + position.x * size, z: posZ - index * 2, w: position.w * scale, d: position.d * scale })) };
  }));
}

/** The rest: towers gathered in the high quarter and, over the whole ground this side of the middle, a sea of roofs, lower toward the wall. */
function crowd() {
  const out = [];
  for (const district of capital.crowd) {
    const { count, height, width, stray, wide, lit }: typeof district & { stray?: number[]; wide?: boolean } = district;
    for (let column = 0; column < count; column++) {
      const random = (inputSeed: number) => hash2(column + count * 31, inputSeed, 11);
      const angle = random(1) * Math.PI * (wide ? 1 : 2), distance = wide ? Math.sqrt(random(2)) * RADIUS * 0.985 : Math.sqrt(-2 * Math.log(1 - random(2) * 0.98));
      const posX = wide ? Math.cos(angle) * distance : Math.cos(angle) * distance * stray![0], posZ = wide ? -Math.sin(angle) * distance : capital.middle + Math.sin(angle) * distance * stray![1], far = Math.hypot(posX, posZ) / RADIUS;
      if (far > 0.985) continue;
      const inner = 1 - Math.min(1, Math.hypot(posX / 1.6, posZ - capital.middle) / (RADIUS * 0.5)); // 1 in the high quarter
      const localHeight = capital.tall * lerp(...height, random(3) ** 2.2) * (wide ? 0.6 + 0.8 * inner : 1.15 - 0.25 * distance), localWidth = lerp(...width, random(4));
      const seed = random(7), share = lerp(...lit, random(9));
      if (wide && localHeight < capital.plain) { out.push({
        x: posX, z: posZ,
        rings: [ring(0, posX, localWidth, localWidth * 0.8, posZ), ring(localHeight, posX, localWidth, localWidth * 0.8, posZ)],
        seed, lit: share, glow: 0, low: true
      }); continue; }
      const top = random(5), waist = 0.55 + top * 0.35, lean = posX + (random(8) - 0.5) * localWidth * 0.3;
      const rings = [ring(0, posX, localWidth, localWidth * 0.8, posZ), ring(localHeight * waist, posX, localWidth * lerp(0.86, 1, random(6)), localWidth * 0.75, posZ)];
      if (top > 0.45) rings.push(ring(localHeight * waist, lean, localWidth * 0.62, localWidth * 0.5, posZ));
      rings.push(ring(localHeight, lean, localWidth * (top > 0.8 ? 0.08 : 0.56), localWidth * 0.4, posZ));
      out.push({ x: posX, z: posZ, rings, seed, lit: share, glow: 0, low: random(10) > 0.35 || !!wide });
    }
  }
  return out;
}

/** The quarters that have grown outside the wall: low houses, dense along its foot and beside the road, thinning out into the fields and around both its sides. */
function suburbs() {
  const { count, reach, turn, height, width, lit } = capital.suburbs, out = [];
  for (let column = 0; column < count; column++) {
    const random = (seed: number) => hash2(column, seed, 83), angle = (random(0) * 2 - 1) * turn, off = 900 - Math.log(1 - random(1) * 0.96) * reach * (0.45 + 1.1 * Math.abs(angle / turn)), distance = RADIUS + off;
    const posX = Math.sin(angle) * distance, posZ = -Math.cos(angle) * distance, localWidth = lerp(...width, random(2)), localHeight = capital.tall * lerp(...height, random(3) ** 2) * (1 + 0.9 * Math.abs(angle / turn));
    if (Math.abs(posX) < 260 + localWidth) continue; // the road
    out.push({
      x: posX, z: posZ,
      rings: [ring(0, posX, localWidth, localWidth * 0.8, posZ), ring(localHeight, posX, localWidth * lerp(0.5, 1, random(4)), localWidth * 0.8, posZ)],
      seed: random(5), lit: lerp(...lit, random(6)), glow: 0, low: true, outside: true
    });
  }
  return out;
}

/** Quarters beyond the middle, rows of great shapes one behind the other. */
function behind() {
  const { rows, count, height, width, from, step, span } = capital.behind, out = [];
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < count; column++) {
      const random = (seed: number) => hash2(column, seed, 61 + row), wide = span * (1 + row * 0.3), posX = lerp(-wide, wide, (column + random(0)) / count), edge = 1 - Math.abs(posX) / wide;
      const localHeight = capital.tall * lerp(...height, random(1) ** 1.6) * (0.35 + 0.65 * Math.min(1, edge * 2.2)) * (1 + row * 0.1), localWidth = lerp(...width, random(2)), posZ = from + step * (row + random(3) * 0.8);
      const lean = posX + (random(4) - 0.5) * localWidth * 0.4, slim = lerp(0.2, 0.7, random(5));
      out.push({
        x: posX, z: posZ,
        rings: [ring(0, posX, localWidth, localWidth, posZ), ring(localHeight * 0.6, posX, localWidth * 0.85, localWidth, posZ), ring(localHeight * 0.6, lean, localWidth * slim, localWidth, posZ), ring(localHeight, lean, localWidth * slim * (random(6) < 0.4 ? 0.1 : 0.8), localWidth, posZ)],
        seed: random(7), lit: 0.2, glow: 0, low: true
      });
    }
  }
  return out;
}

/** The wall at its foot, around the side we see, with its towers and the gate our road leads to. */
function wall() {
  const out = [], { arc, step, height, tower, gate } = capital.wall, radius = RADIUS, count = Math.ceil((arc * 2 * radius) / step);
  for (let index = 0; index < count; index++) {
    const angle = lerp(-arc, arc, (index + 0.5) / count), posX = Math.sin(angle) * radius, posZ = -Math.cos(angle) * radius, width = (Math.cos(angle) * arc * 2 * radius) / count + 6;
    const big = Math.abs(posX) < step * 0.6, high = index % 3 === 0 ? tower : height;
    out.push({ x: posX, z: posZ, wide: true, rings: [ring(0, posX, width, 60, posZ), ring(height, posX, width, 40, posZ)], seed: hash2(index, 1, 17), lit: 0.05, glow: 0, wall: true });
    if (index % 3 === 0 || big) {
      const localHeight = big ? gate : high;
      out.push({
        x: posX, z: posZ - 8,
        rings: [ring(0, posX, localHeight * 0.5, 90, posZ - 8), ring(localHeight * 0.8, posX, localHeight * 0.36, 80, posZ - 8), ring(localHeight, posX, localHeight * 0.44, 80, posZ - 8)],
        seed: hash2(index, 2, 17), lit: 0.3, glow: 0, wall: true
      });
    }
  }
  return out;
}

const topOf = ({ rings }: Mass) => rings[rings.length - 1];

function lightsOn(masses: Mass[]) {
  const out: { kind: keyof typeof capital.lights.kinds; x: number; y: number; z: number; seed: number; way?: number[] }[] = [], put = (
    kind: keyof typeof capital.lights.kinds, posX: number, posY: number, posZ: number, seed: number,
    way?: number[]
  ) => out.push({ kind, x: posX, y: posY, z: posZ, seed, way }), localLights = capital.lights;
  masses.forEach((middle, index) => {
    const top = topOf(middle), random = (seed: number) => hash2(index, seed, 23);
    if (middle.wall) {
      if (middle.wide && Math.abs(middle.x) < RADIUS * 0.93) for (let column = 0; column < 3; column++) put(
        'wall', middle.x + (column - 1) * top.w * 0.33, capital.wall.height + 6, middle.z - 40, random(column)
      );
      else if (random(5) < localLights.guns) put('gun', top.x, top.y + 10, middle.z - 30, random(6));
      return;
    }
    if (top.y > localLights.warnFrom) put('warn', top.x, top.y + 8, middle.z - 10, random(1));
    if (middle.x > 0 && !middle.great && random(2) < localLights.emergency) put('emergency', top.x, top.y * (0.2 + 0.8 * random(3)), middle.z - middle.rings[0].d / 2 - 5, random(4));
    if (middle.x > 0 && random(8) < localLights.fires) put('fire', middle.x, 40 + random(9) * 160, middle.z - middle.rings[0].d / 2 - 8, random(10));
  });
  put('lamp', 0, capital.flame * capital.tall, GREAT[0][2] - 20, 0.5);
  // what flies: on lanes from one great tower to another, and a few on their own way around
  for (let column = 0; column < localLights.lanes; column++) {
    const random = (seed: number) => hash2(column, seed, 29), [, ax, az] = GREAT[Math.floor(random(0) * GREAT.length)], [, bx, bz] = GREAT[Math.floor(random(1) * GREAT.length)];
    const posY = lerp(500, 2600, random(2)), posZ = Math.min(az, bz) - 1100 * random(3), posX = ax - 1400, dx = bx + 1400 - posX;
    if (Math.abs(dx) > 2400) for (let index = 0; index < localLights.perLane; index++) put('traffic', posX, posY + random(index + 9) * 40, posZ, index / localLights.perLane + random(4), [dx, 0, 0]);
  }
  for (let column = 0; column < localLights.flyers; column++) {
    const random = (seed: number) => hash2(column, seed, 37);
    put(
      'flyer', lerp(-30000, 30000, random(0)), lerp(900, 5000, random(1)),
      capital.middle + lerp(-14000, 9000, random(2)), random(3),
      [lerp(-8000, 8000, random(4)), lerp(-500, 800, random(5)), lerp(-1500, 1500, random(6))]
    );
  }
  return out;
}

/** The whole city. density 0..1: how much of the crowd stands. */
export function capitalPlan(density = 1) {
  const some = (list: Mass[], seed: number) => list.filter((_, index) => hash2(index, seed, 41) < density), order = (list: Mass[]) => list.sort((start, end) => end.z - start.z);
  const masses = order([...behind(), ...great(), ...some(crowd(), 0), ...wall()]);
  const roofs = masses.filter((material) => !material.great && !material.wall && topOf(material).y > 900);
  const beams = Array.from({ length: capital.lights.beams }, (_, buildingIndex) => {
    const middle = roofs[Math.floor(hash2(buildingIndex, 1, 43) * roofs.length)];
    return { x: topOf(middle).x, y: topOf(middle).y, z: middle.z, seed: clamp(hash2(buildingIndex, 2, 43), 0, 1) };
  });
  return { masses, outside: order(some(suburbs(), 2)), lights: lightsOn(masses), beams };
}
