// Loading: phases of a drop with their weights (share of the bar), slicing budget and fence polling.

export const LOADING = {
  budget: 8, // ms of work between two turns of the browser while a loading screen is up
  idleBudget: 4, // the same while something is prepared behind a menu
  // ms between looks at a GPU fence, and for a lost graphics context to come back; both are given up after giveUp
  fence: { poll: 2, lostPoll: 200, giveUp: 30000 },
  linkAtOnce: { parallel: 12, serial: 4 }, // shader programs issued together, with and without KHR_parallel_shader_compile
  drawAtOnce: 24, // objects drawn for the first time (geometry uploaded) in one step of the warm-up
  // how far (0..1) a phase is after: post-processing programs, unit batches; warm-up of scene programs, of shadow programs
  progress: { post: 0.1, units: 0.6, programs: 0.7, shadows: 0.85 },
  // weight: roughly the time the phase takes on a mid-range PC, so the bar moves evenly
  phases: [
    { id: 'map', weight: 8 },
    { id: 'textures', weight: 30 },
    { id: 'terrain', weight: 8 },
    { id: 'sky', weight: 4 },
    { id: 'props', weight: 12 },
    { id: 'units', weight: 6 },
    { id: 'shaders', weight: 32 },
    { id: 'sounds', weight: 2 },
  ],
};
