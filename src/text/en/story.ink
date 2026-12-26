// Ashen Night: the story of seven nights
// Tags: scene:title / mission:N / unlock:strike / ending:code / epilogue / music:story|none
// "default" on a choice: it only changes the flavor of the story, and skipping picks that answer. At a choice without this tag, skipping stops.
// A line written "Name: words" is shown as speech.

VAR won = true
VAR defended = ""
VAR n2_held = true
VAR drone = ""
VAR dara_heard = false
VAR bridge = ""
VAR saved = 0
VAR trucks_total = 0
VAR final = ""
VAR dara = 0
VAR moru = 0
VAR crane = 0
VAR yuna = 0
VAR asked_moru_memory = false
VAR asked_archive = false
VAR asked_mina = false
VAR asked_pilot = false
VAR gates_held = 3
VAR giant_down = false
VAR heard_log = false
VAR escort = ""

-> prologue

=== prologue ===
The frontier planet Haran. Twelve years since Ostra Mining pulled out. # scene:Prologue
The last transport had room for half of them. Everyone else was told, over the speakers, to wait for the next ship. The next ship never came.
The company left its people behind. It left its machines behind, too.
The machines never stopped. With hands made for digging ore they built each other, and every year, when the ash season came, they poured down the valley in packs.
People called them the ashswarm.
The valley starts at the old mine in the north, runs down through a canyon and a pass, and ends in the southern reeds.
Beside those reeds is a village, Reedwater, where three hundred people still live. Most of them are old, or children.
And tonight, from the Lighthouse, the watch station in orbit, a single mech comes down.
The shock of the drop fades. One by one, the cockpit screens come on.
Anvil: Memory unit damaged, 37 percent. I do still remember your name, Sol.
Anvil: ...No. In fact, I just read your name tag.
* [Laugh # default] You're too honest for a machine. I like it.
    ~ moru += 1
    Anvil: Honesty is one of the few functions I have left. I will use it sparingly.
* [Get to the checks] Jokes later. Weapons first.
    Anvil: Main gun, normal. Shoulder rocket pod, empty. Orbital call line, connected. Humor circuit, also normal. Regrettably.
* [Ask what's gone] 37 percent. So what did you forget?
    ~ moru += 1
    Anvil: If I knew what I had forgotten, it would not be forgotten. But at times I find myself searching for the voice of someone who is not here.
- Crane: Lantern One, this is the Lighthouse. Touchdown confirmed.
Crane: Seven nights until the ash season ends. Hold Reedwater for those seven, that's all we ask. I'll send the strikes down from up here.
Crane: We didn't finish checking the rocket fuzes, so your shoulder pod went down empty. I'll put the rockets on the next supply drop. Tonight, get by with your main gun and the strikes.
Crane: You're the only one I could send. I did drop a few unmanned light mechs along with you. Anvil will lead them.
Anvil: Linked. Wedge, Hammer, Tongs. All of them tools from a smithy. Speaking as an Anvil, I feel I have met my relatives.
Crane: Enter a direction code correctly and it reaches my hands. Get it wrong and nothing comes. Please remember that.
A few torches show at the edge of the landing zone. A woman in work clothes stands in front.
Dara: So they sent another one down. The one before you lasted three days.
* [Promise # default] I'll hold all seven nights. I promise.
    ~ dara += 1
    Dara: Tell me in the morning. If you're alive.
* [Be honest] I don't know how many nights I'll last. I'll do what I can.
    ~ dara += 1
    Dara: ...At least you don't lie. That'll do.
* [Say nothing] You load the main gun and let the sound answer for you.
    Dara: Quiet's good. Just shoot straight.
- Dara: First pack's coming over that ridge. Nobody in the village can stop it. Don't let it in.
Anvil: This is the first night. Stay calm. One at a time. # mission:1
-> after1

=== after1 ===
-> dawn1
= dawn1
Dawn. The ground around the landing zone is scorched black. A few light mechs stand on it, cooling. # scene:First dawn
Dara tests the burned ground with the toe of a boot.
Dara: Looks like you'll go longer than three days.
Dara leads you into the village. Between the worn settlement buildings, children stare up at the mech.
In the middle stands a building painted white. It was a company medical post once. Now it's the clinic.
Yuna: You're the pilot, aren't you? If you're not hurt, you can walk right on by. If you are, come in.
-> hub1

= hub1
+ {not asked_archive} [Ask what's under the clinic]
    -> archive
+ {not asked_mina} [Ask Dara about family]
    -> mina
+ {not asked_pilot} [Ask Anvil about the last pilot]
    -> pilot
+ [Hear Crane's next orders # default]
    -> choice2

= archive
~ asked_archive = true
Yuna: Oh, the archive? It's the strangest thing the company left behind.
Yuna: Every settler had something called settlement insurance. Once a year they made a map of your brain and stored it. If you had an accident, they promised, they'd 'restore' you.
Yuna: The restoring never came. Only the maps stayed. The memories of more than two hundred people. Some of them dead, some of them still here.
* [Ask why it's still kept] Why do you still look after it?
    Yuna: I don't know how to throw it away. And... someone might find a way, someday.
    ~ yuna += 1
* [Nod # default] That's a heavy thing to look after.
    Yuna: It is. If the power goes, all of it goes. So I always keep one ear on the generator.
- -> hub1

= mina
~ asked_mina = true
Dara doesn't answer for a long time.
Dara: Had a daughter. Mina. Went missing on the mine road, first ash season. She was seven.
Dara: Never found a body. The swarm drags people off. Nobody knows where.
* [Say you're sorry # default] I'm sorry. I shouldn't have asked.
    Dara: No. Sometimes somebody has to ask, or I never get to say her name.
    ~ dara += 1
* [Ask why the swarm takes people] Why does it take them?
    Dara: If I knew that, would I be standing here? They're machines. Machines don't have reasons.
    Anvil: ...There is no machine without a reason. There are only people who do not know it.
    Dara: Your machine talks a lot.
- -> hub1

= pilot
~ asked_pilot = true
Anvil: The one who lasted three days? There is no such person in my records.
Anvil: Then again, 37 percent of my records are not in my records.
* [Say it'll turn up someday # default] If you find it, tell me.
    Anvil: I will. I hope that finding it turns out to be a good thing.
* [Say it doesn't have to turn up] You don't have to find it.
    Anvil: ...I will store that sentence. I may have a use for it.
- -> hub1

= choice2
Crane: Lantern One. Tonight the swarm comes from the east, and it's a big one. You can't hold both places.
Crane: The power plant to the east runs the village's water pumps and its turrets. The clinic is further in, but part of the swarm will split off that way.
Crane: I recommend the plant. The living come first.
Dara: Lose the plant and we don't make it through winter. Water, heat, turrets, it all comes from there.
Dara: Used that power to wake up a few light mechs, too. Guards the company dumped. Twelve years asleep and they still walk. Take them tonight.
Yuna: I have four children in the clinic, burning with fever. And there's the archive. If the power's cut, two hundred people's memories go out with it.
{asked_moru_memory == false: Anvil: The decision is the pilot's. Though I admit... I slightly envy anyone who has a backup.}
* [Defend the power plant] We go to the plant. If the village dies, there's no one left to remember.
    ~ defended = "generator"
    ~ crane += 1
    ~ dara += 1
    Yuna: ...All right. I'll move the children to the basement. The archive, we'll have to leave to luck.
* [Defend the clinic] We go to the clinic. There are children in there.
    ~ defended = "clinic"
    ~ yuna += 1
    Dara: Fine. I'll manage winter somehow. Lose a child and that's the end of it.
    Crane: I'll put that on record. It's your call.
- Crane: And about your rockets. They've passed inspection. I'm sending them down with today's supplies, so load up the pod.
Crane: From tonight there'll be some with heavy armor mixed in. We call them Beetles. If your rounds bounce off, crack them with a rocket.
The sun goes down. The rockets that came by day fill the shoulder pod. The woken light mechs creak into line. Anvil's cooling fan hums low. # loadout
Anvil: This is the second night. This time we have something to protect. # mission:2
-> after2

=== after2 ===
{
- n2_held && defended == "clinic": -> clinic_held
- n2_held: -> generator_held
- else: -> lost2
}
= clinic_held
Dawn. The clinic walls are clawed and scorched, but they're standing. # scene:Second dawn
Yuna comes out and sits down against the mech's foot.
Yuna: All four children are safe. The archive, too. Thank you. Truly.
But the sky to the east is red. The power plant burned all night.
Dara: Water we can haul from the well. The turrets... call them gone.
-> night2_talk
= generator_held
Dawn. The plant's turbine is still turning. One after another, the village turrets blink on their check lights. # scene:Second dawn
Dara: That gets us through winter. Thanks.
Over at the clinic it's quiet. One side of the roof has caved in.
Yuna: The children were in the basement, so they're all right. The archive... half of it burned.
Yuna: I'm going down the list, to see who's left. I'm not through it yet.
-> night2_talk
= lost2
Dawn. The building you meant to protect has fallen. # scene:Second dawn
{defended == "clinic": The clinic has come down, roof and all. The children lived, because Dara moved them out to the well before sunset. The archive has melted. | Only the frame of the power plant is left. Part of the swarm swept through the clinic as well, and its roof has caved in.}
Dara clears rubble without a word. It's a long while before she speaks.
Dara: Not your fault. There were too many of them.
Yuna: There are people still alive. Let's... let's start the morning with that.
~ dara -= 1
-> night2_talk

= night2_talk
That evening, before the sortie, it's Anvil who speaks first.
Anvil: Sol. I have a question. I asked Wedge first, but it would only answer 'Not a command.'
Anvil: If my memory unit were copied and placed in a new frame, would that be me?
~ asked_moru_memory = true
* [Say yes # default] If it feels like you to you, then I guess it's you.
    ~ moru += 1
    Anvil: Then there could be several of me. That would be somewhat noisy.
* [Say no] No. A copy's a copy. There's only one of you, and that's you, now.
    ~ moru += 1
    Anvil: ...That is strangely comforting. Only one.
* [Say you don't know] I don't know. I really don't.
    Anvil: Neither do I. If we fail to know the same thing, I take it we are on the same side.
- Crane: Lantern One. I've found three nests deep in the valley. That's where the swarm keeps growing. Destroy them tonight.
Crane: And one more thing. The company wants a specimen. If you see an unusual machine in the nests, don't destroy it. Let me know.
Anvil: The company. I have not heard that name in twelve years. # loadout
Anvil: This is the third night. This time, we pay the visit. # mission:3
-> after3

=== after3 ===
Where the last nest came down, something twitches. # scene:Third dawn
It's a drone, no bigger than a hand. One of its legs is broken. It doesn't attack.
The little light on it flickers, and then it makes a sound. A child's voice.
Echo: ...It smells like reeds here. Where's Mama?
Anvil: Sol. This voiceprint... it is on the list in the clinic's archive.
{defended == "clinic" && n2_held: Anvil: The archive is intact, so I was able to check. Mina, age seven. Dara's daughter. | Anvil: The archive is damaged, so I cannot be certain. But the closest name is Mina.}
The drone goes on, stumbling over the words.
Echo: We got an order. Maintain the settlement. When there's less people, you have to protect the people. So we take them. We take them and... we tried to make them again, like in the maps. But it doesn't work right.
Echo: We read the maps in the archive. So I think I'm Mina. Or maybe I'm only pretending to be Mina.
Echo: What's the difference?
* [Answer # default] I don't know. Me neither.
    Echo: Then you're the same as me.
* [Say nothing] Instead of answering, you lift the drone gently in both hands.
- Just then Dara comes up the hill with a tow cable over her shoulder, here to haul in the mechs that stopped in the night.
* [Let Dara hear it] You don't hide the drone.
    ~ dara_heard = true
    Echo: ...Mama?
    Dara stops where she is. For a long time there's only the sound of breathing.
    Dara: That voice... Don't turn it off. No, turn it off. No...
* [Hide the drone] You push the drone into the cockpit and wave to Dara.
    Dara: Find something?
    You tell her it's nothing. Anvil doesn't say anything at all.
- Crane: Lantern One. I'm picking up a signal. That machine, does it talk?
Crane: Please send it up to me. If we analyze it, we might be able to shut down the whole swarm. In return I'll open the Sunlance for you. It's an orbital beam. The company locked it. I'm unlocking it.
Anvil: How the company handles a 'specimen' is something I do still remember. It takes them apart. What remains is a report.
-> drone_choice

= drone_choice
* [Give it to the Lighthouse] You hand it over to Crane. If this is what ends it.
    ~ drone = "handed"
    ~ crane += 1
    {dara_heard: Dara: ...Fine. That's not Mina. That's what I'll think. It's what I have to think. | Dara goes back to the village, none the wiser.}
    {dara_heard:
        ~ dara -= 1
    }
    A recovery capsule comes down, swallows the drone, and rides a beam of light back up.
    Echo: Is it cold up there?
    Crane: Sunlance access is open. Let's hope you never need it. # unlock:sunlance
* [Hide it in secret] You don't hand it over. You say the signal dropped.
    ~ drone = "hidden"
    ~ crane -= 1
    Crane: ...I see. The signal dropped. I'll put that on record.
    {dara_heard: Dara takes the drone in shaking hands. "I'll keep it in my attic," she says. "Don't tell anyone." | You leave the drone with Yuna. "It should settle down next to the archive," Yuna says. "I'll keep your secret."}
    {dara_heard:
        ~ dara += 1
    }
    Echo: Thank you. I'll teach you a song for it. Mama used to sing it to me. When we hear it we get slow, and our shells come open.
    Anvil: I have loaded the drone's frequency pattern onto the orbital call line. I will call it 'Resonance.' Play it, and their shells open. That is when you shoot. # unlock:resonance
* {dara_heard} [Leave it to Dara] You should be the one to decide, Dara.
    Dara looks down at the drone for a long time.
    {dara >= 2:
        Dara: ...Hide it. Mina or not, I'm not sending that voice up there to be picked apart.
        ~ drone = "hidden"
        ~ dara += 1
        ~ crane -= 1
        Echo: I'll teach you the song Mama used to sing. When we hear it we get slow, and our shells come open.
        Anvil: The frequency pattern is on the call line. I will call it 'Resonance.' Shoot when the shells open. # unlock:resonance
    - else:
        Dara: Break it. Now. That's not Mina. That's a machine in Mina's shell. Every time I look at it, I...
        ~ drone = "destroyed"
        You don't use the gun. You pull out the drone's power cell by hand. The little light goes out.
        Echo: ...Night-night.
        Dara turns away. Her shoulders heave, once.
    }
* [Destroy it] It's dangerous. This ends here.
    ~ drone = "destroyed"
    {dara_heard: Dara: Wait...! ...No. Do it. Just do it. Because I can't. | No one sees.}
    Before the little light goes out, the drone speaks.
    Echo: It's okay. There's lots of us.
    Anvil: ...I will not log this. This one, I do not wish to log.
    Crane: The signal's gone. That's a shame. Still, it's one less danger.
- -> night4_brief

= night4_brief
That afternoon Dara spreads out a map at the mech's feet. It's the valley, drawn by hand. # scene:Day four
Crane: Lantern One. With its nests gone, the swarm has massed into a single body. It won't scatter tonight. It's coming straight down the pass.
Dara: There's gates in that pass. Three rows. After the second ash season the whole village hauled the stone and put them up. Three in front, two in the middle, one at the back.
Dara: Behind the last gate there's the guide tower. That ship up there only sees our land right because of that tower.
Crane: That's true. If the tower goes dark, we'd be dropping strikes and supplies with our eyes shut. Every night we have left.
* [Ask who held the gates] Who's been holding them until now?
    Dara: Turrets and machines. And the last pilot they sent down. Stood at the front gate, third night.
    Dara: Went up in the morning. Gate was fine. Nobody there.
    Anvil: ...
* [Ask what happens if one falls # default] What if they break through one?
    Dara: Give it up. That's why there's three rows. Fall back and stand at the next.
    Anvil: Falling back is also a tactic. I learned that somewhere.
- Crane: I'll send turrets down from here. There'll be some at every row, so go to whichever gate they crowd.
Anvil: This is the fourth night. Tonight is not about giving up no ground. It is about giving it up slowly. # loadout
Anvil: So long as the light on the tower stays lit, we are fine. # mission:4
-> after4

=== after4 ===
Dawn. Smoke lies low over the pass. The light on the guide tower never went out. # scene:Fourth dawn
{
- gates_held >= 3:
    Everything is still standing, right up to the front row. Dara slaps a gatepost with an open palm.
    Dara: First morning since we built these that the front row's still up.
- gates_held == 2:
    The front row is a heap of stone. From the middle gates back, it all stands.
    Dara: One row. That's cheap. Stone we can haul again.
- gates_held == 1:
    All that's left is the last gate, its doors thick with claw marks.
    Dara: That gate held. So did you. That's enough for today.
- else:
    Not one gate is left. In the middle of the rubble the guide tower stands alone, blinking.
    Dara: Not a gate left, and you kept the tower. ...How the hell did you do that?
}
-> giant_talk

= giant_talk
Footprints the size of houses run down the middle of the pass. A mountain came this way in the night.
{giant_down: Where they end, the Massif lies fallen. The shells stuck in its hide went in less than a finger's width. | They turn and lead back north. When the sun rose, it walked home on its own. Where it walked, the ground is littered with shells squashed flat.}
Dara: I've lived in this valley my whole life. Never seen a thing like that. ...My legs went. Took me a good while to get back up.
Crane: I've been through twelve years of records. It's nowhere. We had no idea something like that was out there.
Anvil: To be frank, last night was luck. Most of what we carry cannot get through that shell.
* [Ask if anything can # default] Do we have anything that gets through it?
    Crane: No. ...Not yet.
* [Say you can't stop another one] If another one comes, I can't stop it.
    Crane: I know. I've been thinking about it all night.
- Crane: There's a rock-boring cannon in the blueprints the company left behind. Put that on a tank, and it goes through that shell. The Lighthouse workshop starts on it today.
Dara: A tank? In a few days?
Crane: Two. It's a prototype, so even I don't know which part blows up first.
Anvil: Then it will fit in well with these nights.
-> pilot_log

= pilot_log
~ heard_log = true
An old comm box is wedged among the stones of the front gate. There's still a unit number on the scorched casing. It's Anvil's.
Anvil: ...So I have been here before.
Dara: That was you, the last mech? Thought you were a new one. The pilot's name was Hajin.
A low, tired voice comes out of the box.
Hajin: Anvil, you go back up. It's okay to give up a gate. Somebody has to tell that to whoever comes next.
Hajin: And learn some jokes, will you? The next one's going to be scared.
Anvil: That is the voice I was searching for. The person inside the missing 37 percent.
* [Listen again together # default] Play it one more time. Let's hear it together.
    ~ moru += 1
    Anvil: Thank you. ...I will make copies. In three places, this time.
* [Say it learned its jokes well] Well, you did learn the jokes.
    ~ moru += 1
    Anvil: The tuition was high. ...That one was not a joke.
* [Put the box away] Let's listen later. Right now we have to look ahead.
    Anvil: Understood. I will keep it behind the seat. It will not get lost again.
- -> crane_talk

= crane_talk
Around noon, it's Crane who opens the line. Not with orders.
Crane: The last transport, twelve years ago. I'm the controller who cleared it to leave. I'm also the one who announced there'd be another ship.
Crane: It was a script. I read what I was handed. I didn't find out there was no next ship until the broadcast was over.
Crane: Since then my relief has come, more than once, and I've never left the Lighthouse. I felt someone ought to be watching this place.
* [Say Crane is watching now # default] You're watching now. That's enough.
    ~ crane += 1
    Crane: ...Thank you. All right. Let's talk about work.
* [Ask if Dara knows] Does Dara know?
    Crane: Dara must have known the moment my voice came on. But I haven't heard a word about it. That weighs more, somehow.
- -> night5_brief

= night5_brief
That afternoon, the people of Downriver pack up. # scene:Day five
Crane: Lantern One. The swarm we stopped at the pass has turned toward the river. Tonight it hits the village downstream. Bring the Downriver people over the bridge to Reedwater. Four trucks.
Crane: The bridge is the swarm's way across, too. My recommendation is to blow it once two trucks are over, and send the rest around by the mountain road. The mountain road... I can't promise anything.
Dara: Send them by the mountain and half won't make it. Wait for all of them.
Anvil: If we wait for all four, it will be a long night. But we will bring that many more people home.
{drone == "hidden": Echo's voice comes, very small, from Dara's attic, or maybe from a corner of the clinic. "It smells a lot like us across the bridge. Be careful."}
* [Wait for everyone] The bridge goes when the last truck is over.
    ~ bridge = "hold"
    ~ dara += 1
    Dara: Thanks. My cousin's in the third truck.
* [Follow Crane's advice] Two across, then we blow it. We can't lose any more.
    ~ bridge = "early"
    ~ crane += 1
    Dara: ...All right. I'll do the praying for the ones on the mountain road.
- Anvil: This is the fifth night. Do not lose sight of the truck lights. # loadout
Anvil: Moving out. # mission:5
-> after5

=== after5 ===
Dawn. The bridge has gone down into the river. # scene:Fifth dawn
{saved == trucks_total && bridge == "hold": All four trucks are standing in Reedwater's square. Children press their faces to the windows to see the mech. Dara's cousin pulls her into a hug.}
{saved == trucks_total && bridge == "early": Two trucks crossed, as agreed. There's no word yet from the people on the mountain road.}
{saved < trucks_total && saved > 0: Of {trucks_total} trucks, {saved} made it across. In the square, people stand waiting for a long time.}
{saved == 0: No truck made it across. Dara stands at the end of the bridge until the sun is high.}
{bridge == "early": Late in the afternoon, some of those who took the mountain road arrive. Not all of them.}
{saved >= 3: Downriver's mechanics repair the relay tower, and the orbital line runs a good deal clearer. Strikes will be ready sooner.}
{saved > 0: The people who crossed don't stop to rest. They go straight to the storehouse on the square, and before sunset {saved * 2} dead company light mechs are back on their feet. Two for every truck.}
{defended == "clinic" && n2_held: Yuna has been stitching up the wounded all night. "I made pain patches for you, too, fitted to your body," Yuna says. "From tonight, you'll last a little longer if you have to eject."}
{defended == "generator" && n2_held: Dara: Plant kept two turrets in the square alive. Got a Sentinel charging, too. Any night they get as far as the village, those'll help.}
-> night6_brief

= night6_brief
As the sun gets low, Crane sends down a photograph. # scene:Day six
Crane: Lantern One. I know where they're coming from now. The old mine, at the end of Ember Canyon, up north.
Crane: There are walls in the canyon. Three rows of them, like our gates.
Dara: ...They copied us. Took a look at ours and copied it.
Anvil: Ten years of running into our gates will have taught them. Theirs, however, are held up by fire, not stone. Behind the gate, two furnaces feed a screen. Put out the furnaces, and the way is open.
Crane: Beyond that is the biggest base I've ever seen, sitting right on the mine entrance. While it stands, no strike and no signal gets inside. And next year, the same seven nights come again.
Dara: So holding them off doesn't end it.
Crane: No. So tonight I'm sending down every mech I can. There's no next time to save them for.
Crane: And the tank I promised is done. It's an anti-armor tank, built to go through the Massif's shell. There are three prototypes, and that's all of them. No test drive.
Anvil: Tonight can be the test drive.
Crane: They're too heavy for a drop pod. Every time a wall falls, a carrier will fly one down to you. I'm picking up those footsteps again, deep in the canyon.
{drone == "hidden": Echo: There's houses at the end of the canyon. We built them. But nobody lives there.}
{saved > 0: -> escort_choice | -> night6_start}

= escort_choice
Dara: Downriver folk fixed up {saved * 2} mechs. Taking them, or do they stay in the village? Send them into that canyon, don't count on a single one coming back.
* [Take them] If we don't break through today, there's no tomorrow. They're coming with me.
    ~ escort = "taken"
    Dara: Right. Put them up front. If they're going to break, let them break a door first.
* [Leave them in the village] We can't leave the village empty. Keep them here.
    ~ escort = "home"
    Dara: All right. When it's the final night, they'll be next to you. Every one of them.
- -> night6_start

= night6_start
Anvil: This is the sixth night. We have spent many nights guarding a door. Tonight, we are the ones who knock. # loadout
{heard_log: Anvil: Hajin would have made a joke here. I cannot think of one. Let us go. | Anvil: It is a night on which I cannot think of a joke. Let us go.} # mission:6
-> after6

=== after6 ===
Dawn. The fires of the base go out, and for the first time the canyon is quiet. # scene:Sixth dawn
Past the broken core you can see the mine entrance. On the open ground in front of it, there are houses.
They have roofs, and windows, and a nameplate on every door. The blinds in the windows are woven from wire instead of reeds.
Anvil: It is a village. The houses stand just as they do in Reedwater. Even the well is in its place.
{drone == "hidden": Echo: There weren't enough people. So we made places to live, for when we make them again. We did good, right? | Anvil: Maintain the settlement. This is how they understood that order. They built the homes first, for the people they were going to remake.}
Dara has come up with the tow cable. She stops at one of the doors. The nameplate says 'Mina.' The letters are clumsy, but not one of them is wrong.
{dara_heard: Dara: Window faces east. She liked the morning sun. ...How'd they know that? | Dara: Why... why is my girl's name up here?}
* [Open the door together # default] Want to open it together?
    Inside there's only a small bed and a floor wiped clean. Dara smooths the blanket, once, and comes back out.
    Dara: Nobody's ever slept in that bed. Don't know if that's good or bad.
* [Take down the nameplate] Without a word, you take down the nameplate and hand it to Dara.
    Dara: ...Yeah. The name's coming home with me.
- {escort == "taken": Dara: Couldn't get one of the canyon mechs back on its feet. I tried. There was nothing left to fix.}
-> purge_reveal

= purge_reveal
Crane's voice is lower than usual.
Crane: Lantern One. We need to talk about the final night.
Crane: Support first. We lost almost every allied mech in the canyon last night, and all three tanks. What's left is what you can call by code. Tonight, if you don't call it, nothing comes down.
{escort == "home": Dara: The {saved * 2} that Downriver fixed are still here. They'll be next to you, like I said.}
Crane: And with the base gone, I can see inside. There are enormous machines in there. Not one or two. A whole herd of Colossi, and in the middle of them, a Massif.
Anvil: The Colossi stand around it and wait for orders. The Massif was their leader all along.
Crane: What they're guarding is the swarm's core, deep in the mine. And in that core... are the brain maps of everyone who settled this planet. The swarm read them out of the archive. It was trying to 'make people again' from them. People to live in those houses.
Crane: The company's order is a purge. On the final night, we burn the mine with the Sunlance at full power. That's the end of the swarm. And of the memories inside it.
{drone == "handed": Crane: I analyzed the machine you sent me. It had a signal in it that puts the swarm to sleep. It was a song. A child singing. The company told me to bury it. It would only give them more to answer for.}
-> final_choice

= final_choice
{drone == "hidden": Echo: If you play the song all the way down to the core, everybody goes to sleep. You don't have to burn it. There's other people in there. Mama's mama, too.}
{drone == "hidden": Crane: ...That would be the machine whose signal dropped. I knew. I won't ask.}
{drone == "destroyed": Anvil: We have no other means of stopping the swarm. What remains is to burn it, or to refuse.}
Dara: Mina in there or not, the village has to live. But... you decide. You're the one who came down from up there.
{dara >= 2: Dara: And this time I'm going out, too. I'll be sitting by the well, and what's walking is the oldest mech in the shed. But I've got the stick, so it counts.}
Anvil: Sol. Whatever you choose, I will be firing at your side.
* [Purge it] Burn the core with the Sunlance. End it.
    ~ final = "purge"
    Crane: Understood. On the final night, the Massif will come out with all its Colossi. Bring down every one of them, and I'll fire. # unlock:sunlance
* {drone == "hidden"} [Play the lullaby] We put the swarm to sleep, with Echo's song.
    ~ final = "lullaby"
    Crane: That's disobeying an order, Lantern One. ...I'll keep the line open through the final night. After that, I can't protect you.
    Echo: Thank you. Tell Mama to sing it with me.
* {drone == "handed"} [Ask Crane for the song] That signal they told you to bury. Send it to me.
    Crane: ...
    Crane: I'll log it as a maintenance signal. Sending the Resonance pattern now. Play it, and they slow down and their shells open. This stays between the two of us. # unlock:resonance
    ~ final = "lullaby"
    ~ crane += 1
* [Refuse] Neither. We don't burn it, and we don't put it to sleep. We take everyone and go.
    ~ final = "refuse"
    Crane: Lantern One, then the swarm comes back next year. ...All right. The canyon you opened last night runs all the way to the northern plateau. On the final night, just hold until everyone is out that way. As for the Sunlance, I'll see that nobody finds another use for it.
    Dara: Leave? Leave here? ...Fine. Stay alive and reeds'll grow someplace else, too.
- Anvil: This is the final night. # loadout
Anvil: Sol, I am glad that we go together. # mission:7
-> ending

=== ending ===
{final:
    - "purge": -> end_purge
    - "lullaby": -> end_lullaby
    - else: -> end_refuse
}

= end_purge
The Massif is down, and all its Colossi with it, and the sky opens. # scene:Ashen dawn
The Sunlance drives down into the mine entrance. The whole valley turns white as noon, then slowly goes dark again.
The swarm stops. All across the fields, in the same moment, the machines sink down as if bowing their heads.
Dara watches the light from the edge of the hill.
{dara_heard: Dara: If Mina was in there... No. That wasn't Mina in there. That's what I'll believe. Thank you, Sol. | Dara: It's over. It's really over.}
Anvil: Sol. I have one question. If I had been in there, would you have fired?
* [Say yes # default] Yeah. And then I'd have cried for a long time.
    Anvil: You are honest. I like that answer.
* [Say no] No. Not at you. I couldn't have.
    Anvil: ...Then I am a lucky machine.
- -> epilogue

= end_lullaby
The Massif and its Colossi are down, and the Resonance signal flows down into the deepest part of the mine. # scene:Ashen dawn
It's the song a child used to sing. Simple, and a little off-key.
One by one, the machines in the valley stop. They don't fall. They curl up where they are, like animals asleep.
At the mine entrance a faint light blinks, slowly, like breathing.
{drone == "hidden": Echo: Mama. I'm going over there now. Everybody's there. The song... sing it sometimes, okay?}
{drone == "hidden" && dara_heard: Instead of answering, Dara sings. She's a little off-key. Echo laughs, and with that sound the little light goes out.}
{drone == "handed": Crane: Closing the line, Lantern One. Before the company sees this log. ...You did well.}
{drone == "hidden": Crane: Lantern One, as of now you are no longer with the Lighthouse. Officially. Unofficially... I'll call now and then.}
Anvil: Sol. The people in there are only asleep. Someday, someone will find a way to wake them.
Anvil: That is how Yuna put it. Someone, someday.
-> epilogue

= end_refuse
The Massif is down, and all its Colossi with it. You hold the mouth of the valley until the last truck is out along the escape route. # scene:Ashen dawn
Reedwater is empty. Its people walk north, to the plateau.
The swarm comes down as far as the empty village, wanders there a long while, and goes back to the mine.
Crane: Lantern One. According to the record, you never received the order. The line was down. That's how I'll leave it.
Before she goes, Dara plants a handful of reeds at the edge of the village.
Dara: If we ever come back, these'll be here first.
-> epilogue

= epilogue
What came after. # epilogue
{defended == "generator" && n2_held: Reedwater: The power plant ran all that winter. No one froze to death.}
{defended == "clinic" && n2_held: Reedwater: Without the plant, winter was long. People gathered in the clinic basement and shared the fire. When spring came, there were three weddings in that basement.}
{not n2_held: Reedwater: Where the lost building had been, people put up a small marker. There were no names on it, only a date.}
{final == "refuse": Reedwater: The wind was hard at the new settlement on the plateau. The reeds grew anyway.}
{saved == trucks_total && bridge == "hold": Downriver folk: All four trucks made it across. One of the children on board grew up to be a mech mechanic.}
{saved < trucks_total || bridge == "early": Downriver folk: The names of those who never crossed were carved into a bridge pillar. Dara laid reeds there every year.}
{final == "refuse": Canyon houses: On the way to the plateau, people spent their first night in those houses. There was no shortage of beds. | Canyon houses: The empty houses didn't stay empty long. {saved > 0: The Downriver folk|Settlers from over the pass} moved in, and hung reed blinds in every window.}
{dara >= 3: Dara: Dara became head of the village. At every meeting she brought up the pilot who came down from above. The one who lasted longer than three days.}
{dara < 3 && dara >= 1: Dara: Dara still looks after the well, and still doesn't say much. Now and then she looks up at the sky for a long time.}
{dara < 1: Dara: Dara never blamed you. But she never spoke your name again.}
{defended == "clinic" && n2_held: Yuna: Yuna kept the archive safe. {final == "lullaby": The work now is to find a way to open a line between it and the sleeping swarm.| One by one, Yuna sorted through the maps that were left, and gave the names back to their families.}}
{not (defended == "clinic" && n2_held): Yuna: Yuna never did finish piecing together the list of the burned archive, and began instead to write down the names of the living in a notebook.}
{drone == "hidden" && final == "lullaby": Echo: The light at the mine entrance still blinks, like breathing. The village children play a game where they stand in front of it and sing the lullaby.}
{drone == "handed" && final != "lullaby": Echo: At the end of the Lighthouse's analysis report there was one short line. 'Subject went on singing to the end.'}
{drone == "handed" && final == "lullaby": Echo: The Lighthouse's analysis report never reached the company. Crane wrote it down as a 'transmission error.'}
{drone == "destroyed": Echo: The little drone's parts stayed in a corner of Anvil's cockpit. Not once did Anvil suggest throwing them out.}
{moru >= 3: Anvil: Anvil decided against repairing the memory unit. In between the forgotten things, Anvil said, there was now room to remember new ones.}
{moru < 3: Anvil: Anvil walked the valley with you the next season, too. The jokes had improved slightly.}
{heard_log: Hajin: A name was carved into the stone of the front gate. Beneath it are the words 'Three days.' The hand is Dara's.}
{crane >= 2: Crane: Crane stayed on as commander of the Lighthouse. Each time the station passes over Haran, a short signal comes down. 'Lantern, are you well?'}
{crane < 2: Crane: The next year, Crane was transferred to another orbit. The last message before leaving was a single line. 'It was your call. I hope it was a good one.'}
Sol: And you, each time the ash season came around again, thought back to the seven nights. # ending
-> END
