// Build: compile the ink story of every language, bundle src/app/main.ts with esbuild, inline into one HTML file. usage: node build.mjs [--min] [--trial]
// --trial: the page to try everything on (src/config/trial.ts), dist/trial.html
import fs from 'node:fs';
import { Compiler } from 'inkjs/compiler/Compiler';
import { bundle, bundleSoundWorker, inline } from './bundle.mjs';
import { SOUND } from './src/config/presentation/audio.ts';
import { TABLES } from './src/text/index.ts';
import { sameInAll, storyShape, tableShape } from './languages.mjs';
import { TRIAL } from './trial.mjs';

/** esbuild plugin: `import … from '<name>'` gives what make() returns ({ contents, loader }) instead of a file. */
const generated = (name, make) => ({
  name,
  setup(build) {
    build.onResolve({ filter: new RegExp(`^${name}$`) }, () => ({ path: name, namespace: name }));
    build.onLoad({ filter: /.*/, namespace: name }, make);
  },
});

const LANGUAGES = Object.keys(TABLES);
const trial = process.argv.includes('--trial'), define = { TRIAL_PAGE: JSON.stringify(trial ? TRIAL : null) };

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

/** src/audio/worker.ts bundled on its own, as text the page can open a Worker from. */
const bundleWorker = async () => ({ contents: await bundleSoundWorker(define), loader: 'text' });

/** The recording of the song on the last night (SOUND.song.file) as base64. */
const packSong = () => ({ contents: fs.readFileSync(SOUND.song.file), loader: 'base64' });

sameInAll(TABLES, tableShape, 'words');
const js = await bundle('src/app/main.ts', {
  minify: process.argv.includes('--min'), define,
  plugins: [generated('story-json', compileStories), generated('sound-worker', bundleWorker), generated('song-file', packSong)],
});
const page = fs.readFileSync('src/ui/page.html', 'utf8'), html = inline(trial ? page.replace(/(?<=<title>).*(?=<\/title>)/, TRIAL.titles.ko) : page, js);
const file = trial ? 'dist/trial.html' : 'dist/index.html';
fs.mkdirSync('dist', { recursive: true });
fs.writeFileSync(file, html);
console.log(file, (html.length / 1024).toFixed(1) + ' KB');
