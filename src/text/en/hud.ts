// The HUD in English: what ui/hud/ and ui/mapview.ts write over the view. Functions are sentences with a slot, so that each language
// sets its own particles, plurals and word order.

/** A name inside a sentence: the clinic, the second line. */
const the = (name: string) => `the ${name[0].toLowerCase()}${name.slice(1)}`;

export default {
  seconds: (count: string | number) => `${count} s`,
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
  baseGuide: { small: 'Shoot the core', medium: 'Break through the plates', mother: 'Break through the thick plates', large: 'Destroy the 3 outer generators first', brood: 'Shoot the core', plated: 'Break its plates first' },

  health: {
    mech: ['Armor damaged', 'Armor low', 'Armor critical'], // by stage
    pilot: ['Wounded', 'Badly hurt', 'Critical'],
  },

  status: {
    rocketBoost: (seconds: number, cut: number) => `Rocket cooldown -${cut}% · ${seconds} s`,
    invulnerable: (seconds: number, bonus: number) => `Invulnerable · Speed +${bonus}% · ${seconds} s`,
    mode: { mech: 'Mech armor', pilot: 'Pilot', dropping: 'Mech dropping in' },
    served: 'Resupplying', overcharge: (seconds: string | number) => `Fast reload ${seconds} s`, spares: 'Spare mechs', squads: 'Squads', respawn: (seconds: string | number) => `Drop in ${seconds} s`,
    dash: 'Dash', rockets: 'Rockets', rocketKey: 'RMB',
  },

  /** Beside the crosshair: the main gun and the rockets, under the lines that show how far they are loaded. */
  loads: { gun: 'Main gun', rockets: 'Rockets' },

  support: {
    ammo: (percent: number) => `Ammo ${percent}%`, armor: (percent: number) => ` · Armor ${percent}%`, hull: (percent: number) => `Armor ${percent}%`,
    kills: (count: number) => `Kills ${count}`, several: (name: string, count: number) => `${name} ×${count}`, allies: (count: number) => (count === 1 ? '1 ally mech' : `${count} ally mechs`),
    comingIn: (seconds: string | number) => `In ${seconds} s`, timeLeft: (seconds: string | number) => `${seconds} s left`,
  },

  goals: {
    holdOut: 'Hold out until dawn',
    /** The horde of free play and that of a night. */
    greatAssault: 'Great assault', lastAssault: 'Last assault',
    prepare: (assault: string) => `Get ready for ${the(assault)}`, survive: (assault: string) => `Survive ${the(assault)}`,
    trains: (building: string) => `Hold ${the(building)} until the trains are away`,
    evacuated: (count: number | string, of: number | string) => `Evacuated ${count} / ${of}`,
    plant: (count: number, of: number) => `Machinery left ${count} / ${of}`,
    works: (percent: number) => `Fortified ${percent}%`,
    protect: (building: string) => `Protect ${the(building)}`, hold: (line: string) => `Hold ${the(line)}`,
    nests: 'Destroy the nests', signal: 'Investigate the distress calls',
    takeLine: (line: string) => `Take position at ${the(line)}`, fallBack: (line: string) => `Fall back to ${the(line)}`,
    roofFalls: 'Roof coming down · get out of the marked area', regroup: 'Regroup at the rally point', breakWall: (wall: string) => `Break through ${the(wall)}`,
    baseShield: "Break the base's shield", baseFurnaces: "Destroy the base's generators", baseCore: 'Destroy the base core', clearFlanks: 'Destroy the remaining flank nests',
    trucks: 'Escort the convoy', clearRoad: (place: string) => `Clear the road: ${place}`,
    /** The last night, by stage. */
    finale: { remnants: 'Stop the stragglers heading for Reedwater', host: 'Hold off the Colossi', flood: 'Hold on', relief: 'Sweep the field with the fleet' },
    toWall: 'Get to the wall', lookOut: 'Look around from the wall', tryStrike: (strike: string) => `Try a ${strike} on the marked ones`,
    holdLanding: 'Hold the landing zone', toLanding: 'Go to the landing zone',
    wave: (count: number) => `Survive wave ${count}`, waveSoon: (count: number) => `Get ready for wave ${count}`,
    liftSoon: 'A carrier will set out soon', liftComing: 'The night is over · a carrier is coming', liftWaits: 'Bring down the giant and the carrier lands', toLift: 'Get under the carrier',
    dawn: "Clear out what's left", dawnBoss: (name: string) => `Bring down ${the(name)}`,
    positions: 'Reactivate outposts', bases: 'Destroy enemy bases', caches: 'Find hidden supplies',
  },
  /** The swarm's walls, a line for each: two columns of numbers, and what one has to do. */
  walls: { gates: 'Gates left', nests: 'Nests left', inner: 'Inner pit', rule: 'Open one gate per wall · clear every nest beyond the last wall' },
  panel: {
    lost: (count: number) => `Dead ${count}`,
    waiting: 'Still at the station', people: (count: number | string) => `${count}`, dead: (count: number | string) => `${count} dead`,
    main: 'Objective', sides: 'Side jobs', done: 'Done', failed: 'Failed',
    underAttack: 'Under attack', togo: (metres: number) => `${metres} m to the gates`,
    kills: (count: number) => `Kills ${count}`, score: (count: string | number) => `Score ${count}`, newRecord: 'New record', best: (count: string | number) => `Best ${count}`,
  },

  /** Under the crosshair: the leaps a pilot in the air has left, and the call for a new mech. */
  reticle: { callMech: 'Call your mech', mechsLeft: (count: number) => (count > 1 ? `${count} spare mechs left` : count ? 'Your last spare mech' : ''), noMech: 'No spare mechs left', noMechThen: 'Fall now and you lose', thrusts: (count: number, of: number) => `Space to leap ${'●'.repeat(count)}${'○'.repeat(of - count)}` },

  /** Labels in the world, on radar and map. */
  marks: {
    escape: 'Way out', mech: 'Board mech', respawn: 'Drop point',
    shield: (name: string, percent: number) => `${name} · shield ${percent}%`, dome: (left: number | string, percent: number) => `${left} · shield ${percent}%`, scutes: (name: string, count: number) => `${name} · ${count} scutes`,
    furnacesLeft: (name: string, count: number) => `${name} · ${count} generator${count === 1 ? '' : 's'} left`,
    firing: (name: string) => `${name} firing`, sweep: 'Beam along the gate', quake: 'Shockwave: jump it', blowing: (name: string) => `${name} blowing`,
    side: 'Side job', straggler: 'Last enemies', stragglers: (count: number) => `${count} enemies`, fallBack: (line: string) => `To ${the(line)}`, rally: 'Rally point', wall: 'The wall', doorWaits: 'Through the gate · now',
    trucks: 'Convoy', landing: 'Landing zone', lift: 'Carrier', boarding: (percent: number) => `Boarding ${percent}%`,
    horde: 'Horde', pack: 'Enemy pack',
    callBarrage: 'Barrage here', callHere: 'Throw it here', weak: 'Weak spot', signal: 'Distress call', train: (percent: number) => `Evacuation train · ${percent}%`, tank: 'About to blow', flank: 'Flanking pack', burrow: 'Burrowing pack',
  },

  /** Over the crosshair: how far a place is that fills while the player stands in it. */
  hold: {
    board: 'Boarding', lift: 'Boarding the carrier', away: 'Go back into the circle', done: (name: string) => `${name} done`, failed: 'Out of time',
  },
  skipRide: 'Skip',
  extract: {
    call: 'Call dropship', leaving: (left: string | number) => `Takeoff in ${left}`, inbound: (left: string | number) => `Dropship in ${left}`,
    inside: 'Inside landing zone', away: (metres: number) => `${metres}m to landing zone`,
  },
  /** Whom of the player's own side a strike hits, in a list. */
  own: { you: 'you', ally: (count: number) => `${count} ${count === 1 ? 'ally' : 'allies'}`, turret: (count: number) => `${count} turret${count === 1 ? '' : 's'}`, wall: 'the wall' },
  throwing: {
    under: (whom: string) => `This will hit: ${whom}`,
    again: 'throw again to call it · X cancels',
    partly: 'part of it will be stopped · left click',
    onward: (far: string | number) => `from ${far} onward`, range: 'Max range', edge: 'Edge of map', here: 'lands here', at: (metres: number) => `lands at ${metres}m`, click: 'left click',
  },
  picks: { title: 'Choose an upgrade', auto: (seconds: string | number) => `Auto-pick in ${seconds} s`, picked: 'Upgrade' },
  tray: { throw: 'Throw', ready: 'Ready', full: 'Full', arrows: 'Arrows', cancel: 'Cancel', strikes: 'Strikes' },

  /** Banners and notices. */
  events: {
    parts: (count: number) => `Parts +${count}`, points: (count: string | number) => `${count} pts`,
    rocketBoost: (seconds: number, cut: number) => `Shoulder rocket cooldown -${cut}% · ${seconds} s`,
    medkit: (seconds: number, bonus: number) => `Full health · Invulnerable and +${bonus}% speed for ${seconds} s`,
    cacheWith: (gain: string) => `Supplies · ${gain}`,
    cacheParts: (count: number) => `+${count} Parts`,
    unbankedParts: (count: number) => `${count} parts · Not saved in this mode`,
    positionLost: (name: string) => `${name} lost`, scuteOff: (name: string, left: number) => `${name}: scute broken · ${left} left`, glandsLeft: (count: number) => `Gland destroyed · ${count} left`,
    squadCancelled: 'Squad not sent', squadsFull: 'You have as many squads as you can call',
    strikeCancelled: 'Strike cancelled', strikeCancelledWhy: 'People are working inside', strikeCancelledStation: 'The station is full of people', strikeCancelledConvoy: 'There are people in every carrier', strikeCancelledRoof: 'The roof is in the way', strikeCancelledLand: 'The slope is in the way', strikeCancelledTied: 'The Lighthouse is busy and has no angle', strikeCancelledHomes: 'No strikes where people live',
    strikeCancelledPlant: 'No strikes on the machinery', plantLost: (name: string) => `${name} destroyed`, strikeCancelledPlatform: 'No strikes on the platforms or the tracks',
    outerWarn: (percent: number, dir: string) => `Outer wall ${percent}% · ${dir}`, outerHole: (dir: string) => `Outer wall breached · ${dir}`, plantHit: (name: string) => `Enemies at the ${name}`, outerBroken: 'Outer line broken', worksDone: 'Fortified',
    strikeOverPeople: 'People are where the strike will fall', trainLost: 'Evacuation train destroyed', lineBlocked: (count: number) => `Track ${count} blocked`,
    squadFill: (left: number) => (left ? `New squad dropping in · ${left} left` : 'Last spare squad dropping in'), squadOut: 'No spare squads · next one getting ready',
    squadReady: (left: number) => (left ? `Squad ready · ${left} left` : 'Squad ready · dropping in'),
    turretEnd: { spent: 'out of ammo', lost: 'destroyed', felled: 'destroyed', replaced: 'replaced', own: 'destroyed by your own fire' },
    furnacesFirst: 'Destroy the generators first', shieldFirst: 'Break the shield first', wallsFirst: 'Break through the walls first', fieldEdge: 'Edge of the field',
    furnacesLeft: (count: number) => `${count} generator${count === 1 ? '' : 's'} left`, baseShield: 'Base shield', fedBy: (count: number) => (count === 3 ? 'Three generators keep' : count > 1 ? 'The generators that are left keep' : 'The last generator keeps'), shieldLoses: (share: string | number, count: number) => `Shield loses ${share}% · ${count} generator${count === 1 ? '' : 's'} left`, feedCut: 'All generators down · break the remaining shield',
    allGates: 'all gates', manySides: 'several sides',
    destroyed: (name: string) => `${name} destroyed`, collapsed: (name: string) => `${name} fell`, building: 'Building',
    newRecord: 'New record',
    extractCall: 'Dropship called', extractArrive: 'Dropship landed', extracted: 'Extracted', extractFail: 'Extraction failed',
    eject: 'Pilot ejected', ejectOwn: 'Mech lost to your own fire', ownFire: (whom: string) => `Your own fire hit · ${whom}`, reinforce: 'Mech dropping in', embark: 'Back in the mech',
    bossArrive: (name: string, count: number) => (count > 1 ? `${name} ×${count} on the field` : `The ${name} is here`), bossesLeft: (name: string, count: number) => `${name} ×${count} left`,
    giantHurt: (name: string, count: number, of: number) => `${name}: hull plate ${count}/${of} destroyed`,
    yardFalls: 'Multiple breaches in the outer wall', innerFalls: (place: string, side: string) => `Protect the ${place.toLowerCase()} · ${side}`,
    wallCracks: 'The rampart is cracking', wallCut: 'A beam is cutting into the rampart', wallBreaks: (side: string) => `The rampart is down · ${side}`,
    doorFalls: (name: string) => `${name} is closing`, doorWaits: 'The gate is half down. Enemies are slipping in under it', shutOut: "You're outside. The gate can't be opened again",
    lineFall: (line: string) => `Fall back to ${the(line)}`, lineReady: 'The swarm is coming again',
    wave: (count: number) => `Wave ${count}`, waveBeaten: (count: number) => `Wave ${count} beaten`,
    largePack: 'Large pack approaching',
    objectiveMet: 'Objective done', raid: (base: string) => `Pack leaving ${the(base)}`, allyDrop: 'Mech squads dropping in', allyReturn: (count: number) => `Back from the breakthrough: ${count} dropping in`, allyReserve: (count: number) => `Reserve from the Lighthouse: ${count} dropping in`, allyTank: 'Anti-armor tank on its way by carrier', baseDown: (base: string) => `${base} destroyed`,
    roofCracks: 'Roof coming down · stay out of the marked area', lineBreak: (wall: string) => `Broke through ${the(wall)}`, gatesShut: (count: number) => `${count} gate${count === 1 ? '' : 's'} still shut`, gateOpen: (gate: string) => `${gate} open`, shieldDown: 'Shield broken', coreBared: 'The core is exposed', surge: 'The swarm is growing',
    stage: { flood: "They're coming from everywhere" }, fleet: 'The Ark is here', fleetStrike: (name: string) => `${name} available`,
    dawnNear: 'Dawn is breaking', dawn: 'Dawn', nightWon: 'Mission complete',
    wingUp: (name: string) => `${name} here`, wingLeave: (name: string) => `${name} leaving`,
    convoyWaits: 'Convoy waits until the strike is over', convoyFlees: (count: number) => (count > 1 ? `${count} carriers are getting out of the strike` : 'A carrier is getting out of the strike'), convoyHalt: (place: string) => `Road blocked: ${place}`, heapsLeft: (count: number) => (count > 1 ? `${count} heaps left` : '1 heap left'), legQuiet: 'Local enemy bases destroyed', convoyGo: 'The road is clear', convoyLost: 'Convoy lost',
    supplyEnd: (name: string) => `${name} ended`, domeDown: 'The shield is broken', truckSafe: 'Carrier in', truckLost: 'Carrier lost', reinforceGain: (count: number, left: number) => `Spare mech +${count} · ${left} left`, mechSpent: (left: number) => (left > 1 ? `${left} spare mechs left` : left ? 'One spare mech left' : 'This is your last mech'),
  },
};
