// The HUD in Korean: what ui/hud/ and ui/mapview.js write over the view. Functions are sentences with a slot, so that each language
// sets its own particles, plurals and word order.

export default {
  seconds: (n) => `${n}초`,
  /** Where something is for the player. */
  dir: { ahead: '정면', right: '오른쪽', left: '왼쪽', behindRight: '오른쪽 뒤', behindLeft: '왼쪽 뒤', behind: '뒤쪽' },
  /** Compass points clockwise from north: as words in a sentence, and the four on the strip. */
  points: ['북', '북동', '동', '남동', '남', '남서', '서', '북서'],
  cardinal: ['북', '동', '남', '서'],
  ally: '아군 기갑',
  map: '전체 지도',
  mapClose: '키를 떼면 닫힘',
  pause: '일시 정지',
  threat: { enemies: '적', levels: ['고요', '경계', '위험', '극심'] },

  /** How to take a base, by its size. */
  baseGuide: { small: '핵을 바로 공격', medium: '뒤로 돌아가 공격', large: '보호막을 깨고 화로 셋 파괴', fed: '바깥 화로 셋부터 파괴', brood: '핵을 바로 공격', plated: '장갑판부터 파괴' },

  health: {
    mech: ['장갑 손상', '장갑 부족', '장갑 위험'], // by stage
    pilot: ['부상', '중상', '치명상'],
  },

  status: {
    mode: { mech: '기갑 장갑', pilot: '조종사', dropping: '새 기갑 낙하 중' },
    served: '보급 중', overcharge: (s) => `과충전 ${s}초`, spares: '예비 기갑', squads: '분대 보충', respawn: (s) => `새 기갑 낙하까지 ${s}초`,
    dash: '돌진', rockets: '로켓', rocketKey: '우클릭',
  },

  /** Beside the crosshair: the main gun and the rockets, under the lines that show how far they are loaded. */
  loads: { gun: '주무기', rockets: '로켓' },

  support: {
    ammo: (percent) => `탄약 ${percent}%`, hull: (percent) => `장갑 ${percent}%`, armor: (percent) => ` · 장갑 ${percent}%`,
    kills: (n) => `처치 ${n}`, several: (name, n) => `${name} ${n}기`, allies: (n) => `아군 기갑 ${n}대`, onTheWay: '오는 중',
    comingIn: (s) => `${s}초 뒤 도착`, timeLeft: (s) => `${s}초 남음`,
  },

  goals: {
    holdOut: '동이 틀 때까지 버티기',
    /** The horde of free play and that of a night. */
    greatAssault: '대공세', lastAssault: '마지막 공세',
    prepare: (assault) => `${assault} 대비`, survive: (assault) => `${assault} 저지`,
    trains: (building) => `열차가 떠날 때까지 ${building} 방어`,
    evacuated: (n, of) => `대피 ${n} / ${of}명`,
    plant: (n, of) => `남은 설비 ${n} / ${of}`,
    works: (percent) => `요새화 ${percent}%`,
    protect: (building) => `${building} 방어`, hold: (line) => `${line} 사수`,
    nests: '둥지 파괴', signal: '구조 신호 조사',
    takeLine: (line) => `${line}에 자리 잡기`, fallBack: (line) => `${line}으로 후퇴`,
    roofFalls: '지붕 붕괴 · 표시된 곳에서 벗어나십시오', regroup: '집결지로 집합', breakWall: (wall) => `${wall} 돌파`,
    baseShield: '기지 보호막 파괴', baseFurnaces: '기지 화로 파괴', baseCore: '기지 핵 파괴',
    trucks: '장갑차 편대 호위', clearRoad: (place) => `${place}의 막힌 길 돌파`,
    /** The last night, by stage. */
    finale: { remnants: '갈대목으로 오는 잔당 저지', host: '거상 저지', flood: '끝까지 버티기', relief: '함대와 함께 소탕' },
    toWall: '성벽으로 이동', lookOut: '성벽에서 둘러보기', tryStrike: (strike) => `표시된 무리에 ${strike} 호출`,
    southward: '남쪽 집결지로 후퇴',
    holdLanding: '착륙 지점 사수', toLanding: '착륙 지점으로 이동',
    wave: (n) => `${n}번째 웨이브 저지`, waveSoon: (n) => `${n}번째 웨이브 대비`,
    liftSoon: '곧 수송선이 출발합니다', liftComing: '수송선이 오는 중', liftWaits: '큰 적을 쓰러뜨리면 수송선이 내려옵니다', toLift: '수송선 아래로 이동',
    dawn: '남은 적 처리', dawnBoss: (name) => `${name} 처치`,
    bases: '적 기지 파괴', caches: '숨은 보급품 찾기',
  },
  /** The swarm's walls, a line for each: two columns of numbers, and what one has to do. */
  walls: { gates: '남은 관문', nests: '남은 둥지', rule: '벽마다 관문 하나만 열면 통과 · 둥지는 선택' },
  panel: {
    lost: (n) => `희생 ${n}`,
    waiting: '역에 남은 주민', people: (n) => `${n}명`, dead: (n) => `사망 ${n}명`,
    main: '주 목표', sides: '보조 목표', done: '완료', failed: '실패',
    underAttack: '공격받는 중', togo: (metres) => `관문까지 ${metres}m`,
    kills: (n) => `처치 ${n}`, score: (n) => `점수 ${n}`, newRecord: '신기록', best: (n) => `최고 ${n}`,
  },

  /** Under the crosshair: the leaps a pilot in the air has left, and the call for a new mech. */
  reticle: { callMech: '기갑을 호출하십시오', mechsLeft: (n) => (n > 1 ? `예비 기갑 ${n}대 남음` : n ? '마지막 예비 기갑' : ''), noMech: '예비 기갑 없음', noMechThen: '쓰러지면 패배', thrusts: (n, of) => `Space 도약 ${'●'.repeat(n)}${'○'.repeat(of - n)}` },

  /** Labels in the world, on radar and map. */
  marks: {
    escape: '이쪽으로 대피', mech: '기갑 탑승', respawn: '새 기갑 낙하 지점',
    shield: (name, percent) => `${name} · 보호막 ${percent}%`, dome: (left, percent) => `${left} · 방어막 ${percent}%`, scutes: (name, n) => `${name} · 판 ${n}장`,
    furnacesLeft: (name, n) => `${name} · 남은 화로 ${n}`,
    firing: (name) => `${name} 사격`, sweep: '문을 훑는 광선', quake: '충격파 · 뛰어넘으십시오', blowing: (name) => `${name} 폭발`,
    side: '보조 목표', straggler: '남은 적', stragglers: (n) => `남은 적 ${n}`, fallBack: (line) => `${line}으로`, rally: '집결지', wall: '성벽', doorWaits: '문 안으로 · 지금',
    trucks: '장갑차 편대', landing: '착륙 지점', lift: '수송선', boarding: (percent) => `탑승 ${percent}%`,
    horde: '적 대군', pack: '적 무리',
    callBarrage: '여기에 포화', callHere: '여기에 던지기', weak: '약점', signal: '구조 신호', train: (percent) => `피난 열차 · ${percent}%`, tank: '폭발 임박', flank: '측면 적', burrow: '땅속 적',
  },

  /** Over the crosshair: how far a place is that fills while the player stands in it. */
  hold: {
    board: '철수선 탑승', lift: '수송선 탑승', away: '원 안으로 돌아가면 이어집니다', done: (name) => `${name} 완료`, failed: '시간 초과',
  },
  skipRide: '넘기기',
  extract: {
    call: '철수선 호출', leaving: (left) => `이륙까지 ${left}`, inbound: (left) => `철수선 도착까지 ${left}`,
    inside: '착륙 지점 안', away: (metres) => `착륙 지점까지 ${metres}m`,
  },
  /** Whom of the player's own side a strike hits, in a list. */
  own: { you: '나', ally: (n) => `아군 ${n}대`, turret: (n) => `포탑 ${n}기`, wall: '방벽' },
  throwing: {
    under: (whom) => `여기 부르면 맞음: ${whom}`,
    again: '한 번 더 누르면 부릅니다 · X 취소',
    partly: '일부는 막힘 · 좌클릭',
    onward: (far) => `${far}부터 앞으로`, range: '최대 거리', edge: '전장 끝', here: '여기에 낙하', at: (metres) => `${metres}m에 낙하`, click: '좌클릭',
  },
  picks: { title: '강화 선택', auto: (s) => `${s}초 뒤 자동 선택`, picked: '강화' },
  tray: { throw: '투척', ready: '준비', full: '한도', arrows: '방향키', cancel: '취소', strikes: '폭격' },

  /** Banners and notices. */
  events: {
    parts: (n) => `부품 +${n}`, points: (n) => `${n}점`,
    rocketsLoaded: '로켓 장전',
    armor: (n) => `장갑 +${n}`, health: (n) => `체력 +${n}`, strikesSooner: (s) => `폭격 대기 ${s}초 단축`,
    cache: '보급품 발견', cacheWith: (gain) => `보급품 · ${gain}`, medkit: '수리 키트', intel: '정보',
    positionLost: (name) => `${name} 함락`, scuteOff: (name, left) => `${name} 판 파괴 · 남은 ${left}장`, glandsLeft: (n) => `분비샘 파괴 · 남은 ${n}개`,
    squadCancelled: '분대 호출 취소', squadsFull: '소환한 분대가 한도에 찼습니다',
    strikeCancelled: '폭격 취소', strikeCancelledWhy: '안쪽에 작업자들이 있습니다', strikeCancelledStation: '역 안에 주민들이 있습니다', strikeCancelledConvoy: '주민들이 차에 타고 있습니다', strikeCancelledRoof: '지붕에 막혀 닿지 않습니다', strikeCancelledLand: '산비탈에 막혀 닿지 않습니다', strikeCancelledTied: '등대가 다른 폭격 중이라 각이 나오지 않습니다', strikeCancelledHomes: '주민들이 있는 곳입니다',
    strikeCancelledPlant: '발전 설비가 있는 곳입니다', plantLost: (name) => `${name} 파괴`, strikeCancelledPlatform: '승강장과 선로에는 폭격할 수 없습니다',
    outerWarn: (percent, dir) => `외벽 ${percent}% · ${dir}`, outerHole: (dir) => `외벽 뚫림 · ${dir}`, plantHit: (name) => `${name}에 적`, outerBroken: '바깥 방어선 붕괴', worksDone: '요새화 완료',
    strikeOverPeople: '아직 대피가 끝나지 않은 곳입니다', trainLost: '피난 열차 파괴', lineBlocked: (n) => `${n}번 선로 막힘`,
    squadFill: (left) => (left ? `새 분대 투하 · 분대 보충 ${left}회 남음` : '마지막 보충 분대 투하'), squadOut: '분대 보충 없음 · 다음 분대 준비 중',
    squadReady: (left) => (left ? `분대 준비 완료 · 분대 보충 ${left}회 남음` : '분대 준비 완료 · 바로 투하'),
    turretEnd: { spent: '탄약 소진', lost: '파괴됨', felled: '파괴됨', replaced: '교체됨', own: '내 공격에 파괴됨' },
    furnacesFirst: '화로부터 파괴하십시오', shieldFirst: '보호막부터 깨십시오', wallsFirst: '방어벽부터 돌파하십시오', fieldEdge: '전장 끝', furnacesLeft: (n) => `남은 화로 ${n}개`, baseShield: '기지 보호막', fedBy: (n) => (n === 3 ? '화로 셋이' : n > 1 ? '남은 화로들이' : '남은 화로 하나가'), shieldLoses: (share, n) => `보호막 ${share}% 감소 · 남은 화로 ${n}개`, feedCut: '화로 전부 파괴 · 보호막 회복 멈춤',
    allGates: '모든 관문', manySides: '여러 방향',
    destroyed: (name) => `${name} 격파`, collapsed: (name) => `${name} 붕괴`, building: '건물',
    newRecord: '신기록',
    extractCall: '철수선 요청', extractArrive: '철수선 도착', extracted: '철수 완료', extractFail: '철수 실패',
    eject: '조종사 사출', ejectOwn: '내 공격에 기갑 파괴', ownFire: (whom) => `내 공격에 맞음 · ${whom}`, reinforce: '새 기갑 투하', embark: '기갑 탑승',
    bossArrive: (name, n) => (n > 1 ? `${name} ${n}마리 출현` : `${name} 출현`), bossesLeft: (name, n) => `남은 ${name} ${n}마리`,
    giantHurt: (name, n, of) => `${name} 장갑판 파괴 ${n}/${of}`,
    yardFalls: '바깥 성벽 포기', innerFalls: (place, side) => `안쪽 성벽 포기 · ${place}로 · ${side}`,
    wallCracks: '방벽 균열', wallCut: '광선이 방벽을 깎는 중', wallBreaks: (side) => `방벽 붕괴 · ${side}`,
    doorFalls: (name) => `${name} 닫히는 중`, doorWaits: '문이 닫히는 중 · 적이 밑으로 새어 들어옵니다', shutOut: '수문 밖 · 문은 다시 열 수 없습니다',
    lineFall: (line) => `${line}으로 후퇴`, lineReady: '적이 다시 몰려옵니다',
    wave: (n) => `웨이브 ${n}`, waveBeaten: (n) => `웨이브 ${n} 격퇴`,
    largePack: '대규모 적 접근',
    objectiveMet: '목표 달성', raid: (base) => `${base}에서 적 출격`, allyDrop: '아군 분대 낙하', allyReturn: (n) => `총공세 생존 아군 ${n}대 낙하`, allyReserve: (n) => `등대함 예비 기갑 ${n}대 낙하`, allyTank: '수송선이 대장갑 전차를 싣고 오는 중', baseDown: (base) => `${base} 파괴`,
    roofCracks: '지붕 붕괴 · 표시된 곳에 들어가지 마십시오', lineBreak: (wall) => `${wall} 돌파`, gatesShut: (n) => `아직 닫힌 관문 ${n}개`, gateOpen: (gate) => `${gate} 열림`, shieldDown: '보호막 파괴', coreBared: '핵 노출', surge: '적의 공세가 거세집니다',
    stage: { flood: '사방에서 몰려옵니다' }, fleet: '방주 도착', fleetStrike: (name) => `${name} 사용 가능`,
    dawnNear: '동이 튼다', dawn: '동이 텄다', nightWon: '미션 완료',
    wingUp: (name) => `${name} 도착`, wingLeave: (name) => `${name} 복귀`,
    convoyWaits: '폭격이 끝날 때까지 편대 대기', convoyFlees: (n) => `폭격 표시에 걸린 장갑차 ${n}대가 피하는 중`, convoyHalt: (place) => `길이 막힘 · ${place}`, heapsLeft: (n) => `남은 더미 ${n}개`, legQuiet: '이쪽 길 확보', convoyGo: '길 확보', convoyLost: '편대 전멸',
    supplyEnd: (name) => `${name} 종료`, domeDown: '방어막 파괴', truckSafe: '장갑차 도착', truckLost: '장갑차 파괴', reinforceGain: (n, left) => `예비 기갑 +${n} · ${left}대 남음`, mechSpent: (left) => (left > 1 ? `예비 기갑 ${left}대 남음` : left ? '예비 기갑 한 대 남음' : '마지막 예비 기갑'),
  },
};
