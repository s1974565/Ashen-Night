/** A frame owns the buffer returned by drain. Each event keeps its original payload object. */
type Queued<Payloads> = {
  [Name in keyof Payloads]: Payloads[Name] & { type: Name }
}[keyof Payloads];

export class EventQueue<Payloads extends object = Record<string, object>> {
  items: Queued<Payloads>[] = [];

  emit<Name extends keyof Payloads>(type: Name, ...args: {} extends Payloads[Name]
    ? [data?: Payloads[Name] & { type?: never }]
    : [data: Payloads[Name] & { type?: never }]): void;
  emit(type: keyof Payloads, event: object = {}) {
    const queued = event as Queued<Payloads>;
    queued.type = type;
    this.items.push(queued);
  }

  drain() {
    const frame = this.items;
    this.items = [];
    return frame;
  }
}
