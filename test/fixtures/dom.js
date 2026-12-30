// A small stand-in for the browser's DOM, enough to run src/ui in node: elements with classes, styles, attributes, events
// and simple markup, and a canvas whose context accepts every call. `writes` counts what would touch the page.
const VOID = new Set(['br', 'input', 'stop', 'path']);
export const writes = { count: 0 };
export const canvasLog = { on: false, calls: [] };

class Text {
  constructor(text) { this.data = String(text); this.parentNode = null; }
  get textContent() { return this.data; }
  remove() { detach(this); }
}

function detach(node) {
  const p = node.parentNode;
  if (!p) return;
  p.childNodes.splice(p.childNodes.indexOf(node), 1);
  node.parentNode = null;
}

class ClassList {
  constructor(el) { this.el = el; }
  get list() { return this.el.className.split(/\s+/).filter(Boolean); }
  contains(c) { return this.list.includes(c); }
  toggle(c, on = !this.contains(c)) {
    writes.count++;
    const rest = this.list.filter((x) => x !== c);
    this.el.names = (on ? [...rest, c] : rest).join(' ');
    return on;
  }
  add(...cs) { cs.forEach((c) => this.toggle(c, true)); }
  remove(...cs) { cs.forEach((c) => this.toggle(c, false)); }
}

/** Tag, classes and [attribute] or [attribute=value]. */
function matchesSimple(el, selector) {
  const [, tag, rest] = /^([\w-]*)(.*)$/.exec(selector);
  if (tag && el.tagName !== tag) return false;
  return [...rest.matchAll(/\.([\w-]+)|\[([\w-]+)(?:="?([^\]"]*)"?)?\]/g)].every(([, name, key, value]) => {
    if (name) return el.classList.contains(name);
    const has = key.startsWith('data-') ? el.dataset[key.slice(5)] : el.attributes[key];
    return value === undefined ? has !== undefined : has === value;
  });
}

/** One part of a selector list; the only combinator is the space (somewhere inside). */
function matchesOne(el, selector) {
  const parts = selector.trim().split(/\s+/);
  if (!matchesSimple(el, parts.pop())) return false;
  for (let n = el.parentNode; n && parts.length; n = n.parentNode) if (n instanceof Element && matchesSimple(n, parts.at(-1))) parts.pop();
  return !parts.length;
}

const styles = () => new Proxy({ setProperty(k, v) { writes.count++; this[k] = String(v); } }, {
  set(target, key, value) { writes.count++; target[key] = String(value); return true; },
});

function context(canvas) {
  const gradient = { addColorStop() {} };
  const known = {
    canvas, measureText: (t) => ({ width: String(t).length * 7 }), createLinearGradient: () => gradient, createRadialGradient: () => gradient,
    createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
  };
  return new Proxy(known, {
    get: (t, key) => (key in t ? t[key] : (...args) => { if (canvasLog.on) canvasLog.calls.push([key, ...args.filter((a) => typeof a !== 'object')]); }),
    set: (t, key, value) => { if (canvasLog.on && typeof value !== 'object') canvasLog.calls.push([key, value]); t[key] = value; return true; },
  });
}

export class Element {
  constructor(tag) {
    Object.assign(this, { tagName: tag, childNodes: [], parentNode: null, names: '', attributes: {}, dataset: {}, listeners: {}, style: styles(), value: '', disabled: false });
    this.classList = new ClassList(this);
  }
  get className() { return this.names; }
  set className(v) { writes.count++; this.names = v; }
  get children() { return this.childNodes.filter((n) => n instanceof Element); }
  get firstChild() { return this.childNodes[0] ?? null; }
  get isConnected() { let n = this; while (n.parentNode) n = n.parentNode; return n === (document.documentElement ?? document.body); }
  get textContent() { return this.childNodes.map((n) => n.textContent).join(''); }
  set textContent(v) { this.replaceChildren(...(v === '' ? [] : [String(v)])); }
  set innerHTML(html) { this.replaceChildren(); parse(this, html); }
  get clientWidth() { return 1600; }
  get clientHeight() { return 900; }
  append(...nodes) {
    writes.count++;
    for (const n of nodes) {
      const node = typeof n === 'object' ? n : new Text(n);
      detach(node);
      node.parentNode = this;
      this.childNodes.push(node);
    }
  }
  insertBefore(node, next) {
    writes.count++;
    detach(node);
    node.parentNode = this;
    this.childNodes.splice(next ? this.childNodes.indexOf(next) : this.childNodes.length, 0, node);
  }
  prepend(...nodes) { const rest = [...this.childNodes]; this.append(...nodes, ...rest); }
  replaceChildren(...nodes) { for (const n of [...this.childNodes]) detach(n); this.append(...nodes); }
  remove() { writes.count++; detach(this); }
  setAttribute(k, v) {
    writes.count++;
    if (k === 'class') this.names = String(v);
    else if (k.startsWith('data-')) this.dataset[k.slice(5)] = String(v);
    else this.attributes[k] = String(v);
    if (k === 'disabled' || k === 'checked') this[k] = true;
    if (k === 'value') this.value = String(v);
    if (k === 'width' || k === 'height') this[k] = +v;
  }
  getAttribute(k) { return k === 'class' ? this.names : (k.startsWith('data-') ? this.dataset[k.slice(5)] : this.attributes[k]) ?? null; }
  addEventListener(type, f) { (this.listeners[type] ??= []).push(f); }
  removeEventListener(type, f) { this.listeners[type] = (this.listeners[type] ?? []).filter((x) => x !== f); }
  /** Runs the listeners of this element, or of all above it too (up to the document and the window) when the event bubbles. */
  dispatchEvent(event) {
    let on = true;
    const own = { target: this, preventDefault() { event.defaultPrevented = true; }, stopPropagation() { on = false; } };
    Object.assign(event, own);
    const path = [this];
    if (event.bubbles) {
      while (path.at(-1).parentNode) path.push(path.at(-1).parentNode);
      for (const top of [document, window]) if (!path.includes(top) && this !== window) path.push(top);
    }
    for (const el of path) {
      event.currentTarget = el;
      for (const f of [...(el.listeners?.[event.type] ?? [])]) f(event);
      if (!on) break;
    }
    return !event.defaultPrevented;
  }
  click() { if (!this.disabled) this.dispatchEvent({ type: 'click', bubbles: true }); }
  focus() { if (!this.disabled) document.activeElement = this; }
  select() {}
  matches(selector) { return selector.split(',').some((one) => matchesOne(this, one)); }
  closest(selector) {
    for (let n = this; n; n = n.parentNode) if (n.matches?.(selector)) return n;
    return null;
  }
  contains(node) { for (let n = node; n; n = n.parentNode) if (n === this) return true; return false; }
  getContext() { return (this.context ??= context(this)); }
  querySelectorAll(selector) {
    const found = [];
    const visit = (el) => el.children.forEach((c) => {
      if (c.matches(selector)) found.push(c);
      visit(c);
    });
    visit(this);
    return found;
  }
  querySelector(selector) { return this.querySelectorAll(selector)[0] ?? null; }
}

function parse(root, html) {
  const open = [root];
  for (const [, close, tag, attrs, selfClosed, text] of html.matchAll(/<(\/?)([\w-]+)([^>]*?)(\/?)>|([^<]+)/g)) {
    if (text !== undefined) open.at(-1).append(text);
    else if (close) open.pop();
    else {
      const el = new Element(tag);
      for (const [, k, v] of attrs.matchAll(/([\w-]+)="([^"]*)"/g)) el.setAttribute(k, v);
      open.at(-1).append(el);
      if (!selfClosed && !VOID.has(tag)) open.push(el);
    }
  }
}

/** The page as text: tags, classes, attributes, styles and words. */
export function serialize(node, indent = '') {
  if (node instanceof Text) return `${indent}"${node.data}"\n`;
  const pairs = (o) => Object.entries(o).filter(([, v]) => typeof v !== 'function' && v !== '').map(([k, v]) => `${k}=${v}`).sort().join(';');
  const names = node.classList.list.sort().join('.');
  return `${indent}<${node.tagName}.${names} ${pairs(node.attributes)} {${pairs(node.dataset)}} [${pairs(node.style)}]${node.disabled ? ' disabled' : ''}>\n${node.childNodes.map((c) => serialize(c, `${indent} `)).join('')}`;
}

/** Put the stand-in on globalThis, with an empty body. */
export function installDom() {
  const body = new Element('body'), store = new Map(), window = new Element('window');
  globalThis.Node = class { static [Symbol.hasInstance](x) { return x instanceof Element || x instanceof Text; } };
  globalThis.document = Object.assign(new Element('document'), { body, createElement: (tag) => new Element(tag), createElementNS: (_, tag) => new Element(tag), createTextNode: (t) => new Text(t) });
  globalThis.window = window;
  globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
  return { body, window };
}
