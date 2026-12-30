// Makers of the plain Web Audio nodes, with their values set. A value that is no number would throw in the middle of a frame: it is
// told once, and the node is silent or lets all through.
let told = false;
/** v, or `instead` where v is no finite number. */
export function finite(value: number, instead: number) {
  if (Number.isFinite(value)) return value;
  if (!told) console.error(new Error(`sound with a value of ${value}`)); // with the way it came
  told = true;
  return instead;
}

export const createNodes = (audioContext: BaseAudioContext) => ({
  gainNode(value = 1) {
    const levelNode = audioContext.createGain();
    levelNode.gain.value = finite(value, 0);
    return levelNode;
  },
  filterNode(type: BiquadFilterType, frequency: number, resonance = 0.707) {
    const filter = audioContext.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = finite(frequency, 20000);
    filter.Q.value = finite(resonance, 0.707);
    return filter;
  },
  compressorNode(options: Required<Pick<DynamicsCompressorOptions, 'threshold' | 'knee' | 'ratio' | 'attack' | 'release'>>) {
    const compressor = audioContext.createDynamicsCompressor();
    for (const key of ['threshold', 'knee', 'ratio', 'attack', 'release'] as const) compressor[key].value = options[key];
    return compressor;
  },
});
