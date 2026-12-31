// Radio chatter and tutorial hints, Korean. A line is [speaker id, words]; when it is said: story/radio.ts.
// Who says it: Crane what the ship does (strikes, fire control and where it will not fire, squads, supplies, carriers), Dara our people and places (residents, trains, the convoy, walls, gates, the plant), Anvil danger, weak spots,
// hints and the player's own machine. Where two meet, whoever does it speaks. All wordings of one thing are one person's. Only a moment of the story may go to somebody else, and Dara is silent on night 3 once Mina's voice has been heard.
// Short and formal: what to do, what threatens, what has changed. Alarm may sound like it, and a word between friends has its place in the calm before a fight and after it, not in the thick of it.

/** Said on both of the breakthrough's battles: the night of the story and free play. */
const WALL_RULE = ['moru', '관문마다 보호막이 있습니다. 먼저 깨고, 안쪽 동력로 두 개를 부수십시오. 공격을 멈추면 다시 회복됩니다.'] as const;
const WALL_BASES = ['moru', '방어벽마다 앞에 둥지가 있습니다. 적은 거기서 나옵니다.'] as const;

export default {
  timed: {
    2: [
      ['moru', '노란 표식이 방어 목표입니다. 그쪽으로 가는 적부터 막으십시오.'],
    ],
    3: [
      ['moru', '큰 둥지의 위치를 찾았습니다. 표식을 따라가십시오.'],
    ],
    4: [
      ['moru', '수문이 뚫리면 그 방어선은 버립니다. 뒤쪽 방어선으로 물러나십시오.'],
    ],
    5: [
      ['dara', '솔, 서쪽에서 장갑차가 오고 있어. 동쪽으로 길을 뚫어 줘.'],
    ],
    6: [WALL_BASES, WALL_RULE],
    7: [
      ['dara', '난 사이렌 없이 일주일만 자 보는 게 소원이야.'],
    ],
    defence: [
      ['moru', '수문이 뚫리면 뒤로 물러나십시오. 맨 뒤의 유도탑을 지키면 됩니다.'],
    ],
    breach: [WALL_BASES, WALL_RULE],
  },
  // by event type or a key the HUD gives
  events: {
    bounce: ['moru', '탄이 튕깁니다. 약한 등 쪽을 노리거나 로켓을 쓰십시오.'],
    rocketBounce: ['moru', '로켓이 튕깁니다. 더 강한 폭격을 부르거나 약점을 쏘십시오.'],
    eject: ['moru', '사출 확인. 기갑 낙하 코드를 입력하십시오.'],
    colossusArrive: ['moru', '붉은 원은 거상이 밟을 자리, 긴 띠는 광선이 지나갈 자리입니다. 피하십시오.'],
    massifArrive: ['moru', '가운데 빛나는 곳이 약점입니다. 화력을 집중하십시오.'],
    massifBounce: ['moru', '바위 부분은 안 뚫립니다. 몸통 가운데 불빛을 노리십시오.'],
    colossusBounce: ['moru', '몸통은 안 뚫립니다. 머리 위의 빛나는 구슬을 노리십시오.'],
    volley_spore: ['moru', '포자가 떨어집니다. 붉은 원 사이로 피하십시오.'],
    volley_trail: ['moru', '폭발이 한 줄로 이어집니다. 옆으로 피하십시오.'],
    volley_resin: ['moru', '불붙은 송진입니다. 꺼질 때까지 밟지 마십시오.'],
    volley_husk: ['moru', '껍질이 터지면 안에서 새끼들이 나옵니다. 거리를 두십시오.'],
    dawn: ['dara', '해 뜬다! 남은 놈들만 치우면 끝이야.'],
    baseAlert: ['moru', '저 기지의 핵을 부수면 그쪽에서는 더 나오지 않습니다.'],
    nestStirs: ['moru', '둥지가 부풀어 오르면 곧 적이 쏟아집니다. 물러나면서 쏘십시오.'],
    shieldWear: ['moru', '적 보호막입니다. 깨질 때까지 안쪽은 공격할 수 없습니다. 폭격도 쓰십시오.'],
    trainIn: ['dara', '열차 들어온다! 다 탈 때까지 막아 줘!'], // at 새터 on night 2
    codeFail: ['moru', '코드가 다릅니다. 처음부터 다시 입력하십시오.'],
    allySpawn: ['crane', '파란 표시는 아군입니다. 폭격할 때 주의하십시오.'],
    resupplied: ['crane', '보급 기지 원 안에 있으면 수리되고 화력도 올라갑니다.'],
    wingUp: ['crane', '비행 엄호가 도착했습니다. 오래 머물지 못합니다.'],
    townGuns: ['dara', '여긴 방어포가 있어. 벅차면 그 옆에서 싸워.'], // near a settlement that has some
    domeUp: ['crane', '방어막 안에는 적이 들어오지 못합니다. 안에서 싸우십시오.'],
    emp: ['crane', '적이 느려지고 껍데기도 약해졌습니다. 지금 공격하십시오.'],
    sideHow: ['moru', '초록 원 안에 서 있으면 됩니다.'],
    outpostOn: ['crane', '검문소가 가동됐습니다. 적이 그쪽에 몰리는 동안 둥지를 치고 빠지십시오.'],
    quarryOn: ['crane', '채굴장 기갑이 움직입니다. 적이 그쪽을 보는 사이에 둥지를 치고 빠지십시오.'],
    postOn: ['crane', '초소가 가동됐습니다. 적이 그쪽으로 몰릴 때 둥지를 치고 빠지십시오.'],
    picksOffer: ['crane', '강화 장비입니다. 숫자 키로 하나를 고르십시오.'],
    extractCall: ['crane', '철수선이 출발했습니다. 도착할 때까지 버티십시오.'],
    extractArrive: ['crane', '철수선 착륙. 탈 때까지 원 안에 있으십시오.'],
    extractFail: ['crane', '철수선이 돌아갔습니다. 잠시 뒤 다시 부를 수 있습니다.'],
    liftHere: ['crane', '수송선이 도착했습니다. 아래로 오면 바로 태우겠습니다.'],
  },
  // in place of `events` on night 1
  eventsAtNight1: {
    dawn: ['dara', '해 뜬다. ...살았어. 우리 살았어.'],
    // the calm before: a look round on the wall, a few of the swarm, and a strike to try out
    villageLanded: ['dara', '왔네. 방벽 위로 올라와. 한 바퀴 둘러봐.'],
    wallReached: ['dara', '놈들은 저 아래 길로만 올라와.'],
    fewComing: [
      ['moru', '방벽 아래, 소수 접근 중입니다.'],
      ['dara', '오늘은 저게 다야. 긴장 풀어. 다들 방주 탄다고 버스에서 노래 부르고 난리야.'],
    ],
    tryStrafing: ['crane', '앞쪽 무리에 기총 소사를 한번 불러 보십시오. 신호기만 던지면 됩니다.'],
    strafingDone: ['dara', '좋네. 오늘은 다들 일찍 자겠다.'],
    // More than anybody has ever seen; why tonight is not known before the fourth night. In the order in which they come.
    massSeen: [
      ['dara', '잠깐. 저게 뭐야?'],
      ['moru', '지평선이 온통 적입니다. 셀 수가 없습니다!'],
    ],
    peopleFlee: ['dara', '주민들 대피시켜! 짐은 버리고, 빨리!'],
    manGuns: ['dara', '요새포 가동시켜! 전부 다!'], // right after the sirens
    gunsWake: ['crane', '요새포 사격 개시. 먼 쪽은 포가 맡습니다. 솔은 벽 앞을 막으십시오.'],
    wallHolds: [
      ['moru', '적이 줄지 않습니다. 뒤에서 계속 몰려옵니다.'],
      ['moru', '평소라면 벌써 물러갔을 겁니다. 왜 오늘 밤인지 모르겠습니다.'],
    ],
    chargersRam: ['dara', '돌격충이 벽을 들이받는다!'],
    // the first colossus: nobody alive has seen one, but the old records have its name
    giantSeen: [
      ['moru', '대형 열원 접근. 거상입니다. 기록에만 있던 놈입니다.'],
      ['dara', '저렇게 크다고?'],
      ['crane', '요새포, 거상에 화력 집중!'],
    ],
    // the player's rounds glance off it, and some seconds later the weak spot, whose mark comes with the words
    shellsBounce: ['moru', '몸통에 맞은 탄이 전부 튕겨 나옵니다!'],
    weakSpotSeen: ['dara', '솔, 머리 위에 빛나는 구슬 보여? 거긴 껍데기가 없어. 저길 쏴 봐!'],
    colossusBounce: null, // those two speak
    giantAims: ['moru', '거상 입에 빛이 모입니다. 피하십시오, 솔!'],
    wallCracks: ['dara', '저 거리에서 벽을 잘라 내고 있어!'],
    wallWorn: ['dara', '벽에 금이 갔어! 곧 무너진다!'], // the first piece that is about to go, whatever wore it
    giantMarked: ['crane', '거상 위치를 표시했습니다. 발밑에 포화를 부르십시오.'],
    giantFallsToStrike: ['crane', '명중. 거상이 쓰러집니다.'],
    giantFallsToGuns: ['crane', '요새포가 거상을 잡았습니다.'],
    giantFallsToYou: ['dara', '네가 직접 잡았어? 잘했어, 솔!'],
    colossusArrive: null, // those above speak
    // the rampart of 갈대목, which has never been broken
    wallBreaks: [
      ['dara', '벽이 무너졌어! 안으로 들어온다!'],
      ['dara', '수비대, 위치 사수! 솔, 그 틈을 막아!'],
    ],
    lastBus: ['dara', '마지막 버스 나간다.'], // once the wall is broken: these flee
    yardFalls: ['dara', '여기저기 뚫렸어! 안으로 파고드는 놈부터 잡아!'],
    innerFalls: ['dara', '대피소에 아직 사람들이 있어! 저놈들이 거기까진 못 가게 막아!'],
    structureDown: ['dara', '대피소가 뚫렸어! 솔, 거기서 나와!'],
    otherPosts: [
      ['crane', '다른 초소들도 뚫렸습니다. 전부 같은 시간에 당했습니다.'],
      ['moru', '우리만이 아니었군요. 해가 뜰 때까지 버티십시오.'],
    ],
  },
  /**
   * Night 2. At the station: {left} people still wait for a train; at the power complex the night buys the time to fortify it. What may happen more
   * than once is in `react` (strikeAsk and its kin).
   */
  eventsAtNight2: {
    dawn: null, // how the place stands decides it (events/goals.ts)
    dawnStation: ['dara', '해 떴어. 놈들이 물러가고 있어. 역은 아직 서 있어.'],
    dawnWorks: ['dara', '해 떴어. 놈들이 물러가고 있어. 불도 아직 켜져 있고.'],
    dawnFallen: ['dara', '해 떴어. 놈들이 물러가고 있어.'],
    evacStart: ['dara', '열차는 계속 내보내고 있어. 아직 {left}명 남았어.'],
    evacHalf: ['dara', '절반은 빠져나갔어. 이제 {left}명 남았어.'],
    evacDone: ['dara', '마지막 열차 떠났어. 승강장은 비었어.'],
    trainHit: ['dara', '열차가 맞고 있어! 오래 못 버텨!'],
    trainLost: ['dara', '열차가 당했어... 주민들이 타고 있었어.'],
    trainLostEmpty: ['dara', '열차 하나가 당했어. 빈 열차였어.'],
    peopleHunted: ['dara', '놈들이 주민들 쪽으로 간다! 막아!'],
    stationBroken: [ // the barricades around it: from here on strikes fall inside as well, but never on the platforms and the tracks
      ['dara', '놈들이 역 안으로 들어온다! 다들 피해!'],
      ['crane', '이제부터 바리케이드 안쪽도 폭격합니다.'],
    ],
    // the power complex: the outer line stands, inside it crews still build, and no strike falls there until that line is broken; on its machinery none ever does
    complexStart: ['dara', '안쪽은 아직 공사 중이야. 작업자들이 있으니까 폭격은 바깥에만 불러.'],
    worksGun: ['dara', '안쪽에 포탑 하나 세웠어. 계속 늘려 갈게.'],
    worksDone: ['dara', '공사 끝났어! 이제 버틸 만할 거야!'],
    outerBroken: [
      ['dara', '바깥이 뚫렸어! 작업자들은 대피해!'],
      ['crane', '이제부터 안쪽도 폭격합니다.'],
    ],
    crewLost: ['dara', '작업자들이 당하고 있어! 저놈들부터 잡아!'],
  },
  /**
   * Night 3: the ash over the canyon is shut to the ship, and human voices call for help from inside it (`signal`), several of them. All are one insect's, Echo's, that sits in a house of the
   * deserted village; where, nobody can tell until the last nest has fallen.
   */
  eventsAtNight3: {
    postStopped: ['moru', '솔, 초소 한 곳이 멈췄습니다. 다른 초소들도 오래 버티진 못할 겁니다.'],
    postDry: ['crane', '탄약이 떨어진 포탑 옆에 보급 기지를 부르십시오. 다시 사격할 수 있습니다.'],
    postsFalling: ['crane', '초소 두 곳이 더 멈췄습니다. 솔, 서둘러 둥지를 치십시오. 이대로는 밀립니다.'],
    // <지직>: noise on a signal out of the ash, read but never to be spoken by a voice
    dawn: null, // the night ends with what is found
    // on the way down to the closed ash
    ashVoice: ['signal', '...여기 사람 있어요... <지직> ...들려요?'],
    ashBeacons: [
      ['crane', '재 때문에 위에서는 안 보입니다. 둥지에 신호기를 던져 주십시오.'],
      ['crane', '착륙 지점 뒤에 초소가 있습니다. 초록 원 안에 서면 기갑과 포탑이 가동됩니다.'],
    ],
    // on the ground: each voice as it is heard for the first time, faint; all of them from the same place
    signal1: [
      ['signal', '거기 누구 있어요? <지직> ...여기예요. 사람이 있어요.'],
      ['moru', '북쪽에서 오는 신호입니다. 둥지 소음 때문에 위치는 알 수 없습니다.'],
    ],
    signal2: [
      ['signal', '살려 주세요. 다리를 다쳤어요. 못 움직여요... <지직> ...못 움직여요.'],
      ['moru', '아까와 다른 사람인데 숨소리가 똑같습니다.'],
    ],
    signal3: [
      ['signal', '엄마. 엄, 엄마... <지직> ...나 여기 있어. 어두워...'],
      ['dara', '...저거야. 미나 목소리.'],
      ['moru', '저녁에 들은 것과 끊기는 데까지 똑같습니다.'],
      ['crane', '...다라?'], // no answer
    ],
    signalMasked: ['moru', '둥지는 모두 무너졌습니다. 아직 놈들 소리에 신호가 묻힙니다. 남은 적을 정리해 주십시오.'],
    signalLeft: [
      ['moru', '...조용해졌습니다. 이제 신호가 또렷하게 잡힙니다.'],
      ['crane', '북쪽 마을입니다. 솔, 지도에 표시한 집을 확인해 주십시오.'],
    ],
    signalNear: ['signal', '엄마... 나 여기 있어. 어두워...'],
    signalFound: [
      ['moru', '사람이 아닙니다. 손바닥만 한 벌레 한 마리입니다.'],
      ['echo', '...엄마는 어디 있어?'],
      ['crane', '저게... 말을 해? 솔, 당장 사살하세요!'],
      ['dara', '잠깐만. ...미나 목소리를 어디서 들었는지 물어봐야겠어.'],
      ['sol', '제가 데려가겠습니다.'],
      ['sol', '...이리 와. 일단 타.'],
      ['echo', '...어디 가는 거야?'],
      ['sol', '등대함으로. 꽉 잡아.'],
    ],
    nestPlates: ['moru', '큰 둥지입니다. 겉의 장갑판부터 떼어 내십시오. 로켓을 쓰면 빠릅니다.'],
    motherSeen: ['moru', '언덕만 한 둥지입니다. 다른 둥지는 전부 저기서 나온 것 같습니다.'],
    // it wears from outside, slowly; each gland that dies takes a quarter of it
    motherShield: ['moru', '보호막입니다. 안으로 들어가 둘레의 분비샘을 부수면 더 빨리 꺼집니다.'],
    giantInAsh: ['moru', '재 속에 거상이 있습니다. 아직 우리를 못 봤습니다.'],
    giantNear: [
      ['moru', '거상이 이쪽으로 옵니다.'],
      ['crane', '위에서는 안 보입니다. 신호기를 던지면 그 자리에 쏘겠습니다.'],
    ],
    giantMore: ['moru', '재 속에서 거상이 한 기 더 나옵니다.'],
  },
  // night 4: the first 산괴, of which the records have a single sighting
  eventsAtNight4: {
    colossusArrive: ['moru', '거상입니다. 붉은 원과 긴 띠를 피하십시오.'],
    titanWarn: [
      ['dara', '잠깐, 저거... 산이 움직여. 저건 뭐야?!'],
      ['moru', '산괴입니다. 정찰 기록에 딱 한 번 나옵니다. 이쪽으로 옵니다.'],
    ],
    massifArrive: [
      ['dara', '저런 걸 무슨 수로 막아!'],
      ['moru', '가운데 빛나는 곳이 약점입니다. 화력을 집중하십시오.'],
    ],
    massifBounce: ['moru', '껍데기가 두꺼워 전부 튕깁니다. 가운데 불빛을 노리십시오.'],
    massifDown: ['dara', '쓰러졌어... 저게 쓰러졌어! 솔, 네가 뭘 잡은 건지 알아?'],
    coreDown: [
      ['dara', '댐이 무너졌어! 저지대는 전부 높은 데로 대피해!'],
      ['dara', '솔, 일단 거기서 나와!'],
    ],
  },
  // night 5: the carriers, what lies over their road, and the bases beside it
  eventsAtConvoy: {
    dawn: ['dara', '마지막 차 들어왔어. ...고생했어, 솔.'],
    convoyGateClosing: ['dara', '다 들어왔어. 이제 문 닫을게.'],
    roadBase: ['moru', '길가 기지에서 적이 나옵니다. 기지를 부수십시오.'],
    convoyHalt: ['dara', '길이 막혔어! 저거 치우기 전엔 한 대도 못 가!'],
    legQuiet: ['moru', '이 구간의 기지는 모두 파괴됐습니다. 도로 양옆을 경계하십시오.'],
    convoyLast: ['dara', '이제 막힌 데는 없어. 관문까지 그대로 밟아!'],
    escortReinforced: ['crane', '{name}에서 살아남은 기갑이 호송대에 합류합니다.'],
    escortThin: ['crane', '솔, 호위 기갑이 많이 줄었습니다. 호송대를 지켜 주십시오.'],
    escortCritical: ['dara', '솔, 호위대가 거의 무너졌어! 이대로는 못 버텨!'],
    carrierIn: ['dara', '도착했어! 조금만 더!'], // the first through the gate, with others still on the road
    // the first three that are lost, while others are still on the road; of more nobody speaks
    carrierLost1: [
      ['dara', '안 돼...! ...젠장.'],
      ['crane', '...한 대를 잃었습니다. 남은 차를 지켜 주십시오.'],
    ],
    carrierLost2: ['crane', '...또 한 대가 멈췄습니다. 돌아보지 말고 계속 가십시오.'],
    carrierLost3: [
      ['dara', '젠장... 아는 얼굴들이 타고 있었어.'],
      ['crane', '...이름은 제가 적어 두겠습니다. 남은 차를 부탁합니다.'],
    ],
    convoyLost: ['crane', '편대의 신호가... 하나도 없습니다.'],
  },
  // where the player's side holds the gates (night 4 and the defence)
  eventsAtGates: {
    dawn: ['dara', '해 떴다! 탑이 아직 서 있어.'],
    gateStruck: ['dara', '한 방에 문이 휘었어! 저놈부터 잡아!'],
    coreDown: ['dara', '탑이 꺼졌어... 괜찮아. 다시 세우면 돼. 너만 살아서 돌아와.'],
    pilotDown: ['crane', '회수정이 가고 있습니다. 조금만 버티십시오, 솔.'],
  },
  // night 6: the base over the mine has fallen, something deep below screams, and far away something answers
  eventsAtNight6: {
    roofFirst: ['crane', '무너졌습니다! 기록이 맞았습니다. 이제 그 안으로 폭격이 닿습니다.'], // Crane had only guessed that it would
    titanWarn: ['moru', '땅이 갈라집니다. 산괴입니다!'],
    dropView: [
      ['crane', '저기가 구덩이입니다. ...생각보다 훨씬 크군요.'],
      ['moru', '보이는 건 지붕뿐입니다. 전부 그 밑에 있습니다.'],
    ],
    scream: [
      ['moru', '땅속 깊은 곳에서 소리가 납니다. 기지에서 나는 소리가 아닙니다.'],
      ['dara', '땅이... 우는 것 같아.'],
      ['crane', '잠깐. 멀리서 뭔가 대답했습니다.'],
    ],
  },
  // where the swarm holds them (night 6 and the breakthrough)
  eventsAtWalls: {
    baseAlert: ['moru', '저 둥지의 핵을 부수면 그쪽에서는 더 나오지 않습니다.'],
    dawn: ['dara', '기지가 꺼졌어! 이제 올라와, 솔.'],
    titanWarn: ['moru', '산괴입니다. 이번에는 저 껍데기를 뚫을 전차가 있습니다.'],
    titanAgain: ['moru', '멀리서 산괴가 하나 더 옵니다.'],
    // the shell over the pit: a piece of it comes down with each wall, and stops every strike until then
    roofFirst: ['crane', '입구 위 지붕이 무너졌습니다. 이제 그 안으로 폭격이 닿습니다.'],
    roofCracks: ['moru', '지붕에 금이 갑니다. 표시된 곳에서 벗어나십시오!'],
    roofBlocks: ['crane', '지붕에 막혔습니다. 앞쪽 관문의 동력로부터 꺼 주십시오.'],
    roofLast: ['crane', '기지 위가 뚫렸습니다! 전부 부르십시오, 솔!'],
  },
  // the last night, in the order of its beats
  eventsAtLast: {
    // colossi side by side, and more behind them
    lastColossi: [
      ['moru', '지평선에 거상입니다. 한둘이 아닙니다.'],
      ['dara', '기지를 부쉈는데 저것들은 어디서 나와!'],
      ['crane', '더 깊은 곳에서 올라오고 있습니다!'],
    ],
    colossusArrive: null, // lastColossi speaks
    // every nest of the planet
    lastFlood: [
      ['crane', '모든 둥지가 깨어났습니다. 하란 전체가 이리로 옵니다!'],
      ['moru', '어젯밤 그 소리는 도와 달라는 말이었군요.'],
    ],
    titanWarn: ['moru', '산괴가 둘입니다! 거상들과 같이 옵니다, 솔!'],
    massifArrive: null, // titanWarn speaks
    // overrun, and nowhere to go
    lastStand: [
      ['crane', '더는 못 버팁니다! 후퇴하십시오!'],
      ['dara', '후퇴를 어디로 해? 여기가 밀리면 뒤가 없어! 바로 도시야!'],
      ['moru', '그럼 여기서 끝까지 같이 버티겠습니다, 솔.'],
      ['crane', '방주가 응답하지 않습니다. 계속 부르고 있습니다. 조금만 더 버티십시오!'],
    ],
    // nobody listens to Echo at first, then all of them do, and it changes nothing
    plea: [
      ['dara', '뚫린다! 더는 못 막아!'],
      ['dara', '크레인, 폭격 더 못 해?'],
      ['crane', '지금이 한계입니다! 더 빨리는 안 됩니다!'],
      ['echo', '나 노래할 수 있어.'],
      ['dara', '뭐? 지금 무슨 소리야!'],
      ['moru', '지금은 급합니다. 나중에 듣겠습니다.'],
    ],
    lullaby: ['echo', '들으면 다들 졸릴 거야.'],
    lullabyCharge: [
      ['crane', '적이 움직이지 않습니다!'],
      ['dara', '지금이야! 전부 쏴!'],
    ],
    lullabyEnd: [
      ['dara', '놈들이 깨어난다! 메아리, 더는 못 불러?'],
      ['echo', '못 해. 목이 파래졌어.'],
    ],
    stillComing: ['moru', '뒤에서 계속 옵니다. 끝이 보이지 않습니다.'],
    gunLost: ['dara', '포탑이 다 부서진다! 이대로는 못 버텨!'],
    // Crane calls out to all of Haran
    fleetCall: [
      ['crane', '하란 전역에 알립니다. 여기는 등대. 방주가 옵니다.'],
      ['crane', '방금 응답이 왔습니다! 거의 다 왔습니다!'],
    ],
    fleetSeen: ['dara', '도시 위에 불빛이... 저게 전부 배 한 척이야?'],
    fleetArrive: [
      ['crane', '방주입니다! 우리 신호를 받고 밤새 전속력으로 왔습니다!'],
      ['moru', '등대 세 척이 열두 해 만에 모였군요. 큰 놈은 레일포에 맡기십시오.'],
    ],
    // the great bombardment
    bombardReady: ['crane', '방주와 두 등대함이 포격 준비를 마쳤습니다. 신호기를 던지십시오, 솔.'],
    bombard: ['moru', '충격에 대비하십시오. 아주 크게 터집니다.'],
    dawn: [
      ['dara', '해 뜬다. 솔, 해 떴어!'],
      ['crane', '남은 적은 함대에 맡기십시오. 곧 수송선을 보내겠습니다.'],
    ],
  },
  // by enemy type; one that is not here is not announced
  firstSeen: {
    beetle: ['moru', '갑충은 앞이 단단합니다. 등을 쏘거나 로켓을 쓰십시오.'],
    charger: ['moru', '돌격충은 바닥의 붉은 띠를 따라 달려듭니다. 옆으로 피하십시오.'],
    furnace: ['moru', '동력로는 배 둘레의 불구멍이 약점입니다.'],
    mine: ['moru', '바닥에 불씨 지뢰가 있습니다. 멀리서 쏴서 터뜨리십시오.'],
  },
  // {strike} and {code}: the name and the arrows of the strike to call
  tutorial: [
    '<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> 이동 · <b>마우스</b> 시점 · <b>좌클릭</b> 발사',
    '빛나는 <b>약점</b> 사격',
    '<kbd>Space</kbd> 점프 · 공중에서 한 번 더 누르면 이단 점프',
    '<b>방향키</b>로 {strike} 호출 · {code}',
    '<b>좌클릭</b>으로 땅에 던지기 · <kbd>X</kbd> 취소',
    '떨어질 자리에서 벗어나기',
  ],
  rocketHint: '<b>우클릭</b> 어깨 로켓', // once, when the first machine with a thick shell is near
  abilityHints: {
    dash: '<kbd>Shift</kbd> 돌진 · 잠깐 무적',
    airJump: '공중에서 <kbd>Space</kbd> 한 번 더 누르면 높이 솟구칩니다',
    slam: '높이 뛰었다 착지하면 무리가 밀려납니다',
    seeker: '이제 로켓이 중장갑 적을 쫓아갑니다',
  },
  // {side} is a compass point, {dir} the way to turn
  react: {
    tankWarn: [['moru', '저장 탱크 과열. 물러나십시오!']],
    flank: [
      ['moru', '{dir}에서 적이 돌아 들어옵니다.'],
      ['moru', '{dir} 주의. 적이 돌아서 옵니다.'],
    ],
    // by mission
    horde: {
      1: [['crane', '{side}쪽이 온통 적입니다. 폭격은 전부 준비됐습니다.']],
      2: [['moru', '{side}쪽이 온통 적입니다.']],
      4: [['moru', '골짜기 끝까지 전부 적입니다. 수문 앞을 막으십시오.']],
      5: [['moru', '들판이 온통 적입니다.']],
      6: [['moru', '기지를 잃은 적이 전부 몰려옵니다.']],
      defence: [['moru', '모든 수문 앞으로 적이 몰려옵니다.']],
      breach: [['moru', '기지를 잃은 적이 한꺼번에 옵니다.']],
      default: [['moru', '{side}쪽이 온통 적입니다.']],
    },
    // no word of how many are left: more may have come by the time it is said
    bossDown: [
      ['moru', '거상 격파.'],
      ['moru', '거상이 쓰러졌습니다.'],
      ['moru', '거상을 잡았습니다.'],
    ],
    // night 2, once the outer line is broken: a strike is to fall where people are, so Crane asks back; then it is called off, or called all the same
    strikeAsk: [
      ['crane', '아직 대피가 끝나지 않은 곳입니다, 솔. 정말 부르시겠습니까?'],
      ['crane', '그 자리는 아직 대피 중입니다. 정말 부르시겠습니까?'],
    ],
    strikeOff: [
      ['crane', '알겠습니다. 폭격을 취소합니다.'],
      ['crane', '폭격을 취소했습니다. 다른 곳을 지정하십시오.'],
    ],
    strikeSirens: [
      ['crane', '...알겠습니다. 사이렌을 울립니다. 모두 피하십시오!'],
      ['crane', '폭격이 떨어집니다! 모두 피하십시오!'],
    ],
    strikeHitPeople: [['dara', '주민들이 맞았어! 의무반, 빨리!']],
    strikeMissedPeople: [['dara', '다들 빠져나왔어. 다친 사람은 없어.']],
    // the same night at the power complex: a strike inside the outer line is not flown at all; and one that hit the crew after that line broke
    strikeDenied: [
      ['crane', '안쪽에 작업자들이 있습니다. 폭격을 취소합니다.'],
      ['crane', '안쪽은 아직 공사 중입니다. 폭격을 취소합니다.'],
    ],
    strikeDeniedStation: [ // the same at the station
      ['crane', '역 안에 주민들이 있습니다. 폭격을 취소합니다.'],
      ['crane', '역 안은 아직 대피 중입니다. 폭격을 취소합니다.'],
    ],
    strikeDeniedPlatform: [ // after the line broke, all night
      ['crane', '승강장에 주민들이 있습니다. 폭격을 취소합니다.'],
      ['crane', '승강장과 선로에는 쏠 수 없습니다. 폭격을 취소합니다.'],
    ],
    strikeDeniedConvoy: [ // on the carriers of the convoy, all night
      ['crane', '주민들이 차에 타고 있습니다. 폭격을 취소합니다.'],
      ['crane', '장갑차와 너무 가깝습니다. 폭격을 취소합니다.'],
    ],
    convoyWaits: [['dara', '앞에 폭격이 떨어지네. 끝날 때까지 세워 둘게.']], // the player's own strike lies across the road
    convoyFlees: [ // some of them are on ground that a strike is marked for, and get off it
      ['dara', '여기로 떨어진다! 다들 흩어져!'],
      ['dara', '표시가 차에 너무 가까워! 비켜!'],
    ],
    strikeDeniedHomes: [ // on the town or the shelter of the first night, all night
      ['crane', '주민들이 있는 곳입니다. 폭격을 취소합니다.'],
      ['crane', '주민들과 너무 가깝습니다. 폭격을 취소합니다.'],
    ],
    strikeDeniedPlant: [ // on the machinery of the power complex, all night
      ['crane', '발전 설비가 있는 곳입니다. 폭격을 취소합니다.'],
      ['crane', '발전 설비와 너무 가깝습니다. 폭격을 취소합니다.'],
    ],
    strikeDeniedRoof: [ // most of it would go off on the swarm's roof, wherever the ship hangs
      ['crane', '지붕에 막힙니다. 폭격을 취소합니다.'],
      ['crane', '지붕 밑이라 닿지 않습니다. 폭격을 취소합니다.'],
    ],
    strikeDeniedLand: [ // most of it would go off on a slope or a dam, wherever the ship hangs
      ['crane', '산비탈에 막힙니다. 폭격을 취소합니다.'],
      ['crane', '산비탈에 가려 닿지 않습니다. 폭격을 취소합니다.'],
    ],
    strikeDeniedTied: [ // the roof or a slope is in the way from where the ship hangs, and what it is about keeps it there
      ['crane', '사격 중이라 자리를 옮길 수 없습니다. 폭격을 취소합니다.'],
      ['crane', '지금은 각이 안 나옵니다. 폭격을 취소합니다.'],
    ],
    strikeDeniedFull: [ // as many squads of the player's stand as may
      ['crane', '등대함이 지휘할 수 있는 기갑 수가 꽉 찼습니다. 지금은 더 못 보냅니다.'],
      ['crane', '아직 꽉 찼습니다. 자리가 나면 보내겠습니다.'],
    ],
    shipJump: [['crane', '여기서는 각이 안 나옵니다. 자리를 옮깁니다.']], // the roof bars the way from where the ship hangs: it jumps to another place first
    plantHit: [
      ['dara', '놈들이 설비에 붙었어! 떼어 내!'],
      ['dara', '설비에 또 붙었어! 그놈들부터 치워 줘!'],
    ],
    plantLost: [['dara', '설비 하나가 나갔어! 더 잃으면 발전소가 멈춰!']],
    plantLast: [['dara', '하나만 더 잃으면 끝이야! 설비부터 지켜!']], // one more, and the night is lost
    // the player's own strike has hit the player, or a gate, a building or a carrier ({name}); and the crew of the power complex
    ownSelf: [['crane', '방금 그건 우리 폭격입니다. 너무 가깝습니다!']],
    ownSite: [['crane', '{name} 위에 떨어졌습니다! 더 멀리 부르십시오!']],
    strikeHitCrew: [['dara', '작업자들이 맞았어! 우리 폭격에 맞았다고!']],
    trainLostAgain: [['dara', '열차가 또 당했어!']],
    // squads that replace a fallen one: none is ready; and tanks
    allyTank: [['crane', '전차 한 대가 더 준비됐습니다. 지금 내려보냅니다.']], // each that follows the first
    squadNone: [['crane', '지금은 보낼 분대가 없습니다. 조금만 버티십시오.']],
    // the fleet is there and waits, again and again
    beaconWanted: [['crane', '함대가 신호기를 기다립니다. 던지십시오, 솔.'], ['crane', '솔, 신호기입니다. 던지면 함대가 전부 쏟아붓습니다.']],
    gunEmpty: [['crane', '탄약이 떨어진 포탑이 있습니다. 그 자리에 보급 기지를 부르면 다시 채워집니다.']],
    // one for each line, in order
    lineFall: [
      ['crane', '등대가 앞을 막는 동안 물러나십시오.'],
      ['crane', '여기도 버립니다. 뒤에 방어선이 하나 더 있습니다.'],
      ['dara', '이제 뒤엔 유도탑뿐이야. 거기서 끝까지 버티자!'],
    ],
    shutOut: [['dara', '솔, 왜 뛰어내려? 그 문은 이제 못 열어!']],
    // one for each wall, in order
    lineBreak: [
      ['crane', '이제부터 아군은 여기로 내려옵니다. 적도 더 거세질 겁니다.'],
      ['moru', '두 겹을 뚫었습니다. 그런데 땅이 울립니다. 큰 것이 오는 듯합니다.'],
      ['moru', '마지막 방어벽이 열렸습니다. 남은 것은 기지입니다.'],
    ],
    shieldDown: [['moru', '보호막이 깨졌습니다. 동력로부터 부수십시오.']],
    // the player keeps at the shield of the last base while furnaces feed it
    shieldFed: [
      ['moru', '보호막은 {feeds} 살리고 있습니다. 동력로부터 노리십시오.'],
      ['crane', '보호막 말고 동력로입니다, 솔! 하나 꺼질 때마다 보호막이 크게 깎입니다.'],
      ['dara', '보호막만 때려선 끝이 없어. 동력로부터 깨!'],
    ],
    coreBared: [['moru', '핵이 드러났습니다. 전부 쏟아부으십시오!']],
    burrow: [['moru', '땅속에서 적이 올라옵니다. 흙먼지에서 물러나십시오.']],
    // by zone kind
    zone: {
      city: [['crane', '높은 건물은 폭격으로 무너뜨릴 수 있습니다. 깔리지 않게 주의하십시오.']],
      industrial: [['moru', '붉은 저장 탱크가 많습니다. 쏘면 터집니다.']],
      river: [['moru', '물속에서는 느려집니다. 다리로 건너십시오.']],
    },
  },
} as const;
