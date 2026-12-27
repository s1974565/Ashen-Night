// Builds the strike viewer: one HTML file with the game's own renderer and simulation, a button for every strike in the config, slow motion,
// three grounds, and the colours on trial (pages/strikes/palettes.js) beside today's. usage: node test/dev-strikes.mjs → out/strikes/index.html
import fs from 'node:fs';
import { bundle } from '../bundle.mjs';

const soundWorker = {
  name: 'sound-worker',
  setup(build) {
    build.onResolve({ filter: /^sound-worker$/ }, () => ({ path: 'sound-worker', namespace: 'sound-worker' }));
    build.onLoad({ filter: /.*/, namespace: 'sound-worker' }, async () => ({ contents: await bundle('src/audio/worker.js', { minify: true }), loader: 'text' }));
  },
};

const code = await bundle('test/pages/strikes.js', { globalName: 'game', minify: true, target: ['es2022'], plugins: [soundWorker] });
const game = `const makeGame = () => {\n${code.replace(/<\/script/gi, '<\\/script')}\nreturn game; };`; // each call starts afresh, with colours of its own
const [notice] = /<!--\nAshen Night[\s\S]*?-->/.exec(fs.readFileSync('src/ui/page.html', 'utf8')); // the licences of what is in it
const page = fs.readFileSync('test/pages/strikes/page.html', 'utf8').replace('<!--NOTICE-->', () => notice).replace('/*GAME*/', () => game);
fs.mkdirSync('out/strikes', { recursive: true });
fs.writeFileSync('out/strikes/index.html', page);
console.log('out/strikes/index.html', `${(page.length / 1024).toFixed(0)} KB`);
