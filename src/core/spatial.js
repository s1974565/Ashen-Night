// Uniform grid for neighbour queries among many moving circles.
export class SpatialGrid {
  /** origin: world coordinate of the grid's (0,0) corner, so items slightly outside the arena still index. */
  constructor(width, height, cell, originX = 0, originY = 0) {
    this.cell = cell;
    this.ox = originX;
    this.oy = originY;
    this.cols = Math.max(1, Math.ceil(width / cell));
    this.rows = Math.max(1, Math.ceil(height / cell));
    this.buckets = Array.from({ length: this.cols * this.rows }, () => []);
    this.used = []; // buckets that hold something
  }
  clear() {
    for (const b of this.used) b.length = 0;
    this.used.length = 0;
  }
  key(x, y) {
    const c = Math.min(this.cols - 1, Math.max(0, Math.floor((x - this.ox) / this.cell)));
    const r = Math.min(this.rows - 1, Math.max(0, Math.floor((y - this.oy) / this.cell)));
    return r * this.cols + c;
  }
  insert(item) {
    const bucket = this.buckets[this.key(item.x, item.y)];
    if (!bucket.length) this.used.push(bucket);
    bucket.push(item);
  }
  /** Calls fn(item) for every item in cells touching the circle (x,y,r). */
  query(x, y, r, fn) {
    x -= this.ox;
    y -= this.oy;
    const c0 = Math.max(0, Math.floor((x - r) / this.cell));
    const c1 = Math.min(this.cols - 1, Math.floor((x + r) / this.cell));
    const r0 = Math.max(0, Math.floor((y - r) / this.cell));
    const r1 = Math.min(this.rows - 1, Math.floor((y + r) / this.cell));
    for (let row = r0; row <= r1; row++) {
      for (let col = c0; col <= c1; col++) {
        const b = this.buckets[row * this.cols + col];
        for (let i = 0; i < b.length; i++) fn(b[i]);
      }
    }
  }
}
