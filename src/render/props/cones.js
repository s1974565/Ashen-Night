// The light cones of lamps go out with their lamps: their meshes have no part in the state texture, so once the slot of one is gone its triangles are folded up.

/** list: the builder's out.cones [{pid, chunk, from, count (vertices)}]; meshes: what became of its buckets. Returns update(alive(cone)). */
export function createCones(list, meshes) {
  const at = new Map(meshes.map((m) => [m.name, m.geometry.attributes.position])), lit = list.filter((c) => c.pid);

  function fold({ chunk, from, count }) {
    const position = at.get(`props:${chunk}:cone`), a = position.array;
    for (let i = from + 1; i < from + count; i++) a.copyWithin(i * 3, from * 3, from * 3 + 3);
    position.addUpdateRange(from * 3, count * 3);
    position.needsUpdate = true;
  }

  return function update(alive) {
    for (let i = lit.length - 1; i >= 0; i--) if (!alive(lit[i])) fold(...lit.splice(i, 1));
  };
}
