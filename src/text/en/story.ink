// Ashen Night: the story of seven nights
// Tags: scene:title / roles (in that scene what somebody does stands beside the name) / mission:N / unlock:strike / ending / epilogue / music:story|none
// "default" on a choice: it only changes the flavor of the story, and skipping picks that answer. At a choice without this tag, skipping stops.
// A line written "Name: words" is shown as speech.

VAR won = true
VAR defended = ""
VAR n2_held = true
VAR people_lost = false // somebody died at the station on night 2
VAR people_struck = false // of a strike that was called there
VAR saved = 0
VAR trucks_total = 0
VAR came_back = 1 // machines of the player's side that were fetched after the breakthrough, tanks too
VAR gates_held = 3
VAR guns_lost = "" // which guns of Reedwater the first night cost, by post
VAR giant_down = false
VAR tanks_left = 0 // the machines that lived through night 6, by kind: they fight again on the last night
VAR walkers_left = 0
VAR launchers_left = 0
VAR troopers_left = 0
VAR reserve_sent = false // fewer machines came back from night 6 than the last night begins with, so the ship adds from its reserve (a missing tank alone does not count)

-> prologue

=== prologue ===
Twelve years ago, something woke up under the mine on Haran. Every night it came up in packs and dragged people away. They called it the ashswarm. # scene:Prologue # roles
The Ark left with half of the people on board. In one week it will be back, and this time it takes everybody.
The fortress of Reedwater stands in the swarm's only way to the city. You are Sol, a pilot, and you have come here to guard the last seven nights.
Anvil: I am Anvil, your cockpit AI. I will warn you of danger.
Crane: Sol, can you hear me? This is Crane, up on the Lighthouse. I can't make out much down there. Throw a beacon, and I'll drop the strike right on it.
Dara: I'm Dara. I run this place. The village is leaving to meet the Ark. Everybody's in high spirits.
Dara: They were here a few days ago, so there won't be many tonight.
Anvil: This is the first night. We patrol the ground before Reedwater. # mission:1
-> after1

=== after1 ===
Dawn. As the sun rises, what's left of the swarm slips back into the ground. Not one stretch of the wall is whole. # scene:First dawn
Dara: We've never had that many.
Crane: The other posts were overrun, too, all at the same hour. They've never timed anything before.
Crane: Tonight they're heading for two places, the power complex and Newfield Station. We can't hold both.
Crane: If the complex goes down, the eastern half of the city goes dark. We won't be able to get the extra mechs and guns running for Reedwater. At Newfield, thousands of people are still waiting for a train.
* [Defend the power complex] Sol: I'll take the power complex. We'll need that support to hold Reedwater.
    ~ defended = "generator"
* [Defend Newfield Station] Sol: I'll take Newfield. I'll hold it until the last train is out.
    ~ defended = "clinic"
- Anvil: This is the second night. We are going to {defended == "clinic":Newfield Station|the power complex}. # mission:2
-> after2

=== after2 ===
{
- n2_held && defended == "clinic": -> clinic_held
- n2_held: -> generator_held
- else: -> lost2
}
= clinic_held
Dawn. The last train is gone. The east side of the city is dark. # scene:Second dawn
{
- people_struck:
    Crane: Everyone who lived got on. ...Some were hit by our own strike.
- people_lost:
    Crane: Everyone who lived got on. I've written down the names of those who didn't.
- else:
    Crane: They all got on. Every single one.
}
-> dam_brief
= generator_held
Dawn. The power complex is still running. The lights of the city are on. # scene:Second dawn
{
- people_struck:
    Dara: We kept the lights on. ...Some of the crew got hit by our own strike.
- people_lost:
    Dara: We kept the lights on. ...Some of the crew didn't make it out.
- else:
    Dara: We kept the lights on. Thanks.
}
Crane: Only half the trains got out of Newfield. The others walked to Downriver.
-> dam_brief
= lost2
Dawn. {defended == "clinic":Newfield Station|The power complex} has fallen. The east side of the city is dark. # scene:Second dawn
Crane: Only half the trains got out. The others walked to Downriver.
{people_struck: Crane: ...Some were hit by our own strike.}
-> dam_brief

=== dam_brief ===
Crane: They've come together in a single body, and they're heading up to the dam. # scene:Day three
Dara: All the city's water comes from there. If it breaks, the low parts of the city go under.
Sol: The power, the trains, and now the water.
Anvil: They have never been inside the city. Yet they go for nothing but its weak points.
Crane: Hold the guide tower in front of the dam. You can give up the floodgates. As long as the tower stands, so does the dam.
Crane: I can see a Colossus, too. I've got something ready that melts the big ones, the Sunlance. # unlock:sunlance
Anvil: This is the third night. We guard the tower at the dam. # mission:4
-> after4

=== after4 ===
{giant_down: Dawn. The dam held. The Massif lies fallen in the valley. | Dawn. The dam held. The Massif turned back when the sun rose.} # scene:Third dawn
Crane: Our guns barely scratch the shell of a Massif. I'll try putting a rock-boring cannon on a tank. Give me a few days.
-> valley_brief

=== valley_brief ===
Crane: We've traced the swarm back to Red Canyon. The old checkpoint there used to guard the northern pass into the mining district. # scene:Day four
Crane: We can't see into the canyon through the ash. But judging by how many are pouring out, I think there are several nests packed into that narrow pass.
Crane: We need to hit them there to thin out the swarm coming our way... but we can't win a head-on fight.
Sol: We don't have to kill them all. I'll use the rocks for cover, hit one nest and get out. Then on to the next.
Crane: All right. There's something else, though... We're picking up a distress call down there.
Dara: A distress call? There's nobody out there.
Sol: Let's hear it.
Crane: Well... it's a bit...
Dara: What is it? Just play it.
Distress call: Mama. Ma, Mama... <static> ...I'm here. It's dark...
Dara drops the wrench.
Dara: Wait. How is that... Mina?
Sol: Mina?
Crane: ...Dara's daughter. They took her twelve years ago.
Dara: ...No. She sounds just like she did then. She'd be nineteen now. Is it a trap?
Anvil: No signal has ever come from anyone who was taken.
Crane: It's too strange. Why now, of all times? I'd like to just shell the whole place, but the ash is so thick I can't see a thing from up here.
Sol: So somebody has to go down and look. And throw beacons at the nests.
Dara: ...I'm sorry. Please.
Crane: Thank you, Sol. Be careful down there.
Anvil: This is the fourth night. We are going to Red Canyon. # mission:3
-> after3

=== after3 ===
Dawn. Sol has brought an insect no bigger than a hand aboard the Lighthouse. # scene:Fourth dawn
Anvil: Every signal we heard tonight was this one insect. It repeats people, like an echo.
Echo: ...Mama?
Dara: Don't you call me that.
Echo: When the ship comes, everybody goes away. We're going to bring everyone in before that.
-> ask
= ask
* [Who taught you to talk?] Sol: Who taught you to talk?
    Echo: Mina. She told me the most.
    -> ask
* [How did you know where we were?] Sol: How did you know where we were?
    Echo: The people we brought told us. Where the lights come from, when the Ark arrives.
    Crane: So that's how they knew where it would hurt.
    -> ask
* {CHOICE_COUNT() > 0} [No more questions # default] -> decision
* -> decision
= decision
Crane: Leave that thing here with me. I have to find out what else they know. If talking doesn't work, I'll take it apart.
Dara: ...Don't cut it open.
Crane: ...All right. Just talking, then.
-> night5_brief

=== night5_brief ===
Crane: There are still people at Downriver who need to get to the Ark. There's no railway, so we have to bring them to Reedwater. # scene:Day five
{not (defended == "clinic" && n2_held): Dara: The ones who missed the trains at Newfield are there, too. So it's going to be a long line.}
Sol: Can't we send a shuttle?
Crane: The villages we can't reach by road come first. The shuttles won't get to Downriver until dawn.
Dara: We can't hold out that long. At least we still have a road.
Dara: I welded steel plates onto some loaders and trucks. They're slow, but they roll.
Sol: They know when the Ark arrives. They'll go for this road, too.
Crane: They will. Echo says nests are going to break out of the ground all along it.
Anvil: This is the fifth night. We escort the carriers to Reedwater. # mission:5
-> after5

=== after5 ===
{
- saved == trucks_total:
    Dawn. All {trucks_total} carriers made it into Reedwater. # scene:Fifth dawn
- saved > 0:
    Dawn. Of {trucks_total} carriers, {saved} made it into Reedwater. # scene:Fifth dawn
- else:
    Dawn. No carrier made it into Reedwater. # scene:Fifth dawn
}
-> night6_brief

= night6_brief
Crane: We destroyed every nest in the canyon, and there still aren't any fewer of them. But Echo spent the whole night facing one way. # scene:Day six
Echo: Home is calling. It calls every night.
Dara: Home. In that voice...
Dara can't go on.
Anvil: I worked out the direction. It is the old mine up north, where they first woke up twelve years ago.
Crane: I've already been to look. That's their real base. There are more of them by the hour. Give them one more day, and there'll be ten times as many.
Sol: Then we strike first. Tonight.
Crane: I thought about bombing it, but the roof is so thick that nothing gets through. So I went through the old records of the mine.
Crane: They used generators at every entrance to hold up the roof. The generators are still in those exact spots.
Crane: I don't know how that old equipment is still running. ...I guess they learned that from the people they took, too.
Sol: So if I destroy the generators, the roof comes down?
Crane: Probably. They've been gnawing at it for twelve years. It can't be very strong by now.
Crane: You're getting every mech we have left, and one tank with a boring cannon. I'll send the others as soon as they're ready.
{saved > 0: Dara: Take the {saved * 4} light mechs that Downriver fixed, too.}
Anvil: This is the sixth night. We destroy the base in the old mine. # mission:6
-> after6

=== after6 ===
Dawn. The base has fallen, and the sun shines into the pit. # scene:Sixth dawn
-> last_day

= last_day
Crane: The Ark is here tomorrow morning. There are only stragglers left now. # scene:The last day
Anvil: When the base fell, something far away answered it. Stragglers do not sound like that.
Crane: Echo is scared, too. All it does is sing. It says the song makes them sleepy.
{
- came_back == 0:
    Crane: Not one mech made it back last night. I'll send down everything we have, the last of the reserves, too.
- reserve_sent:
    Crane: Not many mechs made it back last night. I'll send down everything we have, the last of the reserves, too.
- else:
    Crane: I'll send down every mech that made it back last night.
}
Crane: Take five strikes along, too. It's the last night. There's nothing left to save them for.
Dara: The holes in the wall are only covered with plates.
Anvil: This is the last night. We hold Reedwater until the Ark comes. # mission:7
-> ending

=== ending ===
The sun is up. The Ark hangs over the city. # scene:Ashen dawn
Anvil: There are still nests all over Haran. When night comes, they will wake again.
Crane: We'll have everyone on board before then. Nobody gets left behind this time.
Echo: Home isn't calling now. It's quiet.
The Ark comes down low over the city. People go on board until the sun sets. # scene:The day we leave
One by one, the districts they have left go dark. A single shuttle comes down to Reedwater.
Dara: No sirens at night up there, right?
Crane: None. Sleep well.
Crane: If there's anyone left, please answer. ...No. This time there really is no one.
The Lighthouse is the last to rise, with Sol and Anvil aboard.
-> epilogue

= epilogue
What came after. # epilogue
{defended == "generator" && n2_held: City: The lights stayed on until the last day. | City: The night before everyone left, the lights came back on in the east, too.}
{saved == trucks_total: Downriver folk: Every last one of them got on the Ark. | Downriver folk: The names of those who never reached Reedwater are carved into a post of its gate.}
{defended == "generator" && n2_held: Dara: Fixes machines on the Ark, too, and often talks about Sol. | Dara: Fixes machines on the Ark, too, and never talks about Haran.}
Anvil: Still rides in Sol's mech, on the Ark.
{defended == "clinic": Crane: Saw the last person on board, then slept for two days. | Crane: Still sends a call to Haran now and then. Nobody answers.}
Sol: You looked down at Reedwater as the Lighthouse rose. There was no light in any house. # ending
-> END
