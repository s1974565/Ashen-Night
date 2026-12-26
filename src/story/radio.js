// In-mission radio chatter and tutorial hints (text content, read by the HUD and screens).
// Timed lines: { t, who, text }, or { before, … } counted back from dawn. None is said after dawn.
// Event lines are keyed by simulation event type, or by a key the HUD gives (said once per mission).

/** Speaker colours shared by the HUD radio and the story view. */
export const SPEAKERS = { 모루: '#7fd1ff', 크레인: '#ffe066', 다라: '#ffb347', 유나: '#8ff5e8', 메아리: '#c9b8ff', 솔: '#e6f3ff', 하진: '#b9d98c' };
/** Radio colour for an allied machine speaking under its own call sign. */
export const SPEAKER_ALLY = '#9ccfe0';

/** Said on both of the breakthrough's battles: the night of the story and free play. */
const WALL_RULE = { t: 16, who: '모루', text: '관문 뒤의 화로 둘을 끄면 길이 열립니다. 탄은 막을 지나갑니다.' };

export const RADIO = {
  1: [
    { t: 2, who: '모루', text: '계곡 능선에 열원 다수. 첫 무리입니다.' },
    { t: 14, who: '크레인', text: '하늘에 불 켜고 떠 있는 배, 저게 등대예요. 폭격은 전부 저기서 떨어져요.' },
    { t: 77, who: '모루', text: '잠깐 숨 돌릴 틈입니다.' },
    { t: 118, who: '모루', text: '날벌레 떼가 섞여 옵니다. 위쪽도 살피십시오.' },
    { before: 20, who: '다라', text: '동쪽이 옅어진다. 조금만 더!' },
  ],
  2: [
    { t: 2, who: '크레인', text: '어깨 로켓 채워 놨어요, 등불 1! 껍데기 두꺼운 놈한테 쓰세요.' },
    { t: 18, who: '크레인', text: '노란 표식이 지킬 건물이에요. 그쪽으로 새는 놈부터 막아요.' },
    { t: 128, who: '모루', text: '돌격기는 바닥의 붉은 띠를 따라 달려듭니다. 옆으로 피하십시오.' },
    { before: 15, who: '다라', text: '해가 능선에 거의 닿았어. 버텨!' },
  ],
  3: [
    { t: 3, who: '크레인', text: '둥지마다 표식을 띄워 뒀어요. 화살표를 따라가요.' },
    { t: 20, who: '모루', text: '둥지는 단단합니다. 폭격을 아끼지 마십시오.' },
    { before: 20, who: '다라', text: '협곡 위가 붉어졌어. 이십 초만 더!' },
  ],
  4: [
    { t: 2, who: '크레인', text: '새벽까지 유도탑의 불만 꺼지지 않으면 돼요, 등불 1.' },
    { t: 18, who: '모루', text: '관문 하나가 뚫리면 그 줄은 버립니다. 물러나는 것도 작전입니다, 솔.' },
    { t: 96, who: '다라', text: '저 기둥들, 누가 날랐는지 다 기억나. 그래도 필요하면 버려.' },
    { before: 20, who: '다라', text: '능선 너머가 파래졌어. 이십 초만 더!' },
  ],
  5: [
    { t: 2, who: '크레인', text: '첫 차량 출발해요. 다리까지 길을 터 줘요.' },
    { t: 30, who: '모루', text: '강물은 잿떼도 우리도 느리게 만듭니다. 다리를 지키십시오.' },
    { before: 20, who: '다라', text: '건너간 사람들이 불을 흔들고 있어. 조금만!' },
  ],
  6: [
    { t: 3, who: '크레인', text: '벽을 뚫을 때마다 그만큼 앞으로 물자를 내릴게요, 등불 1.' },
    WALL_RULE,
    { before: 20, who: '다라', text: '협곡에 해 드는 거 처음 봐. 이십 초만 더!' },
  ],
  7: [
    { t: 3, who: '크레인', text: '마지막 밤이에요, 등불 1. 회선 전부 열어 둘게요.' },
    { t: 40, who: '모루', text: '아주 큰 것이 광산에서 올라옵니다.' },
    { before: 20, who: '다라', text: '마지막 새벽이야, 솔. 저기 빛 보여?' },
  ],
  defence: [
    { t: 2, who: '크레인', text: '관문은 세 겹, 맨 뒤가 유도탑이에요. 탑만 서 있으면 이겨요.' },
    { t: 18, who: '모루', text: '관문 하나가 뚫리면 그 줄은 버립니다.' },
    { before: 60, who: '다라', text: '능선 너머가 파래졌어. 일 분만 더!' },
  ],
  breach: [
    { t: 2, who: '크레인', text: '벽을 뚫을 때마다 앞으로 물자를 내려 줄게요.' },
    WALL_RULE,
  ],
};

export const RADIO_EVENTS = {
  bounce: { who: '크레인', text: '탄이 튕겨요. 다리나 등처럼 무른 곳을 노려요.' },
  rocketBounce: { who: '크레인', text: '로켓도 튕겨요. 무거운 폭격을 부르거나 빛나는 약점을 쏴요.' },
  eject: { who: '모루', text: '사출 확인. 게이지가 차면 기갑 낙하 코드를 입력하십시오.' },
  embark: { who: '모루', text: '다시 함께입니다. 반갑습니다, 솔.' },
  colossusArrive: { who: '크레인', text: '붉은 원은 내려찍기, 긴 띠는 광선이에요. 보이면 피해요!' },
  titanWarn: { who: '모루', text: '산이 걸어옵니다.' },
  massifArrive: { who: '크레인', text: '배 안쪽 불빛이 약점이에요. 버거우면 길만 비켜 줘요!' },
  massifDown: { who: '다라', text: '산이 무너졌어. 솔, 방금 네가 한 거야. 알아?' },
  titanLeave: { who: '모루', text: '해가 싫은 모양입니다. 쫓지 않아도 됩니다.' },
  dawn: { who: '다라', text: '해 뜬다! 남은 것만 쓸어 내고 집에 가자.' },
  baseAlert: { who: '크레인', text: '저 기지의 핵을 부수면 그쪽에서 오던 무리가 끊겨요.' },
  structureDown: { who: '다라', text: '무너졌어… 그래도 사람들은 살아 있어. 계속 싸워!' },
  truckLost: { who: '크레인', text: '한 대를 잃었어요. 나머지를 지켜요.' },
  truckSafe: { who: '다라', text: '한 대 건넜어!' },
  codeFail: { who: '모루', text: '코드가 다릅니다. 처음부터 다시.' },
  allySpawn: { who: '모루', text: '파란 표시는 아군입니다. 제 친척들이니 폭격은 피해 주십시오.' },
  allyDown: { who: '다라', text: '한 대 멈췄어. 아침에 고칠 테니까 넌 앞만 봐.' },
  resupplied: { who: '크레인', text: '보급 기지 원 안에 있으면 고쳐지고, 폭격도 빨리 차요.' },
  sentryShot: { who: '모루', text: '그쪽은 포탑에 맡기고 반대편을 보십시오.' },
  townGuns: { who: '다라', text: '여긴 사람들이 방어포를 세워 뒀어. 벅차면 그 옆에서 싸워!' }, // near a settlement that has some
  shieldUp: { who: '모루', text: '방어막 안에서는 적의 탄이 막힙니다.' },
  emp: { who: '모루', text: '기계들이 잠시 굳었습니다. 지금입니다.' },
  summon: { who: '모루', text: '큰 놈이 새끼들을 불러냅니다.' },
  picksOffer: { who: '크레인', text: '강화 장비예요. 숫자키로 하나 골라요.' },
  extractCall: { who: '크레인', text: '철수선 띄웠어요. 도착할 때까지 버텨 줘요.' },
  extractArrive: { who: '크레인', text: '착륙했어요! 탈 때까지 원 안에 있어요!' },
  extracted: { who: '크레인', text: '바로 띄울게요, 꽉 잡아요!' },
  extractFail: { who: '크레인', text: '더 붙잡아 둘 수 없었어요… 곧 다시 부를 수 있어요.' },
};

/** Where the player's side holds the gates (night 4 and the defence). */
const AT_THE_GATES = {
  dawn: { who: '다라', text: '해 떴다! 탑이 아직 서 있어.' },
  structureDown: null, // a gate: lineFall speaks
  coreDown: { who: '다라', text: '탑이 꺼졌어… 괜찮아. 너만 돌아오면 다시 세울 수 있어.' },
  pilotDown: { who: '모루', text: '회수정이 가고 있습니다. 조금만 버티십시오, 솔.' },
};
/** Where the swarm holds them (night 6 and the breakthrough). */
const AT_THE_WALLS = {
  dawn: { who: '다라', text: '해 떴어! 기지도 꺼졌고.' },
  baseAlert: { who: '크레인', text: '핵이 막으로 덮여 있어요. 둘레의 화로 셋부터 꺼요!' },
};

/** Event lines that a mission says in its own words (keys as in RADIO_EVENTS); null: nothing at all. */
export const RADIO_EVENTS_IN = {
  1: { // no rockets yet; what turns a round on this night is a nest or a thorn tower
    bounce: { who: '크레인', text: '탄이 튕겨요. 위쪽의 빛나는 곳을 쏴요.' },
  },
  4: AT_THE_GATES, defence: AT_THE_GATES,
  6: AT_THE_WALLS, breach: AT_THE_WALLS,
};

/** Lines for the first sighting of an enemy type in a mission. Types without a line get FIRST_SEEN_DEFAULT. */
export const FIRST_SEEN = {
  mite: null, // the first and most common type: no announcement
  leaper: { who: '모루', text: '도약충이 웅크리면 곧 뛰어듭니다. 옆으로 비키십시오.' },
  bomber: { who: '모루', text: '자폭충은 붉게 깜빡이면 터집니다. 멀리서 쏘십시오.' },
  flyer: { who: '크레인', text: '날벌레 떼예요. 위쪽을 봐요.' },
  reaver: { who: '모루', text: '약탈기가 연사로 쏩니다. 엄폐물 뒤로.' },
  mortar: { who: '크레인', text: '포대가 멀리서 포탄을 날려요. 먼저 부숴요.' },
  beetle: { who: '모루', text: '갑충의 껍데기는 로켓으로 깨거나, 등 쪽을 쏘십시오.' },
  spitter: { who: '모루', text: '산포기의 포탄은 붉은 원에 떨어집니다. 빠져나오십시오.' },
  charger: { who: '모루', text: '돌격기입니다. 붉은 띠가 그어지면 옆으로.' },
  brood: { who: '크레인', text: '군체예요. 가만두면 계속 새끼를 낳아요.' },
  thorn: { who: '모루', text: '가시탑입니다. 빛나는 봉오리를 쏘십시오.' },
  furnace: { who: '모루', text: '화로는 배 둘레의 불구멍이 무릅니다.' },
  mine: { who: '크레인', text: '바닥에 불씨 지뢰예요. 멀리서 쏴서 터뜨려요.' },
};
/** Fallback first-sighting line; {name} is the enemy's display name. */
export const FIRST_SEEN_DEFAULT = { who: '모루', text: '새 개체 확인. {name}입니다.' };

/**
 * Tutorial hints for night 1 (first person): shown in order, each until its condition is met.
 * Condition state: { looked, moved, shot, crit, critAt, jumped, codeOk, thrown, thrownAt, time }.
 * {strike} and {code} are the name and the arrows of TUTORIAL_STRIKE (of the first strike taken along where that is left behind).
 */
export const TUTORIAL_STRIKE = 'strafe';
export const TUTORIAL = [
  { text: '<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> 걷기 · <b>마우스</b> 둘러보기 · <b>왼쪽 클릭</b> 쏘기', done: (s) => s.looked && s.moved && s.shot },
  { text: '빛나는 <b>약한 곳</b>을 쏘세요', done: (s) => (s.crit && s.time > s.critAt + 4) || s.time > 25 },
  { text: '<kbd>Space</kbd> 점프', done: (s) => s.jumped || s.time > 32 },
  { text: '<b>방향키</b>로 {strike} 부르기 · {code}', done: (s) => s.codeOk },
  { text: '<b>왼쪽 클릭</b>으로 땅에 던지기 · <kbd>X</kbd> 취소', done: (s) => s.thrown },
  { text: '떨어질 자리에서 비키세요', done: (s) => s.time > s.thrownAt + 6 },
];

/** How to use what the mech has learned (ABILITIES), told once, at the start of the first night with it. */
export const ABILITY_HINTS = {
  rockets: '<b>오른쪽 클릭</b> 어깨 로켓',
  dash: '<kbd>Shift</kbd> 돌진 · 잠깐 무적',
  airJump: '공중에서 <kbd>Space</kbd> 한 번 더 점프',
  slam: '높이 뛰었다 내려앉아 무리 밀어내기',
  seeker: '로켓이 두꺼운 적을 스스로 찾아가요',
};

/**
 * Reactive lines for world events, picked in rotation and rate-limited by config/ui.js RADIO_RATE.
 * {side} is a compass point, {dir} the way to turn, {boss} the boss's name. `zone` lines are keyed by zone kind; most kinds have none,
 * their name on the screen is enough.
 */
export const RADIO_REACT = {
  collapse: [
    { who: '다라', text: '건물 무너진다! 비켜!' },
    { who: '모루', text: '머리 위를 조심하십시오.' },
  ],
  crush: [
    { who: '모루', text: '{boss}, 건물을 밟고 지나갑니다. 엄폐물은 오래 못 버팁니다.' },
    { who: '다라', text: '저놈이 집들을 밟고 지나가… 우리 동네를!' },
    { who: '크레인', text: '건물 뒤에 숨어 있지 마요!' },
  ],
  tankWarn: [
    { who: '모루', text: '저장 탱크 과열. 떨어지십시오!' },
    { who: '다라', text: '저거 터진다! 물러나!' },
  ],
  chainBlast: [
    { who: '다라', text: '거리 하나가 통째로 날아갔어!' },
    { who: '모루', text: '주변 무리가 함께 휩쓸렸습니다.' },
    { who: '크레인', text: '줄줄이 터지네요. 그런 거, 아주 좋아요.' },
  ],
  lightning: [
    { who: '모루', text: '땅의 붉은 표시에 낙뢰가 떨어집니다.' },
  ],
  flank: [
    { who: '모루', text: '{dir}에서 무리가 돌아 들어옵니다.' },
    { who: '크레인', text: '측면이에요! {dir}!' },
    { who: '다라', text: '{dir} 조심해, 돌아서 온다!' },
  ],
  // by mission: a night says one when its last horde sets off; free play takes the default ones in turn
  horde: {
    1: [{ who: '크레인', text: '{side}쪽이 끝에서 끝까지 신호예요! 폭격은 다 채워 놨어요!' }],
    2: [{ who: '모루', text: '{side}쪽 지평선 전체가 움직입니다. 폭격은 전부 준비됐습니다.' }],
    3: [{ who: '크레인', text: '둥지를 잃은 놈들이 한꺼번에 와요! 폭격은 다 채워 놨어요!' }],
    4: [{ who: '크레인', text: '고갯길 끝까지 전부 신호예요! 채워 둔 폭격, 관문 앞에 쏟아부어요!' }],
    5: [{ who: '다라', text: '들판이 통째로 걸어온다! 폭격 다 열렸대. 전부 써!' }],
    6: [{ who: '다라', text: '기지 잃은 놈들이 다 몰려온다! 폭격 아끼지 마!' }],
    7: [{ who: '크레인', text: '남은 놈들이 전부 와요. 등대 창고도 다 열었어요. 남기지 마요!' }],
    defence: [{ who: '모루', text: '모든 관문 앞이 신호로 메워졌습니다. 폭격은 전부 준비됐습니다.' }],
    breach: [{ who: '크레인', text: '기지를 잃은 무리가 한꺼번에 와요! 폭격은 다 채워 놨어요!' }],
    default: [
      { who: '크레인', text: '{side}쪽이 전부 무리예요! 채워 둔 폭격, 지금 써요!' },
      { who: '모루', text: '{side}쪽 끝에서 끝까지 신호입니다. 폭격은 전부 준비됐습니다.' },
      { who: '다라', text: '저 먼지 봐! 폭격 다 쏟아부어!' },
    ],
  },
  baseDown: [
    { who: '크레인', text: '그쪽은 이제 조용할 거예요.' },
    { who: '다라', text: '속이 다 시원하네. 우리 밭을 다 뒤집은 놈들이거든.' },
    { who: '모루', text: '그쪽 진동이 끊겼습니다.' },
  ],
  // one for each line, in order
  lineFall: [
    { who: '모루', text: '등대가 앞을 막아 주는 동안 물러나십시오.' },
    { who: '크레인', text: '여기도 넘겨줘요. 뒤에 하나 더 있어요!' },
    { who: '다라', text: '이제 뒤엔 유도탑뿐이야. 거기서 끝까지 버티자!' },
  ],
  lineReady: [
    { who: '크레인', text: '포탑도 기계들도 자리 잡았어요!' },
    { who: '모루', text: '마지막 관문입니다. 이제 지킬 곳은 하나입니다.' },
    { who: '다라', text: '탑을 등지고 서. 새벽까지만 버티면 돼.' },
  ],
  // one for each wall, in order
  lineBreak: [
    { who: '크레인', text: '뚫은 자리에 포탑이랑 보급을 내릴게요.' },
    { who: '다라', text: '두 겹째! 저것들이 물러나는 건 나도 처음 본다.' },
    { who: '모루', text: '마지막 벽이 열렸습니다. 남은 것은 기지입니다.' },
  ],
  coreBared: [
    { who: '크레인', text: '막이 찢어졌어요! 핵에 전부 쏟아부어요!' },
  ],
  burrow: [
    { who: '모루', text: '흙먼지가 이는 곳에서 무리가 솟습니다.' },
    { who: '크레인', text: '땅이 들썩여요. 먼지에서 떨어져요!' },
  ],
  cache: [
    { who: '다라', text: '누가 남겨 두고 갔네. 고마워요, 이름 모를 사람.' },
  ],
  zone: {
    city: [{ who: '크레인', text: '높은 건물은 폭격으로 무너뜨릴 수 있어요. 깔리지만 마요.' }],
    town: [{ who: '다라', text: '여기 사람들 다 어디 갔을까.' }],
    village: [{ who: '다라', text: '굴뚝에 연기가 안 올라. 다들 떠났나 봐.' }],
    farmstead: [{ who: '다라', text: '짐승 우리가 텅 비었어.' }],
    industrial: [{ who: '모루', text: '저장 탱크가 많습니다. 쏘면 터집니다.' }],
    ruins: [{ who: '다라', text: '예전엔 장이 서던 곳이야.' }],
    river: [{ who: '모루', text: '물속에서는 느려집니다. 다리를 쓰십시오.' }],
    field: [{ who: '다라', text: '올해는 아무도 거두지 못했네.' }],
  },
};

/**
 * Callouts of the allied machines (allyCallout events), by kind, picked in rotation and rate-limited by RADIO_RATE.callout.
 * `who: null` means the calling machine speaks under its own call sign; {ally} is that name.
 */
export const RADIO_CALLOUT = {
  contact: [
    { who: null, text: '접촉. 사격합니다.' },
    { who: null, text: '표적 다수. 고를 필요가 없습니다.' },
    { who: '다라', text: '{ally} 쪽에 놈들이 붙었어!' },
  ],
  moving: [
    { who: null, text: '자리 이동. 사선을 비워 주십시오.' },
    { who: null, text: '전진합니다.' },
  ],
  reloading: [
    { who: null, text: '재장전. 금방입니다.' },
    { who: null, text: '탄창 교체. 재촉은 사양합니다.' },
  ],
  'man down': [
    { who: null, text: '한 대 정지. 빈자리를 메웁니다.' },
    { who: '모루', text: '한 대 멈췄습니다. 이름은 제가 기억하겠습니다.' },
  ],
  thanks: [
    { who: null, text: '살았습니다. 맞는 표현이라면.' },
    { who: '다라', text: '방금 {ally} 불 깜빡인 거, 고맙다는 거야.' },
    { who: null, text: '지원 확인. 빚으로 기록합니다.' },
  ],
  'big one': [
    { who: null, text: '대형 표적. 등불 1, 부탁합니다.' },
    { who: null, text: '큽니다. 제 탄은 간지러울 겁니다.' },
  ],
};

/** The same for the machine 다라 runs by remote (allyType 'proxy'): she speaks for it. */
export const RADIO_PROXY = {
  contact: [{ who: '다라', text: '이 고물, 아직 쏠 줄은 아네.' }],
  moving: [{ who: '다라', text: '좀 옮긴다. 발이 자꾸 늦어.' }],
  reloading: [{ who: '다라', text: '장전 중. 단추가 어디 있더라… 됐다.' }],
  'man down': [{ who: '다라', text: '옆에 있던 게 멈췄어. 내가 막을게.' }],
  thanks: [{ who: '다라', text: '고마워. 이거 또 고칠 뻔했네.' }],
  'big one': [{ who: '다라', text: '큰 놈이야. 화면에 다 안 들어와!' }],
};

/** Side-objective lines; {name} is the objective's name. */
export const RADIO_SIDE = {
  sideStart: [
    { who: '크레인', text: '{name}, 할 수 있겠어요? 초록 원 안에 서 있으면 돼요.' },
    { who: '모루', text: '{name}. 여유가 있다면 들르십시오.' },
  ],
  sideDone: [
    { who: '다라', text: '해냈어!' },
    { who: '크레인', text: '잘했어요, 등불 1.' },
  ],
  sideFail: [
    { who: '모루', text: '놓쳤습니다. 신경 쓰지 말고 버티십시오.' },
  ],
};
