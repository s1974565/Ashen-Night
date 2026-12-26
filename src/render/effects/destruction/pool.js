// A fixed number of records for things that go on for a while: tanks about to blow, fires, falling towers.

/** A fixed pool of plain records; take() reuses a free slot or the oldest one. */
export function createPool(n, make) {
  const items = Array.from({ length: n }, () => ({ on: false, ...make() }));
  let head = 0;
  return {
    items,
    take() {
      let o = items.find((it) => !it.on);
      if (!o) {
        o = items[head];
        head = (head + 1) % n;
      }
      o.on = true;
      return o;
    },
  };
}
