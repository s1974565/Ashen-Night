// Rubble that piles up during a fight without hitches: piles are modelled a few per frame and appended to preallocated
// meshes ("pages", one being filled per chunk and kind), so only the new vertices travel to the GPU. The shader keeps a
// pile under the ground until its start time, which leaves the frames needed to model it.
import { PROPS } from '../../config/index.js';
import { ATTRIBUTES, createBuilder, meshesFrom } from './builder.js';
import { rubbleModel } from './rubble.js';

const R = PROPS.collapse.rubble;
const INDEX_ROOM = 3; // indices reserved per vertex

/** Every rubble pile of one map, in `group`; the first pages are made here so the GPU knows them before the fight. */
export function* buildRubblePool(ctx, shading, group, chunkOf) {
  const b = createBuilder(ctx, R.pileRoom);
  const spare = { lit: [], flat: [] }, filling = new Map(), queue = [];

  function addPage(kind, room) {
    const page = createPage(ctx, shading, kind, room);
    group.add(page.mesh);
    return page;
  }

  /** The page a bucket goes to: the chunk's open one while it has room, else a spare or a new one. */
  function pageFor(chunk, bk) {
    const key = chunk + bk.kind;
    let page = filling.get(key);
    if (!page?.fits(bk)) {
      page = spare[bk.kind].pop();
      if (!page?.fits(bk)) page = addPage(bk.kind, Math.max(R.room[bk.kind], bk.verts, Math.ceil(bk.idx.length / INDEX_ROOM)));
      filling.set(key, page);
    }
    return page;
  }

  function model({ e, slot, base, info, breach }) {
    b.begin(e.x, base, e.y, -(e.rot || 0), { pid: slot, seed: Math.round(e.x * 31 + e.y * 17) });
    rubbleModel(b, e, info, breach && { ...breach, base });
    const chunk = chunkOf(e.x, e.y);
    b.drain((bk) => pageFor(chunk, bk).append(bk));
  }

  /** Index of the queued pile that rises first. */
  function soonest() {
    let best = 0;
    for (let i = 1; i < queue.length; i++) if (queue[i].start < queue[best].start) best = i;
    return best;
  }

  for (const kind of Object.keys(R.pages)) for (let i = 0; i < R.pages[kind]; i++) {
    spare[kind].push(addPage(kind, R.room[kind]));
    yield;
  }
  return {
    /** Queue a pile: map.rubble entry e, its object slot, ground height, collapse info (or null), the time it starts to rise and, of a wall's, what lies there (map.breaches). */
    add(e, slot, base, info, start, breach) { queue.push({ e, slot, base, info, start, breach }); },
    /** Model this frame's share of the queue, soonest first, and everything that is already due. */
    update(time) {
      for (let n = Math.max(R.perFrame, Math.ceil(queue.length / R.spread)); queue.length; n--) {
        const i = soonest();
        if (n <= 0 && queue[i].start > time) return;
        model(queue.splice(i, 1)[0]);
      }
    },
    /** Model the whole queue (rubble that lies on the map from the start). */
    *buildQueued() {
      for (const item of queue.splice(0)) { model(item); yield; }
    },
  };
}

/** A mesh with room for `room` vertices that is filled piece by piece; hidden while empty. */
function createPage(ctx, shading, kind, room) {
  const { THREE } = ctx;
  const geometry = new THREE.BufferGeometry(), bounds = new THREE.Box3(), pile = new THREE.Box3();
  for (const [name, , Type, size, normalized] of ATTRIBUTES) geometry.setAttribute(name, new THREE.BufferAttribute(new Type(room * size), size, normalized));
  geometry.setIndex(new THREE.BufferAttribute(new Uint32Array(room * INDEX_ROOM), 1));
  geometry.setDrawRange(0, 0);
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 0);
  const [mesh] = meshesFrom(ctx, shading, [{ kind, chunk: 'rubble', geometry }]);
  mesh.name = 'rubble';
  mesh.visible = false;
  let verts = 0;
  return {
    mesh,
    fits: (bk) => verts + bk.verts <= room && geometry.drawRange.count + bk.idx.length <= room * INDEX_ROOM,
    /** Copy a builder bucket behind what is already there; only that part is uploaded. */
    append(bk) {
      for (const [name, field, , size] of ATTRIBUTES) {
        const attr = geometry.attributes[name], data = bk[field];
        attr.array.set(data.a.subarray(0, data.length), verts * size);
        attr.addUpdateRange(verts * size, data.length);
        attr.needsUpdate = true;
      }
      const from = geometry.drawRange.count, index = geometry.index;
      for (let i = 0; i < bk.idx.length; i++) index.array[from + i] = bk.idx.a[i] + verts;
      index.addUpdateRange(from, bk.idx.length);
      index.needsUpdate = true;
      geometry.setDrawRange(0, from + bk.idx.length);
      bounds.union(pile.setFromArray(bk.pos.a.subarray(0, bk.pos.length))).getBoundingSphere(geometry.boundingSphere);
      verts += bk.verts;
      mesh.visible = true;
    },
  };
}
