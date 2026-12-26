// Build: compile the ink story of every language, bundle src/app/main.js with esbuild, inline into one HTML file. usage: node build.mjs [--min]
import fs from 'node:fs';
import { Compiler } from 'inkjs/compiler/Compiler';
import { bundle, inline } from './bundle.mjs';
import { TABLES } from './src/text/index.js';
import { sameInAll, storyShape, tableShape } from './languages.mjs';

/** esbuild plugin: `import … from '<name>'` gives what make() returns ({ contents, loader }) instead of a file. */
const generated = (name, make) => ({
  name,
  setup(build) {
    build.onResolve({ filter: new RegExp(`^${name}$`) }, () => ({ path: name, namespace: name }));
    build.onLoad({ filter: /.*/, namespace: name }, make);
  },
});

const LANGUAGES = Object.keys(TABLES);

function compileInk(file) {
  const compiler = new Compiler(fs.readFileSync(file, 'utf8'));
  const story = compiler.Compile();
  if (compiler.errors.length) throw new Error(`ink errors in ${file}:\n${compiler.errors.join('\n')}`);
  if (compiler.warnings.length) console.warn(`ink warnings in ${file}:\n${compiler.warnings.join('\n')}`);
  return JSON.parse(story.ToJson());
}

/** {language: compiled story}. A save is good in every language, so all stories have to be built alike. */
function compileStories() {
  const stories = Object.fromEntries(LANGUAGES.map((id) => [id, compileInk(`src/text/${id}/story.ink`)]));
  sameInAll(stories, storyShape, 'story.ink');
  return { contents: `export default ${JSON.stringify(stories)};`, loader: 'js' };
}

/** src/audio/worker.js bundled on its own, as text the page can open a Worker from. */
const bundleWorker = async () => ({ contents: await bundle('src/audio/worker.js', { minify: true }), loader: 'text' });

sameInAll(TABLES, tableShape, 'words');
const js = await bundle('src/app/main.js', {
  minify: process.argv.includes('--min'),
  plugins: [generated('story-json', compileStories), generated('sound-worker', bundleWorker)],
});
const html = inline(fs.readFileSync('src/ui/page.html', 'utf8'), js);
fs.mkdirSync('dist', { recursive: true });
fs.writeFileSync('dist/index.html', html);
console.log('dist/index.html', (html.length / 1024).toFixed(1) + ' KB');
