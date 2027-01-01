// Radio chatter and tutorial hints, English. A line is [speaker id, words]; when it is said: story/radio.ts.
// Who says it: Crane what the ship does (strikes, fire control and where it will not fire, squads, supplies, carriers), Dara our people and places (residents, trains, the convoy, walls, gates, the plant), Anvil danger, weak spots,
// hints and the player's own machine. Where two meet, whoever does it speaks. All wordings of one thing are one person's. Only a moment of the story may go to somebody else, and Dara is silent on night 3 once Mina's voice has been heard.
// Short and formal: what to do, what threatens, what has changed. Alarm may sound like it, and a word between friends has its place in the calm before a fight and after it, not in the thick of it.

/** Said on both of the breakthrough's battles: the night of the story and free play. */
const WALL_RULE = ['moru', 'Every gate has a shield. Break it, then destroy the two generators inside. Let up and it recovers.'] as const;
const WALL_BASES = ['moru', 'There are nests in front of every wall. That is where they come from.'] as const;

export default {
  timed: {
    2: [
      ['moru', 'Yellow marks what we protect. Stop whatever goes for it first.'],
    ],
    3: [
      ['moru', 'I have located the great nests. Follow the marks.'],
    ],
    4: [
      ['moru', 'If a floodgate falls, we give up that line. Fall back.'],
    ],
    5: [
      ['dara', 'Sol, the carriers are coming in from the west. Clear the road east for them.'],
    ],
    6: [WALL_BASES, WALL_RULE],
    7: [
      ['dara', 'All I want is one week of sleep without a siren.'],
    ],
    defence: [
      ['moru', 'If a floodgate falls, fall back. What counts is the guide tower at the very back.'],
    ],
    breach: [WALL_BASES, WALL_RULE],
  },
  // by event type or a key the HUD gives
  events: {
    bounce: ['moru', 'Your shots are bouncing. Aim for the back, or use rockets.'],
    rocketBounce: ['moru', 'Rockets are bouncing. Call a heavier strike, or hit the weak spot.'],
    eject: ['moru', 'Ejection confirmed. Enter the mech drop code.'],
    colossusArrive: ['moru', 'A red circle is a stomp, a long strip is a beam. Get clear of both.'],
    massifArrive: ['moru', 'The glow in its middle is the weak spot. Put everything there.'],
    massifBounce: ['moru', 'Nothing gets through the rock. Shoot the glow in its middle.'],
    colossusBounce: ['moru', 'Nothing gets through its body. Shoot the glowing orb on top of its head.'],
    volley_spore: ['moru', 'Spores incoming. Stay between the red circles.'],
    volley_trail: ['moru', 'Blasts in a line. Step to the side.'],
    volley_resin: ['moru', 'Burning resin. Stay off it until it goes out.'],
    volley_husk: ['moru', 'Those husks have young ones inside. Get away from them.'],
    dawn: ['dara', "Sun's coming up! Clean up what's left and we're done."],
    baseAlert: ['moru', 'Destroy the core of that base and nothing more comes from there.'],
    nestStirs: ['moru', 'A nest that swells is about to burst with them. Fall back and shoot.'],
    shieldWear: ['moru', 'An enemy shield. Nothing inside can be hurt until it breaks. Use strikes on it, too.'],
    trainIn: ['dara', "Train's coming in! Hold them off while people get on!"], // at 새터 on night 2
    codeFail: ['moru', 'Wrong code. Start again from the first arrow.'],
    allySpawn: ['crane', 'Blue marks are friendly. Mind them with your strikes.'],
    resupplied: ['crane', "The station repairs your mech and speeds up reloading."],
    wingUp: ['crane', 'The flying escort is here. It cannot stay long.'],
    townGuns: ['dara', 'There are guns here. If it gets rough, fight next to them.'], // near a settlement that has some
    domeUp: ['crane', 'They cannot get inside the shield. Fight from there.'],
    emp: ['crane', 'They are slow and their shells are weak. Attack now.'],
    sideHow: ['moru', 'Just stay inside the green circle.'],
    outpostOn: ['crane', 'Checkpoint online. Hit a nest and pull back while the swarm is busy there.'],
    quarryOn: ['crane', 'The quarry mechs are moving. Hit a nest and pull back while they draw the swarm away.'],
    postOn: ['crane', 'Post online. Let the guns draw the swarm away. Hit a nest and get out.'],
    picksOffer: ['crane', 'Upgrades. Pick one with the number keys.'],
    extractCall: ['crane', 'The dropship is on its way. Hold out until it arrives.'],
    extractArrive: ['crane', 'The dropship is down. Stay in the circle until you are aboard.'],
    extractFail: ['crane', 'The dropship had to leave. You can call it again shortly.'],
    liftHere: ['crane', 'The carrier is here. Get under it and I will lift you out.'],
  },
  // in place of `events` on night 1
  eventsAtNight1: {
    dawn: ['dara', "Sun's coming up. ...We're alive. We're still alive."],
    // the calm before: a look round on the wall, a few of the swarm, and a strike to try out
    villageLanded: ['dara', 'There you are. Come up on the wall. Have a look around.'],
    wallReached: ['dara', 'That road down there is the only way up for them.'],
    fewComing: [
      ['moru', 'A few heat sources below the wall.'],
      ['dara', "That's all for tonight. Take it easy. They're already singing on the buses. Off to meet the Ark."],
    ],
    tryStrafing: ['crane', 'Try a Strafing run on that group ahead. Just throw a beacon.'],
    strafingDone: ['dara', 'Nice. Looks like everybody gets to bed early.'],
    // More than anybody has ever seen; why tonight is not known before the fourth night. In the order in which they come.
    massSeen: [
      ['dara', 'Wait. What is that?'],
      ['moru', 'Heat sources along the whole horizon. I cannot count them!'],
    ],
    peopleFlee: ['dara', 'Get everybody out! Leave the bags! Go!'],
    manGuns: ['dara', 'Man the great guns! All of them!'], // right after the sirens
    gunsWake: ['crane', 'Great guns firing. They take the far ones. Sol, keep the wall clear.'],
    wallHolds: [
      ['moru', 'Their numbers are not dropping. More keep coming from behind.'],
      ['moru', 'On any other night they would have turned back by now. I do not know why tonight.'],
    ],
    chargersRam: ['dara', 'Chargers are ramming the wall!'],
    // the first colossus: nobody alive has seen one, but the old records have its name
    giantSeen: [
      ['moru', 'Large heat source approaching. A Colossus. Until tonight, they were only in the records.'],
      ['dara', "They're that big?"],
      ['crane', 'All batteries, concentrate fire on the Colossus!'],
    ],
    // the player's rounds glance off it, and some seconds later the weak spot, whose mark comes with the words
    shellsBounce: ['moru', 'Every round is bouncing off its body!'],
    weakSpotSeen: ['dara', "Sol, see that glowing orb on top of its head? There's no shell over it. Aim for that!"],
    colossusBounce: null, // those two speak
    giantAims: ['moru', 'Light is gathering in its mouth. Get clear, Sol!'],
    wallCracks: ['dara', "It's cutting the wall from all the way out there!"],
    wallWorn: ['dara', "The wall's cracking! It's about to go!"], // the first piece that is about to go, whatever wore it
    giantMarked: ['crane', 'I have marked the Colossus. Call the Barrage at its feet.'],
    giantFallsToStrike: ['crane', 'Direct hit. The Colossus is going down.'],
    giantFallsToGuns: ['crane', 'The great guns got the Colossus.'],
    giantFallsToYou: ['dara', 'You took it down yourself? Nice work, Sol!'],
    colossusArrive: null, // those above speak
    // the wall of Reedwater, which has never been broken
    wallBreaks: [
      ['dara', "The wall's down! They're coming in!"],
      ['dara', 'Garrison, hold your positions! Sol, plug that gap!'],
    ],
    lastBus: ['dara', "That's the last bus leaving."], // once the wall is broken: these flee
    yardFalls: ['dara', "More breaches! Take down the ones getting through!"],
    innerFalls: ['dara', "There are still people in the shelter! Keep the swarm away!"],
    structureDown: ['dara', "They're in the shelter! Sol, get out of there!"],
    otherPosts: [
      ['crane', 'Other posts are overrun, too. All at the same time.'],
      ['moru', 'So it is not only us. Hold until sunrise.'],
    ],
  },
  /**
   * Night 2. At the station: {left} people still wait for a train; at the power complex the night buys the time to fortify it. What may happen more
   * than once is in `react` (strikeAsk and its kin).
   */
  eventsAtNight2: {
    dawn: null, // how the place stands decides it (events/goals.ts)
    dawnStation: ['dara', "Sun's up. They're pulling back. The station's still standing."],
    dawnWorks: ['dara', "Sun's up. They're pulling back. And the lights are still on."],
    dawnFallen: ['dara', "Sun's up. They're pulling back."],
    evacStart: ['dara', "We're running trains nonstop. {left} people still waiting."],
    evacHalf: ['dara', 'Half of them are out. {left} to go.'],
    evacDone: ['dara', "Last train's gone. The platforms are empty."],
    trainHit: ['dara', "They're hitting the train! It won't last long!"],
    trainLost: ['dara', 'The train... There were people on it.'],
    trainLostEmpty: ['dara', 'Lost a train. It was empty.'],
    peopleHunted: ['dara', "They're going for the people! Stop them!"],
    stationBroken: [ // the barricades around it: from here on strikes fall inside as well, but never on the platforms and the tracks
      ['dara', "They're coming into the station! Everybody, run!"],
      ['crane', 'From now on I can fire inside the barricades, too.'],
    ],
    // the power complex: the outer line stands, inside it crews still build, and no strike falls there until that line is broken; on its machinery none ever does
    complexStart: ['dara', "They're still building inside. There are people in there, so keep the strikes outside."],
    worksGun: ['dara', "First turret's up inside. We'll keep them coming."],
    worksDone: ['dara', "That's it, we're done! Now we can hold this place!"],
    outerBroken: [
      ['dara', "They're through the outer line! Crews, get out!"],
      ['crane', 'From now on I can fire inside, too.'],
    ],
    crewLost: ['dara', "They're killing the crew! Stop those things first!"],
  },
  /**
   * Night 3: the ash over the canyon is shut to the ship, and human voices call for help from inside it (`signal`), several of them. All are one insect's, Echo's, that sits in a house of the
   * deserted village; where, nobody can tell until the last nest has fallen.
   */
  eventsAtNight3: {
    postStopped: ['moru', 'Sol, one post has gone quiet. The others won’t hold out for long.'],
    postDry: ['crane', 'The turrets are out of ammo. Call a supply station next to them to get them firing again.'],
    postsFalling: ['crane', 'Two more posts have gone quiet. Sol, hit those nests now or we’ll be overrun.'],
    // <static>: noise on a signal out of the ash, read but never to be spoken by a voice
    dawn: null, // the night ends with what is found
    // on the way down to the closed ash
    ashVoice: ['signal', '...There are people here... <static> ...Can you hear us?'],
    ashBeacons: [
      ['crane', 'I cannot see through the ash. Throw your beacons at the nests.'],
      ['crane', 'There’s a post behind the landing zone. Stand in the green circle to bring its mechs and guns online.'],
    ],
    // on the ground: each voice as it is heard for the first time, faint; all of them from the same place
    signal1: [
      ['signal', 'Is anybody out there? <static> ...Over here. There are people here.'],
      ['moru', 'The signal comes from the north. The nests are too loud to tell from where.'],
    ],
    signal2: [
      ['signal', "Please help me. I hurt my leg. I can't move... <static> ...can't move."],
      ['moru', 'A different person, and yet the breathing is exactly the same.'],
    ],
    signal3: [
      ['signal', "Mama. Ma, Mama... <static> ...I'm here. It's dark..."],
      ['dara', "...That's it. That's Mina's voice."],
      ['moru', 'It is the same as this evening, down to where it breaks off.'],
      ['crane', '...Dara?'], // no answer
    ],
    signalMasked: ['moru', 'The nests are down, but the swarm is still drowning out the signal. Clear out the stragglers.'],
    signalLeft: [
      ['moru', '...It’s quiet now. The signal is coming through clearly.'],
      ['crane', 'I’ve got a fix. A house in the northern village. Sol, go take a look.'],
    ],
    signalNear: ['signal', "Mama... I'm here. It's dark..."],
    signalFound: [
      ['moru', "It's an insect. Small enough to fit in a hand."],
      ['echo', "...Where's Mama?"],
      ['crane', 'It... it can talk? Sol, kill it! Now!'],
      ['dara', "Wait... I need to know where it heard Mina's voice."],
      ['sol', "I'll bring it back."],
      ['sol', '...Come on. Hop in.'],
      ['echo', '...Where are we going?'],
      ['sol', 'To the Lighthouse. Hold on tight.'],
    ],
    nestPlates: ['moru', 'A great nest. Take off the plates around it first. Rockets are quickest.'],
    motherSeen: ['moru', 'A nest as big as a hill. The others seem to have come out of it.'],
    // it wears from outside, slowly; each gland that dies takes a quarter of it
    motherShield: ['moru', 'A shield. Go in and destroy the glands around it, and it goes out faster.'],
    giantNear: [
      ['moru', 'A Colossus is heading our way.'],
      ['crane', 'I cannot see it from here. Throw a beacon and I will fire on that.'],
    ],
    giantMore: ['moru', 'Another Colossus is coming out of the ash.'],
  },
  // night 4: the first Massif, of which the records have a single sighting
  eventsAtNight4: {
    colossusArrive: ['moru', 'A Colossus. Get clear of red circles and long strips.'],
    titanWarn: [
      ['dara', "Hold on, that's... The mountain's moving. What the hell is that?!"],
      ['moru', 'A Massif. The scouting records mention one, once. It is coming this way.'],
    ],
    massifArrive: [
      ['dara', 'How are we supposed to stop that?!'],
      ['moru', 'The glow in its middle is the weak spot. Put everything there.'],
    ],
    massifBounce: ['moru', 'That shell is too thick, it all glances off. Aim for the glow in its middle.'],
    massifDown: ['dara', 'It came down... The mountain came down! Sol, do you know what you just killed?'],
    coreDown: [
      ['dara', "The dam's gone! Everyone in the low districts, get to high ground!"],
      ['dara', 'Sol, get out of there!'],
    ],
  },
  // night 5: the carriers, what lies over their road, and the bases beside it
  eventsAtConvoy: {
    dawn: ['dara', "That's the last truck in. ...Good work, Sol."],
    convoyGateClosing: ['dara', "Everyone's through. I'm closing the gate."],
    roadBase: ['moru', 'They are coming out of the base beside the road. Destroy it.'],
    convoyHalt: ['dara', "The road's blocked! Nobody's going anywhere until that's gone!"],
    legQuiet: ['moru', 'All the bases on this stretch are down. Watch both sides of the road.'],
    convoyLast: ['dara', 'That was the last of them. Straight on to the gates!'],
    escortReinforced: ['crane', 'Surviving mechs from {name} are joining the convoy.'],
    escortThin: ['crane', 'Sol, our escort is thinning out. Please protect the convoy.'],
    escortCritical: ['dara', "Sol, our escort's falling apart! We can't hold out much longer!"],
    carrierIn: ['dara', "They're here! Just a little more!"], // the first through the gate, with others still on the road
    // the first three that are lost, while others are still on the road; of more nobody speaks
    carrierLost1: [
      ['dara', 'No...! ...Damn it.'],
      ['crane', '...We have lost one. Please protect the others.'],
    ],
    carrierLost2: ['crane', '...Another one has stopped. Do not look back. Keep going.'],
    carrierLost3: [
      ['dara', 'Damn it... I knew the people in there.'],
      ['crane', '...I will write down their names. Please look after the others.'],
    ],
    convoyLost: ['crane', 'The convoy... I am not getting a single signal.'],
  },
  // where the player's side holds the gates (night 4 and the defence)
  eventsAtGates: {
    dawn: ['dara', "Sun's up! Tower's still standing."],
    gateStruck: ['dara', "One blow and the gate's bent! Get that thing off it first!"],
    coreDown: ['dara', "Tower's dark... It's fine. Come back alive and we'll build it again."],
    pilotDown: ['crane', 'A rescue craft is on its way. Hold on a little longer, Sol.'],
  },
  // night 6: the base over the mine has fallen, something deep below screams, and far away something answers
  eventsAtNight6: {
    roofFirst: ['crane', 'It came down! The records were right. Strikes can get in there now.'], // Crane had only guessed that it would
    titanWarn: ['moru', 'The ground is splitting. It is a Massif!'],
    dropView: [
      ['crane', 'There is the pit. ...It is a lot bigger than I thought.'],
      ['moru', 'What you see is only the roof. Everything is below it.'],
    ],
    scream: [
      ['moru', 'A sound, from deep underground. It is not the base.'],
      ['dara', "It's like the ground's crying."],
      ['crane', 'Wait. Something far away just answered.'],
    ],
  },
  // where the swarm holds them (night 6 and the breakthrough)
  eventsAtWalls: {
    baseAlert: ['moru', 'Destroy the core of that nest and nothing more comes from there.'],
    dawn: ['dara', "That base is dead! Come on up, Sol."],
    titanWarn: ['moru', 'A Massif. This time, we have a tank that goes through that shell.'],
    titanAgain: ['moru', 'Another Massif is coming from far off.'],
    // the shell over the pit: a piece of it comes down with each wall, and stops every strike until then
    roofFirst: ['crane', 'The roof over this gate is down. Strikes can get in there now.'],
    roofCracks: ['moru', 'The roof is cracking. Get out of the marked area!'],
    roofBlocks: ['crane', 'The roof stopped it. Destroy the generators at the gate ahead first.'],
    roofLast: ['crane', 'It is wide open over the base! Call in everything, Sol!'],
  },
  // the last night, in the order of its beats
  eventsAtLast: {
    // colossi side by side, and more behind them
    lastColossi: [
      ['moru', 'Colossi on the horizon. Not just one or two.'],
      ['dara', 'We smashed the base! Where are those coming from?'],
      ['crane', 'There are more coming up from deeper down!'],
    ],
    colossusArrive: null, // lastColossi speaks
    // every nest of the planet
    lastFlood: [
      ['crane', 'Every nest there is just woke up. All of Haran is coming here!'],
      ['moru', 'So that sound last night was a call for help.'],
    ],
    titanWarn: ['moru', 'Two Massifs! They are coming this way with the Colossi, Sol!'],
    massifArrive: null, // titanWarn speaks
    // overrun, and nowhere to go
    lastStand: [
      ['crane', 'You cannot take much more of this! Fall back!'],
      ['dara', "Fall back where? If they get past here, there's nothing behind us! That's the city right there!"],
      ['moru', 'Then we hold here to the end, Sol.'],
      ['crane', 'The Ark is not answering. I keep calling. Just a little longer!'],
    ],
    // nobody listens to Echo at first, then all of them do, and it changes nothing
    plea: [
      ['dara', "They're getting through! We can't hold them!"],
      ['dara', "Crane, can't you fire any faster?"],
      ['crane', 'This is the limit! We cannot go any faster!'],
      ['echo', 'I can sing.'],
      ['dara', 'What? What are you talking about?'],
      ['moru', 'This is an emergency. I will listen to you later.'],
    ],
    lullaby: ['echo', 'It makes everybody sleepy.'],
    lullabyCharge: [
      ['crane', 'They have stopped moving!'],
      ['dara', "Now's the time! Everyone, fire!"],
    ],
    lullabyEnd: [
      ['dara', "They're waking up! Echo, can't you sing any more?"],
      ['echo', "I can't. My throat turned blue."],
      ['dara', 'Turned blue? What does that even mean?!'],
      ['crane', 'Is there no way to put them back to sleep? Just once more?'],
      ['echo', "No. I told you. It's blue."],
    ],
    stillComing: ['moru', 'They keep coming from behind. I cannot see the end of it.'],
    gunLost: ['dara', "We're losing the guns! We can't hold like this!"],
    // Crane calls out to all of Haran
    fleetCall: [
      ['crane', 'To everyone on Haran. This is the Lighthouse. The Ark is coming.'],
      ['crane', 'They just answered! They are almost here!'],
    ],
    fleetSeen: ['dara', 'Lights, over the city... Is all of that one ship?'],
    fleetArrive: [
      ['crane', 'It is the Ark! They heard us, and they flew flat out all night!'],
      ['moru', 'Three Lighthouses, together after twelve years. Leave the big ones to the railguns.'],
    ],
    // the great bombardment
    bombardReady: ['crane', 'The Ark and both Lighthouses have their aim. Throw the beacon, Sol.'],
    bombard: ['moru', 'Heads down. This will be a very large explosion.'],
    dawn: ['dara', "Sun's coming up. Sol, the sun's up!"],
  },
  // by enemy type; one that is not here is not announced
  firstSeen: {
    beetle: ['moru', 'Beetles are hard in front. Shoot the back, or use rockets.'],
    charger: ['moru', 'Chargers follow the red strip on the ground. Step aside.'],
    furnace: ['moru', "Aim for the glowing vents around the generator's belly."],
    mine: ['moru', 'Ember mines on the ground. Set them off from afar.'],
  },
  // {strike} and {code}: the name and the arrows of the strike to call
  tutorial: [
    '<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> Move · <b>Mouse</b> Look · <b>Left click</b> Fire',
    'Shoot the glowing <b>weak spots</b>',
    '<kbd>Space</kbd> Jump · press again in midair to double jump',
    '<b>Arrow keys</b> Call {strike} · {code}',
    '<b>Left click</b> Throw it at the ground · <kbd>X</kbd> Cancel',
    'Get clear of the impact zone',
  ],
  rocketHint: '<b>Right click</b> Shoulder rockets', // once, when the first machine with a thick shell is near
  abilityHints: {
    dash: '<kbd>Shift</kbd> Dash · briefly invulnerable',
    airJump: '<kbd>Space</kbd> in mid-air shoots you high up',
    slam: 'Land from a high jump to knock the pack back',
    seeker: 'Rockets now home in on armored enemies',
  },
  // {side} is a compass point, {dir} the way to turn
  react: {
    tankWarn: [['moru', 'Storage tank overheating. Get clear!']],
    flank: [
      ['moru', 'They are coming around, {dir}.'],
      ['moru', 'Watch out, {dir}. They are coming around.'],
    ],
    // by mission
    horde: {
      1: [['crane', 'Enemies all across the {side}. All strikes are ready.']],
      2: [['moru', 'Enemies all along the {side}.']],
      4: [['moru', 'Enemies all the way down the valley. Hold the gates.']],
      5: [['moru', 'The whole field is full of them.']],
      6: [['moru', 'Everything from that dead base is coming.']],
      defence: [['moru', 'They are massing in front of every gate.']],
      breach: [['moru', 'Everything from that base is coming at once.']],
      default: [['moru', 'Enemies across the entire {side}.']],
    },
    // no word of how many are left: more may have come by the time it is said
    bossDown: [
      ['moru', 'Colossus down.'],
      ['moru', 'The Colossus is down.'],
      ['moru', 'That Colossus is finished.'],
    ],
    // night 2, once the outer line is broken: a strike is to fall where people are, so Crane asks back; then it is called off, or called all the same
    strikeAsk: [
      ['crane', 'There are people there, Sol. Are you sure?'],
      ['crane', 'There are still people there. Are you sure?'],
    ],
    strikeOff: [
      ['crane', 'Understood. Calling it off.'],
      ['crane', 'It is off. Pick another spot.'],
    ],
    strikeSirens: [
      ['crane', '...Understood. Sounding the siren. Everybody, get out of there!'],
      ['crane', 'Strike coming in! Everybody, run!'],
    ],
    strikeHitPeople: [['dara', 'People are hit! Medics, quick!']],
    strikeMissedPeople: [['dara', "Everybody got out. Nobody's hurt."]],
    // the same night at the power complex: a strike inside the outer line is not flown at all; and one that hit the crew after that line broke
    strikeDenied: [
      ['crane', 'There are people working in there. Calling it off.'],
      ['crane', 'Not on the inside. Throw it farther out.'],
    ],
    strikeDeniedStation: [ // the same at the station
      ['crane', 'There are people in the station. Calling it off.'],
      ['crane', 'That is inside the station. Throw it outside the barricades.'],
    ],
    strikeDeniedPlatform: [ // after the line broke, all night
      ['crane', 'There are people on the platforms. Calling it off.'],
      ['crane', 'We cannot fire on the platforms or the tracks. Take them down yourself.'],
    ],
    strikeDeniedConvoy: [ // on the carriers of the convoy, all night
      ['crane', 'There are people in those carriers. Calling it off.'],
      ['crane', 'Those carriers are full of people. Throw it to the side.'],
    ],
    convoyWaits: [['dara', "I see your strike ahead. I'll hold them here till it's over."]], // the player's own strike lies across the road
    convoyFlees: [ // some of them are on ground that a strike is marked for, and get off it
      ['dara', "It's coming down right here! Scatter!"],
      ['dara', "That mark's too close! Move!"],
    ],
    strikeDeniedHomes: [ // on the town or the shelter of the first night, all night
      ['crane', 'People live there. Calling it off.'],
      ['crane', 'I cannot fire on top of people. Anything that gets there, take it down yourself.'],
    ],
    strikeDeniedPlant: [ // on the machinery of the power complex, all night
      ['crane', 'That is on the machinery. Calling it off.'],
      ['crane', 'I cannot fire on the machinery. Take them down yourself.'],
    ],
    strikeDeniedRoof: [ // most of it would go off on the swarm's roof, wherever the ship hangs
      ['crane', 'The roof is in the way. Calling it off.'],
      ['crane', 'That is under the roof. Break the wall in front first.'],
    ],
    strikeDeniedLand: [ // most of it would go off on a slope or a dam, wherever the ship hangs
      ['crane', 'The slope is in the way. Calling it off.'],
      ['crane', 'We cannot get past that slope. Calling it off.'],
    ],
    strikeDeniedTied: [ // the roof or a slope is in the way from where the ship hangs, and what it is about keeps it there
      ['crane', 'We are still firing and cannot move. Wait a moment.'],
      ['crane', 'There is no angle from here right now. Call again shortly.'],
    ],
    strikeDeniedFull: [ // as many squads of the player's stand as may
      ['crane', 'The Lighthouse is commanding as many mechs as it can. We cannot send more right now.'],
      ['crane', 'Still full. We will send one when there is room.'],
    ],
    shipJump: [['crane', 'No angle from here. Changing position.']], // the roof bars the way from where the ship hangs: it jumps to another place first
    plantHit: [
      ['dara', "They're on the machinery! Get them off it!"],
      ['dara', "They're at the machinery again! Clear those first!"],
    ],
    plantLost: [['dara', 'We lost some of the machinery! Much more and the plant stops!']],
    plantLast: [['dara', "One more and it's over! Protect the machinery first!"]], // one more, and the night is lost
    // the player's own strike has hit the player, or a gate, a building or a carrier ({name}); and the crew of the power complex
    ownSelf: [['crane', 'That was our own fire. You are too close!']],
    ownSite: [['crane', 'That came down on {name}! Call it farther out!']],
    strikeHitCrew: [['dara', 'The crew got hit! That was our own strike!']],
    trainLostAgain: [['dara', 'Lost another train!']],
    // squads that replace a fallen one: none is ready; and tanks
    allyTank: [['crane', 'Armored support is ready. Sending it down now.']], // each that follows the first
    squadNone: [['crane', 'There is no squad to send right now. Please hold on.']],
    // the fleet is there and waits, again and again
    beaconWanted: [['crane', 'The fleet is waiting for the beacon. Throw it, Sol.'], ['crane', 'The beacon, Sol. Throw it, and they fire everything they have.']],
    gunEmpty: [['crane', 'One of the guns has run dry. Call a supply station there and it fills up again.']],
    // one for each line, in order
    lineFall: [
      ['crane', 'Fall back to the second line of defense.'],
      ['crane', 'We give this one up, too. There is one more behind it.'],
      ['dara', "There's only the guide tower behind us now. We hold there!"],
    ],
    shutOut: [['dara', "Sol, why did you jump down? There's no opening that gate now!"]],
    // one for each wall, in order
    lineBreak: [
      ['crane', 'Our machines land here from now on. Expect more of the enemy, too.'],
      ['moru', 'That is two. But the ground is shaking. Something big seems to be coming.'],
      ['moru', 'The last wall is open. Destroy the fortress and the nests on both sides.'],
    ],
    shieldDown: [['moru', 'The shield is down. Generators first.']],
    // the player keeps at the shield of the last base while furnaces feed it
    shieldFed: [
      ['moru', '{feeds} that shield alive. Go for the generators first.'],
      ['crane', 'Not the shield, Sol, the generators! Each one you destroy takes a big chunk off the shield.'],
      ['dara', 'You can hit that shield all day. Break the generators first!'],
    ],
    coreBared: [['moru', 'The core is open. Hit it with everything!']],
    burrow: [['moru', 'They are coming up from below. Stay away from the dust.']],
    // by zone kind
    zone: {
      city: [['crane', 'Strikes can bring down tall buildings. Do not stand under one.']],
      industrial: [['moru', 'There are many red storage tanks here. They explode when shot.']],
      river: [['moru', 'Water slows us down. Use the bridges.']],
    },
  },
} as const;
