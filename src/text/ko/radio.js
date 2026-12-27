// Radio chatter and tutorial hints, Korean. A line is [speaker id, words]; when it is said: story/radio.js.

/** Said on both of the breakthrough's battles: the night of the story and free play. */
const WALL_RULE = ['moru', '관문 뒤의 화로 두 개를 끄면 길이 열립니다. 탄은 막을 통과합니다.'];

export default {
  timed: {
    1: [
      ['moru', '계곡 능선에 열원 다수. 첫 무리입니다.'],
      ['crane', '하늘에 불 켜고 떠 있는 배, 저게 등대예요. 폭격은 전부 저기서 떨어져요.'],
      ['moru', '숨 돌릴 틈이 없습니다. 다음 무리가 옵니다.'],
      ['moru', '날벌레 떼가 섞여 옵니다. 위쪽도 살피십시오.'],
      ['dara', '동쪽이 밝아 온다. 조금만 더!'],
    ],
    2: [
      ['crane', '어깨 로켓 채워 놨어요, 등불 1! 중장갑 적한테 쓰세요.'],
      ['crane', '노란 표식이 지킬 건물이에요. 그쪽으로 새는 놈부터 막아요.'],
      ['moru', '돌격충은 바닥의 붉은 띠를 따라 달려듭니다. 옆으로 피하십시오.'],
      ['dara', '해가 능선까지 거의 올라왔어. 버텨!'],
    ],
    3: [
      ['crane', '둥지마다 표식을 띄워 뒀어요. 화살표를 따라가요.'],
      ['moru', '둥지는 단단합니다. 폭격을 아끼지 마십시오.'],
      ['dara', '협곡 위가 붉어졌어. 이십 초만 더!'],
    ],
    4: [
      ['crane', '새벽까지 유도탑 불빛만 지키면 돼요, 등불 1.'],
      ['moru', '관문 하나가 뚫리면 그 방어선은 버립니다. 물러나는 것도 작전입니다, 솔.'],
      ['dara', '저 기둥들, 누가 날랐는지 다 기억나. 그래도 필요하면 버려.'],
      ['dara', '능선 너머가 파래졌어. 이십 초만 더!'],
    ],
    5: [
      ['crane', '첫 차량 출발해요. 다리까지 길을 터 줘요.'],
      ['moru', '강물 속에서는 잿떼도 우리도 느려집니다. 다리를 지키십시오.'],
      ['dara', '건너간 사람들이 불빛을 흔들고 있어. 조금만!'],
    ],
    6: [
      ['crane', '방어벽마다 앞에 작은 기지가 있어요. 거기서 계속 쏟아져 나와요, 등불 1.'],
      WALL_RULE,
      ['dara', '협곡에 해 드는 거 처음 봐. 이십 초만 더!'],
    ],
    7: [
      ['crane', '마지막 밤이에요, 등불 1. 오늘은 코드로 부르는 것만 내려가요. 아끼지 마요!'],
      ['moru', '광산에서 아주 큰 놈들이 올라옵니다. 하나둘이 아닙니다.'],
      ['crane', '거상이 더 와요! 그 뒤에 훨씬 큰 게 움직여요!'],
      ['dara', '마지막 새벽이야, 솔. 저기 빛 보여?'],
    ],
    defence: [
      ['crane', '관문은 세 겹, 맨 뒤가 유도탑이에요. 탑만 서 있으면 이겨요.'],
      ['moru', '관문 하나가 뚫리면 그 방어선은 버립니다.'],
      ['dara', '능선 너머가 파래졌어. 일 분만 더!'],
    ],
    breach: [
      ['crane', '방어벽마다 앞에 작은 기지가 있어요. 거기서 계속 쏟아져 나와요.'],
      WALL_RULE,
    ],
  },
  // by event type or a key the HUD gives
  events: {
    bounce: ['crane', '탄이 튕겨요. 등처럼 약한 곳을 노리거나 로켓을 써요.'],
    rocketBounce: ['crane', '로켓도 튕겨요. 더 센 폭격을 부르거나 빛나는 약점을 쏴요.'],
    eject: ['moru', '사출 확인. 게이지가 차면 기갑 낙하 코드를 입력하십시오.'],
    embark: ['moru', '다시 함께입니다. 반갑습니다, 솔.'],
    colossusArrive: ['crane', '붉은 원은 발로 찍는 자리, 긴 띠는 광선이에요. 보이면 피해요!'],
    titanWarn: ['moru', '지평선을 보십시오. 산이 걸어옵니다.'],
    massifArrive: ['crane', '가운데 빛나는 데가 약점이에요! 로켓이든 뭐든 거기다 쏟아부어요!'],
    massifBounce: ['crane', '바위에는 안 박혀요. 몸통 가운데 불빛을 노려요.'],
    giantHurt: ['dara', '껍데기가 떨어져 나갔어! 계속 퍼부어!'],
    volley_spore: ['moru', '포자가 비처럼 쏟아집니다. 붉은 원 사이로 걸으십시오.'],
    volley_trail: ['moru', '폭발이 한 줄로 이어집니다. 줄 옆으로 비키십시오.'],
    volley_resin: ['crane', '불붙은 송진이에요. 떨어진 자리는 꺼질 때까지 밟지 마요!'],
    volley_husk: ['crane', '껍질이 터지면 새끼들이 기어 나와요. 가까이 있지 마요!'],
    massifDown: ['dara', '산이 무너졌어. 솔, 방금 네가 한 거야. 알아?'],
    dawn: ['dara', '해 뜬다! 남은 놈들만 치우고 집에 가자.'],
    baseAlert: ['crane', '저 기지의 핵을 부수면 그쪽에서 오던 무리가 끊겨요.'],
    shieldWear: ['moru', '기지를 감싼 보호막입니다. 깨질 때까지는 안쪽에 아무것도 닿지 않습니다. 폭격까지 쏟아부으십시오.'],
    structureDown: ['dara', '무너졌어… 그래도 사람들은 살아 있어. 계속 싸워!'],
    truckLost: ['crane', '한 대를 잃었어요. 나머지를 지켜요.'],
    truckSafe: ['dara', '한 대 건넜어!'],
    codeFail: ['moru', '코드가 다릅니다. 처음부터 다시.'],
    allySpawn: ['moru', '파란 표시는 아군입니다. 제 친척들이니 폭격은 피해 주십시오.'],
    allyDown: ['dara', '한 대 멈췄어. 아침에 고칠 테니까 넌 앞만 봐.'],
    resupplied: ['crane', '보급 기지 원 안에 있으면 수리도 되고, 폭격도 빨리 차요.'],
    sentryShot: ['moru', '그쪽은 포탑에 맡기고 반대편을 보십시오.'],
    wingUp: ['moru', '비행 엄호가 도착했습니다. 오래 머물지 못하니 지금 움직이십시오.'],
    townGuns: ['dara', '여긴 사람들이 방어포를 세워 뒀어. 벅차면 그 옆에서 싸워!'], // near a settlement that has some
    shieldUp: ['moru', '방어막 안에서는 적의 탄이 막힙니다.'],
    emp: ['moru', '기계들이 굳었습니다. 지금입니다.'],
    summon: ['moru', '큰 놈이 새끼들을 불러냅니다.'],
    picksOffer: ['crane', '강화 장비예요. 숫자키로 하나 골라요.'],
    extractCall: ['crane', '철수선 띄웠어요. 도착할 때까지 버텨 줘요.'],
    extractArrive: ['crane', '착륙했어요! 탈 때까지 원 안에 있어요!'],
    extracted: ['crane', '바로 띄울게요, 꽉 잡아요!'],
    extractFail: ['crane', '더 붙잡아 둘 수 없었어요… 곧 다시 부를 수 있어요.'],
  },
  // in place of `events` on night 1: no rockets yet; what turns a round is a nest or a thorn tower
  eventsAtNight1: {
    bounce: ['crane', '탄이 튕겨요. 위쪽의 빛나는 곳을 쏴요.'],
  },
  // night 4: nobody has ever seen a 산괴
  eventsAtNight4: {
    titanWarn: [
      ['dara', '잠깐, 저거… 산이 움직여. 저 거대한 건 뭐야?!'],
      ['crane', '저런 건 등대 기록에 없어요! 저게… 저게 걸어 다닌다고요?'],
      ['moru', '높이 구십 미터. 이쪽으로 옵니다, 솔. 저도 처음 봅니다.'],
    ],
    massifArrive: [
      ['moru', '이름이 없으니 산괴라고 부르겠습니다.'],
      ['dara', '저런 걸 무슨 수로 막아! 솔, 관문에서 떨어져!'],
      ['crane', '가운데가 빛나요! 뚫을 데는 저기뿐이에요. 폭격이든 로켓이든 다 거기로!'],
    ],
    massifBounce: ['crane', '안 박혀요. 저 껍데기를 뚫을 무기가 우리한텐 없어요! 가운데 불빛만 노려요!'],
    giantHurt: ['dara', '껍데기가 떨어졌어! 저것도 부서지긴 하는구나. 계속해!'],
    massifDown: ['dara', '무너졌어… 산이 무너졌어! 솔, 네가 뭘 잡은 건지 알아?'],
  },
  // where the player's side holds the gates (night 4 and the defence)
  eventsAtGates: {
    dawn: ['dara', '해 떴다! 탑이 아직 서 있어.'],
    structureDown: null, // a gate: react.lineFall speaks
    coreDown: ['dara', '탑이 꺼졌어… 괜찮아. 너만 돌아오면 다시 세울 수 있어.'],
    pilotDown: ['moru', '회수정이 가고 있습니다. 조금만 버티십시오, 솔.'],
  },
  // where the swarm holds them (night 6 and the breakthrough)
  eventsAtWalls: {
    dawn: ['dara', '해 떴어! 기지도 꺼졌고.'],
    allyDrop: ['crane', '아군 기갑을 계속 내려보낼게요. 방어벽을 뚫으면 더 앞쪽에 떨어져요.'],
    allyTank: ['crane', '방어벽 돌파 확인! 수송선이 대장갑 전차를 싣고 가요. 산괴 잡으려고 만든 거예요!'],
    titanWarn: ['moru', '산괴입니다. 이번에는 저 껍데기를 뚫을 전차가 있습니다.'],
  },
  // the last night, against the giant and the colossi it leads
  eventsAtLast: {
    titanWarn: ['moru', '지평선을 보십시오. 대장이 옵니다. 거상들을 앞세웠습니다.'],
    giantCalls: ['crane', '산괴가 거상을 더 불러요! 산괴를 쓰러뜨려야 그쳐요!'],
    massifDown: ['dara', '대장이 무너졌어! 솔, 방금 네가 한 거야. 알아?'],
  },
  // by enemy type; {name} is its name
  firstSeen: {
    massif: null, // titanWarn speaks
    mite: null, // the first and most common type: no announcement
    leaper: ['moru', '도약충이 웅크리면 곧 뛰어듭니다. 옆으로 비키십시오.'],
    bomber: ['moru', '자폭충은 붉게 깜빡이면 터집니다. 멀리서 쏘십시오.'],
    flyer: ['crane', '날벌레 떼예요. 위쪽을 봐요.'],
    reaver: ['moru', '약탈기가 연사로 쏩니다. 엄폐물 뒤로.'],
    mortar: ['crane', '포대가 멀리서 포탄을 날려요. 먼저 부숴요.'],
    beetle: ['moru', '갑충은 로켓으로 장갑을 부수거나, 등 쪽을 쏘십시오.'],
    spitter: ['moru', '포격충의 포탄은 붉은 원에 떨어집니다. 빠져나오십시오.'],
    charger: ['moru', '돌격충입니다. 붉은 띠가 그어지면 옆으로.'],
    brood: ['crane', '모체예요. 가만두면 계속 새끼를 낳아요.'],
    thorn: ['moru', '가시탑입니다. 빛나는 봉오리를 쏘십시오.'],
    furnace: ['moru', '화로는 배 둘레의 불구멍이 약점입니다.'],
    mine: ['crane', '바닥에 불씨 지뢰가 있어요. 멀리서 쏴서 터뜨려요.'],
  },
  firstSeenDefault: ['moru', '새 개체 확인. {name}입니다.'],
  // {strike} and {code}: the name and the arrows of the strike to call
  tutorial: [
    '<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> 이동 · <b>마우스</b> 시점 · <b>좌클릭</b> 발사',
    '빛나는 <b>약점</b>을 쏘세요',
    '<kbd>Space</kbd> 점프',
    '<b>방향키</b>로 {strike} 호출 · {code}',
    '<b>좌클릭</b>으로 땅에 던지세요 · <kbd>X</kbd> 취소',
    '떨어질 자리에서 벗어나세요',
  ],
  abilityHints: {
    rockets: '<b>우클릭</b> 어깨 로켓',
    dash: '<kbd>Shift</kbd> 돌진 · 잠깐 무적',
    airJump: '공중에서 <kbd>Space</kbd> 한 번 더 점프',
    slam: '높이 뛰었다 착지하면 무리가 밀려나요',
    seeker: '이제 로켓이 중장갑 적을 쫓아가요',
  },
  // {side} is a compass point, {dir} the way to turn, {boss} the boss's name
  react: {
    collapse: [
      ['dara', '건물 무너진다! 비켜!'],
      ['moru', '머리 위를 조심하십시오.'],
    ],
    crush: [
      ['moru', '{boss}, 건물을 밟고 지나갑니다. 엄폐물은 오래 못 버팁니다.'],
      ['dara', '저놈이 집들을 밟고 지나가… 우리 동네를!'],
      ['crane', '건물 뒤에 숨어 있지 마요!'],
    ],
    tankWarn: [
      ['moru', '저장 탱크 과열. 떨어지십시오!'],
      ['dara', '저거 터진다! 물러나!'],
    ],
    chainBlast: [
      ['dara', '거리 하나가 통째로 날아갔어!'],
      ['moru', '주변 무리가 함께 휩쓸렸습니다.'],
      ['crane', '줄줄이 터지네요. 이런 거, 아주 좋아요.'],
    ],
    lightning: [['moru', '땅의 붉은 표시에 낙뢰가 떨어집니다.']],
    flank: [
      ['moru', '{dir}에서 무리가 돌아 들어옵니다.'],
      ['crane', '돌아서 와요! {dir}!'],
      ['dara', '{dir} 조심해, 돌아서 온다!'],
    ],
    // by mission
    horde: {
      1: [['crane', '{side}쪽이 온통 적 신호예요! 폭격은 다 채워 놨어요!']],
      2: [['moru', '{side}쪽 지평선 전체가 움직입니다. 폭격은 전부 준비됐습니다.']],
      3: [['crane', '둥지를 잃은 놈들이 한꺼번에 와요! 폭격은 다 채워 놨어요!']],
      4: [['crane', '고갯길 끝까지 전부 적 신호예요! 채워 둔 폭격, 관문 앞에 쏟아부어요!']],
      5: [['dara', '들판이 통째로 걸어온다! 폭격 다 열렸대. 전부 써!']],
      6: [['dara', '기지 잃은 놈들이 다 몰려온다! 폭격 아끼지 마!']],
      7: [['crane', '남은 놈들이 전부 와요. 등대 창고도 다 열었어요. 아끼지 마요!']],
      defence: [['moru', '모든 관문 앞이 적 신호로 가득합니다. 폭격은 전부 준비됐습니다.']],
      breach: [['crane', '기지를 잃은 무리가 한꺼번에 와요! 폭격은 다 채워 놨어요!']],
      default: [
        ['crane', '{side}쪽이 온통 잿떼예요! 채워 둔 폭격, 지금 써요!'],
        ['moru', '{side}쪽 전체가 적 신호입니다. 폭격은 전부 준비됐습니다.'],
        ['dara', '저 먼지 봐! 폭격 다 쏟아부어!'],
      ],
    },
    baseDown: [
      ['crane', '그쪽은 이제 조용할 거예요.'],
      ['dara', '속이 다 시원하네. 우리 밭을 다 뒤엎은 놈들이거든.'],
      ['moru', '그쪽 진동이 끊겼습니다.'],
    ],
    // {n}: how many still stand
    bossDown: [
      ['crane', '하나 쓰러졌어요! 아직 {n}기 남았어요!'],
      ['moru', '거상 격파. 남은 거상, {n}기.'],
      ['dara', '또 하나 넘어갔다! {n}기 남았어!'],
    ],
    // one for each line, in order
    lineFall: [
      ['moru', '등대가 앞을 막아 주는 동안 물러나십시오.'],
      ['crane', '여기도 넘겨줘요. 뒤에 하나 더 있어요!'],
      ['dara', '이제 뒤엔 유도탑뿐이야. 거기서 끝까지 버티자!'],
    ],
    lineReady: [
      ['crane', '포탑도 기갑들도 자리 잡았어요!'],
      ['moru', '마지막 관문입니다. 이제 지킬 곳은 하나뿐입니다.'],
      ['dara', '탑을 등지고 서. 새벽까지만 버티면 돼.'],
    ],
    // one for each wall, in order
    lineBreak: [
      ['crane', '이제 아군은 여기로 떨어져요. 저쪽도 더 세게 나올 거예요!'],
      ['dara', '두 겹째! 근데 땅이 울린다. 뭔가 큰 게 오나 봐.'],
      ['moru', '마지막 방어벽이 열렸습니다. 남은 것은 기지입니다.'],
    ],
    shieldDown: [['dara', '보호막이 깨졌어! 이제 안쪽까지 다 닿아, 화로부터 꺼!']],
    coreBared: [['crane', '막이 찢어졌어요! 핵에 전부 쏟아부어요!']],
    burrow: [
      ['moru', '흙먼지가 이는 곳에서 무리가 솟아오릅니다.'],
      ['crane', '땅이 들썩여요. 먼지에서 떨어져요!'],
    ],
    cache: [['dara', '누가 남겨 두고 갔네. 고마워요, 이름 모를 사람.']],
    // by zone kind
    zone: {
      city: [['crane', '높은 건물은 폭격으로 무너뜨릴 수 있어요. 깔리지만 마요.']],
      town: [['dara', '여기 사람들 다 어디 갔을까.']],
      village: [['dara', '굴뚝에 연기가 안 올라. 다들 떠났나 봐.']],
      farmstead: [['dara', '축사가 텅 비었어.']],
      industrial: [['moru', '저장 탱크가 많습니다. 쏘면 터집니다.']],
      ruins: [['dara', '예전엔 장이 서던 곳이야.']],
      river: [['moru', '물속에서는 느려집니다. 다리를 쓰십시오.']],
      field: [['dara', '올해는 아무도 거두지 못했네.']],
    },
  },
  // null: the machine that calls, under its own call sign; {ally} is that name
  callout: {
    contact: [
      [null, '적 발견. 사격합니다.'],
      [null, '표적 다수. 고를 필요가 없습니다.'],
      ['dara', '{ally} 쪽에 놈들이 붙었어!'],
    ],
    moving: [
      [null, '자리 이동. 사선을 비워 주십시오.'],
      [null, '전진합니다.'],
    ],
    reloading: [
      [null, '재장전. 금방입니다.'],
      [null, '탄창 교체. 재촉은 사양합니다.'],
    ],
    'man down': [
      [null, '한 대 정지. 빈자리를 메웁니다.'],
      ['moru', '한 대 멈췄습니다. 이름은 제가 기억하겠습니다.'],
    ],
    thanks: [
      [null, '살았습니다. 이게 맞는 표현이라면.'],
      ['dara', '방금 {ally} 불 깜빡인 거, 고맙다는 거야.'],
      [null, '지원 확인. 빚으로 기록합니다.'],
    ],
    'big one': [
      [null, '대형 표적. 등불 1, 부탁합니다.'],
      [null, '큽니다. 제 탄으로는 간지럽기만 할 겁니다.'],
    ],
  },
  // the same for the machine Dara runs by remote
  proxy: {
    contact: [['dara', '이 고물, 아직 쏠 줄은 아네.']],
    moving: [['dara', '좀 옮긴다. 발이 자꾸 늦어.']],
    reloading: [['dara', '장전 중. 단추가 어디 있더라… 됐다.']],
    'man down': [['dara', '옆에 있던 게 멈췄어. 내가 막을게.']],
    thanks: [['dara', '고마워. 이거 또 고칠 뻔했네.']],
    'big one': [['dara', '큰 놈이야. 화면에 다 안 들어와!']],
  },
  // {name} is the objective's name
  side: {
    sideStart: [
      ['crane', '{name}, 할 수 있겠어요? 초록 원 안에 서 있으면 돼요.'],
      ['moru', '{name}. 여유가 있다면 들르십시오.'],
    ],
    sideDone: [
      ['dara', '해냈어!'],
      ['crane', '잘했어요, 등불 1.'],
    ],
    sideFail: [['moru', '놓쳤습니다. 신경 쓰지 말고 버티십시오.']],
  },
};
