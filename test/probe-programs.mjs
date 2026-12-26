// Which shader programs are linked when, and which of them the page had to wait for inside a draw: warm-up must leave none.
// usage: PLAYWRIGHT=… CHROME=… node test/probe-programs.mjs [query] [quality]
import { openGame, loaded } from './page.mjs';
import { withWrap } from './lib/webgl.mjs';

const [query = 'skirmish=township:rain:night&seed=3', quality = 'medium'] = process.argv.slice(2);

function hook(wrap) {
  const L = (window.__links = []), names = new WeakMap(), src = new WeakMap();
  wrap('shaderSource', function (o, a) { src.set(a[0], a[1]); return o.apply(this, a); });
  wrap('attachShader', function (o, a) { (names.get(a[0]) ?? names.set(a[0], []).get(a[0])).push(src.get(a[1])); return o.apply(this, a); });
  wrap('linkProgram', function (o, a) {
    const stack = new Error().stack, [vs, fs] = names.get(a[0]);
    const defines = (s) => [...s.matchAll(/^#define ([A-Z_0-9]+.*)$/gm)].map((m) => m[1]).filter((d) => !/^(varying|gl_|PI|RECIPROCAL|EPSILON|texture|PHONG)/.test(d));
    L.push({ at: Math.round(performance.now()), type: vs.match(/SHADER_TYPE (\w+)/)?.[1], name: vs.match(/SHADER_NAME (.*)/)?.[1], compiled: /\bcompile\b|prepareMaterial/.test(stack), defines: defines(vs).concat(defines(fs)).filter((d) => !/SHADER_/.test(d)),
      source: vs + fs,
      hash: [...(vs + fs)].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) | 0, 7), stack: stack.split('\n').slice(3, 12).map((l) => l.trim().split(' ')[1]).join(' < ') });
    return o.apply(this, a);
  });
}
const { browser, page, errors } = await openGame({ query, quality, width: 480, height: 270, init: withWrap(hook) });
await loaded(page);
const links = await page.evaluate(() => window.__links);
await browser.close();
const seen = new Map();
for (const l of links) seen.set(l.hash, (seen.get(l.hash) || 0) + 1);
if (errors.length) console.log('errors', errors);
console.log(`${links.length} programs, ${seen.size} different, ${links.filter((l) => !l.compiled).length} linked inside a draw`);
const about = (l) => `${l.at} ${l.type} ${l.name} [${l.defines.join(', ')}]`;
for (const l of links.filter((x) => !x.compiled)) console.log('IN DRAW', about(l), '\n   ', l.stack, links.some((x) => x !== l && x.hash === l.hash) ? '\n    its twin was warmed up' : `\n    ${difference(l)}`);
/** What a program linked in a draw has that its nearest warmed-up relative has not, and the other way round. */
function difference(l) {
  const lines = (x) => (x.lines ??= new Set(x.source.split('\n'))), mine = lines(l);
  let best = null;
  for (const x of links) {
    if (!x.compiled || x.type !== l.type || x.hash === l.hash) continue;
    const more = [...mine].filter((t) => !lines(x).has(t)), less = [...lines(x)].filter((t) => !mine.has(t));
    if (!best || more.length + less.length < best.more.length + best.less.length) best = { more, less };
  }
  return best && `+ ${best.more.slice(0, 6).join(' ⏎ ')}\n    - ${best.less.slice(0, 6).join(' ⏎ ')}`;
}
if (process.env.ALL) for (const l of links) console.log(about(l), seen.get(l.hash) > 1 ? `×${seen.get(l.hash)}` : '');
