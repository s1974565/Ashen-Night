// Builds the scene of the song on the last night as one HTML file: the game's own renderer, simulation and sound, nothing else to do in it. usage: node test/dev-song.mjs → out/song/index.html
import fs from 'node:fs';
import { bundle } from '../bundle.mjs';
import { SOUND } from '../src/config/index.js';

const packed = {
  name: 'packed',
  setup(build) {
    build.onResolve({ filter: /^(sound-worker|song-file)$/ }, ({ path }) => ({ path, namespace: 'packed' }));
    build.onLoad({ filter: /.*/, namespace: 'packed' }, async ({ path }) => (path === 'song-file' ? { contents: fs.readFileSync(SOUND.song.file), loader: 'base64' }
      : { contents: await bundle('src/audio/worker.js', { minify: true }), loader: 'text' }));
  },
};

const code = await bundle('test/pages/song.js', { minify: true, target: ['es2022'], plugins: [packed] });
const [notice] = /<!--\nAshen Night[\s\S]*?-->/.exec(fs.readFileSync('src/ui/page.html', 'utf8')); // the licences of what is in it
const page = fs.readFileSync('test/pages/song/page.html', 'utf8').replace('<!--NOTICE-->', () => notice).replace('/*GAME*/', () => code.replace(/<\/script/gi, '<\\/script'));
fs.mkdirSync('out/song', { recursive: true });
fs.writeFileSync('out/song/index.html', page);
console.log('out/song/index.html', `${(page.length / 1048576).toFixed(1)} MB`);
