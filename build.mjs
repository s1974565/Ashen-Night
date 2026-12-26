// Build: compile the ink story, bundle src/app/main.js with esbuild, inline into one HTML file. usage: node build.mjs [--min]
import fs from 'node:fs';
import { Compiler } from 'inkjs/compiler/Compiler';
import { bundle, inline } from './bundle.mjs';

/** esbuild plugin: `import … from '<name>'` gives what make() returns ({ contents, loader }) instead of a file. */
const generated = (name, make) => ({
  name,
  setup(build) {
    build.onResolve({ filter: new RegExp(`^${name}$`) }, () => ({ path: name, namespace: name }));
    build.onLoad({ filter: /.*/, namespace: name }, make);
  },
});

function compileStory() {
  const compiler = new Compiler(fs.readFileSync('src/story/story.ink', 'utf8'));
  const story = compiler.Compile();
  if (compiler.errors.length) throw new Error('ink errors:\n' + compiler.errors.join('\n'));
  if (compiler.warnings.length) console.warn('ink warnings:\n' + compiler.warnings.join('\n'));
  return { contents: `export default ${JSON.stringify(story.ToJson())};`, loader: 'js' };
}

/** src/audio/worker.js bundled on its own, as text the page can open a Worker from. */
const bundleWorker = async () => ({ contents: await bundle('src/audio/worker.js', { minify: true }), loader: 'text' });

const js = await bundle('src/app/main.js', {
  minify: process.argv.includes('--min'),
  plugins: [generated('story-json', compileStory), generated('sound-worker', bundleWorker)],
});
const html = inline(fs.readFileSync('src/ui/page.html', 'utf8'), js);
fs.mkdirSync('dist', { recursive: true });
fs.writeFileSync('dist/index.html', html);
console.log('dist/index.html', (html.length / 1024).toFixed(1) + ' KB');
