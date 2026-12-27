// The names and descriptions of the things in config/, Korean, at the places where each thing stands in its constant (see worded()),
// and the names worldgen makes up.

export default {
  title: '잿빛 밤',

  enemies: {
    mite: { name: '진드기' }, leaper: { name: '도약충' }, beetle: { name: '갑충' }, spitter: { name: '포격충' }, bomber: { name: '자폭충' },
    charger: { name: '돌격충' }, flyer: { name: '날벌레' }, reaver: { name: '약탈기' }, mortar: { name: '포대' }, brood: { name: '모체' },
    nest: { name: '둥지' }, thorn: { name: '가시탑' }, furnace: { name: '화로' }, mine: { name: '불씨 지뢰' }, colossus: { name: '거상' }, massif: { name: '산괴' },
  },
  allies: {
    trooper: { name: '경기갑' }, launcher: { name: '포격 기갑' }, walker: { name: '파수꾼' }, tank: { name: '대장갑 전차' }, proxy: { name: '다라의 원격 기갑' },
  },
  /** Call signs of the squad's machines, in the order they arrive. */
  callSigns: ['쐐기', '망치', '집게', '톱니', '나사', '지레', '풀무', '숫돌', '도르래', '부싯돌', '화덕', '징', '꺾쇠', '굴대', '받침', '빗장'],

  abilities: {
    rockets: { name: '어깨 로켓', key: '우클릭', desc: '중장갑을 부수는 일제 사격' },
    dash: { name: '돌진', key: 'Shift', desc: '잠깐 무적, 작은 적은 들이받아 밀쳐 냄' },
    airJump: { name: '공중 분사', key: '공중에서 Space', desc: '공중에서 한 번 더 뛰어 지뢰밭과 지붕을 넘음' },
    slam: { name: '충격 착지', key: '착지할 때', desc: '주변 적을 밀쳐 내고 지뢰를 터뜨림' },
    seeker: { name: '유도 로켓', key: '우클릭', desc: '로켓이 중장갑 적을 스스로 추적' },
  },
  weapons: {
    gatling: { name: '개틀링', role: '범용', desc: '연사가 빠르지만 중장갑에는 튕김' },
    incendiary: { name: '소이탄', role: '번지는 불', desc: '불이 무리 사이로 번지지만 중장갑에는 약함' },
    scatter: { name: '산탄포', role: '근접 제압', desc: '네 발을 몰아 쏴서 달려드는 무리를 날려 버림' },
    piercing: { name: '관통탄', role: '일렬 관통', desc: '연달아 꿰뚫어 일렬로 선 적에 강하고 흩어진 적에 약함' },
    autocannon: { name: '기관포', role: '장갑 파괴', desc: '포탄을 쏟아부어 갑충도 뚫고 주변까지 터뜨림' },
  },
  upgrades: {
    armor: { name: '장갑 보강', desc: '최대 장갑 +15%' },
    cannon: { name: '포신 교체', desc: '주무기 피해 +15%' },
    uplink: { name: '궤도 통신 강화', desc: '폭격 대기시간 -6%' },
    rockets: { name: '로켓 급속 장전', desc: (now, next) => `어깨 로켓 재장전 ${next ? `${now}초 → ${next}초` : `${now}초`}` },
    pilot: { name: '탈출 장비', desc: '조종사 체력 +25%, 재호출 시간 -15%' },
    walls: { name: '마을 방벽', desc: '방어 건물 내구도 +25%' },
  },
  perks: {
    cannon: { name: '강화 포신', desc: '주무기 피해 +15%' },
    feeder: { name: '고속 급탄기', desc: '주무기 연사와 장전 속도 +12%' },
    rockets: { name: '로켓 포드 증설', desc: '로켓 +2발' },
    uplink: { name: '궤도 우선권', desc: '폭격 대기시간 -7%' },
    plating: { name: '추가 장갑판', desc: '최대 장갑 +15%, 즉시 수리' },
    squad: { name: '경기갑 증편', desc: '경기갑 6대 합류, 기갑 분대 +5대' },
    servo: { name: '구동계 강화', desc: '이동 속도 +8%, 돌진 대기시간 -20%' },
    scope: { name: '정밀 조준기', desc: '약점 피해 +35%' },
    reserve: { name: '예비 기갑', desc: '증원 +1' },
  },

  jobs: {
    sweep: { name: '소탕' }, hold: { name: '길목 차단' }, hunt: { name: '대형 격파' }, control: { name: '제압' }, support: { name: '지원' },
  },
  strikes: {
    strafe: { name: '기총 소사', role: '경장갑 소탕', desc: '던진 방향으로 세 번 훑어 경장갑 적만 쓸어버려요', weak: '중장갑' },
    cluster: { name: '집속탄', role: '밀집 소탕', desc: '하늘에서 터져 둘레를 네 차례 한꺼번에 쓸어버려요', weak: '중장갑' },
    barrage: { name: '포화', role: '광역 포격', desc: '떨어진 곳 둘레에 포탄을 쏟아부어요' },
    napalm: { name: '네이팜', role: '불바다', desc: '소이탄을 쏟아부어 넓은 땅을 불태워요', weak: '돌격충' },
    sentry: { name: '개틀링 포탑', role: '연사 포탑', desc: '한자리에서 쉬지 않고 쏴요', weak: '중장갑' },
    shield: { name: '방어막', role: '포격 방어', desc: '탄과 포격을 막고 안쪽 기갑의 피해를 반으로 줄여요', weak: '걸어 들어오는 적' },
    airstrike: { name: '폭격기', role: '장갑 파괴', desc: '던진 방향으로 날며 대형 폭탄을 줄지어 떨어뜨려요', weak: '흩어진 적' },
    railgun: { name: '레일포', role: '대형 저격', desc: '가장 큰 적을 자동으로 쫓아 세 발을 연달아 꽂아요', weak: '적 무리' },
    rocketSentry: { name: '로켓 포탑', role: '대장갑 포탑', desc: '중장갑 적부터 골라 로켓을 쏴요', weak: '작은 적' },
    sunlance: { name: '태양창', role: '궤도 광선', desc: '거대한 적을 스스로 쫓아가며 녹여요. 없으면 조준점을 따라가요', weak: '흩어진 적' },
    emp: { name: '전자기탄', role: '장시간 마비', desc: '적과 가시탑을 오래 멈추고 날벌레를 떨어뜨려요', weak: '거상' },
    stasis: { name: '정지장', role: '장시간 둔화', desc: '안에 들어온 적이 아주 느려져요' },
    resonance: { name: '공명', role: '장갑 약화', desc: '적의 장갑이 얇아져 약한 무기도 뚫고 들어가요' },
    resupply: { name: '보급 기지', role: '수리·충전', desc: '원 안에 있으면 수리되고 충전이 빨라져요' },
    squad: { name: '기갑 분대', role: '아군 합류', desc: '기갑 부대가 한꺼번에 내려와 함께 싸워요', weak: '대형 적' },
    wing: { name: '비행 엄호', role: '근접 엄호', desc: '비행기 편대가 곁을 따라다니며 쏴요', weak: '중장갑' },
    mechdrop: { name: '기갑 낙하', role: '새 기체', desc: '사출된 뒤 게이지가 차면 부를 수 있어요' },
  },
  /** What a level of a strike's upgrade adds, by the trait it changes (STRIKE_GROWTH). */
  growth: {
    wait: (step) => `대기 ${step}`, area: (step) => `범위 ${step}`, rows: (step) => `폭탄 ${step}줄`, life: (step) => `지속 ${step}`, power: (step) => `화력 ${step}`,
    radius: (step) => `반경 ${step}`, squad: (step) => `기갑 ${step}대`, craft: ([craft, life]) => `비행기 ${craft}대, 지속 ${life}초`,
  },

  structures: {
    generator: { name: '발전소' }, clinic: { name: '진료소' }, relay: { name: '중계탑' }, truck: { name: '피난 차량' }, core: { name: '군체 핵' },
  },
  townGun: { name: '방어포' },
  /** Where the guns stand that a town sets up at the player's start. */
  town: '마을',
  defence: {
    lines: [
      { name: '1차 방어선', gates: [{ name: '서쪽 관문' }, { name: '중앙 관문' }, { name: '동쪽 관문' }] },
      { name: '2차 방어선', gates: [{ name: '서쪽 관문' }, { name: '동쪽 관문' }] },
      { name: '최후 방어선', gates: [{ name: '마지막 관문' }] },
    ],
    core: { name: '유도탑' },
    turrets: { gun: { name: '방어선 포탑' }, rocket: { name: '방어선 로켓 포탑' } },
  },
  breach: {
    lines: [
      { name: '바깥 방어벽', gates: [{ name: '지뢰밭 관문' }, { name: '가시탑 관문' }, { name: '포대 관문' }] },
      { name: '가운데 방어벽', gates: [{ name: '가시탑과 포대 관문' }, { name: '지뢰밭과 포대 관문' }] },
      { name: '안쪽 방어벽', gates: [{ name: '마지막 관문' }] },
    ],
  },
  bases: {
    small: { label: '소규모 기지' }, medium: { label: '중규모 기지' }, large: { label: '대규모 기지' },
  },
  /** A base on the map, by its size and where it lies (0..3: north, south, east, west). */
  baseName(size, side) { return `${['북쪽', '남쪽', '동쪽', '서쪽'][side]} ${this.bases[size].label}`; },

  missions: {
    1: { title: '첫째 밤 · 착륙지', brief: '날이 밝을 때까지 착륙지를 지키세요.' },
    2: { title: '둘째 밤 · 지켜야 할 것', brief: '동이 틀 때까지 건물을 지키세요.' },
    3: { title: '셋째 밤 · 둥지', brief: '둥지 세 곳을 파괴하세요.' },
    4: { title: '넷째 밤 · 세 관문', brief: '동이 틀 때까지 유도탑을 지키세요. 관문이 뚫리면 다음 방어선으로 물러나세요.' },
    5: { title: '다섯째 밤 · 다리', brief: '다리를 다 건널 때까지 피난 차량을 지키세요.' },
    6: { title: '여섯째 밤 · 돌파', brief: '방어벽 세 겹을 돌파하고 대규모 기지를 파괴하세요. 앞을 막는 기지를 부수면 몰려오는 적이 줄어요.' },
    7: { title: '마지막 밤 · 잿빛 새벽', brief: '산괴와 거상 떼를 쓰러뜨리세요.' },
    skirmish: { title: '자유 전투 · 끝없는 밤', brief: '증원이 바닥날 때까지 버티세요.' },
    defence: { title: '방어선 사수', brief: '동이 틀 때까지 유도탑을 지키세요. 관문이 뚫리면 다음 방어선으로 물러나세요.' },
    breach: { title: '방어벽 돌파', brief: '관문 뒤 화로 두 개를 부수면 그 관문이 열려요. 앞을 막는 기지를 부수면 몰려오는 적이 줄어요. 세 겹 너머가 대규모 기지예요.' },
  },
  difficulty: { story: { label: '쉬움' }, normal: { label: '보통' }, hard: { label: '어려움' } },
  sides: {
    survivors: { name: '멈춘 경기갑 재가동', reward: { name: '경기갑 합류', some: '경기갑 {n}대 합류', none: '예비 기갑 확보' } },
    beacon: { name: '방공 표지등 복구', reward: { name: '무료 포화 지원', none: '폭격 대기시간 단축' } },
    cache: { name: '자료 회수', reward: { name: '부품 +40' } },
  },
  salvage: {
    night: '생존 보상', kills: '파괴한 적', caches: '보급 상자', sides: '보조 목표', bases: '파괴한 적 기지', giant: '산괴 격파',
  },

  /** The maps of the nights; those of free play are named by what stands on them. */
  maps: {
    nights: {
      1: { name: '착륙지' }, 2: { name: '갈대목 마을' }, 3: { name: '붉은 협곡' }, 5: { name: '흐린 강 다리' }, 7: { name: '광산 입구' },
    },
    defence: { name: '세 관문 고개' },
    breach: { name: '잿불 협곡' },
  },
  biomes: {
    ashplain: '잿빛 평원', township: '소도시', badlands: '황무지 협곡', farmland: '들녘', industrial: '공업 지대', metro: '대도시', frost: '설원', hive: '벌레 소굴',
  },
  zones: {
    outpost: '전초기지', village: '마을', town: '읍내', city: '도시', industrial: '공업 지대', farmstead: '농가', mining: '광산촌',
    ruins: '폐허', forest: '숲', lake: '호수', river: '강', field: '들판', canyon: '협곡', hill: '언덕', wasteland: '황무지',
  },
  /** The choices of free play: {option: {value: word}}; the ground is one of biomes. */
  skirmish: {
    random: '무작위',
    settlement: { village: '마을', farmstead: '농장', town: '소도시', city: '도시', industrial: '공단', outpost: '전초기지', mining: '광산', ruins: '폐허' },
    size: { small: '좁게', medium: '보통', large: '넓게' },
    weather: { clear: '맑음', ash: '잿비', rain: '비', snow: '눈', fog: '안개', storm: '폭풍' },
    time: { dusk: '해 질 녘', night: '한밤', predawn: '새벽녘' },
  },
  /**
   * Place names: a root and an ending by kind of place. Every language has as many of each, so that a seed gives the same map in all.
   */
  places: {
    roots: ['갈대', '솔', '버들', '은빛', '돌', '잿', '바람', '달', '노을', '검은', '붉은', '흰', '새', '옛', '물', '모래', '쇠', '구름',
      '안개', '별', '느티', '참나무', '밤', '숯', '서리', '늪', '여울', '무쇠', '황토', '외', '고요', '까치', '수리', '두루', '한', '살구',
      '배나무', '방울', '푸른', '잿빛', '등불', '가람', '들메', '너울', '진달래', '억새', '자작', '갯', '먹', '곰'],
    endings: {
      village: ['골', '말', '마을', '목', '실', '뜸', '터'], farmstead: ['농장', '목장', '농원', '과수원'], town: ['읍', '장터', '나루', '읍내'],
      city: ['시', '도심', '신시가지'], industrial: ['공단', '제련소', '정유소', '공업지구', '화학단지'], outpost: ['기지', '초소', '전초기지', '관측소'],
      mining: ['광산', '갱도', '채석장'], ruins: ['옛터', '폐허', '빈터'], forest: ['숲', '수풀', '솔숲', '덤불숲'], lake: ['호수', '못', '저수지'],
      river: ['강', '천', '내'], field: ['들', '벌', '밭'], canyon: ['협곡', '골짜기', '계곡'], hill: ['언덕', '고개', '봉', '등성이'],
      wasteland: ['벌판', '황무지', '잿벌'],
    },
    research: '연구기지', // the ending of an outpost in the snow
    /** An ending of one syllable joins the root, a longer one stands apart. */
    join: (root, ending) => (ending.length === 1 ? root + ending : `${root} ${ending}`),
    map: (place, biome) => `${place} ${biome}`,
  },
};
