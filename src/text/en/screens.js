// The menus and everything else outside a battle in English (ui/screens/, ui/loading.js, ui/perf.js, app/). Functions are sentences
// with a slot, so that each language sets its own particles, plurals and word order.

export default {
  back: 'Back', close: 'Close', done: 'Done', toTitle: 'To the title', next: 'Continue',
  controls: 'Controls', settings: 'Settings', drop: 'Drop',
  freePlay: 'Free play', replay: 'Past nights', mainGun: 'Main gun', strikes: 'Strikes', strikeLevels: 'Strike upgrades', difficulty: 'Difficulty',
  pickLoadout: 'Choose gun and strikes', noMap: "Couldn't draw the map",
  seconds: (n) => `${n} s`,
  points: (n) => `${n} pts`,

  title: {
    start: 'Start story', resume: 'Continue', restart: 'New game', locked: 'Finish the story to unlock', headphones: 'Headphones recommended',
    /** What each mode beside the story is about. */
    modes: { defence: 'Hold the gates until dawn', breach: 'Break through three enemy walls', replay: 'Play any night of the story again', skirmish: 'Endless night on ground you pick' },
  },
  difficulties: { story: 'Fewer, weaker enemies', normal: 'Best for a first run', hard: 'More, tougher enemies' },
  /** The table of controls: what each does, and how its keys are said around them. */
  keys: {
    rows: {
      look: 'Look · aim', move: 'Move', fire: 'Main gun', rockets: 'Rockets', dash: 'Dash', jump: 'Jump', code: 'Strike code', throw: 'Throw beacon',
      cancel: 'Cancel strike', map: 'Full map', pause: 'Pause', turnPage: 'Story: next line', skip: 'Story: skip',
      pick: 'Pick upgrade (free play)', extract: 'Call dropship (free play)',
    },
    mouse: '<b>Mouse</b>', leftClick: '<b>Left click</b>', rightClick: '<b>Right click</b>', click: '<b>Click</b>',
    hold: (key) => `Hold ${key}`, afterCode: (key) => `${key} after the code`,
  },
  pause: { title: 'Paused', resume: 'Resume', restart: 'Restart this night' },
  fail: { title: 'The pilot is down', retry: 'Try again', ease: 'Try again, one step easier' },
  ending: {
    end: 'The end', names: { purge: 'Purge', lullaby: 'Lullaby', refuse: 'The road away' }, one: 'One of three endings', opened: 'The other modes are open now',
  },

  options: {
    language: 'Language', play: 'Controls', sensitivity: 'Mouse sensitivity', invertY: 'Invert vertical look', fullscreen: 'Full screen on drop',
    screen: 'Display', fov: 'Field of view', quality: 'Graphics', qualities: { low: 'Low', medium: 'Medium', high: 'High' },
    swarm: 'Enemy numbers', swarmNote: 'If the game stutters, lower enemy numbers or graphics', reduceShake: 'Less shaking and flashing', perf: 'Show performance',
    sound: 'Sound', master: 'Volume', music: 'Music', weapons: 'Your weapons', strikes: 'Strikes', sfx: 'Other effects', ambience: 'Ambience',
    game: 'Game', nextDifficulty: 'Difficulty from the next drop', allModes: 'Unlock all modes',
  },

  story: { next: 'Click or Space', stopped: 'This choice matters', skip: 'Skip' },
  /** What the story changed for a night, on the preparation screen. */
  mods: {
    clinic: 'To protect: the clinic', generator: 'To protect: the power plant', trucks: (n) => `${n} trucks`, townSentries: 'Two village guns join',
    pilot: 'Pain patch: more pilot health and recovery', cooldown: 'Relay tower repaired: strikes ready sooner', boss: 'Lullaby: weaker Massif and Colossi',
    frontGate: 'Front gate held: fewer enemies', earlyBridge: 'Escape route open: fewer enemies', escort: (n) => `${n} light mechs lead the way`,
    salvaged: (n) => `${n} repaired light mech${n === 1 ? ' joins' : 's join'}`, walkers: 'A Sentinel joins', proxy: "Dara's remote mech joins",
  },

  prep: {
    title: 'Preparation', ground: 'Ground', parts: 'Parts', price: (n) => `${n} parts`, short: (n) => `${n} short`, max: 'Maxed',
    shop: 'Workshop', abilities: 'Mech abilities', upgrades: 'Mech upgrades', unlock: 'New strikes',
    reset: 'Reset purchases', refund: (n) => `Get ${n} parts back`, nothingBought: 'Nothing bought yet',
  },
  cards: {
    damage: 'Damage', area: 'Area', ap: 'Pierce', stay: 'Duration', wait: 'Cooldown', rate: 'Rate', hit: 'Per shot', range: 'Range',
    mag: 'Magazine', noMag: 'never reloads', magOf: (rounds, s) => `${rounds}-round burst, ${s} s reload`,
    none: (meter) => `${meter}: none`, weak: 'Weak vs', story: 'Story',
    unlocked: 'New', equipped: 'Equipped', opensAt: (night) => `Opens on the ${night.toLowerCase()}`, needs: (ability) => `Needs ${ability}`,
    armor: 'Enemy armor', armorRule: (percent) => `Pierce equal to armor does ${percent}% damage; anything lower bounces off`,
  },
  free: {
    options: { biome: 'Region', settlement: 'Settlement', size: 'Size', weather: 'Weather', time: 'Time' },
    seed: 'Seed', newSeed: 'New seed', reroll: 'Reroll', code: 'Seed code', copyCode: 'Copy code', copied: 'Seed code copied',
    unnamed: 'Nameless ground', impossible: "This mix can't make a map",
  },
  map: {
    drawing: 'Drawing the map…', sealedGate: 'Sealed gate', gate: 'Gate', way: 'Enemy approach', homes: 'Homes, shops', blocks: 'Tall buildings', industry: 'Factories, stores',
    explosive: 'Explosive', water: 'Water', trees: 'Trees', start: 'Start', protect: 'To protect',
  },

  results: {
    title: 'Results', won: 'Success', half: 'Partial success', lost: 'Failed', extracted: 'Extracted', endless: 'Endless night',
    /** What the battle was about. */
    survived: 'Time survived', building: 'Building held', buildingLost: 'Building', collapsed: 'Lost', nests: 'Nests destroyed', lines: 'Lines held',
    walls: 'Walls broken', base: 'Large base', baseStands: 'Standing', baseDown: 'Destroyed', trucks: 'Trucks across', boss: 'Massif and Colossi', bossDown: 'Killed',
    score: 'Score', newRecord: 'New record', previous: 'Previous best', best: 'Best', wave: 'Wave reached', kills: 'Kills', gained: 'Parts earned',
    fight: 'Battle', time: 'Time taken', strikes: 'Strikes called', byStrikes: 'Kills by strikes', byTurrets: 'Kills by turrets', byAllies: 'Kills by allies', byEscorts: 'Kills by escorts',
    lostAllies: 'Allies lost', machines: (n) => `${n}`, ejects: 'Ejections', times: (n) => `${n}`, wrecked: 'Buildings wrecked', caches: 'Supplies found',
    ledger: 'Parts', copy: 'Copy', again: 'Play again', samePlace: 'Same place again', setup: 'Change setup',
  },
  /** What a record of the two walled battles calls their walls. */
  walls: { defence: 'Lines', breach: 'Walls' },

  lock: 'Click to take the seat',
  loading: {
    title: 'Drop', preparing: 'Preparing the drop', ready: 'Ready', drop: 'Click to drop', failed: "Couldn't prepare the drop", back: 'Go back',
    why: 'Something went wrong while loading the battlefield. If it happens again, reload the page or change the graphics in Settings.',
    again: 'Preparing again', redraw: 'Redrawing the battlefield',
    phases: {
      map: 'Shaping the ground', textures: 'Painting surfaces', terrain: 'Laying land and water', sky: 'Setting sky and weather',
      props: 'Raising buildings and trees', units: 'Placing troops and enemies', shaders: 'Warming up lights and blasts', sounds: 'Tuning sounds',
    },
    tips: [
      'Get out before a red mark fills up.',
      'An amber hit mark means you found a weak spot.',
      'If shots bounce, aim for the back or whatever glows.',
      'Break heavy armor with rockets.',
      'Guns barely scratch the Massif. Save up your strikes.',
      'Nothing can hurt you for a moment while you dash.',
      'You can enter strike codes while walking and shooting.',
      'Throw beacons far, before the swarm is on you.',
      'Fuel tanks go up in a big blast.',
      'Lost your mech? Stay alive and you can call another.',
      'Stand in the circle of a supply station to repair armor.',
      'Fighting beside the village guns is easier.',
      'Supply caches are hidden deep inside villages.',
      'Destroy the furnaces behind an orange screen to shut it off.',
      'Marks on the rim of the radar show where the next pack comes from.',
      'Bases and side jobs pay the most parts.',
    ],
  },

  app: {
    newStrike: (name) => `New strike: ${name}`,
    noWebgl: "This browser or graphics device can't show 3D (WebGL2). Turn on hardware acceleration in a current Chrome, Edge or Firefox and open the page again.",
  },

  /** The performance display and its text report. */
  perf: {
    copy: 'Copy performance record', copied: 'Performance record copied', byHand: 'Please copy the text below yourself', record: 'Performance record',
    title: 'Ashen Night performance record', version: 'Version', quality: 'Graphics', place: 'Place', menu: 'Menu',
    browser: 'Browser', resolution: 'Resolution', scale: 'scale', screen: 'screen', screenScale: 'screen scale', last: (s) => `Last ${s} s`,
    frame: 'Frame', average: 'average', most: 'longest', gpuTime: 'GPU time', unknown: 'unknown', draw: 'Drawing', calls: (n) => `${n} calls`,
    triangles: 'triangles', shaders: (n) => `${n} shaders`, failedShaders: 'Failed shaders',
    hitches: 'Hitches', noHitches: 'none', hitchCount: (n, ms) => `${n} · longest ${ms}ms`,
    loading: 'Loading', noLoading: 'no record', stall: (ms) => `longest stall ${ms}ms`,
    sections: { sim: 'simulation', render: 'draw setup', ui: 'HUD', audio: 'sound' },
    /** What a hitch is put down to, by the event before it. */
    notes: {
      explosion: 'explosion', beacon: 'beacon', jet: 'Aircraft', rail: 'orbital shot', emp: 'EMP', field: 'field', collapse: 'building collapse',
      wave: 'enemy pack', assault: 'assault', bossArrive: 'boss arrives', summon: 'summoning', extractArrive: 'dropship lands', embark: 'boarding', eject: 'ejection',
      truckLost: 'truck explodes', structureDown: 'building destroyed', lineFall: 'line falls', lineBreak: 'wall breaks', gateOpen: 'gate opens', furnaceDown: 'furnace explodes', coreBared: 'base screen gone', shieldDown: 'base shield broken',
      lightning: 'lightning', picksOffer: 'upgrade choice', pack: 'enemy pack', raid: 'raid', baseAlert: 'base found', baseDown: 'base destroyed', dawn: 'dawn',
      titanWarn: 'Massif announced', volley: 'Massif strike', giantHurt: 'Massif hull plate destroyed',
    },
  },
};
