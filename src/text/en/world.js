// The names and descriptions of the things in config/, English, at the places where each thing stands in its constant (see worded()),
// and the names worldgen makes up.

export default {
  title: 'Ashen Night',

  enemies: {
    mite: { name: 'Mite' }, leaper: { name: 'Leaper' }, beetle: { name: 'Beetle' }, spitter: { name: 'Spitter' }, bomber: { name: 'Burster' },
    charger: { name: 'Charger' }, flyer: { name: 'Flyer' }, reaver: { name: 'Reaver' }, mortar: { name: 'Mortar' }, brood: { name: 'Brood' },
    nest: { name: 'Nest' }, thorn: { name: 'Thorn tower' }, furnace: { name: 'Furnace' }, mine: { name: 'Ember mine' }, colossus: { name: 'Colossus' }, massif: { name: 'Massif' },
  },
  allies: {
    trooper: { name: 'Light mech' }, launcher: { name: 'Gun mech' }, walker: { name: 'Sentinel' }, tank: { name: 'Anti-armor tank' }, proxy: { name: "Dara's remote mech" },
  },
  /** Call signs of the squad's machines, in the order they arrive. */
  callSigns: ['Wedge', 'Hammer', 'Tongs', 'Cog', 'Bolt', 'Lever', 'Bellows', 'Whetstone', 'Pulley', 'Flint', 'Hearth', 'Rivet', 'Clamp', 'Axle', 'Trivet', 'Latch'],

  abilities: {
    rockets: { name: 'Shoulder rockets', key: 'Right click', desc: 'A salvo that breaks heavy armor' },
    dash: { name: 'Dash', key: 'Shift', desc: 'Briefly invulnerable, rams small enemies' },
    airJump: { name: 'Air boost', key: 'Space in the air', desc: 'A second leap, over mines and roofs' },
    slam: { name: 'Slam landing', key: 'On landing', desc: 'Shoves the swarm back and sets off mines' },
    seeker: { name: 'Seeker rockets', key: 'Right click', desc: 'Rockets home in on heavy armor' },
  },
  weapons: {
    gatling: { name: 'Gatling', role: 'All-round', desc: 'Fires fast, but bounces off heavy armor' },
    incendiary: { name: 'Incendiary', role: 'Spreading fire', desc: 'Fire leaps through a crowd, weak against heavy armor' },
    scatter: { name: 'Scattergun', role: 'Close range', desc: 'Four quick blasts blow away whatever rushes you' },
    piercing: { name: 'Piercer', role: 'Pierces a line', desc: 'A volley strong down a line, weak when they spread' },
    autocannon: { name: 'Autocannon', role: 'Breaks armor', desc: 'Pours out shells that crack Beetles and blast those around' },
  },
  upgrades: {
    armor: { name: 'Armor plating', desc: 'Max armor +15%' },
    cannon: { name: 'New barrel', desc: 'Main gun damage +15%' },
    uplink: { name: 'Orbital link', desc: 'Strike cooldown -6%' },
    rockets: { name: 'Fast rocket loader', desc: (now, next) => `Shoulder rockets reload in ${next ? `${now} s → ${next} s` : `${now} s`}` },
    pilot: { name: 'Escape kit', desc: 'Pilot health +25%, mech recall -15%' },
    walls: { name: 'Village walls', desc: 'Protected buildings +25% health' },
  },
  perks: {
    cannon: { name: 'Stronger barrel', desc: 'Main gun damage +15%' },
    feeder: { name: 'Fast feeder', desc: 'Main gun fires and reloads 12% faster' },
    rockets: { name: 'Extra rocket pod', desc: '+2 rockets' },
    uplink: { name: 'Orbital priority', desc: 'Strike cooldown -7%' },
    plating: { name: 'Extra plating', desc: 'Max armor +15%, repairs now' },
    squad: { name: 'More light mechs', desc: '6 join now, mech squad +5' },
    servo: { name: 'Stronger servos', desc: 'Speed +8%, dash cooldown -20%' },
    scope: { name: 'Fine sight', desc: 'Weak spot damage +35%' },
    reserve: { name: 'Spare mech', desc: 'Reinforcements +1' },
  },

  jobs: {
    sweep: { name: 'Clear out' }, hold: { name: 'Block the way' }, hunt: { name: 'Heavy targets' }, control: { name: 'Control' }, support: { name: 'Support' },
  },
  strikes: {
    strafe: { name: 'Strafing run', role: 'Light armor sweep', desc: 'Three passes along your throw, light armor only', weak: 'heavy armor' },
    cluster: { name: 'Cluster bombs', role: 'Swarm clearing', desc: 'Bursts high up and sweeps the area in four blows', weak: 'heavy armor' },
    barrage: { name: 'Barrage', role: 'Area shelling', desc: 'Pours shells around the beacon' },
    napalm: { name: 'Napalm', role: 'Sea of fire', desc: 'Rains firebombs and sets a wide area ablaze', weak: 'Chargers' },
    sentry: { name: 'Gatling turret', role: 'Rapid fire', desc: 'Holds its spot and never stops firing', weak: 'heavy armor' },
    shield: { name: 'Shield', role: 'Stops shelling', desc: 'Blocks shots and shells, mechs inside take half', weak: 'anything that walks in' },
    airstrike: { name: 'Bombers', role: 'Breaks armor', desc: 'Fly along your throw, dropping rows of big bombs', weak: 'scattered packs' },
    railgun: { name: 'Railgun', role: 'Giant killer', desc: 'Locks on to the biggest enemy nearby and drives three shots through it', weak: 'swarms' },
    rocketSentry: { name: 'Rocket turret', role: 'Anti-armor', desc: 'Fires rockets, heaviest armor first', weak: 'small swarms' },
    sunlance: { name: 'Sunlance', role: 'Orbital beam', desc: 'Tracks giants by itself and melts them, or follows your aim when there are none', weak: 'scattered packs' },
    emp: { name: 'EMP', role: 'Lasting stun', desc: 'Holds enemies and thorn towers still, drops Flyers', weak: 'the Colossus' },
    stasis: { name: 'Stasis field', role: 'Lasting slow', desc: 'Slows everything inside to a crawl' },
    resonance: { name: 'Resonance', role: 'Weakens armor', desc: 'Thins armor, so weaker weapons get through' },
    resupply: { name: 'Supply station', role: 'Repair, recharge', desc: 'Repairs and recharges you inside its circle' },
    squad: { name: 'Mech squad', role: 'Allies join', desc: 'A whole platoon drops in and fights beside you', weak: 'big enemies' },
    wing: { name: 'Flying escort', role: 'Close cover', desc: 'Small craft hover around you and shoot', weak: 'heavy armor' },
    mechdrop: { name: 'Mech drop', role: 'New mech', desc: 'After you eject, call it once the bar is full' },
  },
  /** What a level of a strike's upgrade adds, by the trait it changes (STRIKE_GROWTH). */
  growth: {
    wait: (step) => `Cooldown ${step}`, area: (step) => `Area ${step}`, rows: (step) => `Bomb rows ${step}`, life: (step) => `Duration ${step}`, power: (step) => `Power ${step}`,
    radius: (step) => `Radius ${step}`, squad: (step) => `Mechs ${step}`, craft: ([craft, life]) => `Craft ${craft}, stay ${life} s`,
  },

  structures: {
    generator: { name: 'Power plant' }, clinic: { name: 'Clinic' }, relay: { name: 'Relay tower' }, truck: { name: 'Truck' }, core: { name: 'Swarm core' },
  },
  townGun: { name: 'gun' },
  /** Where the guns stand that a town sets up at the player's start. */
  town: 'Village',
  defence: {
    lines: [
      { name: 'First line', gates: [{ name: 'West gate' }, { name: 'Middle gate' }, { name: 'East gate' }] },
      { name: 'Second line', gates: [{ name: 'West gate' }, { name: 'East gate' }] },
      { name: 'Last line', gates: [{ name: 'Last gate' }] },
    ],
    core: { name: 'Guide tower' },
    turrets: { gun: { name: 'Line turret' }, rocket: { name: 'Line rocket turret' } },
  },
  breach: {
    lines: [
      { name: 'Outer wall', gates: [{ name: 'Minefield gate' }, { name: 'Thorn gate' }, { name: 'Mortar gate' }] },
      { name: 'Middle wall', gates: [{ name: 'Thorn and mortar gate' }, { name: 'Mine and mortar gate' }] },
      { name: 'Inner wall', gates: [{ name: 'Last gate' }] },
    ],
  },
  bases: {
    small: { label: 'Small base' }, medium: { label: 'Medium base' }, large: { label: 'Large base' },
  },
  /** A base on the map, by its size and where it lies (0..3: north, south, east, west). */
  baseName(size, side) { return this.bases[size].label.replace(' ', ` ${['north', 'south', 'east', 'west'][side]} `); },

  missions: {
    1: { title: 'First night · Landing zone', brief: 'Hold the landing zone until daybreak.' },
    2: { title: 'Second night · What to protect', brief: 'Protect the building until dawn.' },
    3: { title: 'Third night · Nests', brief: 'Destroy the three nests.' },
    4: { title: 'Fourth night · Three gates', brief: 'Protect the guide tower until dawn. If a gate falls, fall back to the next line.' },
    5: { title: 'Fifth night · The bridge', brief: 'Protect the trucks until they are across the bridge.' },
    6: { title: 'Sixth night · Breakthrough', brief: 'Break through three walls and destroy the large base. Fewer enemies come once the bases in your way are gone.' },
    7: { title: 'Final night · Ashen dawn', brief: 'Bring down the Massif and its Colossi.' },
    skirmish: { title: 'Free play · Endless night', brief: 'Hold out until your reinforcements run dry.' },
    defence: { title: 'Hold the lines', brief: 'Protect the guide tower until dawn. If a gate falls, fall back to the next line.' },
    breach: { title: 'Break the walls', brief: 'Destroy the two furnaces behind a gate to open it. Fewer enemies come once the bases in your way are gone. The large base lies behind the third wall.' },
  },
  difficulty: { story: { label: 'Easy' }, normal: { label: 'Normal' }, hard: { label: 'Hard' } },
  sides: {
    survivors: { name: 'Restart the mechs', reward: { name: 'Light mechs join', some: 'Light mechs joining: {n}', none: 'Spare mech secured' } },
    beacon: { name: 'Fix the air beacon', reward: { name: 'Free barrage', none: 'Strikes ready sooner' } },
    cache: { name: 'Recover the data', reward: { name: 'Parts +40' } },
  },
  salvage: {
    night: 'Survival bonus', kills: 'Enemies destroyed', caches: 'Supply caches', sides: 'Side jobs', bases: 'Enemy bases destroyed', giant: 'Massif defeated',
  },

  /** The maps of the nights; those of free play are named by what stands on them. */
  maps: {
    nights: {
      1: { name: 'Landing zone' }, 2: { name: 'Reedwater' }, 3: { name: 'Red Canyon' }, 5: { name: 'Murky River bridge' }, 7: { name: 'Mine entrance' },
    },
    defence: { name: 'Three Gates Pass' },
    breach: { name: 'Ember Canyon' },
  },
  biomes: {
    ashplain: 'Ash plain', township: 'Township', badlands: 'Badlands', farmland: 'Farmland', industrial: 'Industrial zone', metro: 'Metropolis', frost: 'Snowfield', hive: 'Swarm hive',
  },
  zones: {
    outpost: 'Outpost', village: 'Village', town: 'Town', city: 'City', industrial: 'Industrial zone', farmstead: 'Farmstead', mining: 'Mining camp',
    ruins: 'Ruins', forest: 'Forest', lake: 'Lake', river: 'River', field: 'Fields', canyon: 'Canyon', hill: 'Hill', wasteland: 'Wasteland',
  },
  /** The choices of free play: {option: {value: word}}; the ground is one of biomes. */
  skirmish: {
    random: 'Random',
    settlement: { village: 'Village', farmstead: 'Farm', town: 'Town', city: 'City', industrial: 'Factories', outpost: 'Outpost', mining: 'Mine', ruins: 'Ruins' },
    size: { small: 'Small', medium: 'Normal', large: 'Large' },
    weather: { clear: 'Clear', ash: 'Ashfall', rain: 'Rain', snow: 'Snow', fog: 'Fog', storm: 'Storm' },
    time: { dusk: 'Dusk', night: 'Midnight', predawn: 'Before dawn' },
  },
  /**
   * Place names: a root and an ending by kind of place. Every language has as many of each, so that a seed gives the same map in all.
   */
  places: {
    roots: ['Reed', 'Pine', 'Willow', 'Silver', 'Stone', 'Ash', 'Windy', 'Moon', 'Dusk', 'Black', 'Red', 'White', 'New', 'Old', 'Brook', 'Sand', 'Iron', 'Cloud',
      'Mist', 'Star', 'Elm', 'Oak', 'Chestnut', 'Charcoal', 'Frost', 'Marsh', 'Rapid', 'Steel', 'Clay', 'Lone', 'Quiet', 'Magpie', 'Eagle', 'Heron', 'Broad', 'Apricot',
      'Pear', 'Bell', 'Blue', 'Gray', 'Lantern', 'Alder', 'Ashwood', 'Rolling', 'Azalea', 'Silvergrass', 'Birch', 'Tide', 'Ink', 'Bear'],
    endings: {
      village: ['Hollow', 'End', 'Village', 'Neck', 'Dale', 'Corner', 'Stead'], farmstead: ['Farm', 'Ranch', 'Gardens', 'Orchard'], town: ['Town', 'Market', 'Ferry', 'Cross'],
      city: ['City', 'Center', 'Uptown'], industrial: ['Works', 'Smelter', 'Refinery', 'Yards', 'Chemworks'], outpost: ['Base', 'Post', 'Outpost', 'Watch'],
      mining: ['Mine', 'Shaft', 'Quarry'], ruins: ['Remains', 'Ruins', 'Clearing'], forest: ['Forest', 'Thicket', 'Grove', 'Brush'], lake: ['Lake', 'Pond', 'Reservoir'],
      river: ['River', 'Creek', 'Stream'], field: ['Fields', 'Plain', 'Acres'], canyon: ['Canyon', 'Gorge', 'Ravine'], hill: ['Hill', 'Pass', 'Peak', 'Ridge'],
      wasteland: ['Flats', 'Wastes', 'Barrens'],
    },
    research: 'Research Base', // the ending of an outpost in the snow
    join: (root, ending) => `${root} ${ending}`,
    map: (place, biome) => `${place}, ${biome.toLowerCase()}`,
  },
};
