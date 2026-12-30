// Makers of the plain Web Audio nodes, with their values set. A value that is no number would throw in the middle of a frame: it is
// told once, and the node is silent or lets all through.
let told = false;
/** v, or `instead` where v is no finite number. */
export function finite(v, instead) {
  if (Number.isFinite(v)) return v;
  if (!told) console.error(new Error(`sound with a value of ${v}`)); // with the way it came
  told = true;
  return instead;
}

export const createNodes = (ac) => ({
  gainNode(v = 1) {
    const g = ac.createGain();
    g.gain.value = finite(v, 0);
    return g;
  },
  filterNode(type, f, q = 0.707) {
    const b = ac.createBiquadFilter();
    b.type = type;
    b.frequency.value = finite(f, 20000);
    b.Q.value = finite(q, 0.707);
    return b;
  },
  compressorNode(o) {
    const c = ac.createDynamicsCompressor();
    for (const k of ['threshold', 'knee', 'ratio', 'attack', 'release']) c[k].value = o[k];
    return c;
  },
});
