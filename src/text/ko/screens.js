// The menus and everything else outside a battle in Korean (ui/screens/, ui/loading.js, ui/perf.js, app/). Functions are sentences
// with a slot, so that each language sets its own particles, plurals and word order.

export default {
  back: '뒤로', close: '닫기', done: '확인', toTitle: '처음 화면으로', next: '계속',
  controls: '조작법', settings: '설정', drop: '출격',
  freePlay: '자유 전투', replay: '지난 밤', mainGun: '주무기', strikes: '폭격 선택', strikeLevels: '폭격 강화', difficulty: '난이도',
  pickLoadout: '무기와 폭격 고르기', noMap: '지도를 그리지 못했어요',
  seconds: (n) => `${n}초`,
  points: (n) => `${n}점`,

  title: {
    start: '이야기 시작', resume: '이어하기', restart: '새로 시작', locked: '이야기를 끝까지 보면 열려요', headphones: '헤드폰 권장',
    /** What each mode beside the story is about. */
    modes: { defence: '새벽까지 관문 지키기', breach: '적 방어벽 셋 돌파하기', replay: '이야기의 밤을 골라 다시 하기', skirmish: '직접 고른 전장에서 끝없는 밤' },
  },
  difficulties: { story: '적이 적고 약해요', normal: '처음이라면 추천해요', hard: '적이 많고 강해요' },
  /** The table of controls: what each does, and how its keys are said around them. */
  keys: {
    rows: {
      look: '시점 · 조준', move: '이동', fire: '주무기', rockets: '로켓', dash: '돌진', jump: '점프', code: '폭격 코드', throw: '신호기 투척',
      cancel: '폭격 취소', map: '전체 지도', pause: '일시 정지', turnPage: '이야기 넘기기', skip: '이야기 건너뛰기',
      pick: '강화 선택 (자유 전투)', extract: '철수 요청 (자유 전투)',
    },
    mouse: '<b>마우스</b>', leftClick: '<b>좌클릭</b>', rightClick: '<b>우클릭</b>', click: '<b>클릭</b>',
    hold: (key) => `${key} 누르고 있기`, afterCode: (key) => `코드 입력 후 ${key}`,
  },
  pause: { title: '일시 정지', resume: '계속하기', restart: '이 밤 다시 시작' },
  fail: { title: '조종사가 쓰러졌다', retry: '다시 시도', ease: '난이도를 낮춰 다시 시도' },
  ending: {
    end: '끝', names: { purge: '정화', lullaby: '자장가', refuse: '떠나는 길' }, one: '세 가지 결말 중 하나예요', opened: '다른 모드가 열렸어요',
  },

  options: {
    language: '언어', play: '조작', sensitivity: '마우스 감도', invertY: '상하 반전', fullscreen: '출격 시 전체 화면',
    screen: '화면', fov: '시야각', quality: '화질', qualities: { low: '낮음', medium: '보통', high: '높음' },
    swarm: '적 물량', swarmNote: '렉이 걸리면 적 물량이나 화질을 낮춰 보세요', reduceShake: '흔들림·깜박임 줄이기', perf: '성능 표시',
    sound: '소리', master: '전체 음량', music: '음악', weapons: '내 무기', strikes: '폭격', sfx: '그 밖의 효과음', ambience: '환경음',
    game: '게임', nextDifficulty: '다음 출격 난이도', allModes: '모든 모드 열기',
  },

  story: { next: '클릭 또는 Space', stopped: '중요한 선택이에요', skip: '건너뛰기' },
  /** What the story changed for a night, on the preparation screen. */
  mods: {
    clinic: '방어 목표: 진료소', generator: '방어 목표: 발전소', trucks: (n) => `피난 차량 ${n}대`, townSentries: '마을 방어포 2문 지원',
    pilot: '진통 패치: 조종사 체력과 회복 증가', cooldown: '중계탑 수리: 폭격 대기시간 감소', boss: '자장가: 산괴와 거상 약화',
    frontGate: '앞선 관문 사수: 적 수 감소', earlyBridge: '피난로 확보: 적 수 감소', escort: (n) => `선두 경기갑 ${n}대`,
    salvaged: (n) => `수리한 경기갑 ${n}대 합류`, walkers: '파수꾼 1대 합류', proxy: '다라의 원격 기갑 합류',
  },

  prep: {
    title: '출격 준비', ground: '전장', parts: '부품', price: (n) => `부품 ${n}`, short: (n) => `${n} 부족`, max: '최고 단계',
    shop: '정비소', abilities: '기체 능력', upgrades: '기체 보강', unlock: '폭격 해금',
    reset: '구매 초기화', refund: (n) => `부품 ${n} 돌려받기`, nothingBought: '산 것이 없어요',
  },
  cards: {
    damage: '피해', area: '범위', ap: '관통', stay: '지속', wait: '대기', rate: '연사', hit: '한 발 피해', range: '사거리',
    mag: '탄창', noMag: '장전 없이 계속 발사', magOf: (rounds, s) => `${rounds}발 쏟고 ${s}초 장전`,
    none: (meter) => `${meter} 없음`, weak: '약점', story: '이야기',
    unlocked: '신규', equipped: '장착됨', opensAt: (night) => `${night}에 열려요`, needs: (ability) => `${ability} 필요`,
    armor: '적 장갑', armorRule: (percent) => `관통이 장갑과 같으면 피해 ${percent}%, 낮으면 튕겨 나가요`,
  },
  free: {
    options: { biome: '지역', settlement: '정착지', size: '크기', weather: '날씨', time: '시간' },
    seed: '시드', newSeed: '새 시드', reroll: '새로 뽑기', code: '시드 코드', copyCode: '코드 복사', copied: '시드 코드를 복사했어요',
    unnamed: '이름 없는 땅', impossible: '이 조합으로는 지도를 만들 수 없어요',
  },
  map: {
    drawing: '지도를 그리는 중…', sealedGate: '봉쇄된 관문', gate: '관문', way: '적 진격로', homes: '주택·상가', blocks: '아파트·빌딩', industry: '공장·창고',
    explosive: '폭발물', water: '물', trees: '나무', start: '시작 지점', protect: '방어 목표',
  },

  results: {
    title: '작전 결과', won: '성공', half: '절반의 성공', lost: '실패', extracted: '철수 성공', endless: '끝없는 밤',
    /** What the battle was about. */
    survived: '버틴 시간', building: '지킨 건물', buildingLost: '지키던 건물', collapsed: '무너짐', nests: '부순 둥지', lines: '지킨 방어선',
    walls: '돌파한 방어벽', base: '대규모 기지', baseStands: '남음', baseDown: '파괴', trucks: '건넌 차량', boss: '산괴와 거상', bossDown: '격파',
    score: '점수', newRecord: '새 기록', previous: '이전 기록', best: '최고 기록', wave: '도달한 웨이브', kills: '처치', gained: '얻은 부품',
    fight: '전투 기록', time: '걸린 시간', strikes: '호출한 폭격', byStrikes: '폭격으로 처치', byTurrets: '포탑이 처치', byAllies: '아군이 처치', byEscorts: '비행 엄호가 처치',
    lostAllies: '잃은 아군', machines: (n) => `${n}대`, ejects: '사출', times: (n) => `${n}번`, wrecked: '부순 건물', caches: '찾은 보급품',
    ledger: '부품 내역', copy: '복사', again: '다시 도전하기', samePlace: '같은 곳에서 다시 하기', setup: '설정 바꾸기',
  },
  /** What a record of the two walled battles calls their walls. */
  walls: { defence: '방어선', breach: '방어벽' },

  lock: '클릭해서 조종석에 앉기',
  loading: {
    title: '강하 준비', preparing: '강하 준비 중', ready: '준비 완료', drop: '클릭하면 강하해요', failed: '강하를 준비하지 못했어요', back: '돌아가기',
    why: '전장을 불러오다가 문제가 생겼어요. 다시 시도해도 같으면 페이지를 새로 고치거나, 설정에서 화질을 바꿔 보세요.',
    again: '다시 준비하는 중', redraw: '전장을 다시 그리고 있어요',
    phases: {
      map: '지형을 만드는 중', textures: '질감을 입히는 중', terrain: '땅과 물을 채우는 중', sky: '하늘과 날씨를 준비하는 중',
      props: '건물과 숲을 세우는 중', units: '병력을 배치하는 중', shaders: '빛과 폭발 효과를 준비하는 중', sounds: '소리를 준비하는 중',
    },
    tips: [
      '붉은 표시가 다 차기 전에 벗어나세요.',
      '조준 표시가 호박색으로 바뀌면 약점을 맞힌 거예요.',
      '탄이 튕기면 뒤쪽이나 빛나는 곳을 노리세요.',
      '중장갑 적은 로켓으로 부수세요.',
      '산괴는 총으로 잡기 어려워요. 폭격을 모아 두세요.',
      '돌진하는 동안은 잠깐 무적이에요.',
      '폭격 코드는 걷고 쏘면서도 입력할 수 있어요.',
      '신호기는 적이 닿기 전에 멀리 던지세요.',
      '연료 탱크를 쏘면 크게 터져요.',
      '기갑을 잃어도 버티면 다시 부를 수 있어요.',
      '보급 기지의 원 안에 있으면 장갑이 수리돼요.',
      '마을 방어포 곁에서 싸우면 수월해요.',
      '마을 안쪽에는 보급 상자가 숨어 있어요.',
      '주황색 막 너머의 화로를 부수면 막이 꺼져요.',
      '레이더 가장자리의 표시는 다음 적이 오는 방향이에요.',
      '적 기지와 보조 목표는 부품을 많이 줘요.',
    ],
  },

  app: {
    newStrike: (name) => `새 폭격: ${name}`,
    noWebgl: '이 브라우저나 그래픽 장치에서는 3D 화면(WebGL2)을 켤 수 없어요. 최신 Chrome, Edge, Firefox에서 하드웨어 가속을 켜고 다시 열어 주세요.',
  },

  /** The performance display and its text report. */
  perf: {
    copy: '성능 기록 복사', copied: '성능 기록을 복사했어요', byHand: '아래 글을 직접 복사해 주세요', record: '성능 기록',
    title: '잿빛 밤 성능 기록', version: '버전', quality: '화질', place: '장소', menu: '메뉴',
    browser: '브라우저', resolution: '해상도', scale: '배율', screen: '화면', screenScale: '화면 배율', last: (s) => `최근 ${s}초`,
    frame: '프레임', average: '평균', most: '최대', gpuTime: 'GPU 시간', unknown: '알 수 없음', draw: '그리기', calls: (n) => `${n}번`,
    triangles: '삼각형', shaders: (n) => `셰이더 ${n}개`, failedShaders: '실패한 셰이더',
    hitches: '끊김', noHitches: '없음', hitchCount: (n, ms) => `${n}번 · 가장 길게 ${ms}ms`,
    loading: '불러오기', noLoading: '기록 없음', stall: (ms) => `가장 긴 멈춤 ${ms}ms`,
    sections: { sim: '계산', render: '그리기 준비', ui: '화면 표시', audio: '소리' },
    /** What a hitch is put down to, by the event before it. */
    notes: {
      explosion: '폭발', beacon: '신호기', jet: '비행기', rail: '궤도 포격', emp: '전자기 폭발', field: '장판', collapse: '건물 붕괴',
      wave: '적 무리', assault: '적 대공세', bossArrive: '거대 개체 등장', summon: '적 소환', extractArrive: '철수선 도착', embark: '기갑 탑승', eject: '사출',
      truckLost: '차량 폭발', structureDown: '건물 파괴', lineFall: '방어선 후퇴', lineBreak: '방어벽 돌파', gateOpen: '관문 붕괴', furnaceDown: '화로 폭발', coreBared: '기지 막 걷힘', shieldDown: '기지 보호막 파괴',
      lightning: '번개', picksOffer: '강화 선택', pack: '적 무리', raid: '기지 습격', baseAlert: '기지 발견', baseDown: '기지 파괴', dawn: '동틀 녘',
      titanWarn: '산괴 예고', volley: '산괴 포격', giantHurt: '산괴 장갑판 파괴',
    },
  },
};
