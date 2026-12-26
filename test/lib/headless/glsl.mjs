// What a linked program would report: the uniforms and attributes its GLSL declares once the preprocessor has run.
// "Active" means named anywhere besides its declaration, which is a little more than a driver keeps.

/** GLSL types → the enum getActiveUniform gives. three.js compares with these numbers. */
const TYPES = {
  float: 0x1406, vec2: 0x8b50, vec3: 0x8b51, vec4: 0x8b52, int: 0x1404, ivec2: 0x8b53, ivec3: 0x8b54, ivec4: 0x8b55,
  uint: 0x1405, uvec2: 0x8dc6, uvec3: 0x8dc7, uvec4: 0x8dc8, bool: 0x8b56, bvec2: 0x8b57, bvec3: 0x8b58, bvec4: 0x8b59,
  mat2: 0x8b5a, mat3: 0x8b5b, mat4: 0x8b5c, sampler2D: 0x8b5e, sampler3D: 0x8b5f, samplerCube: 0x8b60, sampler2DArray: 0x8dc1,
  sampler2DShadow: 0x8b62, samplerCubeShadow: 0x8dc5, sampler2DArrayShadow: 0x8dc4, isampler2D: 0x8dca, usampler2D: 0x8dd2,
};
const SLOTS = { mat2: 2, mat3: 3, mat4: 4 }; // attribute locations a type takes, where that is not one
const ARITHMETIC = /^[\d\s()<>=!&|+\-*/%.]*$/;
const PRECISION = '(?:(?:lowp|mediump|highp)\\s+)?';

/** Replaces the names of object-like macros, again and again as the preprocessor does. */
function expand(text, macros) {
  for (let i = 0; i < 20; i++) {
    const next = text.replace(/\b[A-Za-z_]\w*\b/g, (name) => macros.get(name) ?? name);
    if (next === text) break;
    text = next;
  }
  return text;
}

function evaluate(text, macros) {
  const sum = expand(text, macros).replace(/\b(\d+)[uU]\b/g, '$1').replace(/\b[A-Za-z_]\w*\b/g, '0');
  if (!ARITHMETIC.test(sum)) throw new Error(`glsl: cannot work out "${text}"`);
  return Number(new Function(`return (${sum || 0});`)());
}

const condition = (text, macros) => evaluate(text.replace(/\bdefined\s*(?:\(\s*(\w+)\s*\)|(\w+))/g, (_, a, b) => (macros.has(a ?? b) ? '1' : '0')), macros);

/** The lines that are compiled, and the object-like macros at their end. */
function preprocess(source) {
  const macros = new Map([['GL_ES', '1'], ['__VERSION__', '300']]), out = [], open = []; // open: {on, taken} per #if
  const live = () => open.every((o) => o.on);
  const lines = source.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/\/\/[^\n]*/g, '').replace(/\\\n/g, ' ').split('\n');
  for (const line of lines) {
    const [, word, rest = ''] = /^\s*#\s*(\w+)\s*(.*)$/.exec(line) ?? [];
    if (!word) { if (live()) out.push(line); continue; }
    const top = open.at(-1);
    if (word === 'if' || word === 'ifdef' || word === 'ifndef') {
      const on = live() && !!(word === 'if' ? condition(rest, macros) : macros.has(rest.trim()) === (word === 'ifdef'));
      open.push({ on, taken: on });
    } else if (word === 'elif') {
      top.on = false;
      top.on = !top.taken && open.slice(0, -1).every((o) => o.on) && !!condition(rest, macros);
      top.taken ||= top.on;
    } else if (word === 'else') top.on = !top.taken;
    else if (word === 'endif') open.pop();
    else if (word === 'define' && live()) {
      const [, name, args, body] = /^(\w+)(\([^)]*\))?\s*(.*)$/.exec(rest);
      if (args) out.push(body); // what it names counts as used
      else macros.set(name, body);
    } else if (word === 'undef' && live()) macros.delete(rest.trim());
  }
  if (open.length) throw new Error('glsl: #if without #endif');
  return { text: expand(out.join('\n'), macros), macros };
}

/** `a, b[3]` → [{ name, size (0: no array) }] */
const declarators = (list, macros) => list.split(',').map((one) => {
  const [, name, size] = /^\s*(\w+)\s*(?:\[([^\]]+)\])?/.exec(one);
  return { name, size: size === undefined ? 0 : evaluate(size, macros) };
});

function shader(source) {
  const { text, macros } = preprocess(source), names = new Map(), structs = new Map();
  for (const [name] of text.matchAll(/\b[A-Za-z_]\w*\b/g)) names.set(name, (names.get(name) ?? 0) + 1);
  for (const [, name, value] of text.matchAll(/\bconst\s+int\s+(\w+)\s*=\s*([^;,]+);/g)) macros.set(name, value);
  for (const [, name, body] of text.matchAll(/\bstruct\s+(\w+)\s*\{([^}]*)\}/g)) {
    structs.set(name, [...body.matchAll(new RegExp(`${PRECISION}(\\w+)\\s+([^;]+);`, 'g'))].flatMap(([, type, list]) => declarators(list, macros).map((d) => ({ type, ...d }))));
  }
  return { text, macros, structs, used: (name) => names.get(name) > 1 };
}

/** Uniforms as the API names them: arrays end in [0], every member of every struct is one of its own. */
function* flatten({ type, name, size }, structs) {
  const members = structs.get(type);
  if (!members) {
    if (!TYPES[type]) throw new Error(`glsl: unknown uniform type ${type}`);
    yield { name: size ? `${name}[0]` : name, type: TYPES[type], size: size || 1 };
    return;
  }
  for (let i = 0; i < (size || 1); i++) for (const m of members) yield* flatten({ ...m, name: `${size ? `${name}[${i}]` : name}.${m.name}` }, structs);
}

/** bound: Map of attribute names to the locations asked for. Returns { uniforms: [{name, type, size}], attributes: [{name, type, size, location}] }. */
export function reflect(vertex, fragment, bound = new Map()) {
  const uniforms = new Map(), stages = [shader(vertex), shader(fragment)];
  for (const { text, macros, structs, used } of stages) {
    for (const [, type, list] of text.matchAll(new RegExp(`\\buniform\\s+${PRECISION}(\\w+)\\s+([^;{]+);`, 'g'))) {
      for (const d of declarators(list, macros)) if (used(d.name)) for (const u of flatten({ type, ...d }, structs)) uniforms.set(u.name, u);
    }
  }
  const attributes = [], taken = new Set(), declared = new RegExp(`(?:layout\\s*\\(\\s*location\\s*=\\s*(\\d+)\\s*\\)\\s*)?\\b(?:in|attribute)\\s+${PRECISION}(\\w+)\\s+(\\w+)\\s*;`, 'g');
  for (const [, at, type, name] of stages[0].text.matchAll(declared)) {
    if (stages[0].used(name)) attributes.push({ name, type: TYPES[type], size: 1, slots: SLOTS[type] ?? 1, location: at === undefined ? bound.get(name) : +at });
  }
  const take = (a) => { for (let k = 0; k < a.slots; k++) taken.add(a.location + k); };
  attributes.filter((a) => a.location !== undefined).forEach(take);
  for (const a of attributes.filter((one) => one.location === undefined)) {
    a.location = 0;
    while (Array.from({ length: a.slots }, (_, k) => a.location + k).some((slot) => taken.has(slot))) a.location++;
    take(a);
  }
  return { uniforms: [...uniforms.values()], attributes };
}
