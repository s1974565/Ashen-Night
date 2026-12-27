// The HUD in English: what ui/hud/ and ui/mapview.js write over the view. Functions are sentences with a slot, so that each language
// sets its own particles, plurals and word order.

/** A name inside a sentence: the clinic, the second line. */
const the = (name) => `the ${name[0].toLowerCase()}${name.slice(1)}`;

export default {
  seconds: (n) => `${n} s`,
  /** Where something is for the player. */
  dir: { ahead: 'ahead', right: 'right', left: 'left', behindRight: 'behind right', behindLeft: 'behind left', behind: 'behind' },
  /** Compass points clockwise from north: as words in a sentence, and the four on the strip. */
  points: ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'],
  cardinal: ['N', 'E', 'S', 'W'],
  ally: 'Ally mech',
  map: 'Full map',
  mapClose: 'Release to close',
  pause: 'Pause',
  threat: { enemies: 'Enemies', levels: ['Quiet', 'Alert', 'Danger', 'Extreme'] },

  /** How to take a base, by its size. */
  baseGuide: { small: 'Shoot the core', medium: 'Hit it from behind', large: 'Break its shield, then its 3 furnaces' },

  health: {
    mech: ['Armor damaged', 'Armor low', 'Armor critical'], // by stage
    pilot: ['Wounded', 'Badly hurt', 'Critical'],
    advice: {
      served: 'Stay in the circle', station: 'Go to the supply station', call: 'Call a supply station', recall: 'Call your mech',
      board: 'Board your mech', hide: 'Fall back and hide',
    },
  },

  status: {
    mode: { mech: 'Mech armor', pilot: 'Pilot', dropping: 'Mech dropping in' },
    recall: 'Mech recall', dropping: 'Dropping', ready: 'Ready', callMech: 'Call your mech',
    served: 'Resupplying', overcharge: (s) => `Overcharge ${s} s`, reinforce: 'Reinf.', respawn: (s) => `Drop in ${s} s`,
    dash: 'Dash', rockets: 'Rockets', rocketKey: 'RMB',
  },

  /** Beside the crosshair: the main gun and the rockets, under the lines that show how far they are loaded. */
  loads: { gun: 'Main gun', rockets: 'Rockets' },

  support: {
    ammo: (percent) => `Ammo ${percent}%`, armor: (percent) => ` · Armor ${percent}%`,
    kills: (n) => `Kills ${n}`, allies: (n) => (n === 1 ? '1 ally mech' : `${n} ally mechs`), onTheWay: 'On the way',
    comingIn: (s) => `In ${s} s`, timeLeft: (s) => `${s} s left`,
  },

  goals: {
    holdOut: 'Hold out until dawn',
    /** The horde of free play and that of a night. */
    greatAssault: 'Great assault', lastAssault: 'Last assault',
    prepare: (assault) => `Get ready for ${the(assault)}`, survive: (assault) => `Survive ${the(assault)}`,
    protect: (building) => `Protect ${the(building)}`, hold: (line) => `Hold ${the(line)}`,
    nests: 'Destroy the nests',
    takeLine: (line) => `Take position at ${the(line)}`, fallBack: (line) => `Fall back to ${the(line)}`,
    regroup: 'Regroup at the rally point', breakWall: (wall) => `Break through ${the(wall)}`,
    baseShield: "Break the base's shield", baseFurnaces: "Destroy the base's furnaces", baseCore: 'Destroy the base core',
    trucks: 'Protect the trucks', boss: 'Bring down the Massif and its Colossi', bossSoon: 'Get ready for the Colossi',
    holdLanding: 'Hold the landing zone', toLanding: 'Go to the landing zone',
    wave: (n) => `Survive wave ${n}`, waveSoon: (n) => `Get ready for wave ${n}`,
    dawn: "Clear out what's left", dawnBoss: (name) => `Bring down ${the(name)}`,
    bases: 'Destroy enemy bases', caches: 'Find hidden supplies',
  },
  panel: {
    main: 'Objective', sides: 'Side jobs', contested: 'Contested', done: 'Done', failed: 'Failed',
    underAttack: 'Under attack', repairing: 'Repairing', furnaces: (percent) => `Furnaces ${percent}%`,
    kills: (n) => `Kills ${n}`, score: (n) => `Score ${n}`, newRecord: 'New record', best: (n) => `Best ${n}`,
  },

  /** Labels in the world, on radar and map. */
  marks: {
    townGun: (gun) => `Village ${gun}`, townGuns: 'Village guns', mech: 'Board mech', respawn: 'Drop point',
    shield: (name, percent) => `${name} · shield ${percent}%`,
    furnacesLeft: (name, n) => `${name} · ${n} furnace${n === 1 ? '' : 's'} left`,
    firing: (name) => `${name} firing`, blowing: (name) => `${name} blowing`,
    side: 'Side job', straggler: 'Last enemies', fallBack: (line) => `To ${the(line)}`, rally: 'Rally point',
    truck: 'Truck', prey: 'Target', landing: 'Landing zone', boarding: (percent) => `Boarding ${percent}%`,
    horde: 'Horde', pack: 'Enemy pack',
    tank: 'About to blow', flank: 'Flanking pack', burrow: 'Burrowing pack', lightning: 'Lightning',
  },

  /** Over the crosshair: how far a place is that fills while the player stands in it. */
  hold: {
    board: 'Boarding', crowd: (n) => `Kill ${n} in the circle`, paused: 'Paused', away: 'Go back into the circle', done: (name) => `${name} done`, failed: 'Out of time',
  },
  extract: {
    call: 'Call dropship', leaving: (left) => `Takeoff in ${left}`, inbound: (left) => `Dropship in ${left}`,
    inside: 'Inside landing zone', away: (metres) => `${metres}m to landing zone`,
  },
  throwing: {
    onward: (far) => `from ${far} onward`, range: 'Max range', edge: 'Edge of map', here: 'lands here', at: (metres) => `lands at ${metres}m`, click: 'left click',
  },
  picks: { title: 'Choose an upgrade', auto: (s) => `Auto-pick in ${s} s`, picked: 'Upgrade' },
  tray: { throw: 'Throw', ready: 'Ready', arrows: 'Arrows', cancel: 'Cancel', strikes: 'Strikes' },
  titanUnknown: 'Unknown machine',
  titan: (name) => `${name} approaching`,

  /** Banners and notices. */
  events: {
    parts: (n) => `Parts +${n}`, points: (n) => `${n} pts`,
    recall: (percent) => `Mech recall +${percent}%`, rocketsLoaded: 'Rockets loaded', overcharged: (s) => `Main gun overcharged ${s} s`,
    armor: (n) => `Armor +${n}`, health: (n) => `Health +${n}`, strikesSooner: (s) => `Strikes ready ${s} s sooner`,
    cache: 'Supplies found', cacheWith: (gain) => `Supplies · ${gain}`, medkit: 'Repair kit', intel: 'Intel',
    allyDown: (name) => `${name} is down`,
    turretEnd: { spent: 'out of ammo', lost: 'destroyed', replaced: 'replaced' },
    furnacesFirst: 'Destroy the furnaces first', shieldFirst: 'Break the shield first', wallsFirst: 'Break through the walls first',
    furnacesLeft: (n) => `${n} furnace${n === 1 ? '' : 's'} left`,
    allGates: 'all gates', manySides: 'several sides',
    destroyed: (name) => `${name} destroyed`, collapsed: (name) => `${name} fell`, building: 'Building',
    newRecord: 'New record',
    extractCall: 'Dropship called', extractArrive: 'Dropship landed', extracted: 'Extracted', extractFail: 'Extraction failed',
    eject: 'Pilot ejected', reinforce: 'Mech dropping in', embark: 'Back in the mech',
    bossArrive: (name, n) => (n > 1 ? `${name} ×${n} on the field` : `The ${name} is here`), bossesLeft: (name, n) => `${name} ×${n} left`,
    titan: 'Giant machine', titanIn: (dir, s) => `${dir} · in ${s} s`,
    giantHurt: (name, n, of) => `${name}: hull plate ${n}/${of} destroyed`,
    lineFall: (line) => `Fall back to ${the(line)}`, lineReady: 'The swarm is coming again',
    wave: (n) => `Wave ${n}`, waveBeaten: (n) => `Wave ${n} beaten`,
    coming: (name) => `${name} approaching`, comingMany: (name, n) => `${name} ×${n} approaching`, largePack: 'Large pack approaching',
    objectiveMet: 'Objective done', raid: (base) => `Pack leaving ${the(base)}`, allyDrop: (n) => `${n} mechs dropping in`, allyTank: 'Anti-armor tank on its way by carrier', baseDown: 'Enemy base destroyed',
    lineBreak: (wall) => `Broke through ${the(wall)}`, gatesShut: (n) => `${n} gate${n === 1 ? '' : 's'} still shut`, gateOpen: (gate) => `${gate} open`, shieldDown: 'Shield broken', coreBared: 'The core is exposed', surge: 'The swarm is growing',
    dawnNear: 'Dawn is breaking', dawn: 'Dawn',
    wingUp: (name) => `${name} here`, wingLeave: (name) => `${name} leaving`,
    supplyEnd: (name) => `${name} ended`, truckSafe: 'Truck across', truckLost: 'Truck lost', reinforceGain: (n) => `Reinforcement +${n}`,
  },
};
