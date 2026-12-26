// Map preview / minimap palette, free-play setup, endless records, zone popups, danger hints and radio rate limits.

/** 2D canvases are drawn at the screen's pixel density up to this. */
export const MAX_DPR = 2;

/** Korean labels for zone kinds (catalog ZONE_KINDS), shown on maps and in the zone popup. */
export const ZONE_LABELS = {
  outpost: '전초기지', village: '마을', town: '읍내', city: '도시', industrial: '공업 지대', farmstead: '농가', mining: '광산촌',
  ruins: '폐허', forest: '숲', lake: '호수', river: '강', field: '들판', canyon: '협곡', hill: '언덕', wasteland: '황무지',
};

/** Static map drawing (preview and radar layer). Colours are [r, g, b] per SURFACE id name. */
export const MAPVIEW = {
  surface: {
    ash: [74, 70, 66], grass: [58, 74, 52], dirt: [92, 78, 60], field: [104, 96, 58], asphalt: [52, 55, 60], concrete: [96, 98, 100],
    sand: [128, 116, 88], rock: [96, 92, 88], snow: [196, 204, 212], mud: [70, 60, 48], gravel: [104, 100, 94], shallow: [58, 96, 118],
    water: [30, 62, 88], ice: [150, 182, 200], bridge: [120, 112, 100],
  },
  shade: 0.045, // hillshade strength per unit of height difference across one cell
  heightTint: 0.0011, // lighten per unit of height above 0 (mountains frame the arena)
  outside: 0.62, // brightness outside the arena
  water: { lake: '#1f4560', river: '#24506c', edge: 'rgba(150,200,230,0.35)' },
  road: { highway: ['#8d8f92', 1], street: ['#74767a', 1], dirt: ['#7a6a52', 0.9], rail: ['#4c4440', 0.8] }, // colour, width × half
  railTie: '#2b2522',
  bridge: '#a89c88',
  rubble: 'rgba(120,110,100,0.45)',
  shadow: { k: 0.018, max: 7, color: 'rgba(0,0,0,0.38)' }, // drop shadow offset px per unit of obstacle height (preview only)
  minPx: 1.2, // smallest drawn footprint (px)
  softFrom: 3, // device px per surface cell from which the ground is softened (previews)
  labelAvoid: 26, // CSS px a zone label moves up to clear the start marker
  // obstacle kind -> group; groups pick colours (tall buildings get lighter by height)
  groups: {
    home: ['house', 'barn', 'church', 'shop', 'greenhouse', 'kiosk', 'gasstation'],
    block: ['apartment', 'highrise', 'building'],
    ruin: ['ruin', 'wreck'],
    industry: ['warehouse', 'factory', 'crane', 'piperack', 'container', 'rig', 'conveyor', 'minemouth', 'silo', 'chimney'],
    tall: ['watertower', 'tower', 'pylon', 'turbine'],
    tank: ['tank'],
    tree: ['tree', 'bush'],
    stone: ['rock', 'cliff', 'boulder', 'mesa', 'icewall'],
    vehicle: ['car', 'bus', 'truck', 'wagon'],
    cover: ['wall', 'fence', 'sandbag', 'bunker', 'watchtower', 'crate', 'haystack', 'billboard'],
  },
  colors: {
    home: '#c9a77e', block: '#a9b4c0', ruin: '#7d7266', industry: '#8692a0', tall: '#9aa6b0', tank: '#e0874a',
    tree: '#2f5a34', stone: '#6f6a66', vehicle: '#8a5a46', cover: '#8f8676',
  },
  slice: { rows: 8, things: 200 }, // pixel rows and drawn things between two yields
  patchesPerFrame: 4, // collapses redrawn at most in one frame
  explosive: '#ff6a3a', // ring around explosive obstacles
  zoneFont: '600 13px Pretendard, "Noto Sans KR", sans-serif',
  zoneKindFont: '500 10px Pretendard, "Noto Sans KR", sans-serif',
  preview: { background: '#07090c', edge: 'rgba(255,224,170,0.45)', edgeDash: [5, 4] }, // menu previews: ground colour and arena outline
  anchors: { // glyphs of ui/blips.js
    player: { color: '#7fd1ff', shape: 'triangle', blip: 6.5 }, structure: { color: '#ffe066', shape: 'diamond', blip: 7 },
    nest: { color: '#ff5a46', shape: 'dot', blip: 5.3 }, boss: { color: '#ff4b3e', shape: 'diamond', blip: 7 },
    way: { color: '#ff5a46', blip: 6 }, // where the swarm comes from
  },
  // the swarm's bases by size (BASES.sizes), here, on the radar and on the held map
  bases: {
    small: { color: '#f0a184', shape: 'pod', blip: 4.5 },
    medium: { color: '#f0a184', shape: 'hive', blip: 6.5 },
    large: { color: '#ff9a62', shape: 'fortress', blip: 9 },
  },
  // the walls of a pass: a bar over every gate and the wall's name beside the arena, by whose they are; `now`: the one that is fought over,
  // `next`: one still to come, `past`: one given up or broken through (null: its bars are gone)
  lines: {
    width: 5, gap: 10, font: '600 11px Pretendard, "Noto Sans KR", sans-serif',
    held: { now: '#ffe066', next: '#cfd8df', past: '#a3655c' }, hostile: { now: '#ff8a4a', next: '#a8705a', past: null, pastName: '#8cc6dc' },
  },
  frontier: { color: 'rgba(255,138,74,0.55)', dash: [4, 6], width: 1 }, // how far north the player's side gets
};

/** How a base of each size is taken, in a few words: maps, their legends and the notice of a base that was found. */
export const BASE_GUIDE = {
  small: '핵을 바로 쏘세요',
  medium: '뒤로 돌아가 치세요',
  large: '화로 셋부터 끄세요',
};

/** Radar static layer. */
export const RADAR_MAP = {
  pxPerUnit: 0.16, // offscreen layer resolution: what the radar shows (size / 2 / range) on a 2x screen
  margin: 1200, // drawn beyond the arena: the radar's range
  alpha: 0.85,
  labelRange: 0.92, // zone labels within this fraction of the radar range
  labelFont: '600 10px Pretendard, "Noto Sans KR", sans-serif',
};

/** Free-play setup screen. */
export const SKIRMISH_UI = {
  defaults: { biome: 'random', settlement: 'random', size: 'medium', weather: 'random', time: 'random' },
  difficulty: 'normal',
  previewPx: 440, // preview canvas size (CSS px)
  prepPreviewPx: 300, // night preview on the campaign prep screen
  previewMargin: 0.06, // fraction of the arena shown beyond its edge
  debounce: 260, // ms after the last change before rebuilding the preview
  seedMax: 999999, // seeds are 1..seedMax (6 digits are easy to share)
};

/** Records and the remembered setup of the modes beside the story (localStorage keys appended to GAME.saveKey). */
export const RECORDS = {
  bestKey: ':endless-best', // per-biome best { [biome]: {score, time, kills, seed, at} }
  lastKey: ':skirmish-last', // last setup options
  // the same for the walled battles, which have one place each
  defence: { bestKey: ':defence-best', lastKey: ':defence-last' },
  breach: { bestKey: ':breach-best', lastKey: ':breach-last' },
  taughtKey: ':taught', // abilities whose hint has been shown
  finishedKey: ':finished', // the story has been finished once (core/unlocks.js)
};

/** Setup screen of the walled battles (the three-line defence and the breakthrough). */
export const WALLED_SETUP = { difficulty: 'normal', previewPx: 372 };

/** What the title screen says of the modes beside the story (MISSIONS ids, in this order). */
export const MODE_LINES = {
  defence: '관문에서 새벽까지 버티기',
  breach: '적 방어벽 셋 돌파하기',
  skirmish: '고른 땅에서 끝없는 밤',
};

/** HUD reactions to world events. */
export const WORLD_HUD = {
  zone: { life: 3.4, repeat: 45 }, // popup seconds (page.html @keyframes zonein); the same zone does not pop again within `repeat` s
  gate: { h: 75, hit: 2.5 }, // height of a gate's label; s after a hit during which it counts as under attack
  rally: { h: 60 }, // height of the mark to fall back to
  screen: { h: 175, repeat: 14 }, // height of the label over a gate of the swarm's; s between two hints that its furnaces have to go out
  // warnings within range; extra s after t; default t; label height; how near an event ends a warning
  danger: { range: 900, life: 0.4, tankT: 2, lightningT: 1.5, tankH: 40, flankT: 3.5, burrowT: 2, assaultH: 60, titanH: 160, clearRange: 40 },
  emptyCache: { medkit: '수리 키트', intel: '정보' }, // what the notice names when a cache had nothing to mend or to shorten
  tall: { from: 40, climb: 0.3 }, // the boss's marker stands at most this high, plus this much per unit of distance (then its head is in view)
};

/**
 * What the HUD points at, by kind (ui/hud/targets.js). color: a key of HUD_COLORS; blip: half size on radar and map in px (0: not
 * drawn there), shape: its form (ui/blips.js); far: also shown from beyond the radar's range, on its rim and on the compass;
 * edge: an arrow at the edge of the screen while out of view; marker: false for no label in the world; urgent: the look of a threat;
 * strong: a larger label, for the one place to go to now.
 */
export const TARGETS = {
  beacon: { color: 'objective', blip: 3, marker: false },
  turret: { color: 'ally' },
  post: { color: 'ally', blip: 3.6, shape: 'post' }, // a gun of a settlement
  station: { color: 'supply', blip: 4, edge: true, far: true },
  mech: { color: 'ally', blip: 5, edge: true, far: true },
  respawn: { color: 'ally', blip: 4, edge: true, far: true },
  base: { color: 'base', blip: 5.5, shape: 'hive', far: true }, // shape and size by the base's own (MAPVIEW.bases)
  barrier: { color: 'screen', blip: 4, shape: 'gate', far: true }, // a gate of the swarm's, shut by its screen
  furnace: { color: 'furnace', blip: 4, shape: 'furnace' },
  side: { color: 'side', blip: 4, edge: true, far: true },
  straggler: { color: 'big', blip: 3.5, far: true },
  site: { color: 'objective', blip: 5, edge: true, far: true },
  truck: { color: 'objective', blip: 4, edge: true, far: true },
  prey: { color: 'objective', blip: 5, edge: true, far: true }, // machines the night is about
  rally: { color: 'ally', blip: 6, edge: true, far: true, strong: true }, // where everybody falls back to
  camp: { color: 'ally', blip: 3.6, marker: false }, // where reinforcements drop behind a wall that was broken through
  extract: { color: 'extract', blip: 5, edge: true, far: true },
  boss: { color: 'big', blip: 7, edge: true, far: true },
  assault: { color: 'danger', edge: true, urgent: true }, // radar and compass draw its side instead
  landing: { color: 'objective', blip: 3.5, shape: 'dot' }, // where a ready beacon would come down
  thorn: { color: 'garrison', blip: 3, shape: 'triangle' },
  mine: { color: 'garrison', blip: 1.6, shape: 'dot' },
  danger: { color: 'danger', blip: 5, shape: 'triangle', edge: true, urgent: true },
  titan: { color: 'big', blip: 7.5, edge: true, far: true, urgent: true }, // where the giant will walk in
};

/**
 * The sides the swarm comes from, on the compass strip, the radar rim and the map (ui/hud/approaches.js). width: px of the rim;
 * alpha of an assault swings between two values `pulse` times a second, fan: its share in the fan toward it. A pack's mark is
 * short and thin, stays `life` s and fades over the last `fade`; spread: its half-angle, also how near two packs count as one side.
 */
export const APPROACH_UI = {
  assault: { width: 9, pulse: 1.6, alpha: [0.35, 0.95], fan: 0.2 },
  pack: { width: 5, spread: 0.16, alpha: 0.85, life: 9, fade: 3 },
};
/** Target pips on the compass strip: height and half size (px); band: height of an approach there per px of its rim width. */
export const COMPASS_PIP = { y: 5.5, r: 4, band: 0.66 };
/** Targets on the held map: size against the radar's, name labels, and the ring a pack's side is drawn on around the player (px). */
export const TAC_LABEL = { blip: 1.2, gap: 14, font: '600 11px Pretendard, "Noto Sans KR", sans-serif', packRing: 26 };

/** Swarm bases: how near the player sees a base's label in the world, its height while the core is unknown. */
export const BASE_UI = { near: 1100, height: 120 };
/** Furnaces: how near the player sees the label of one that feeds a gate of the wall ahead, or a base. */
export const FURNACE_UI = { near: 1000 };
/**
 * What is dug in around a nest: a thorn tower has its label from `thornNear`. Mines are dots on radar and map within `mineRadar`; the
 * nearest one has its name within `mineNear`, or within `mineAimed` while the crosshair passes less than `aimSlack` beside it.
 */
export const GARRISON_UI = { thornNear: 800, mineRadar: 450, mineNear: 240, mineAimed: 700, aimSlack: 26 };
/** Dawn: the last this many machines are marked one by one. */
export const DAWN_UI = { markLast: 12 };
/** The giant's announcement: s the big title stays (page.html @keyframes titan); after it the strip under the compass counts down. */
export const TITAN_UI = { title: 6 };

/**
 * The warnings of a hurt player, one entry per stage of HEALTH_STAGES (ui/hud/health.js): the word beside the bar by mode, and beat: s of
 * one slow swell of the red edge (none: it stands still; never under 0.65). In the last stage the word also stands large over the
 * strikes, with the advice that fits. How far the red reaches is painted in page.html .hud-edge.
 */
export const HEALTH_ALERT = {
  stages: [
    { mech: '장갑 손상', pilot: '부상' },
    { mech: '장갑 부족', pilot: '중상', beat: 1.9 },
    { mech: '장갑 위험', pilot: '치명상', beat: 1 },
  ],
  advice: {
    served: '원 안에 머무르세요',
    station: '보급 기지로 가세요',
    call: '보급 기지를 부르세요',
    recall: '기갑을 부르세요',
    board: '기갑에 타세요',
    hide: '물러나서 숨으세요',
  },
};

/** Seconds the hint about a newly learned ability stays (story/radio.js ABILITY_HINTS). */
export const ABILITY_HINT_LIFE = 9;
/** Radians of turning after which the first-night hint counts "look around" as done. */
export const TUTORIAL_LOOK = 0.6;

/** Radio rate limits for reactive lines: global gap and per-reaction cooldown (s), distance gates (sim units). */
export const RADIO_RATE = {
  gap: 10, // min s between any two reactive lines
  side: { cooldown: 0 }, // side objective started / done / failed (the panel always shows it; the radio keeps the gap)
  // squad callouts (allyCallout): their own shorter gap, per-kind cooldowns; only allies within `near` get on the radio
  callout: { near: 1300, gap: 5, cooldown: 30, kinds: { contact: 26, moving: 40, reloading: 34, 'man down': 16, thanks: 36, 'big one': 24 } },
  collapse: { cooldown: 30, near: 520 },
  crush: { cooldown: 32, near: 1400 },
  tankWarn: { cooldown: 22, near: 700 },
  chainBlast: { cooldown: 30, near: 1100 },
  lightning: { cooldown: 0, near: Infinity, once: true },
  flank: { cooldown: 20 },
  burrow: { cooldown: 25, near: 1200 },
  horde: { cooldown: 0, gap: 0 },
  baseDown: { cooldown: 0, gap: 1 },
  zone: { cooldown: 20 },
  cache: { cooldown: 0, once: true },
  lineFall: { cooldown: 0, gap: 0 },
  lineReady: { cooldown: 0, gap: 0 },
  lineBreak: { cooldown: 0, gap: 0 },
  coreBared: { cooldown: 0, gap: 1 },
};

/** Cockpit symbology colours: a cool white ink with restrained team cues. CSS mirrors them as #hud variables (page.html). */
export const HUD_COLORS = {
  ink: '#dbe4e7', enemy: '#d8743f', big: '#e04a3d', ally: '#8cc6dc', supply: '#9fe6b4', objective: '#e0c46c', side: '#a9d39a',
  extract: '#cdeef7', danger: '#e8574a', low: '#f0914a', warn: '#e2b05c', base: '#f0a184', garrison: '#ff6f9f', screen: '#ff8a4a',
  sealed: '#a8705a', furnace: '#ffb04a', done: 'rgba(219,228,231,0.5)',
};

/** Crosshair feedback: hit / weak-point / kill marker timings, multi-kill count and the rocket recharge arc. */
export const RETICLE = {
  crit: 0.18, // s the weak-point marker stays
  flourish: 0.32, // s a kill ring takes to open and fade
  flourishScale: [0.7, 1.6],
  // kills less than `window` s apart count up; shown from `min`, at most every `step` s a new number, fades after `life`
  streak: { window: 1.6, min: 3, life: 1.3, step: 0.2 },
  arc: { r: 31, span: 96 }, // gauge radius (px) and arc length (degrees) beside the crosshair
};

/** Turrets, the supply station and the machine squad: rows of the panel over the armour bar, heights of the world marks, line of a loss. */
export const SUPPORT_UI = {
  maxTurrets: 4,
  ending: { ammo: 0.15, hp: 0.35 }, // shares of its rounds and of its armour from which a turret's row warns
  postNear: 900, // a settlement's gun has a label in the world from here
  turretHeight: 62,
  stationHeight: 70,
  mechHeight: 40,
  respawnHeight: 20,
  lossGap: 3, // s between two notices of lost machines (the panel counts the rest)
};

/** The goals (top-left panel), side objectives in the world, and the extraction of free play. */
export const OBJECTIVE_UI = {
  intro: 6, // s the panel stands larger at the start (page.html .hud-obj.intro)
  maxSides: 4, // rows of side goals
  doneLife: 3, // s a side goal that is over stays listed
  fade: 0.6, // s it then takes to go (page.html .task.gone)
  sideHeight: 26, // marker height above ground
  lzHeight: 70,
  ring: { points: 40, near: 1600 }, // landing-zone ground circle: vertices; drawn within this distance (plus its radius)
  extractRadius: 160, // fallback landing-zone radius when world.extract.r is missing
};

/** Perk pick cards during free-play breathers. */
export const PICKS_UI = {
  pickedLife: 1.3, // s the chosen card lingers before the row closes
  maxDesc: 46, // characters of description shown on a card
};

/** Menu and story screens: ms unless noted. */
export const SCREENS = {
  toast: 3300, // a little longer than its animation (page.html @keyframes toast)
  sceneLead: 1400, // a scene's title stands alone before its first line
  epilogueGuard: 250, // keys are ignored at first, so the press that opened a card does not also close it
  lateFrom: 5, // night after which the menus' backdrop turns warm and smoky
  storyLines: 5, // lines kept on the page
  speaker: '#ffb347', // name colour of a speaker without one of their own
};

/** Performance log (core/perf.js) and its display (ui/perf.js). */
export const PERF = {
  sections: ['sim', 'render', 'ui', 'audio'], // CPU parts of a frame
  sectionLabels: { sim: '계산', render: '그리기 준비', ui: '화면 표시', audio: '소리' },
  window: 10, // s of play that the averages cover
  frames: 2560, // ring size: the window at 240 Hz and a little more
  // a hitch: a frame longer than `min` ms and `ratio` × the recent usual one (moves `follow` of the way per frame); `keep` latest are listed
  hitch: { min: 34, ratio: 1.8, follow: 0.05, keep: 12 },
  refresh: 500, // ms between updates of the display
  // what a frame with a hitch is called in the report: the last of these events in it (world.events types)
  notes: { explosion: '폭발', beacon: '신호기', jet: '전투기', rail: '궤도 포격', emp: '전자기 폭발', field: '장판', collapse: '건물 붕괴',
    wave: '적 무리', assault: '적 대공세', bossArrive: '거대 개체 등장', summon: '적 소환', extractArrive: '철수선 도착', embark: '기갑 탑승', eject: '사출',
    truckLost: '차량 폭발', structureDown: '건물 파괴', lineFall: '방어선 후퇴', lineBreak: '방어벽 붕괴', furnaceDown: '화로 폭발', coreBared: '기지 막 걷힘',
    lightning: '번개', picksOffer: '강화 선택',
    pack: '적 무리', raid: '기지 습격', baseAlert: '기지 발견', baseDown: '기지 파괴', dawn: '동틀 녘', titanWarn: '산괴 예고', titanLeave: '산괴 떠남' },
};

/** Loading screen: seconds per tip and the tips themselves. */
export const LOADING_SCREEN = {
  ash: 14, // drifting flakes behind the text (page.html .load-ash)
  tipEvery: 6,
  tips: [
    '붉은 표시가 다 차기 전에 벗어나세요.',
    '호박색 조준 표시는 약한 곳을 맞혔다는 뜻이에요.',
    '탄이 튕기면 뒤쪽이나 빛나는 곳을 노리세요.',
    '껍데기가 두꺼운 적은 로켓으로 깨세요.',
    '돌진하는 동안은 잠깐 무적이에요.',
    '폭격 코드는 걷고 쏘면서도 입력돼요.',
    '신호기는 무리가 닿기 전에 멀리 던지세요.',
    '연료 탱크를 쏘면 크게 터져요.',
    '기갑을 잃어도 버티면 다시 부를 수 있어요.',
    '보급 기지 원 안에 서면 장갑이 고쳐져요.',
    '마을 방어포 곁에서 싸우면 수월해요.',
    '마을 안쪽에 보급 상자가 숨어 있어요.',
    '주황색 막 너머 화로를 쏘면 막이 꺼져요.',
    '레이더 가장자리 표시가 다음 무리의 방향이에요.',
    '기지와 보조 목표가 부품을 많이 줘요.',
  ],
};
