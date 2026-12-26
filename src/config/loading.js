// Loading: phases of a drop with their Korean labels and weights (share of the bar), slicing budget and fence polling.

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
    { id: 'map', label: '전장 지형을 짜는 중', weight: 8 },
    { id: 'textures', label: '재질을 그리는 중', weight: 30 },
    { id: 'terrain', label: '땅과 물을 까는 중', weight: 8 },
    { id: 'sky', label: '하늘과 날씨를 맞추는 중', weight: 4 },
    { id: 'props', label: '건물과 숲을 세우는 중', weight: 12 },
    { id: 'units', label: '병력과 적을 배치하는 중', weight: 6 },
    { id: 'shaders', label: '빛과 폭발을 미리 켜 보는 중', weight: 32 },
    { id: 'sounds', label: '소리를 고르는 중', weight: 2 },
  ],
};
