// Radio chatter and tutorial hints, English. A line is [speaker id, words]; when it is said: story/radio.js.

/** Said on both of the breakthrough's battles: the night of the story and free play. */
const WALL_RULE = ['moru', 'Put out both furnaces behind the gate to open it. Shots go through the screen.'];

export default {
  timed: {
    1: [
      ['moru', 'Multiple heat sources on the ridge. The first pack.'],
      ['crane', "That ship all lit up? That's the Lighthouse. Your strikes drop from here."],
      ['moru', 'No time to breathe. The next pack is coming.'],
      ['moru', 'Flyers among them now. Watch the sky as well.'],
      ['dara', "It's going pale in the east. Little longer!"],
    ],
    2: [
      ['crane', 'Shoulder rockets are loaded, Lantern One! Save them for heavy armor.'],
      ['crane', "Yellow marks what we're protecting. Hit whatever breaks for it first."],
      ['moru', 'Chargers follow the red strip on the ground. Step aside.'],
      ['dara', "Sun's almost at the ridge. Hold on!"],
    ],
    3: [
      ['crane', "I've marked every nest for you. Follow the arrows."],
      ['moru', 'The nests are tough. This is no time to save strikes.'],
      ['dara', "It's going red over the canyon. Twenty more seconds!"],
    ],
    4: [
      ['crane', 'Just keep the guide tower lit till dawn, Lantern One.'],
      ['moru', 'If a gate falls, we give up that line. Falling back is also a tactic, Sol.'],
      ['dara', 'I know who hauled each of those pillars. If you have to, let them go.'],
      ['dara', "It's turning blue past the ridge. Twenty more seconds!"],
    ],
    5: [
      ['crane', "First truck's rolling. Clear it a road to the bridge."],
      ['moru', 'The river slows the swarm. It slows us too. Hold the bridge.'],
      ['dara', 'The ones who made it over are waving lights. Little longer!'],
    ],
    6: [
      ['crane', 'Small bases in front of every wall, Lantern One. They never stop pouring out.'],
      WALL_RULE,
      ['dara', 'Never seen the sun reach this canyon. Twenty more seconds!'],
    ],
    7: [
      ['crane', "Final night, Lantern One. Only what you call comes down. Don't hold back!"],
      ['moru', 'Very large machines are climbing out of the mine. More than one or two.'],
      ['crane', "More of them! And there's something a lot bigger moving behind them!"],
      ['dara', 'Last dawn, Sol. See that light?'],
    ],
    defence: [
      ['crane', 'Three lines of gates, then the guide tower. Tower stands, we win.'],
      ['moru', 'If a gate falls, we give up that line.'],
      ['dara', "It's turning blue past the ridge. One more minute!"],
    ],
    breach: [
      ['crane', 'Small bases in front of every wall. They never stop pouring out.'],
      WALL_RULE,
    ],
  },
  // by event type or a key the HUD gives
  events: {
    bounce: ['crane', 'Shots are bouncing. Go for the soft parts, legs or back.'],
    rocketBounce: ['crane', 'Rockets bounce too. Heavy strike, or hit the glowing weak spot.'],
    eject: ['moru', 'Ejection confirmed. When the gauge fills, enter the mech drop code.'],
    embark: ['moru', 'Together again. It is good to see you, Sol.'],
    colossusArrive: ['crane', "Red circle's a stomp, long strip's a beam. See one, move!"],
    titanWarn: ['moru', 'Look at the horizon. A mountain is walking this way.'],
    massifArrive: ['crane', 'That glow in its middle is the weak spot! Rockets, guns, put it all in there!'],
    massifBounce: ['crane', 'The rock turns your shots. Aim for the fire in its belly.'],
    giantHurt: ['dara', 'Part of its shell came off! Keep pouring it on!'],
    volley_spore: ['moru', 'Spores, falling like rain. Walk between the red circles.'],
    volley_trail: ['moru', 'The blasts come in a line. Step to the side of it.'],
    volley_resin: ['crane', "That's burning resin! Stay off it until it goes out!"],
    volley_husk: ['crane', 'Those husks have little ones inside. Get away from them!'],
    massifDown: ['dara', 'The mountain came down. That was you, Sol. You know that?'],
    dawn: ['dara', "Sun's coming up! Sweep up what's left and let's go home."],
    baseAlert: ['crane', "Smash that base's core and nothing more comes from that side."],
    shieldWear: ['moru', 'An energy shield covers that base. Nothing inside can be hurt until it breaks. Use your strikes on it too.'],
    structureDown: ['dara', "It's down... but the people are alive. Keep fighting!"],
    truckLost: ['crane', 'We lost one. Protect the rest.'],
    truckSafe: ['dara', "One's across!"],
    codeFail: ['moru', 'Wrong code. From the top.'],
    allySpawn: ['moru', 'Blue means friendly. Those are my relatives. Kindly do not bomb them.'],
    allyDown: ['dara', "One's stopped. I'll fix it in the morning. Eyes front."],
    resupplied: ['crane', "Stay in the station's circle for repairs and faster strikes."],
    sentryShot: ['moru', 'Leave that side to the turret. Watch the other.'],
    wingUp: ['moru', 'The flying escort is here. It cannot stay long, so move now.'],
    townGuns: ['dara', 'Folks here put up guns. If it gets rough, fight next to them!'], // near a settlement that has some
    shieldUp: ['moru', 'Inside the shield, enemy fire cannot reach us.'],
    emp: ['moru', 'The machines are frozen. Now is the time.'],
    summon: ['moru', 'The big one is calling its young.'],
    picksOffer: ['crane', 'Upgrades for you. Pick one with the number keys.'],
    extractCall: ['crane', "Dropship's on its way. Hold out till it gets there."],
    extractArrive: ['crane', "It's landed! Stay in the circle till you're aboard!"],
    extracted: ['crane', 'Lifting off now. Hold on tight!'],
    extractFail: ['crane', "I couldn't hold it any longer... You can call again soon."],
  },
  // in place of `events` on night 1: no rockets yet; what turns a round is a nest or a thorn tower
  eventsAtNight1: {
    bounce: ['crane', 'Shots are bouncing. Aim for the glow up top.'],
  },
  // night 4: nobody has ever seen a Massif
  eventsAtNight4: {
    titanWarn: [
      ['dara', "Hold on, that's... The mountain's moving. What the hell is that thing?!"],
      ['crane', "There's nothing like that in our records! That thing... walks?"],
      ['moru', 'Ninety meters tall, and coming this way, Sol. I have never seen one either.'],
    ],
    massifArrive: [
      ['moru', 'It has no name. I will call it the Massif.'],
      ['dara', 'How are we supposed to stop that? Sol, get clear of the gates!'],
      ['crane', "Its middle's glowing! That's the only way in. Strikes, rockets, all of it, there!"],
    ],
    massifBounce: ['crane', "Nothing's getting in. We don't have a gun for that shell! Only the glow in its middle!"],
    giantHurt: ['dara', 'Part of its shell came off! So it does break. Keep going!'],
    massifDown: ['dara', 'It came down... The mountain came down! Sol, do you know what you just killed?'],
  },
  // where the player's side holds the gates (night 4 and the defence)
  eventsAtGates: {
    dawn: ['dara', "Sun's up! Tower's still standing."],
    structureDown: null, // a gate: react.lineFall speaks
    coreDown: ['dara', "Tower's dark... It's fine. Come back alive and we'll build it again."],
    pilotDown: ['moru', 'A rescue craft is on its way. Hold on a little longer, Sol.'],
  },
  // where the swarm holds them (night 6 and the breakthrough)
  eventsAtWalls: {
    dawn: ['dara', "Sun's up! And that base is dead."],
    allyDrop: ['crane', "I'll keep the mechs dropping. Break a wall and they land farther in."],
    allyTank: ['crane', "You're through! A carrier's bringing an anti-armor tank. We built it for the Massif!"],
    titanWarn: ['moru', 'The Massif. This time, we have a tank that goes through that shell.'],
  },
  // the last night, against the giant and the colossi it leads
  eventsAtLast: {
    titanWarn: ['moru', 'Look at the horizon. Their leader is coming, with Colossi out in front.'],
    giantCalls: ['crane', "The Massif's calling in more Colossi! It won't stop until it's down!"],
    massifDown: ['dara', "Their leader's down! That was you, Sol. You know that?"],
  },
  // by enemy type; {name} is its name
  firstSeen: {
    massif: null, // titanWarn speaks
    mite: null, // the first and most common type: no announcement
    leaper: ['moru', 'When a Leaper crouches, it is about to jump. Step aside.'],
    bomber: ['moru', 'Bursters flash red, then explode. Shoot from a distance.'],
    flyer: ['crane', 'Here come Flyers. Look up.'],
    reaver: ['moru', 'A Reaver, firing in bursts. Get behind cover.'],
    mortar: ['crane', "There's a Mortar lobbing shells from way back. Take it out first."],
    beetle: ['moru', "Crack a Beetle's shell with rockets, or shoot its back."],
    spitter: ['moru', 'Spitter shells land in the red circles. Get clear.'],
    charger: ['moru', 'Charger. When the red strip appears, step aside.'],
    brood: ['crane', "That's a Brood. Left alone, it just keeps hatching more."],
    thorn: ['moru', 'Thorn tower. Shoot the glowing buds.'],
    furnace: ['moru', 'A furnace is soft at the fire vents around its belly.'],
    mine: ['crane', 'Ember mines on the ground. Shoot them from a distance.'],
  },
  firstSeenDefault: ['moru', 'New contact: {name}.'],
  // {strike} and {code}: the name and the arrows of the strike to call
  tutorial: [
    '<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> Move · <b>Mouse</b> Look · <b>Left click</b> Fire',
    'Shoot the glowing <b>weak spots</b>',
    '<kbd>Space</kbd> Jump',
    '<b>Arrow keys</b> Call {strike} · {code}',
    '<b>Left click</b> Throw it at the ground · <kbd>X</kbd> Cancel',
    'Get clear of the impact zone',
  ],
  abilityHints: {
    rockets: '<b>Right click</b> Shoulder rockets',
    dash: '<kbd>Shift</kbd> Dash · briefly invulnerable',
    airJump: '<kbd>Space</kbd> Jump again in mid-air',
    slam: 'Land from a high jump to knock the pack back',
    seeker: 'Rockets now home in on armored enemies',
  },
  // {side} is a compass point, {dir} the way to turn, {boss} the boss's name
  react: {
    collapse: [
      ['dara', "Building's coming down! Move!"],
      ['moru', 'Mind your head.'],
    ],
    crush: [
      ['moru', 'The {boss} is walking through buildings. Cover will not last.'],
      ['dara', "It's trampling the houses... That's our town!"],
      ['crane', "Don't hide behind the buildings!"],
    ],
    tankWarn: [
      ['moru', 'Storage tank overheating. Get clear!'],
      ['dara', "That thing's gonna blow! Back off!"],
    ],
    chainBlast: [
      ['dara', 'Whole street just went up!'],
      ['moru', 'It took the nearby pack with it.'],
      ['crane', 'One after another. I do like it when they do that.'],
    ],
    lightning: [['moru', 'Lightning strikes where the ground is marked red.']],
    flank: [
      ['moru', 'Flanking pack, {dir}.'],
      ['crane', 'Flankers, {dir}!'],
      ['dara', "They're coming around on you. Look {dir}!"],
    ],
    // by mission
    horde: {
      1: [['crane', 'Contacts all across the {side}! Strikes are fully charged!']],
      2: [['moru', 'The entire {side} horizon is moving. All strikes ready.']],
      3: [['crane', 'Everything that lost its nest is coming! Strikes are all charged!']],
      4: [['crane', 'Contacts all up the pass! Dump every strike in front of the gates!']],
      5: [['dara', "The whole field's walking at us! Every strike's open. Use them all!"]],
      6: [['dara', "Everything from that dead base is coming! Don't save a single strike!"]],
      7: [['crane', "Here comes all that's left. Our stores are wide open. Use it all!"]],
      defence: [['moru', 'Every gate is thick with contacts. All strikes ready.']],
      breach: [['crane', 'Every pack from that base is coming at once! Strikes are charged!']],
      default: [
        ['crane', 'Nothing but swarm to the {side}! Strikes are charged, use them now!'],
        ['moru', 'Contacts across the entire {side}. All strikes ready.'],
        ['dara', "Look at that dust! Hit it with every strike you've got!"],
      ],
    },
    baseDown: [
      ['crane', 'It should be quiet over there now.'],
      ['dara', 'Good riddance. Those things tore up all our fields.'],
      ['moru', 'The tremors on that side have stopped.'],
    ],
    // {n}: how many still stand
    bossDown: [
      ['crane', "One down! {n} still standing!"],
      ['moru', 'Colossus destroyed. {n} left.'],
      ['dara', "There goes another! {n} to go!"],
    ],
    // one for each line, in order
    lineFall: [
      ['moru', 'Fall back while the Lighthouse covers us.'],
      ['crane', "Let them have this one too. There's one more behind it!"],
      ['dara', 'Nothing behind us now but the tower. We hold there, to the end!'],
    ],
    lineReady: [
      ['crane', 'Turrets and mechs are all in place!'],
      ['moru', 'This is the last gate. Only one place left to hold.'],
      ['dara', 'Put your back to the tower. Just last till dawn.'],
    ],
    // one for each wall, in order
    lineBreak: [
      ['crane', "Our mechs land here from now on. The swarm will hit harder too!"],
      ['dara', "That's two! But the ground's shaking. Something big is coming."],
      ['moru', 'The last wall is open. Only the base remains.'],
    ],
    shieldDown: [['dara', "Shield's down! We can hit everything in there now. Furnaces first!"]],
    coreBared: [['crane', "The screen's torn open! Hit the core with everything!"]],
    burrow: [
      ['moru', 'They surface where the dust rises.'],
      ['crane', "The ground's heaving. Get away from the dust!"],
    ],
    cache: [['dara', 'Somebody left this behind. Thanks, whoever you are.']],
    // by zone kind
    zone: {
      city: [['crane', "Strikes can bring down the tall buildings. Just don't be under one."]],
      town: [['dara', 'Wonder where everybody went.']],
      village: [['dara', 'No smoke from the chimneys. Guess they all left.']],
      farmstead: [['dara', 'Animal pens are empty.']],
      industrial: [['moru', 'There are many storage tanks here. They explode when shot.']],
      ruins: [['dara', 'There used to be a market here.']],
      river: [['moru', 'Water slows us down. Use the bridges.']],
      field: [['dara', 'Nobody got the harvest in this year.']],
    },
  },
  // null: the machine that calls, under its own call sign; {ally} is that name
  callout: {
    contact: [
      [null, 'Contact. Engaging.'],
      [null, 'Many targets. No need to be choosy.'],
      ['dara', "They're all over {ally}!"],
    ],
    moving: [
      [null, 'Relocating. Keep my line of fire clear.'],
      [null, 'Advancing.'],
    ],
    reloading: [
      [null, 'Reloading. One moment.'],
      [null, 'Changing magazine. Please do not rush me.'],
    ],
    'man down': [
      [null, 'One unit down. Filling the gap.'],
      ['moru', 'One of us has stopped. I will remember the name.'],
    ],
    thanks: [
      [null, 'I live. If that is the word.'],
      ['dara', "See {ally} blink its light? That's a thank-you."],
      [null, 'Assist confirmed. Logged as a debt.'],
    ],
    'big one': [
      [null, 'Large target. Lantern One, if you would.'],
      [null, 'It is big. My rounds will only tickle.'],
    ],
  },
  // the same for the machine Dara runs by remote
  proxy: {
    contact: [['dara', 'This old heap still knows how to shoot.']],
    moving: [['dara', 'Moving it a bit. Feet keep lagging.']],
    reloading: [['dara', "Reloading. Where's that button... got it."]],
    'man down': [['dara', "The one next to me quit. I'll cover."]],
    thanks: [['dara', 'Thanks. Nearly had to fix this thing again.']],
    'big one': [['dara', "Big one. Won't even fit on my screen!"]],
  },
  // {name} is the objective's name
  side: {
    sideStart: [
      ['crane', '{name}. Can you manage it? Just stay in the green circle.'],
      ['moru', '{name}. Stop by, if you can spare the time.'],
    ],
    sideDone: [
      ['dara', 'You did it!'],
      ['crane', 'Nice work, Lantern One.'],
    ],
    sideFail: [['moru', 'We missed it. Put it out of mind and hold.']],
  },
};
