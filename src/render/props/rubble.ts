import * as swatch from '../../theme/materials.ts';
import type { Point } from '../../core/math.ts';
import type { Breach, Prop } from '../../sim/terrain.ts';
import type { Builder } from './builder.ts';
import type { PropRecord } from './place.ts';
// Rubble piles left by destroyed obstacles (map.rubble): a mound in the ruin's own materials with slabs, wall stubs,
// rebar and planks; toppled tall things leave a debris trail along their fall; vehicles leave burnt scraps.
import { clamp } from '../../core/math.ts';
import { hiveRubble } from './hive.ts';
import { fallenWall } from './fallenwall.ts';
import { plantRubble } from './works.ts';
import { pick, range, chance } from './parts.ts';

export interface RubbleEntry { kind: string; style?: string; rot?: number; hw?: number; hh?: number; r?: number; height?: number }
export interface CollapseInfo extends Point { rec: PropRecord; start: number; dir: number; len: number }
type RubbleLook = (typeof LOOK)[keyof typeof LOOK];

const LOOK = {
  brick: { wall: 'brickWin', chunk: swatch.flame544, mound: swatch.umber497 },
  concrete: { wall: 'panelWin', chunk: swatch.stone674, mound: swatch.stone513 },
  plaster: { wall: 'plasterWin', chunk: swatch.stone800, mound: swatch.stone556 },
  stone: { wall: 'stoneWin', chunk: swatch.stone615, mound: swatch.stone511 },
  wood: { wall: 'plank', chunk: swatch.umber454, mound: swatch.umber421 },
  metal: { wall: 'corrugated', chunk: swatch.steel602, mound: swatch.stone434 },
};
const KIND_LOOK: Record<string, keyof typeof LOOK> = {
  house: 'plaster', barn: 'wood', church: 'stone', shop: 'brick', apartment: 'concrete', highrise: 'concrete', building: 'concrete',
  ruin: 'brick', greenhouse: 'metal', kiosk: 'plaster', gasstation: 'metal', warehouse: 'metal', factory: 'metal', bunker: 'concrete',
  watchtower: 'wood', wall: 'concrete', silo: 'metal', watertower: 'metal', tank: 'metal', pylon: 'metal', turbine: 'metal',
  chimney: 'brick', crane: 'metal', piperack: 'metal', wagon: 'metal', container: 'metal', rig: 'metal', conveyor: 'metal',
  sandbag: 'wood', crate: 'wood', billboard: 'metal', haystack: 'wood', fence: 'wood',
};
const STYLE_LOOK: Record<string, keyof typeof LOOK> = { brick: 'brick', timber: 'wood', prefab: 'metal', farmhouse: 'wood', stone: 'stone', wood: 'wood', concrete: 'concrete',
  panel: 'concrete', balcony: 'concrete', glass: 'concrete', red: 'wood', metal: 'metal', hangar: 'metal' };

/** What the swarm grew breaks into plates. */
const GROWN = new Set(['pillar', 'spire', 'eggs', 'rib', 'scutes']);

/** Draw one rubble entry in the builder's frame (origin = rubble centre on the ground, +X = its rot). breach: of a wall of Reedwater, what lies there (map.breaches), base: the height of the origin. */
export function rubbleModel(builder: Builder, entry: RubbleEntry, info: CollapseInfo | null, breach?: (Breach & { base: number }) | null | undefined) {
  const halfWidth = entry.hw ?? entry.r ?? 20, halfDepth = entry.hh ?? entry.r ?? 20, height = Math.max(3, entry.height ?? 12);
  if (entry.kind === 'tree' || entry.kind === 'bush') return twigs(builder, halfWidth, entry.kind === 'tree');
  if (entry.kind === 'car' || entry.kind === 'bus' || entry.kind === 'truck' || entry.kind === 'wreck') return scraps(builder, halfWidth, halfDepth);
  if (breach) return fallenWall(builder, halfWidth, entry as Prop, breach);
  if (['plant', 'plantgate', 'inner', 'rigcrane'].includes(entry.style!)) return plantRubble(builder, Math.max(halfWidth, halfDepth));
  if (entry.kind === 'fence' || entry.kind === 'sandbag') return brokenLine(builder, halfWidth, halfDepth, height, entry.kind);
  if (info?.rec.style === 'chitin' || GROWN.has(entry.kind)) return hiveRubble(builder, entry.kind, halfWidth, halfDepth, height, info && { a: info.dir - (entry.rot || 0), len: info.len });
  const look = LOOK[STYLE_LOOK[entry.style!] ?? KIND_LOOK[entry.kind] ?? 'concrete'];
  if (info && (entry.kind === 'watertower' || entry.kind === 'pylon' || entry.kind === 'turbine' || entry.kind === 'chimney' || entry.kind === 'crane' || entry.kind === 'silo')) {
    trail(builder, entry, info, look);
  }
  pile(builder, halfWidth, halfDepth, height, look);
}

/** Mound with slabs, wall stubs (with their windows), rebar and planks. */
function pile(builder: Builder, halfWidth: number, halfDepth: number, height: number, look: RubbleLook) {
  builder.add('rubble', pick(builder, builder.rocks), 0, height * 0.25, 0, halfWidth * 1.7, height * 1.2, halfDepth * 1.7, { ry: range(builder, 0, 6.3), tint: look.mound });
  const count = clamp(Math.round((halfWidth * halfDepth) / 260), 6, 34);
  for (let index = 0; index < count; index++) {
    const posX = range(builder, -0.85, 0.85) * halfWidth, posZ = range(builder, -0.85, 0.85) * halfDepth, scale = range(builder, 6, 18) * clamp(height / 30, 0.6, 1.8);
    const edge = 1 - Math.max(Math.abs(posX / halfWidth), Math.abs(posZ / halfDepth));
    const posY = height * 0.45 * edge;
    const roll = builder.rand();
    if (roll < 0.45) {
      builder.add(
        'rubble', pick(builder, builder.chips), posX, posY + scale * 0.1, posZ, scale * 1.4, scale * 0.7,
        scale * 1.2, { ry: range(builder, 0, 6.3), tint: chance(builder, 0.3) ? swatch.stone272 : look.chunk }
      );
    } else if (roll < 0.7) {
      builder.box('concrete', posX, posY - 2, posZ, scale * 1.8, 2.5, scale * 1.2,
        { rx: range(builder, -0.6, 0.6), rz: range(builder, -0.6, 0.6), ry: range(builder, 0, 3), tint: look.chunk, pat: 'plain' });
    } else if (roll < 0.85) {
      builder.beam('rust', posX, posY, posZ, posX + range(builder, -8, 8), posY + range(builder, 6, 16), posZ + range(builder, -8, 8), 0.8, { cast: false });
    } else {
      builder.box('timber', posX, posY, posZ, scale * 2, 1.6, 2.2, { ry: range(builder, 0, 3), rz: range(builder, -0.4, 0.4), tint: swatch.umber396, cast: false });
    }
  }
  // a few standing wall stubs keep the outline readable (and show what the building was)
  const stubs = clamp(Math.round(halfWidth / 30), 1, 4);
  for (let index = 0; index < stubs; index++) {
    const side = Math.floor(builder.rand() * 4), tilt = range(builder, -0.7, 0.7), sh = height * range(builder, 0.9, 2.2);
    const alongX = side < 2, posX = alongX ? tilt * halfWidth : (side === 2 ? 1 : -1) * halfWidth * 0.85, posZ = alongX ? (side === 0 ? 1 : -1) * halfDepth * 0.85 : tilt * halfDepth;
    const len = range(builder, 0.25, 0.5) * (alongX ? halfWidth : halfDepth) * 2;
    builder.box(look.wall, posX, -2, posZ, alongX ? len : 4, sh, alongX ? 4 : len,
      { tint: look.chunk, rz: alongX ? range(builder, -0.12, 0.12) : 0, rx: alongX ? 0 : range(builder, -0.12, 0.12) });
    builder.box('charred', posX, sh - 2, posZ, alongX ? len * 0.9 : 4.4, 1.4, alongX ? 4.4 : len * 0.9, { cast: false });
  }
}

/** Long debris trail where a tall thing fell (local frame: fall direction relative to the rubble rot). */
function trail(builder: Builder, entry: RubbleEntry, info: CollapseInfo, look: RubbleLook) {
  const angle = info.dir - (entry.rot || 0), cx = Math.cos(angle), cz = Math.sin(angle), len = info.len ?? 100;
  for (let tilt = 0.2; tilt < 0.95; tilt += 0.11) {
    const size = range(builder, 6, 14), posX = cx * len * tilt + range(builder, -6, 6), posZ = cz * len * tilt + range(builder, -6, 6);
    if (chance(builder, 0.5)) builder.add(
      'rubble', pick(builder, builder.chips), posX, size * 0.15, posZ, size * 1.6, size * 0.6, size * 1.3,
      { ry: range(builder, 0, 6.3), tint: look.chunk }
    );
    else builder.beam('rust', posX - cz * 6, 1, posZ + cx * 6, posX + cz * 6, range(builder, 2, 6), posZ - cx * 6, 1.4, { cast: false });
  }
}

/** Broken branches and scattered leaves. */
function twigs(builder: Builder, halfWidth: number, tree: boolean) {
  for (let index = 0; index < (tree ? 5 : 3); index++) {
    const angle = range(builder, 0, 6.3), length = range(builder, 6, 16);
    builder.beam('bark', Math.cos(angle) * halfWidth * 0.4, 1, Math.sin(angle) * halfWidth * 0.4, Math.cos(angle) * (halfWidth * 0.4 + length), range(builder, 1, 4),
      Math.sin(angle) * (halfWidth * 0.4 + length), 1.2, { cast: false });
  }
  builder.add('dry', pick(builder, builder.U.blobs), 0, 1, 0, halfWidth * 1.6, 3, halfWidth * 1.4, { cast: false });
}

/** Burnt scraps around a burnt-out vehicle. */
function scraps(builder: Builder, halfWidth: number, halfDepth: number) {
  for (let index = 0; index < 5; index++) {
    const angle = range(builder, 0, 6.3), radius = range(builder, 1.1, 1.8);
    builder.box(
      'charred', Math.cos(angle) * halfWidth * radius, 0, Math.sin(angle) * halfDepth * radius,
      range(builder, 3, 7), 1, range(builder, 2, 5), { ry: angle, rz: range(builder, -0.3, 0.3), cast: false }
    );
  }
  builder.add('rubber', builder.U.torus, halfWidth * 1.3, 2, halfDepth * 0.8, 7, 7, 7, { rx: 1.4, cast: false });
}

/** Broken fence posts / burst sandbags along a line. */
function brokenLine(builder: Builder, halfWidth: number, halfDepth: number, height: number, kind: string) {
  const long = halfWidth >= halfDepth, length = long ? halfWidth : halfDepth;
  for (let progress = -length; progress < length; progress += range(builder, 8, 18)) {
    const posX = long ? progress : range(builder, -3, 3), posZ = long ? range(builder, -3, 3) : progress;
    if (kind === 'sandbag') builder.box('sandbag', posX, 0, posZ, 10, range(builder, 3, 6), 7, { ry: range(builder, 0, 3), cast: false });
    else builder.box('wood', posX, 0, posZ, 2, range(builder, 4, height * 2), 2, { rz: range(builder, -0.6, 0.6), rx: range(builder, -0.6, 0.6), cast: false });
  }
}
