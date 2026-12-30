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
  baseGuide: { small: 'Shoot the core', medium: 'Hit it from behind', large: 'Break its shield, then its 3 furnaces', fed: 'Put out its 3 outer furnaces first', brood: 'Shoot the core', plated: 'Break its plates first' },

  health: {
    mech: ['Armor damaged', 'Armor low', 'Armor critical'], // by stage
    pilot: ['Wounded', 'Badly hurt', 'Critical'],
  },

  status: {
    mode: { mech: 'Mech armor', pilot: 'Pilot', dropping: 'Mech dropping in' },
    served: 'Resupplying', overcharge: (s) => `Overcharge ${s} s`, spares: 'Spare mechs', squads: 'Squads', respawn: (s) => `Drop in ${s} s`,
    dash: 'Dash', rockets: 'Rockets', rocketKey: 'RMB',
  },

  /** Beside the crosshair: the main gun and the rockets, under the lines that show how far they are loaded. */
  loads: { gun: 'Main gun', rockets: 'Rockets' },

  support: {
    ammo: (percent) => `Ammo ${percent}%`, armor: (percent) => ` · Armor ${percent}%`, hull: (percent) => `Armor ${percent}%`,
    kills: (n) => `Kills ${n}`, several: (name, n) => `${name} ×${n}`, allies: (n) => (n === 1 ? '1 ally mech' : `${n} ally mechs`), onTheWay: 'On the way',
    comingIn: (s) => `In ${s} s`, timeLeft: (s) => `${s} s left`,
  },

  goals: {
    holdOut: 'Hold out until dawn',
    /** The horde of free play and that of a night. */
    greatAssault: 'Great assault', lastAssault: 'Last assault',
    prepare: (assault) => `Get ready for ${the(assault)}`, survive: (assault) => `Survive ${the(assault)}`,
    trains: (building) => `Hold ${the(building)} until the trains are away`,
    evacuated: (n, of) => `Evacuated ${n} / ${of}`,
    plant: (n, of) => `Machinery left ${n} / ${of}`,
    works: (percent) => `Fortified ${percent}%`,
    protect: (building) => `Protect ${the(building)}`, hold: (line) => `Hold ${the(line)}`,
    nests: 'Destroy the nests', signal: 'Investigate the distress calls',
    takeLine: (line) => `Take position at ${the(line)}`, fallBack: (line) => `Fall back to ${the(line)}`,
    roofFalls: 'Roof coming down · get out of the marked area', regroup: 'Regroup at the rally point', breakWall: (wall) => `Break through ${the(wall)}`,
    baseShield: "Break the base's shield", baseFurnaces: "Destroy the base's furnaces", baseCore: 'Destroy the base core',
    trucks: 'Escort the convoy', clearRoad: (place) => `Clear the road: ${place}`,
    /** The last night, by stage. */
    finale: { remnants: 'Stop the stragglers heading for Reedwater', host: 'Hold off the Colossi', flood: 'Hold on', relief: 'Sweep the field with the fleet' },
    toWall: 'Get to the wall', lookOut: 'Look around from the wall', tryStrike: (strike) => `Try a ${strike} on the marked ones`,
    southward: 'Fall back south to the rally point',
    holdLanding: 'Hold the landing zone', toLanding: 'Go to the landing zone',
    wave: (n) => `Survive wave ${n}`, waveSoon: (n) => `Get ready for wave ${n}`,
    liftSoon: 'A carrier will set out soon', liftComing: 'The night is over · a carrier is coming', liftWaits: 'Bring down the giant and the carrier lands', toLift: 'Get under the carrier',
    dawn: "Clear out what's left", dawnBoss: (name) => `Bring down ${the(name)}`,
    bases: 'Destroy enemy bases', caches: 'Find hidden supplies',
  },
  /** The swarm's walls, a line for each: two columns of numbers, and what one has to do. */
  walls: { gates: 'Gates left', nests: 'Nests left', rule: 'One gate per wall lets you through · nests are optional' },
  panel: {
    lost: (n) => `Dead ${n}`,
    waiting: 'Still at the station', people: (n) => `${n}`, dead: (n) => `${n} dead`,
    main: 'Objective', sides: 'Side jobs', done: 'Done', failed: 'Failed',
    underAttack: 'Under attack', togo: (metres) => `${metres} m to the gates`,
    kills: (n) => `Kills ${n}`, score: (n) => `Score ${n}`, newRecord: 'New record', best: (n) => `Best ${n}`,
  },

  /** Under the crosshair: the leaps a pilot in the air has left, and the call for a new mech. */
  reticle: { callMech: 'Call your mech', mechsLeft: (n) => (n > 1 ? `${n} spare mechs left` : n ? 'Your last spare mech' : ''), noMech: 'No spare mechs left', noMechThen: 'Fall now and you lose', thrusts: (n, of) => `Space to leap ${'●'.repeat(n)}${'○'.repeat(of - n)}` },

  /** Labels in the world, on radar and map. */
  marks: {
    escape: 'Way out', mech: 'Board mech', respawn: 'Drop point',
    shield: (name, percent) => `${name} · shield ${percent}%`, dome: (left, percent) => `${left} · shield ${percent}%`, scutes: (name, n) => `${name} · ${n} scutes`,
    furnacesLeft: (name, n) => `${name} · ${n} furnace${n === 1 ? '' : 's'} left`,
    firing: (name) => `${name} firing`, sweep: 'Beam along the gate', quake: 'Shockwave: jump it', blowing: (name) => `${name} blowing`,
    side: 'Side job', straggler: 'Last enemies', stragglers: (n) => `${n} enemies`, fallBack: (line) => `To ${the(line)}`, rally: 'Rally point', wall: 'The wall', doorWaits: 'Through the gate · now',
    trucks: 'Convoy', landing: 'Landing zone', lift: 'Carrier', boarding: (percent) => `Boarding ${percent}%`,
    horde: 'Horde', pack: 'Enemy pack',
    callBarrage: 'Barrage here', callHere: 'Throw it here', weak: 'Weak spot', signal: 'Distress call', train: (percent) => `Evacuation train · ${percent}%`, tank: 'About to blow', flank: 'Flanking pack', burrow: 'Burrowing pack',
  },

  /** Over the crosshair: how far a place is that fills while the player stands in it. */
  hold: {
    board: 'Boarding', lift: 'Boarding the carrier', away: 'Go back into the circle', done: (name) => `${name} done`, failed: 'Out of time',
  },
  skipRide: 'Skip',
  extract: {
    call: 'Call dropship', leaving: (left) => `Takeoff in ${left}`, inbound: (left) => `Dropship in ${left}`,
    inside: 'Inside landing zone', away: (metres) => `${metres}m to landing zone`,
  },
  /** Whom of the player's own side a strike hits, in a list. */
  own: { you: 'you', ally: (n) => `${n} ${n === 1 ? 'ally' : 'allies'}`, turret: (n) => `${n} turret${n === 1 ? '' : 's'}`, wall: 'the wall' },
  throwing: {
    under: (whom) => `This will hit: ${whom}`,
    again: 'throw again to call it · X cancels',
    partly: 'part of it will be stopped · left click',
    onward: (far) => `from ${far} onward`, range: 'Max range', edge: 'Edge of map', here: 'lands here', at: (metres) => `lands at ${metres}m`, click: 'left click',
  },
  picks: { title: 'Choose an upgrade', auto: (s) => `Auto-pick in ${s} s`, picked: 'Upgrade' },
  tray: { throw: 'Throw', ready: 'Ready', full: 'Full', arrows: 'Arrows', cancel: 'Cancel', strikes: 'Strikes' },

  /** Banners and notices. */
  events: {
    parts: (n) => `Parts +${n}`, points: (n) => `${n} pts`,
    rocketsLoaded: 'Rockets loaded',
    armor: (n) => `Armor +${n}`, health: (n) => `Health +${n}`, strikesSooner: (s) => `Strikes ready ${s} s sooner`,
    cache: 'Supplies found', cacheWith: (gain) => `Supplies · ${gain}`, medkit: 'Repair kit', intel: 'Intel',
    positionLost: (name) => `${name} lost`, scuteOff: (name, left) => `${name}: scute broken · ${left} left`, glandsLeft: (n) => `Gland destroyed · ${n} left`,
    squadCancelled: 'Squad not sent', squadsFull: 'You have as many squads as you can call',
    strikeCancelled: 'Strike cancelled', strikeCancelledWhy: 'People are working inside', strikeCancelledStation: 'The station is full of people', strikeCancelledConvoy: 'There are people in every carrier', strikeCancelledRoof: 'The roof is in the way', strikeCancelledLand: 'The slope is in the way', strikeCancelledTied: 'The Lighthouse is busy and has no angle', strikeCancelledHomes: 'No strikes where people live',
    strikeCancelledPlant: 'No strikes on the machinery', plantLost: (name) => `${name} destroyed`, strikeCancelledPlatform: 'No strikes on the platforms or the tracks',
    outerWarn: (percent, dir) => `Outer wall ${percent}% · ${dir}`, outerHole: (dir) => `Outer wall breached · ${dir}`, plantHit: (name) => `Enemies at the ${name}`, outerBroken: 'Outer line broken', worksDone: 'Fortified',
    strikeOverPeople: 'People are where the strike will fall', trainLost: 'Evacuation train destroyed', lineBlocked: (n) => `Track ${n} blocked`,
    squadFill: (left) => (left ? `New squad dropping in · ${left} left` : 'Last spare squad dropping in'), squadOut: 'No spare squads · next one getting ready',
    squadReady: (left) => (left ? `Squad ready · ${left} left` : 'Squad ready · dropping in'),
    turretEnd: { spent: 'out of ammo', lost: 'destroyed', felled: 'destroyed', replaced: 'replaced', own: 'destroyed by your own fire' },
    furnacesFirst: 'Destroy the furnaces first', shieldFirst: 'Break the shield first', wallsFirst: 'Break through the walls first', fieldEdge: 'Edge of the field',
    furnacesLeft: (n) => `${n} furnace${n === 1 ? '' : 's'} left`, baseShield: 'Base shield', fedBy: (n) => (n === 3 ? 'Three furnaces keep' : n > 1 ? 'The furnaces that are left keep' : 'The last furnace keeps'), shieldLoses: (share, n) => `Shield loses ${share}% · ${n} furnace${n === 1 ? '' : 's'} left`, feedCut: 'All furnaces out · the shield stops mending',
    allGates: 'all gates', manySides: 'several sides',
    destroyed: (name) => `${name} destroyed`, collapsed: (name) => `${name} fell`, building: 'Building',
    newRecord: 'New record',
    extractCall: 'Dropship called', extractArrive: 'Dropship landed', extracted: 'Extracted', extractFail: 'Extraction failed',
    eject: 'Pilot ejected', ejectOwn: 'Mech lost to your own fire', ownFire: (whom) => `Your own fire hit · ${whom}`, reinforce: 'Mech dropping in', embark: 'Back in the mech',
    bossArrive: (name, n) => (n > 1 ? `${name} ×${n} on the field` : `The ${name} is here`), bossesLeft: (name, n) => `${name} ×${n} left`,
    giantHurt: (name, n, of) => `${name}: hull plate ${n}/${of} destroyed`,
    yardFalls: 'The guns of the outer wall are silent', innerFalls: (place, side) => `Inner wall given up · to the ${place.toLowerCase()} · ${side}`,
    wallCracks: 'The rampart is cracking', wallCut: 'A beam is cutting into the rampart', wallBreaks: (side) => `The rampart is down · ${side}`,
    doorFalls: (name) => `${name} is closing`, doorWaits: 'The gate is half down. Enemies are slipping in under it', shutOut: "You're outside. The gate can't be opened again",
    lineFall: (line) => `Fall back to ${the(line)}`, lineReady: 'The swarm is coming again',
    wave: (n) => `Wave ${n}`, waveBeaten: (n) => `Wave ${n} beaten`,
    largePack: 'Large pack approaching',
    objectiveMet: 'Objective done', raid: (base) => `Pack leaving ${the(base)}`, allyDrop: 'Mech squads dropping in', allyReturn: (n) => `Back from the breakthrough: ${n} dropping in`, allyReserve: (n) => `Reserve from the Lighthouse: ${n} dropping in`, allyTank: 'Anti-armor tank on its way by carrier', baseDown: (base) => `${base} destroyed`,
    roofCracks: 'Roof coming down · stay out of the marked area', lineBreak: (wall) => `Broke through ${the(wall)}`, gatesShut: (n) => `${n} gate${n === 1 ? '' : 's'} still shut`, gateOpen: (gate) => `${gate} open`, shieldDown: 'Shield broken', coreBared: 'The core is exposed', surge: 'The swarm is growing',
    stage: { flood: "They're coming from everywhere" }, fleet: 'The Ark is here', fleetStrike: (name) => `${name} available`,
    dawnNear: 'Dawn is breaking', dawn: 'Dawn', nightWon: 'Mission complete',
    wingUp: (name) => `${name} here`, wingLeave: (name) => `${name} leaving`,
    convoyWaits: 'Convoy waits until the strike is over', convoyFlees: (n) => (n > 1 ? `${n} carriers are getting out of the strike` : 'A carrier is getting out of the strike'), convoyHalt: (place) => `Road blocked: ${place}`, heapsLeft: (n) => (n > 1 ? `${n} heaps left` : '1 heap left'), legQuiet: 'This stretch has gone quiet', convoyGo: 'The road is clear', convoyLost: 'Convoy lost',
    supplyEnd: (name) => `${name} ended`, domeDown: 'The shield is broken', truckSafe: 'Carrier in', truckLost: 'Carrier lost', reinforceGain: (n, left) => `Spare mech +${n} · ${left} left`, mechSpent: (left) => (left > 1 ? `${left} spare mechs left` : left ? 'One spare mech left' : 'This is your last mech'),
  },
};
