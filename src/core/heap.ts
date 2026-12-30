// Binary min-heap of numeric keys with integer payloads, kept in two flat arrays so pushing allocates nothing once it has grown.
export class MinHeap {
  private readonly keys: number[] = [];
  private readonly values: number[] = [];
  size = 0;
  clear() {
    this.size = 0;
  }
  /** The smallest key; Infinity when empty. */
  get min() {
    return this.size ? this.keys[0] : Infinity;
  }
  push(key: number, value: number) {
    const { keys, values } = this;
    let index = this.size++;
    while (index > 0) {
      const parent = (index - 1) >> 1;
      if (keys[parent] <= key) break;
      keys[index] = keys[parent];
      values[index] = values[parent];
      index = parent;
    }
    keys[index] = key;
    values[index] = value;
  }
  /** Remove the entry with the smallest key and return its value. */
  pop() {
    const { keys, values } = this, top = values[0], remaining = --this.size, key = keys[remaining], value = values[remaining];
    let index = 0;
    for (;;) {
      let child = 2 * index + 1;
      if (child >= remaining) break;
      if (child + 1 < remaining && keys[child + 1] < keys[child]) child++;
      if (keys[child] >= key) break;
      keys[index] = keys[child];
      values[index] = values[child];
      index = child;
    }
    keys[index] = key;
    values[index] = value;
    return top;
  }
}
