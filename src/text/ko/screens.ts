// The menus and everything else outside a battle in Korean (ui/screens/, ui/loading.ts, ui/perf.ts, app/). Functions are sentences
// with a slot, so that each language sets its own particles, plurals and word order.

export default {
  back: '뒤로', close: '닫기', done: '확인', toTitle: '처음 화면으로', next: '계속',
  controls: '조작법', settings: '설정', drop: '출격',
  freePlay: '자유 전투', replay: '지난 밤', mainGun: '주무기', strikes: '폭격 선택', strikeLevels: '폭격 강화', difficulty: '난이도',
  pickLoadout: '무기와 폭격 고르기', noMap: '지도를 그리지 못했습니다',
  seconds: (count: string | number) => `${count}초`,
  points: (count: string | number) => `${count}점`,

  title: {
    start: '이야기 시작', resume: '이어하기', restart: '새로 시작', locked: '이야기를 끝까지 보면 열립니다', headphones: '헤드폰 권장',
    newer: (version: string) => `새 버전이 나왔습니다 (${version})`, toNewer: '바로가기',
    /** What each mode beside the story is about. */
    modes: { replay: '이야기의 밤을 골라 다시 하기', skirmish: '직접 고른 전장에서 끝없는 밤' },
  },
  credits: {
    title: '만든 사람',
    /** What stands before and after the name of the author. */
    made: ['', '이 기획하고 밸런스, 연출, 지형, 이야기 등을 어떻게 할지 결정했습니다. 스스로 계속 플레이하며 고치고, 소중한 피드백을 받아 완성했습니다. 코드는 대부분 Claude Opus 5.6으로 만들었고, OpenAI Astra 6.3도 함께 썼습니다.'],
    about: '취미로 만드는 게임이라 Titanfall 2, Helldivers 2처럼 재미있다고 느낀 것은 다 넣고 있습니다. 특히 Helldivers 2에서 큰 영감을 받았습니다.',
    unofficial: '비공식, 비상업 게임이며 위 게임들의 제작사와 관련이 없습니다.',
    newest: '최신 버전', here: (version: string) => `지금 버전은 ${version}`,
    source: '깃허브', tell: '버그나 아이디어는 이슈에 남겨 주십시오.',
    license: '라이선스', terms: (name: string) => `비상업적으로는 출처를 적고 자유롭게 쓸 수 있습니다. (${name})`,
    uses: '사용한 것', song: 'nayruslove의 허밍 녹음', notices: '전체 목록',
    thanks: '도움 주신 분들',
  },
  difficulties: { story: '적이 적고 약함', normal: '처음이라면 추천', hard: '적이 단단하고 특이한 적이 많음' },
  /** The table of controls: what each does, and how its keys are said around them. */
  keys: {
    rows: {
      look: '시점 · 조준', move: '이동', fire: '주무기', rockets: '로켓', dash: '돌진', jump: '점프', code: '폭격 코드', throw: '신호기 투척',
      cancel: '폭격 취소', map: '전체 지도', pause: '일시 정지', turnPage: '이야기 넘기기', skip: '이야기 건너뛰기',
      pick: '강화 선택 (자유 전투)', extract: '철수 요청 (자유 전투)',
    },
    mouse: '<b>마우스</b>', leftClick: '<b>좌클릭</b>', rightClick: '<b>우클릭</b>', click: '<b>클릭</b>',
    hold: (key: string) => `${key} 누르고 있기`, afterCode: (key: string) => `코드 입력 후 ${key}`,
  },
  pause: { title: '일시 정지', resume: '계속하기', restart: '이 밤 다시 시작' },
  fail: { lost: { pilot: '조종사가 쓰러졌다', dam: '댐이 무너졌다', refuge: '대피소가 뚫렸다', convoy: '편대가 전멸했다' }, own: '내가 부른 폭격에 휘말렸습니다', ownSite: '지켜야 할 곳이 내 폭격에 무너졌습니다', retry: '다시 시도', ease: '난이도를 낮춰 다시 시도' },
  ending: {
    end: '끝', opened: '다른 모드가 열렸습니다',
  },

  benchmark: {
    auto: '성능 측정', title: '성능 측정', start: '측정 시작',
    recommend: '먼저 성능을 측정하는 것을 매우 권장합니다.',
    about: '대규모 전투에서 평균 60 FPS를 목표로, CPU 성능에 맞는 적·아군 수와 GPU 성능에 맞는 그래픽 품질을 추천합니다. 대략 2 ~ 4분이 소요됩니다.',
    preparing: '측정 준비 중', measuring: '성능 측정 중', cancel: '취소', stopping: '측정을 마치는 중',
    complete: '성능 측정 결과', average: '평균 FPS', crowd: '가장 느린 4초 평균 FPS',
    trial: (round: number, settings: string) => `${round}차 측정 · ${settings}`,
    trialName: '측정 설정', recommended: '권장 설정',
    apply: '권장 설정 적용', keep: '현재 설정 유지',
    changeLater: '언제든 설정에서 바꿀 수 있습니다.',
    failed: '측정이 중단되었습니다. 설정에서 다시 시도해 주세요.',
  },

  options: {
    language: '언어', play: '조작', sensitivity: '마우스 감도', invertY: '상하 반전', fullscreen: '출격 시 전체 화면',
    screen: '화면', fov: '시야각', quality: '화질', qualities: { low: '낮음', medium: '보통', high: '높음' },
    swarm: '적과 아군 수', swarmNote: '게임이 끊기면 적과 아군 수를 줄이거나 화질을 낮추세요', reduceShake: '흔들림·깜박임 줄이기', perf: '성능 표시',
    sound: '소리', master: '전체 음량', music: '음악', weapons: '내 무기', strikes: '폭격', sfx: '그 밖의 효과음', ambience: '환경음',
    game: '게임', nextDifficulty: '다음 출격 난이도', allModes: '모든 모드 열기', teachAgain: '안내 처음부터 다시 듣기', teachesAgain: '이제 안내가 처음부터 다시 나옵니다',
  },

  story: { next: '클릭 또는 Space', stopped: '중요한 선택입니다', skip: '건너뛰기' },
  /** What the player did on the nights before, and what it brings for this one, on the screens before a mission: "deed: gain, gain" (story/consequences.ts). */
  mods: {
    deeds: { survivors: '총공세 생존 아군', reserve: '등대함 예비 기갑', trucks: (count: number) => `장갑차 ${count}대 호위`, power: '발전 단지 방어' },
    returned: (name: string, count: number) => `${name} ${count}대`,
    gains: {
      escort: (count: number) => `경기갑 ${count}대 합류`, walkers: (count: number) => `중기갑 ${count}대 합류`, townSentries: (count: number) => `갈대목 포탑 ${count}문 추가`, trucks: (count: number) => `호위할 장갑차 ${count}대`,
    },
  },

  prep: {
    ground: '전장', parts: '부품', price: (count: number) => `부품 ${count}`, short: (count: number) => `${count} 부족`, max: '최고 단계',
    shop: '정비소', abilities: '기체 능력', upgrades: '기체 보강', unlock: '폭격 해금',
    pickMore: (count: number) => `폭격 ${count}개 더 선택`,
    reset: '구매 초기화', refund: (count: number) => `부품 ${count} 돌려받기`, nothingBought: '구매한 항목 없음',
  },
  cards: {
    damage: '데미지', area: '범위', ap: '관통', stay: '지속', wait: '대기시간',
    hit: '한 발 피해', dps: '지속 화력', range: '사거리',
    story: '이야기', closed: '오늘 밤 사용 불가', refunded: (count: number) => `부품 ${count} 반환됨`,
    equipped: '장착됨',
    armor: '적 장갑',
  },
  free: {
    options: { biome: '지역', settlement: '강하 지점 주변', size: '크기', weather: '날씨', time: '시간' },
    seed: '시드', newSeed: '새 시드', reroll: '새로 뽑기', code: '시드 코드', copyCode: '코드 복사', copied: '시드 코드를 복사했습니다',
    unnamed: '이름 없는 땅', impossible: '이 조합으로는 지도를 만들 수 없습니다',
  },
  map: {
    nest: '둥지', drawing: '지도를 그리는 중…', sealedGate: '봉쇄된 관문', gate: '관문', way: '적 진격로', homes: '주택·상가', blocks: '아파트·빌딩', industry: '공장·창고',
    explosive: '폭발물', water: '물', trees: '나무', start: '시작 지점', protect: '방어 목표',
  },

  results: {
    title: '작전 결과', won: '성공', half: '절반의 성공', extracted: '철수 성공', endless: '끝없는 밤',
    /** What the battle was about. */
    evacuated: '대피시킨 주민', leftBehind: '역에 남은 주민',
    survived: '버틴 시간', building: '지킨 건물', buildingLost: '지키던 건물', collapsed: '무너짐', nests: '부순 둥지', lines: '지킨 방어선',
    walls: '돌파한 방어벽', base: '대규모 기지', baseStands: '남음', baseDown: '파괴', trucks: '도착한 장갑차', boss: '산괴와 거상', bossDown: '격파',
    score: '점수', newRecord: '새 기록', previous: '이전 기록', best: '최고 기록', wave: '도달한 웨이브', kills: '처치', gained: '얻은 부품',
    fight: '전투 기록', time: '걸린 시간', strikes: '호출한 폭격', byStrikes: '폭격으로 처치', byTurrets: '포탑이 처치', byAllies: '아군이 처치', byEscorts: '비행 엄호가 처치',
    lostAllies: '잃은 아군', machines: (count: string | number) => `${count}대`, people: '희생자', persons: (count: number | string) => `${count.toLocaleString()}명`, ejects: '사출', times: (count: string | number) => `${count}번`, wrecked: '부순 건물', caches: '찾은 보급품',
    ledger: '부품 내역', copy: '복사', samePlace: '같은 곳에서 다시 하기', setup: '설정 바꾸기',
  },

  lock: '클릭해서 조종석에 앉기',
  loading: {
    failed: '강하를 준비하지 못했습니다', back: '돌아가기', drop: '클릭해서 강하',
    landing: '강하', // beside its mark on the drawing
    why: '전장을 불러오다가 문제가 생겼습니다. 다시 시도해도 같으면 페이지를 새로 고치거나, 설정에서 화질을 바꾸십시오.',
    again: '다시 준비하는 중', redraw: '전장을 다시 그리는 중',
    phases: {
      map: '지형을 만드는 중', textures: '질감을 입히는 중', terrain: '땅과 물을 채우는 중', sky: '하늘과 날씨를 준비하는 중',
      props: '건물과 숲을 세우는 중', units: '병력을 배치하는 중', shaders: '빛과 폭발 효과를 준비하는 중', sounds: '소리를 준비하는 중',
    },
  },

  app: {
    newStrike: (name: string) => `새 폭격: ${name}`,
    noWebgl: '이 브라우저나 그래픽 장치에서는 3D 화면(WebGL2)을 켤 수 없습니다. 최신 Chrome, Edge, Firefox에서 하드웨어 가속을 켜고 다시 여십시오.',
  },

  /** The performance display and its text report. */
  perf: {
    copy: '성능 기록 복사', copied: '성능 기록을 복사했습니다', byHand: '아래 글을 직접 복사하십시오', record: '성능 기록',
    title: '잿빛 밤 성능 기록', version: '버전', quality: '화질', place: '장소', menu: '메뉴',
    browser: '브라우저', resolution: '해상도', screen: '화면', screenScale: '화면 배율', last: (seconds: string | number) => `최근 ${seconds}초`,
    frame: '프레임', average: '평균', most: '최대', gpuTime: 'GPU 시간', unknown: '알 수 없음', draw: '그리기', calls: (count: string | number) => `${count}번`,
    triangles: '삼각형', shaders: (count: number) => `셰이더 ${count}개`, failedShaders: '실패한 셰이더',
    hitches: '끊김', noHitches: '없음', hitchCount: (count: number, ms: string | number) => `${count}번 · 가장 길게 ${ms}ms`,
    loading: '불러오기', noLoading: '기록 없음', stall: (ms: string | number) => `가장 긴 멈춤 ${ms}ms`,
    sections: { sim: '계산', render: '그리기 준비', ui: '화면 표시', audio: '소리' },
    /** What a hitch is put down to, by the event before it. */
    notes: {
      explosion: '폭발', beacon: '신호기', jet: '비행기', rail: '궤도 포격', emp: '전자기 폭발', field: '장판', collapse: '건물 붕괴',
      wave: '적 무리', assault: '적 대공세', bossArrive: '거대 개체 등장', summon: '적 소환', extractArrive: '철수선 도착', embark: '기갑 탑승', eject: '사출',
      truckLost: '장갑차 폭발', structureDown: '건물 파괴', lineFall: '방어선 후퇴', lineBreak: '방어벽 돌파', gateOpen: '관문 붕괴', furnaceDown: '동력로 폭발', coreBared: '기지 막 걷힘', shieldDown: '기지 보호막 파괴',
      picksOffer: '강화 선택', pack: '적 무리', raid: '기지 습격', baseAlert: '기지 발견', baseDown: '기지 파괴', dawn: '동틀 녘',
      titanWarn: '산괴 예고', volley: '산괴 포격', giantHurt: '산괴 장갑판 파괴',
    },
  },
};
