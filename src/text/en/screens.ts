// The menus and everything else outside a battle in English (ui/screens/, ui/loading.ts, ui/perf.ts, app/). Functions are sentences
// with a slot, so that each language sets its own particles, plurals and word order.

export default {
  back: 'Back', close: 'Close', done: 'Done', toTitle: 'To the title', next: 'Continue',
  controls: 'Controls', settings: 'Settings', drop: 'Drop',
  freePlay: 'Free play', replay: 'Past nights', mainGun: 'Main gun', strikes: 'Strikes', strikeLevels: 'Strike upgrades', difficulty: 'Difficulty',
  pickLoadout: 'Choose gun and strikes', noMap: "Couldn't draw the map",
  seconds: (count: string | number) => `${count} s`,
  points: (count: string | number) => `${count} pts`,

  title: {
    start: 'Start story', resume: 'Continue', restart: 'New game', locked: 'Finish the story to unlock', headphones: 'Headphones recommended',
    newer: (version: string) => `Version ${version} is out`, toNewer: 'Play it',
    /** What each mode beside the story is about. */
    modes: { replay: 'Play any night of the story again', skirmish: 'Endless night on ground you pick' },
  },
  credits: {
    title: 'Credits',
    /** What stands before and after the name of the author. */
    made: ['Designed and directed by ', ', who decided the balance, staging, terrain, story and more. It was finished through constant playtesting and the valuable feedback of players. Most of the code was made with Claude Opus 5.6, with help from OpenAI Astra 6.3.'],
    about: "This is just a hobby. I'm throwing in everything I find fun: Titanfall 2, Helldivers 2 and whatever comes next. It's heavily inspired by Helldivers 2.",
    unofficial: "It's unofficial, noncommercial, and not affiliated with the makers of those games.",
    newest: 'Newest version', here: (version: string) => `You are playing ${version}`,
    source: 'GitHub', tell: 'Leave bugs and ideas in Issues.',
    license: 'License', terms: (name: string) => `Free for noncommercial use with credit (${name}).`,
    uses: 'Built with', song: 'humming recorded by nayruslove', notices: 'Full list',
    thanks: 'Special thanks',
  },
  difficulties: { story: 'Fewer, weaker enemies', normal: 'Best for a first run', hard: 'Tougher enemies, more of the special ones' },
  /** The table of controls: what each does, and how its keys are said around them. */
  keys: {
    rows: {
      look: 'Look · aim', move: 'Move', fire: 'Main gun', rockets: 'Rockets', dash: 'Dash', jump: 'Jump', code: 'Strike code', throw: 'Throw beacon',
      cancel: 'Cancel strike', map: 'Full map', pause: 'Pause', turnPage: 'Story: next line', skip: 'Story: skip',
      pick: 'Pick upgrade (free play)', extract: 'Call dropship (free play)',
    },
    mouse: '<b>Mouse</b>', leftClick: '<b>Left click</b>', rightClick: '<b>Right click</b>', click: '<b>Click</b>',
    hold: (key: string) => `Hold ${key}`, afterCode: (key: string) => `${key} after the code`,
  },
  pause: { title: 'Paused', resume: 'Resume', restart: 'Restart this night' },
  fail: { lost: { pilot: 'The pilot is down', dam: 'The dam is gone', refuge: 'The shelter has fallen', convoy: 'The convoy is lost' }, own: 'You were caught in your own strike', ownSite: 'What you had to hold fell to your own strike', retry: 'Try again', ease: 'Try again, one step easier' },
  ending: {
    end: 'The end', opened: 'The other modes are open now',
  },

  benchmark: {
    auto: 'Performance check', title: 'Performance Check', start: 'Start check',
    recommend: 'We strongly recommend running this check first.',
    about: 'We’ll aim for 60 FPS on average in large battles and recommend enemy and ally counts based on your CPU and graphics quality based on your GPU. This takes about 2–4 minutes.',
    preparing: 'Preparing', measuring: 'Measuring performance', cancel: 'Cancel', stopping: 'Stopping',
    complete: 'Performance results', average: 'Average FPS', crowd: 'Slowest 4s FPS',
    trial: (round: number, settings: string) => `Run ${round} · ${settings}`,
    trialName: 'Settings', recommended: 'Recommended settings',
    apply: 'Apply recommended settings', keep: 'Keep current settings',
    changeLater: 'You can change these anytime in Settings.',
    failed: 'The check was interrupted. Try again in Settings.',
  },

  options: {
    language: 'Language', play: 'Controls', sensitivity: 'Mouse sensitivity', invertY: 'Invert vertical look', fullscreen: 'Full screen on drop',
    screen: 'Display', fov: 'Field of view', quality: 'Graphics', qualities: { low: 'Low', medium: 'Medium', high: 'High' },
    swarm: 'Number of enemies and allies', swarmNote: 'If the game stutters, reduce the number of enemies and allies or lower the graphics quality', reduceShake: 'Less shaking and flashing', perf: 'Show performance',
    sound: 'Sound', master: 'Volume', music: 'Music', weapons: 'Your weapons', strikes: 'Strikes', sfx: 'Other effects', ambience: 'Ambience',
    game: 'Game', nextDifficulty: 'Difficulty from the next drop', allModes: 'Unlock all modes', teachAgain: 'Hear all the tips again', teachesAgain: 'You will hear every tip again from now on',
  },

  story: { next: 'Click or Space', stopped: 'This choice matters', skip: 'Skip' },
  /** What the player did on the nights before, and what it brings for this one, on the screens before a mission: "deed: gain, gain" (story/consequences.ts). */
  mods: {
    deeds: { survivors: 'Back from the breakthrough', reserve: 'Reserve from the Lighthouse', trucks: (count: number) => `${count} carrier${count === 1 ? '' : 's'} escorted`, power: 'Power complex defended' },
    returned: (name: string, count: number) => `${name} ×${count}`,
    gains: {
      escort: (count: number) => `${count} light mechs join`, walkers: (count: number) => `${count} heavy mechs join`, townSentries: (count: number) => `${count} more turrets at Reedwater`, trucks: (count: number) => `${count} carriers to escort`,
    },
  },

  prep: {
    ground: 'Ground', parts: 'Parts', price: (count: number) => `${count} parts`, short: (count: number) => `${count} short`, max: 'Maxed',
    shop: 'Workshop', abilities: 'Mech abilities', upgrades: 'Mech upgrades', unlock: 'New strikes',
    pickMore: (count: number) => `Pick ${count} more strike${count > 1 ? 's' : ''}`,
    reset: 'Reset purchases', refund: (count: number) => `Get ${count} parts back`, nothingBought: 'Nothing bought yet',
  },
  cards: {
    damage: 'Damage', area: 'Area', ap: 'Pierce', stay: 'Duration', wait: 'Cooldown',
    hit: 'Per shot', dps: 'Avg. DPS', range: 'Range',
    story: 'Story', closed: 'Unavailable tonight', refunded: (count: number) => `${count} parts returned`,
    equipped: 'Equipped',
    armor: 'Enemy armor',
  },
  free: {
    options: { biome: 'Region', settlement: 'Starting settlement', size: 'Size', weather: 'Weather', time: 'Time' },
    seed: 'Seed', newSeed: 'New seed', reroll: 'Reroll', code: 'Seed code', copyCode: 'Copy code', copied: 'Seed code copied',
    unnamed: 'Nameless ground', impossible: "This mix can't make a map",
  },
  map: {
    nest: 'Nest', drawing: 'Drawing the map…', sealedGate: 'Sealed gate', gate: 'Gate', way: 'Enemy approach', homes: 'Homes, shops', blocks: 'Tall buildings', industry: 'Factories, stores',
    explosive: 'Explosive', water: 'Water', trees: 'Trees', start: 'Start', protect: 'To protect',
  },

  results: {
    title: 'Results', won: 'Success', half: 'Partial success', extracted: 'Extracted', endless: 'Endless night',
    /** What the battle was about. */
    evacuated: 'People evacuated', leftBehind: 'Left at the station',
    survived: 'Time survived', building: 'Building held', buildingLost: 'Building', collapsed: 'Lost', nests: 'Nests destroyed', lines: 'Lines held',
    walls: 'Walls broken', base: 'Large base', baseStands: 'Standing', baseDown: 'Destroyed', trucks: 'Carriers in', boss: 'Massif and Colossi', bossDown: 'Killed',
    score: 'Score', newRecord: 'New record', previous: 'Previous best', best: 'Best', wave: 'Wave reached', kills: 'Kills', gained: 'Parts earned',
    fight: 'Battle', time: 'Time taken', strikes: 'Strikes called', byStrikes: 'Kills by strikes', byTurrets: 'Kills by turrets', byAllies: 'Kills by allies', byEscorts: 'Kills by escorts',
    lostAllies: 'Allies lost', machines: (count: string | number) => `${count}`, people: 'Dead', persons: (count: number | string) => count.toLocaleString(), ejects: 'Ejections', times: (count: string | number) => `${count}`, wrecked: 'Buildings wrecked', caches: 'Supplies found',
    ledger: 'Parts', copy: 'Copy', samePlace: 'Same place again', setup: 'Change setup',
  },

  lock: 'Click to take the seat',
  loading: {
    failed: "Couldn't prepare the drop", back: 'Go back', drop: 'Click to drop',
    landing: 'Drop', // beside its mark on the drawing
    why: 'Something went wrong while loading the battlefield. If it happens again, reload the page or change the graphics in Settings.',
    again: 'Preparing again', redraw: 'Redrawing the battlefield',
    phases: {
      map: 'Shaping the ground', textures: 'Painting surfaces', terrain: 'Laying land and water', sky: 'Setting sky and weather',
      props: 'Raising buildings and trees', units: 'Placing troops and enemies', shaders: 'Warming up lights and blasts', sounds: 'Tuning sounds',
    },
  },

  app: {
    newStrike: (name: string) => `New strike: ${name}`,
    noWebgl: "This browser or graphics device can't show 3D (WebGL2). Turn on hardware acceleration in a current Chrome, Edge or Firefox and open the page again.",
  },

  /** The performance display and its text report. */
  perf: {
    copy: 'Copy performance record', copied: 'Performance record copied', byHand: 'Please copy the text below yourself', record: 'Performance record',
    title: 'Ashen Night performance record', version: 'Version', quality: 'Graphics', place: 'Place', menu: 'Menu',
    browser: 'Browser', resolution: 'Resolution', screen: 'screen', screenScale: 'screen scale', last: (seconds: string | number) => `Last ${seconds} s`,
    frame: 'Frame', average: 'average', most: 'longest', gpuTime: 'GPU time', unknown: 'unknown', draw: 'Drawing', calls: (count: string | number) => `${count} calls`,
    triangles: 'triangles', shaders: (count: number) => `${count} shaders`, failedShaders: 'Failed shaders',
    hitches: 'Hitches', noHitches: 'none', hitchCount: (count: number, ms: string | number) => `${count} · longest ${ms}ms`,
    loading: 'Loading', noLoading: 'no record', stall: (ms: string | number) => `longest stall ${ms}ms`,
    sections: { sim: 'simulation', render: 'draw setup', ui: 'HUD', audio: 'sound' },
    /** What a hitch is put down to, by the event before it. */
    notes: {
      explosion: 'explosion', beacon: 'beacon', jet: 'Aircraft', rail: 'orbital shot', emp: 'EMP', field: 'field', collapse: 'building collapse',
      wave: 'enemy pack', assault: 'assault', bossArrive: 'boss arrives', summon: 'summoning', extractArrive: 'dropship lands', embark: 'boarding', eject: 'ejection',
      truckLost: 'carrier explodes', structureDown: 'building destroyed', lineFall: 'line falls', lineBreak: 'wall breaks', gateOpen: 'gate opens', furnaceDown: 'generator explodes', coreBared: 'base screen gone', shieldDown: 'base shield broken',
      picksOffer: 'upgrade choice', pack: 'enemy pack', raid: 'raid', baseAlert: 'base found', baseDown: 'base destroyed', dawn: 'dawn',
      titanWarn: 'Massif announced', volley: 'Massif strike', giantHurt: 'Massif hull plate destroyed',
    },
  },
};
