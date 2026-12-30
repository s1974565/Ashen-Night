// A WebGL2 context that draws nothing: it answers what three.js and the game ask, knows its programs' variables (glsl.mjs) and
// counts the draws. With `checks` it also looks at what is drawn: numbers that are none, and buffers too short for a draw.
import { reflect } from './glsl.mjs';
import { createWatch } from './glwatch.mjs';

/** Enums that code computes with or compares with plain numbers; every other name just gets a number of its own. */
const KNOWN = {
  POINTS: 0, LINES: 1, LINE_LOOP: 2, LINE_STRIP: 3, TRIANGLES: 4, TRIANGLE_STRIP: 5, TRIANGLE_FAN: 6,
  BYTE: 0x1400, UNSIGNED_BYTE: 0x1401, SHORT: 0x1402, UNSIGNED_SHORT: 0x1403, INT: 0x1404, UNSIGNED_INT: 0x1405, FLOAT: 0x1406, HALF_FLOAT: 0x140b,
  TEXTURE0: 0x84c0, TEXTURE_CUBE_MAP_POSITIVE_X: 0x8515, COLOR_ATTACHMENT0: 0x8ce0, NO_ERROR: 0,
  FRAMEBUFFER_COMPLETE: 0x8cd5, ALREADY_SIGNALED: 0x911a, TIMEOUT_EXPIRED: 0x911b,
  COMPLETION_STATUS_KHR: 0x91b1, SAMPLER_2D_SHADOW: 0x8b62, SAMPLER_CUBE_SHADOW: 0x8dc5, SAMPLER_2D_ARRAY_SHADOW: 0x8dc4,
  VERTEX_SHADER: 0x8b31, FRAGMENT_SHADER: 0x8b30, ARRAY_BUFFER: 0x8892, ELEMENT_ARRAY_BUFFER: 0x8893,
};
const EXTENSIONS = ['EXT_color_buffer_float', 'EXT_color_buffer_half_float', 'OES_texture_float_linear', 'EXT_texture_filter_anisotropic',
  'KHR_parallel_shader_compile', 'WEBGL_debug_renderer_info', 'WEBGL_lose_context'];
const ANSWERS = {
  VERSION: 'WebGL 2.0 (stand-in)', SHADING_LANGUAGE_VERSION: 'WebGL GLSL ES 3.00 (stand-in)', RENDERER: 'stand-in', VENDOR: 'stand-in',
  UNMASKED_RENDERER_WEBGL: 'stand-in', UNMASKED_VENDOR_WEBGL: 'stand-in', MAX_TEXTURE_IMAGE_UNITS: 16, MAX_VERTEX_TEXTURE_IMAGE_UNITS: 16,
  MAX_COMBINED_TEXTURE_IMAGE_UNITS: 32, MAX_TEXTURE_SIZE: 16384, MAX_CUBE_MAP_TEXTURE_SIZE: 16384, MAX_VERTEX_ATTRIBS: 16, MAX_VERTEX_UNIFORM_VECTORS: 1024,
  MAX_VARYING_VECTORS: 30, MAX_FRAGMENT_UNIFORM_VECTORS: 1024, MAX_SAMPLES: 4, SAMPLES: 0, MAX_UNIFORM_BUFFER_BINDINGS: 24, MAX_TEXTURE_MAX_ANISOTROPY_EXT: 16,
};
const SILENT = `activeTexture bindBufferBase bindFramebuffer bindRenderbuffer bindTexture blendColor blendEquation blendEquationSeparate blendFunc
  blendFuncSeparate blitFramebuffer clear clearBufferfv clearBufferiv clearBufferuiv clearColor clearDepth clearStencil colorMask compileShader compressedTexImage2D
  compressedTexImage3D compressedTexSubImage2D compressedTexSubImage3D copyTexSubImage2D copyTexSubImage3D cullFace deleteFramebuffer
  deleteProgram deleteRenderbuffer deleteShader deleteSync deleteTexture depthFunc depthMask depthRange detachShader disable drawBuffers enable finish flush
  framebufferRenderbuffer framebufferTexture2D framebufferTextureLayer frontFace generateMipmap getBufferSubData hint invalidateFramebuffer lineWidth pixelStorei
  polygonOffset readBuffer readPixels renderbufferStorage renderbufferStorageMultisample sampleCoverage scissor stencilFunc stencilMask stencilOp texImage2D texImage3D
  texParameterf texParameteri texStorage2D texStorage3D texSubImage2D texSubImage3D uniformBlockBinding viewport
  deleteBuffer deleteVertexArray bindBuffer bindVertexArray bufferData bufferSubData enableVertexAttribArray disableVertexAttribArray vertexAttribPointer
  vertexAttribIPointer vertexAttribDivisor vertexAttrib1fv vertexAttrib2fv vertexAttrib3fv vertexAttrib4fv
  uniform1i uniform2i uniform3i uniform4i uniform1ui uniform2ui uniform3ui uniform4ui uniform1iv uniform2iv uniform3iv uniform4iv uniform1uiv uniform2uiv uniform3uiv uniform4uiv
  uniform1f uniform2f uniform3f uniform4f uniform1fv uniform2fv uniform3fv uniform4fv uniformMatrix2fv uniformMatrix3fv uniformMatrix4fv`.split(/\s+/);
const CREATED = ['Buffer', 'Framebuffer', 'Renderbuffer', 'Texture', 'VertexArray'];
const nothing = () => {};

/**
 * script: the game's code, whose upper-case names become the context's constants. report(text): told what `checks` find.
 * Returns { gl, counts: {calls, instances, triangles, linked [names of the programs]} since the caller last set them to 0 }.
 */
export function createGl(canvas, { script, attributes, checks = false, report }) {
  const counts = { calls: 0, instances: 0, triangles: 0, uploadBytes: 0, linked: [] };
  const enums = { ...KNOWN }, names = new Map();
  let next = 0x10000, program = null, lost = false;
  const reflected = new Map();
  for (const [, name] of script.matchAll(/\.([A-Z][A-Z0-9_]+)\b/g)) enums[name] ??= next++;
  for (const name of Object.keys(ANSWERS)) enums[name] ??= next++;
  for (const [name, value] of Object.entries(enums)) names.set(value, name);

  const gl = { ...enums, canvas, drawingBufferColorSpace: 'srgb', unpackColorSpace: 'srgb' };
  for (const name of SILENT) gl[name] = nothing;
  for (const kind of CREATED) gl[`create${kind}`] = () => ({ kind });

  function lose(on) {
    lost = on;
    setTimeout(() => canvas.dispatchEvent({ type: on ? 'webglcontextlost' : 'webglcontextrestored' }), 0);
  }
  const extensions = Object.fromEntries(EXTENSIONS.map((name) => [name, { ...enums, loseContext: () => lose(true), restoreContext: () => lose(false) }]));

  /** What the driver knows about a program; the same sources are only read once. */
  function variables(p) {
    if (p.variables) return p.variables;
    const [vertex, fragment] = [gl.VERTEX_SHADER, gl.FRAGMENT_SHADER].map((type) => p.shaders.find((s) => s.type === type).source);
    const key = `${vertex}\0${fragment}\0${[...p.bound]}`;
    if (!reflected.has(key)) reflected.set(key, reflect(vertex, fragment, p.bound));
    return (p.variables = reflected.get(key));
  }

  function draw(mode, count, instances) {
    if (!program) throw new Error('WebGL stand-in: a draw without a program');
    counts.calls++;
    counts.instances += instances;
    counts.triangles += instances * (mode === gl.TRIANGLES ? count / 3 : mode === gl.TRIANGLE_STRIP || mode === gl.TRIANGLE_FAN ? Math.max(0, count - 2) : 0);
  }

  const answer = {
    ACTIVE_UNIFORMS: (p) => variables(p).uniforms.length, ACTIVE_ATTRIBUTES: (p) => variables(p).attributes.length,
    LINK_STATUS: () => true, COMPLETION_STATUS_KHR: () => true, VALIDATE_STATUS: () => true,
  };

  Object.assign(gl, {
    getContextAttributes: () => attributes,
    isContextLost: () => lost,
    getError: () => gl.NO_ERROR,
    getSupportedExtensions: () => EXTENSIONS,
    getExtension: (name) => extensions[name] ?? null,
    getParameter(value) {
      const name = names.get(value);
      if (name === 'VIEWPORT' || name === 'SCISSOR_BOX') return new Int32Array([0, 0, canvas.width, canvas.height]);
      if (name === 'IMPLEMENTATION_COLOR_READ_FORMAT') return gl.RGBA;
      if (name === 'IMPLEMENTATION_COLOR_READ_TYPE') return gl.UNSIGNED_BYTE;
      return ANSWERS[name] ?? null;
    },
    getShaderPrecisionFormat: () => ({ rangeMin: 127, rangeMax: 127, precision: 23 }),
    checkFramebufferStatus: () => gl.FRAMEBUFFER_COMPLETE,
    fenceSync: () => ({}),
    clientWaitSync: () => gl.ALREADY_SIGNALED,

    createShader: (type) => ({ type, source: '' }),
    shaderSource(shader, source) { shader.source = source; },
    getShaderSource: (shader) => shader.source,
    getShaderParameter: () => true,
    getShaderInfoLog: () => '',
    createProgram: () => ({ shaders: [], bound: new Map(), variables: null, locations: new Map() }),
    attachShader(p, shader) { p.shaders.push(shader); },
    bindAttribLocation(p, location, name) { p.bound.set(name, location); },
    linkProgram(p) {
      p.variables = null;
      counts.linked.push(/#define SHADER_NAME (.+)/.exec(p.shaders[0]?.source)?.[1] ?? 'a program');
    },
    getProgramInfoLog: () => '',
    getProgramParameter: (p, what) => answer[names.get(what)]?.(p) ?? null,
    getActiveUniform: (p, i) => variables(p).uniforms[i],
    getActiveAttrib: (p, i) => variables(p).attributes[i],
    getAttribLocation: (p, name) => variables(p).attributes.find((a) => a.name === name)?.location ?? -1,
    getUniformLocation(p, name) {
      const known = p.locations.get(name);
      if (known || !variables(p).uniforms.some((u) => u.name === name || u.name === `${name}[0]`)) return known ?? null;
      const location = { name, program: p };
      p.locations.set(name, location);
      return location;
    },
    getUniformBlockIndex: () => 0,
    useProgram(p) { program = p; },

    bufferSubData(target, offset, data, from = 0, length = 0) {
      const stride = data.BYTES_PER_ELEMENT ?? 1;
      counts.uploadBytes += length ? length * stride : data.byteLength - from * stride;
    },

    drawArrays: (mode, _, count) => draw(mode, count, 1),
    drawElements: (mode, count) => draw(mode, count, 1),
    drawArraysInstanced: (mode, _, count, instances) => draw(mode, count, instances),
    drawElementsInstanced: (mode, count, _, __, instances) => draw(mode, count, instances),
  });
  if (checks) createWatch(gl, { report, attributesOf: (p) => variables(p).attributes });
  return { gl, counts };
}
