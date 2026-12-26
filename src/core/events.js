// Tiny event queue: the simulation pushes events, render/audio/ui drain them each frame.
export class EventQueue {
  constructor() {
    this.items = [];
  }
  emit(type, data = {}) {
    data.type = type;
    this.items.push(data);
  }
  drain() {
    const out = this.items;
    this.items = [];
    return out;
  }
}
