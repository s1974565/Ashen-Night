// Uniform grid for neighbour queries among many moving circles.
export class SpatialGrid<Item extends { x: number; y: number }> {
  readonly cell: number;
  readonly ox: number;
  readonly oy: number;
  readonly cols: number;
  readonly rows: number;
  readonly buckets: Item[][];
  private readonly used: Item[][] = [];

  /** origin: world coordinate of the grid's (0,0) corner, so items slightly outside the arena still index. */
  constructor(width: number, height: number, cell: number, originX = 0, originY = 0) {
    this.cell = cell;
    this.ox = originX;
    this.oy = originY;
    this.cols = Math.max(1, Math.ceil(width / cell));
    this.rows = Math.max(1, Math.ceil(height / cell));
    this.buckets = Array.from({ length: this.cols * this.rows }, () => []);
  }
  clear() {
    for (const bucket of this.used) bucket.length = 0;
    this.used.length = 0;
  }
  key(x: number, y: number) {
    const column = Math.min(this.cols - 1, Math.max(0, Math.floor((x - this.ox) / this.cell)));
    const row = Math.min(this.rows - 1, Math.max(0, Math.floor((y - this.oy) / this.cell)));
    return row * this.cols + column;
  }
  insert(item: Item) {
    const bucket = this.buckets[this.key(item.x, item.y)];
    if (!bucket.length) this.used.push(bucket);
    bucket.push(item);
  }
  /** Calls fn(item) for every item in cells touching the circle (x,y,r). */
  query(x: number, y: number, radius: number, fn: (item: Item) => void) {
    x -= this.ox;
    y -= this.oy;
    const c0 = Math.max(0, Math.floor((x - radius) / this.cell));
    const c1 = Math.min(this.cols - 1, Math.floor((x + radius) / this.cell));
    const r0 = Math.max(0, Math.floor((y - radius) / this.cell));
    const r1 = Math.min(this.rows - 1, Math.floor((y + radius) / this.cell));
    for (let row = r0; row <= r1; row++) {
      for (let col = c0; col <= c1; col++) {
        const bucket = this.buckets[row * this.cols + col];
        for (let index = 0; index < bucket.length; index++) fn(bucket[index]);
      }
    }
  }
}
