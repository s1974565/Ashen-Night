// Looks over the shoulder of a stand-in WebGL context (gl.mjs): keeps what is uploaded and, at every draw, reads what the draw
// would read. Finds NaN and Infinity in uniforms, instance matrices and vertices, and draws that run past the end of a buffer.

const FLOAT_UNIFORMS = ['uniform1f', 'uniform2f', 'uniform3f', 'uniform4f'];
const UNIFORM_ARRAYS = ['uniform1fv', 'uniform2fv', 'uniform3fv', 'uniform4fv'];
const MATRICES = ['uniformMatrix2fv', 'uniformMatrix3fv', 'uniformMatrix4fv'];
const BYTES = 4;

/** The name three.js gives the program: its material's. */
const nameOf = (program) => /#define SHADER_NAME (.+)/.exec(program.shaders[0].source)?.[1] || 'a program';

const firstBad = (list, from = 0, to = list.length) => {
  for (let i = from; i < to; i++) if (!Number.isFinite(list[i])) return i;
  return -1;
};

export function createWatch(gl, { report, attributesOf }) {
  const usual = { attributes: new Map(), elements: null };
  let vao = usual, arrayBuffer = null, program = null;
  const after = (name, look) => {
    const original = gl[name];
    gl[name] = (...args) => { look(...args); return original(...args); };
  };

  after('useProgram', (p) => { program = p; });
  after('bindVertexArray', (v) => { vao = v ? (v.state ??= { attributes: new Map(), elements: null }) : usual; });
  after('bindBuffer', (target, buffer) => {
    if (target === gl.ELEMENT_ARRAY_BUFFER) vao.elements = buffer;
    else if (target === gl.ARRAY_BUFFER) arrayBuffer = buffer;
  });
  const bound = (target) => (target === gl.ELEMENT_ARRAY_BUFFER ? vao.elements : target === gl.ARRAY_BUFFER ? arrayBuffer : null);

  // buffer: { data (a copy), floats (the same as numbers, or null), checked (how many of them are known to be fine) }
  after('bufferData', (target, data) => {
    const buffer = bound(target);
    if (!buffer) return;
    const bytes = typeof data === 'number' ? new Uint8Array(data) : new Uint8Array(data.buffer ?? data, data.byteOffset ?? 0, data.byteLength).slice();
    Object.assign(buffer, { data: bytes, floats: data instanceof Float32Array ? new Float32Array(bytes.buffer) : null, checked: 0 });
  });
  after('bufferSubData', (target, offset, data, from = 0, length = data.length - from) => {
    const buffer = bound(target);
    if (!buffer) return;
    const size = data.BYTES_PER_ELEMENT, part = new Uint8Array(data.buffer, data.byteOffset + from * size, length * size);
    if (offset + part.length > buffer.data.length) return report(`${data.constructor.name} upload past the end of its buffer: ${offset + part.length} of ${buffer.data.length} bytes`);
    buffer.data.set(part, offset);
    buffer.checked = Math.min(buffer.checked, offset / BYTES);
  });

  const attribute = (at) => {
    if (!vao.attributes.has(at)) vao.attributes.set(at, { on: false, divisor: 0 });
    return vao.attributes.get(at);
  };
  after('enableVertexAttribArray', (at) => { attribute(at).on = true; });
  after('disableVertexAttribArray', (at) => { attribute(at).on = false; });
  after('vertexAttribDivisor', (at, divisor) => { attribute(at).divisor = divisor; });
  after('vertexAttribPointer', (at, size, type, _, stride, offset) => Object.assign(attribute(at), { buffer: arrayBuffer, size, type, stride, offset }));
  after('vertexAttribIPointer', (at, size, type, stride, offset) => Object.assign(attribute(at), { buffer: arrayBuffer, size, type, stride, offset }));

  /** What the attributes of this draw read: `vertices` and `instances` of them (an indexed draw, without `vertices`, may read them all). */
  function look(vertices, instances) {
    for (const { name, location, slots } of attributesOf(program)) {
      for (let k = 0; k < slots; k++) {
        const a = vao.attributes.get(location + k);
        if (!a?.on) continue;
        if (!a.buffer?.data) { report(`${nameOf(program)}: ${name} is read from an empty buffer`); continue; }
        if (a.type !== gl.FLOAT || !a.buffer.floats) continue;
        const { floats } = a.buffer, step = a.stride ? a.stride / BYTES : a.size;
        const n = a.divisor ? Math.ceil(instances / a.divisor) : vertices ?? Math.floor(floats.length / step);
        if (!n) continue;
        const end = a.offset / BYTES + (n - 1) * step + a.size;
        if (end > floats.length) { report(`${nameOf(program)}: ${name} is too short for ${n} ${a.divisor ? 'instances' : 'vertices'}`); continue; }
        if (end <= a.buffer.checked) continue;
        const bad = firstBad(floats, a.buffer.checked, end);
        if (bad >= 0) report(`${nameOf(program)}: ${name} holds ${floats[bad]} at ${a.divisor ? 'instance' : 'vertex'} ${Math.floor(bad / step)} of ${n}`);
        a.buffer.checked = end;
      }
    }
  }
  after('drawArrays', (_, first, count) => look(first + count, 1));
  after('drawArraysInstanced', (_, first, count, instances) => look(first + count, instances));
  after('drawElements', () => look(undefined, 1));
  after('drawElementsInstanced', (_, __, ___, ____, instances) => look(undefined, instances));

  const uniform = (location, values) => {
    if (location && firstBad(values) >= 0) report(`${nameOf(location.program)}: uniform ${location.name} is ${[...values].slice(0, 4)}`);
  };
  for (const name of FLOAT_UNIFORMS) after(name, (location, ...values) => uniform(location, values));
  for (const name of UNIFORM_ARRAYS) after(name, uniform);
  for (const name of MATRICES) after(name, (location, _, values) => uniform(location, values));
}
