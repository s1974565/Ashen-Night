import type * as Three from 'three';
import type { RenderContext } from '../types.ts';
import type { Point } from '../../core/math.ts';
import type { Breach } from '../../sim/terrain.ts';
import type { Bucket } from './builder.ts';
import type { Shading } from './shader.ts';
import type { RubbleEntry, CollapseInfo } from './rubble.ts';
// Rubble that piles up during a fight without hitches: piles are modelled a few per frame and appended to preallocated
// meshes ("pages", one being filled per chunk and kind), so only the new vertices travel to the GPU. The shader keeps a
// pile under the ground until its start time, which leaves the frames needed to model it.
import { PROPS } from '../../config/index.ts';
import { ATTRIBUTES, createBuilder, meshesFrom } from './builder.ts';
import { rubbleModel } from './rubble.ts';

type PageKind = keyof typeof PROPS.collapse.rubble.pages;
interface Pile { e: RubbleEntry & Point; slot: number; base: number; info: CollapseInfo | null; start: number; breach?: Breach | null }

const rubble = PROPS.collapse.rubble;
const INDEX_ROOM = 3; // indices reserved per vertex

/** Every rubble pile of one map, in `group`; the first pages are made here so the GPU knows them before the fight. */
export function* buildRubblePool(ctx: RenderContext, shading: Shading, group: Three.Group, chunkOf: (posX: number, posY: number) => string) {
  const builder = createBuilder(ctx, rubble.pileRoom);
  type Page = ReturnType<typeof createPage>;
  const spare: Record<PageKind, Page[]> = { lit: [], flat: [] };
  const filling = new Map<string, Page>();
  const queue: Pile[] = [];

  function addPage(kind: PageKind, room: number) {
    const page = createPage(ctx, shading, kind, room);
    group.add(page.mesh);
    return page;
  }

  /** The page a bucket goes to: the chunk's open one while it has room, else a spare or a new one. */
  function pageFor(chunk: string, bucket: Bucket) {
    const { kind, verts, idx } = bucket;
    if (kind !== 'lit' && kind !== 'flat') throw new Error(`Unexpected rubble material ${kind}`);
    const key = chunk + kind;
    let page = filling.get(key);
    if (!page?.fits(bucket)) {
      page = spare[kind].pop();
      if (!page?.fits(bucket)) page = addPage(kind, Math.max(rubble.room[kind], verts, Math.ceil(idx.length / INDEX_ROOM)));
      filling.set(key, page);
    }
    return page;
  }

  function model({ e: entry, slot, base, info, breach }: Pile) {
    builder.begin(entry.x, base, entry.y, -(entry.rot || 0), { pid: slot, seed: Math.round(entry.x * 31 + entry.y * 17) });
    rubbleModel(builder, entry, info, breach && { ...breach, base });
    const chunk = chunkOf(entry.x, entry.y);
    builder.drain((bucket) => pageFor(chunk, bucket).append(bucket));
  }

  /** Index of the queued pile that rises first. */
  function soonest() {
    let best = 0;
    for (let index = 1; index < queue.length; index++) if (queue[index].start < queue[best].start) best = index;
    return best;
  }

  for (const kind of ['lit', 'flat'] as const) {
    for (let index = 0; index < rubble.pages[kind]; index++) {
      spare[kind].push(addPage(kind, rubble.room[kind]));
      yield;
    }
  }
  return {
    /** Queue a pile: map.rubble entry e, its object slot, ground height, collapse info (or null), the time it starts to rise and, of a wall's, what lies there (map.breaches). */
    add(
      inputRubble: RubbleEntry & Point, slot: number, base: number, info: CollapseInfo | null, start: number,
      breach?: Breach | null
    ) { queue.push({ e: inputRubble, slot, base, info, start, breach }); },
    /** Model this frame's share of the queue, soonest first, and everything that is already due. */
    update(time: number) {
      for (let count = Math.max(rubble.perFrame, Math.ceil(queue.length / rubble.spread)); queue.length; count--) {
        const index = soonest();
        if (count <= 0 && queue[index].start > time) return;
        model(queue.splice(index, 1)[0]);
      }
    },
    /** Model the whole queue (rubble that lies on the map from the start). */
    *buildQueued() {
      for (const item of queue.splice(0)) { model(item); yield; }
    },
  };
}

/** A mesh with room for `room` vertices that is filled piece by piece; hidden while empty. */
function createPage(ctx: RenderContext, shading: Shading, kind: PageKind, room: number) {
  const { THREE } = ctx;
  const geometry = new THREE.BufferGeometry<Record<string, Three.BufferAttribute>>();
  const bounds = new THREE.Box3(), pile = new THREE.Box3();
  const index = new THREE.BufferAttribute(new Uint32Array(room * INDEX_ROOM), 1);
  const sphere = new THREE.Sphere(new THREE.Vector3(), 0);
  for (const [name, , Type, size, normalized] of ATTRIBUTES) geometry.setAttribute(name, new THREE.BufferAttribute(new Type(room * size), size, normalized));
  geometry.setIndex(index);
  geometry.setDrawRange(0, 0);
  geometry.boundingSphere = sphere;
  const [mesh] = meshesFrom(ctx, shading, [{ kind, chunk: 'rubble', geometry }]);
  mesh.name = 'rubble';
  mesh.visible = false;
  let verts = 0;
  return {
    mesh,
    fits: (bk: Bucket) => verts + bk.verts <= room && geometry.drawRange.count + bk.idx.length <= room * INDEX_ROOM,
    /** Copy a builder bucket behind what is already there; only that part is uploaded. */
    append(bk: Bucket) {
      for (const [name, field, , size] of ATTRIBUTES) {
        const attr = geometry.attributes[name], data = bk[field];
        attr.array.set(data.a.subarray(0, data.length), verts * size);
        attr.addUpdateRange(verts * size, data.length);
        attr.needsUpdate = true;
      }
      const from = geometry.drawRange.count;
      for (let localIndex = 0; localIndex < bk.idx.length; localIndex++) index.array[from + localIndex] = bk.idx.a[localIndex] + verts;
      index.addUpdateRange(from, bk.idx.length);
      index.needsUpdate = true;
      geometry.setDrawRange(0, from + bk.idx.length);
      bounds.union(pile.setFromArray(bk.pos.a.subarray(0, bk.pos.length))).getBoundingSphere(sphere);
      verts += bk.verts;
      mesh.visible = true;
    },
  };
}
