// Render worker: makes one sound variant per message, so the page never stops for it. Bundled on its own (build.mjs, `sound-worker`).
import type { RenderRequest, Rendered } from './synth.ts';
import { renderSample } from './synth.ts';
import { SAMPLES } from './samples.ts';

// The worker bundle has only the dedicated worker's transferable postMessage overload.
declare function postMessage(message: Rendered, transfer: Transferable[]): void;
onmessage = ({ data: { name, i: index, sr: sampleRate } }: MessageEvent<RenderRequest>) => {
  const sound = renderSample(SAMPLES, name, index, sampleRate);
  postMessage(sound, sound.chs.map((data) => data.buffer));
};
