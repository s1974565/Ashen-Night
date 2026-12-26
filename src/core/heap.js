// Binary min-heap of numeric keys with integer payloads, kept in two flat arrays so pushing allocates nothing once it has grown.
export class MinHeap {
  constructor() {
    this.keys = [];
    this.values = [];
    this.size = 0;
  }
  clear() {
    this.size = 0;
  }
  /** The smallest key; Infinity when empty. */
  get min() {
    return this.size ? this.keys[0] : Infinity;
  }
  push(key, value) {
    const { keys, values } = this;
    let i = this.size++;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (keys[p] <= key) break;
      keys[i] = keys[p];
      values[i] = values[p];
      i = p;
    }
    keys[i] = key;
    values[i] = value;
  }
  /** Remove the entry with the smallest key and return its value. */
  pop() {
    const { keys, values } = this, top = values[0], n = --this.size, key = keys[n], value = values[n];
    let i = 0;
    for (;;) {
      let c = 2 * i + 1;
      if (c >= n) break;
      if (c + 1 < n && keys[c + 1] < keys[c]) c++;
      if (keys[c] >= key) break;
      keys[i] = keys[c];
      values[i] = values[c];
      i = c;
    }
    keys[i] = key;
    values[i] = value;
    return top;
  }
}
