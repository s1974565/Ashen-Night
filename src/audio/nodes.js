// Makers of the plain Web Audio nodes, with their values set.
export const createNodes = (ac) => ({
  gainNode(v = 1) {
    const g = ac.createGain();
    g.gain.value = v;
    return g;
  },
  filterNode(type, f, q = 0.707) {
    const b = ac.createBiquadFilter();
    b.type = type;
    b.frequency.value = f;
    b.Q.value = q;
    return b;
  },
  compressorNode(o) {
    const c = ac.createDynamicsCompressor();
    for (const k of ['threshold', 'knee', 'ratio', 'attack', 'release']) c[k].value = o[k];
    return c;
  },
});
