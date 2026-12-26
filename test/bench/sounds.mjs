// Rendering the generated sounds: the slowest ones and the whole bank.
import { createBank } from '../../src/audio/synth.js';
import { SAMPLES } from '../../src/audio/samples.js';

const SHOWN = 15;
const context = { sampleRate: 48000, createBuffer: (channels, length) => ({ length, copyToChannel() {} }) };

export default function run() {
  const times = Object.entries(SAMPLES).map(([name, { variants = 1 }]) => {
    const t = performance.now();
    createBank(context, SAMPLES).prepare([name]);
    return { name, variants, ms: performance.now() - t };
  });
  times.sort((a, b) => b.ms / b.variants - a.ms / a.variants);
  for (const { name, ms, variants } of times.slice(0, SHOWN)) console.log(name.padEnd(24), `${(ms / variants).toFixed(0)} ms × ${variants}`);
  const total = (key) => times.reduce((sum, x) => sum + x[key], 0);
  console.log(`all: ${total('ms').toFixed(0)} ms, ${times.length} sounds, ${total('variants')} variants`);
}
