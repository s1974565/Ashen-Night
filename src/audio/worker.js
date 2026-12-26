// Render worker: makes one sound variant per message, so the page never stops for it. Bundled on its own (build.mjs, `sound-worker`).
import { renderSample } from './synth.js';
import { SAMPLES } from './samples.js';

onmessage = ({ data: { name, i, sr } }) => {
  const sound = renderSample(SAMPLES, name, i, sr);
  postMessage(sound, sound.chs.map((d) => d.buffer));
};
