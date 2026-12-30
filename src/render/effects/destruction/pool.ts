// A fixed number of records for things that go on for a while: tanks about to blow, fires, falling towers.

/** A fixed pool of plain records; take() reuses a free slot or the oldest one. */
export function createPool<Item extends object>(count: number, make: () => Item) {
  const items = Array.from({ length: count }, () => ({ on: false, ...make() }));
  let head = 0;
  return {
    items,
    take() {
      let item = items.find((it) => !it.on);
      if (!item) {
        item = items[head];
        head = (head + 1) % count;
      }
      item.on = true;
      return item;
    },
  };
}
