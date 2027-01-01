// The HUD in Korean: what ui/hud/ and ui/mapview.ts write over the view. Functions are sentences with a slot, so that each language
// sets its own particles, plurals and word order.

export default {
  seconds: (count: string | number) => `${count}초`,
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
  baseGuide: { small: '핵을 바로 공격', medium: '장갑판부터 파괴', mother: '두꺼운 장갑판부터 파괴', large: '바깥 동력로 셋부터 파괴', brood: '핵을 바로 공격', plated: '장갑판부터 파괴' },

  health: {
    mech: ['장갑 손상', '장갑 부족', '장갑 위험'], // by stage
    pilot: ['부상', '중상', '치명상'],
  },

  status: {
    rocketBoost: (seconds: number, cut: number) => `로켓 재장전 -${cut}% · ${seconds}초`,
    invulnerable: (seconds: number, bonus: number) => `무적 · 이동 속도 +${bonus}% · ${seconds}초`,
    mode: { mech: '기갑 장갑', pilot: '조종사', dropping: '새 기갑 낙하 중' },
    served: '보급 중', overcharge: (seconds: string | number) => `빠른 재장전 ${seconds}초`, spares: '예비 기갑', squads: '분대 보충', respawn: (seconds: string | number) => `새 기갑 낙하까지 ${seconds}초`,
    dash: '돌진', rockets: '로켓', rocketKey: '우클릭',
  },

  /** Beside the crosshair: the main gun and the rockets, under the lines that show how far they are loaded. */
  loads: { gun: '주무기', rockets: '로켓' },

  support: {
    ammo: (percent: number) => `탄약 ${percent}%`, hull: (percent: number) => `장갑 ${percent}%`, armor: (percent: number) => ` · 장갑 ${percent}%`,
    kills: (count: number) => `처치 ${count}`, several: (name: string, count: number) => `${name} ${count}기`, allies: (count: number) => `아군 기갑 ${count}대`,
    comingIn: (seconds: string | number) => `${seconds}초 뒤 도착`, timeLeft: (seconds: string | number) => `${seconds}초 남음`,
  },

  goals: {
    holdOut: '동이 틀 때까지 버티기',
    /** The horde of free play and that of a night. */
    greatAssault: '대공세', lastAssault: '마지막 공세',
    prepare: (assault: string) => `${assault} 대비`, survive: (assault: string) => `${assault} 저지`,
    trains: (building: string) => `열차가 떠날 때까지 ${building} 방어`,
    evacuated: (count: number | string, of: number | string) => `대피 ${count} / ${of}명`,
    plant: (count: number, of: number) => `남은 설비 ${count} / ${of}`,
    works: (percent: number) => `요새화 ${percent}%`,
    protect: (building: string) => `${building} 방어`, hold: (line: string) => `${line} 사수`,
    nests: '둥지 파괴', signal: '구조 신호 조사',
    takeLine: (line: string) => `${line}에 자리 잡기`, fallBack: (line: string) => `${line}으로 후퇴`,
    roofFalls: '지붕 붕괴 · 표시된 곳에서 벗어나십시오', regroup: '집결지로 집합', breakWall: (wall: string) => `${wall} 돌파`,
    baseShield: '기지 보호막 파괴', baseFurnaces: '기지 동력로 파괴', baseCore: '기지 핵 파괴', clearFlanks: '남은 측면 둥지 파괴',
    trucks: '장갑차 편대 호위', clearRoad: (place: string) => `${place}의 막힌 길 돌파`,
    /** The last night, by stage. */
    finale: { remnants: '갈대목으로 오는 잔당 저지', host: '거상 저지', flood: '끝까지 버티기', relief: '함대와 함께 소탕' },
    toWall: '성벽으로 이동', lookOut: '성벽에서 둘러보기', tryStrike: (strike: string) => `표시된 무리에 ${strike} 호출`,
    holdLanding: '착륙 지점 사수', toLanding: '착륙 지점으로 이동',
    wave: (count: number) => `${count}번째 웨이브 저지`, waveSoon: (count: number) => `${count}번째 웨이브 대비`,
    liftSoon: '곧 수송선이 출발합니다', liftComing: '수송선이 오는 중', liftWaits: '큰 적을 쓰러뜨리면 수송선이 내려옵니다', toLift: '수송선 아래로 이동',
    dawn: '남은 적 처리', dawnBoss: (name: string) => `${name} 처치`,
    positions: '방어 초소 재가동', bases: '적 기지 파괴', caches: '숨은 보급품 찾기',
  },
  /** The swarm's walls, a line for each: two columns of numbers, and what one has to do. */
  walls: { gates: '남은 관문', nests: '남은 둥지', inner: '최종 구역', rule: '관문은 벽마다 하나씩 · 마지막 벽 너머 둥지는 전부 파괴' },
  panel: {
    lost: (count: number) => `희생 ${count}`,
    waiting: '역에 남은 주민', people: (count: number | string) => `${count}명`, dead: (count: number | string) => `사망 ${count}명`,
    main: '주 목표', sides: '보조 목표', done: '완료', failed: '실패',
    underAttack: '공격받는 중', togo: (metres: number) => `관문까지 ${metres}m`,
    kills: (count: number) => `처치 ${count}`, score: (count: string | number) => `점수 ${count}`, newRecord: '신기록', best: (count: string | number) => `최고 ${count}`,
  },

  /** Under the crosshair: the leaps a pilot in the air has left, and the call for a new mech. */
  reticle: { callMech: '기갑을 호출하십시오', mechsLeft: (count: number) => (count > 1 ? `예비 기갑 ${count}대 남음` : count ? '마지막 예비 기갑' : ''), noMech: '예비 기갑 없음', noMechThen: '쓰러지면 패배', thrusts: (count: number, of: number) => `Space 도약 ${'●'.repeat(count)}${'○'.repeat(of - count)}` },

  /** Labels in the world, on radar and map. */
  marks: {
    escape: '이쪽으로 대피', mech: '기갑 탑승', respawn: '새 기갑 낙하 지점',
    shield: (name: string, percent: number) => `${name} · 보호막 ${percent}%`, dome: (left: number | string, percent: number) => `${left} · 방어막 ${percent}%`, scutes: (name: string, count: number) => `${name} · 판 ${count}장`,
    furnacesLeft: (name: string, count: number) => `${name} · 남은 동력로 ${count}`,
    firing: (name: string) => `${name} 사격`, sweep: '문을 훑는 광선', quake: '충격파 · 뛰어넘으십시오', blowing: (name: string) => `${name} 폭발`,
    side: '보조 목표', straggler: '남은 적', stragglers: (count: number) => `남은 적 ${count}`, fallBack: (line: string) => `${line}으로`, rally: '집결지', wall: '성벽', doorWaits: '문 안으로 · 지금',
    trucks: '장갑차 편대', landing: '착륙 지점', lift: '수송선', boarding: (percent: number) => `탑승 ${percent}%`,
    horde: '적 대군', pack: '적 무리',
    callBarrage: '여기에 포화', callHere: '여기에 던지기', weak: '약점', signal: '구조 신호', train: (percent: number) => `피난 열차 · ${percent}%`, tank: '폭발 임박', flank: '측면 적', burrow: '땅속 적',
  },

  /** Over the crosshair: how far a place is that fills while the player stands in it. */
  hold: {
    board: '철수선 탑승', lift: '수송선 탑승', away: '원 안으로 돌아가면 이어집니다', done: (name: string) => `${name} 완료`, failed: '시간 초과',
  },
  skipRide: '넘기기',
  extract: {
    call: '철수선 호출', leaving: (left: string | number) => `이륙까지 ${left}`, inbound: (left: string | number) => `철수선 도착까지 ${left}`,
    inside: '착륙 지점 안', away: (metres: number) => `착륙 지점까지 ${metres}m`,
  },
  /** Whom of the player's own side a strike hits, in a list. */
  own: { you: '나', ally: (count: number) => `아군 ${count}대`, turret: (count: number) => `포탑 ${count}기`, wall: '방벽' },
  throwing: {
    under: (whom: string) => `여기 부르면 맞음: ${whom}`,
    again: '한 번 더 누르면 부릅니다 · X 취소',
    partly: '일부는 막힘 · 좌클릭',
    onward: (far: string | number) => `${far}부터 앞으로`, range: '최대 거리', edge: '전장 끝', here: '여기에 낙하', at: (metres: number) => `${metres}m에 낙하`, click: '좌클릭',
  },
  picks: { title: '강화 선택', auto: (seconds: string | number) => `${seconds}초 뒤 자동 선택`, picked: '강화' },
  tray: { throw: '투척', ready: '준비', full: '한도', arrows: '방향키', cancel: '취소', strikes: '폭격' },

  /** Banners and notices. */
  events: {
    parts: (count: number) => `부품 +${count}`, points: (count: string | number) => `${count}점`,
    rocketBoost: (seconds: number, cut: number) => `어깨 로켓 재장전 시간 -${cut}% · ${seconds}초`,
    medkit: (seconds: number, bonus: number) => `완전 회복 · ${seconds}초간 무적 및 이동 속도 +${bonus}%`,
    cacheWith: (gain: string) => `보급품 · ${gain}`,
    cacheParts: (count: number) => `부품 +${count}`,
    unbankedParts: (count: number) => `부품 ${count}개 · 이 모드에서는 저장되지 않음`,
    positionLost: (name: string) => `${name} 함락`, scuteOff: (name: string, left: number) => `${name} 판 파괴 · 남은 ${left}장`, glandsLeft: (count: number) => `분비샘 파괴 · 남은 ${count}개`,
    squadCancelled: '분대 호출 취소', squadsFull: '소환한 분대가 한도에 찼습니다',
    strikeCancelled: '폭격 취소', strikeCancelledWhy: '안쪽에 작업자들이 있습니다', strikeCancelledStation: '역 안에 주민들이 있습니다', strikeCancelledConvoy: '주민들이 차에 타고 있습니다', strikeCancelledRoof: '지붕에 막혀 닿지 않습니다', strikeCancelledLand: '산비탈에 막혀 닿지 않습니다', strikeCancelledTied: '등대가 다른 폭격 중이라 각이 나오지 않습니다', strikeCancelledHomes: '주민들이 있는 곳입니다',
    strikeCancelledPlant: '발전 설비가 있는 곳입니다', plantLost: (name: string) => `${name} 파괴`, strikeCancelledPlatform: '승강장과 선로에는 폭격할 수 없습니다',
    outerWarn: (percent: number, dir: string) => `외벽 ${percent}% · ${dir}`, outerHole: (dir: string) => `외벽 뚫림 · ${dir}`, plantHit: (name: string) => `${name}에 적`, outerBroken: '바깥 방어선 붕괴', worksDone: '요새화 완료',
    strikeOverPeople: '아직 대피가 끝나지 않은 곳입니다', trainLost: '피난 열차 파괴', lineBlocked: (count: number) => `${count}번 선로 막힘`,
    squadFill: (left: number) => (left ? `새 분대 투하 · 분대 보충 ${left}회 남음` : '마지막 보충 분대 투하'), squadOut: '분대 보충 없음 · 다음 분대 준비 중',
    squadReady: (left: number) => (left ? `분대 준비 완료 · 분대 보충 ${left}회 남음` : '분대 준비 완료 · 바로 투하'),
    turretEnd: { spent: '탄약 소진', lost: '파괴됨', felled: '파괴됨', replaced: '교체됨', own: '내 공격에 파괴됨' },
    furnacesFirst: '동력로부터 파괴하십시오', shieldFirst: '보호막부터 깨십시오', wallsFirst: '방어벽부터 돌파하십시오', fieldEdge: '전장 끝', furnacesLeft: (count: number) => `남은 동력로 ${count}개`, baseShield: '기지 보호막', fedBy: (count: number) => (count === 3 ? '동력로 셋이' : count > 1 ? '남은 동력로들이' : '남은 동력로 하나가'), shieldLoses: (share: string | number, count: number) => `보호막 ${share}% 감소 · 남은 동력로 ${count}개`, feedCut: '동력로 전부 파괴 · 남은 보호막을 깨십시오',
    allGates: '모든 관문', manySides: '여러 방향',
    destroyed: (name: string) => `${name} 격파`, collapsed: (name: string) => `${name} 붕괴`, building: '건물',
    newRecord: '신기록',
    extractCall: '철수선 요청', extractArrive: '철수선 도착', extracted: '철수 완료', extractFail: '철수 실패',
    eject: '조종사 사출', ejectOwn: '내 공격에 기갑 파괴', ownFire: (whom: string) => `내 공격에 맞음 · ${whom}`, reinforce: '새 기갑 투하', embark: '기갑 탑승',
    bossArrive: (name: string, count: number) => (count > 1 ? `${name} ${count}마리 출현` : `${name} 출현`), bossesLeft: (name: string, count: number) => `남은 ${name} ${count}마리`,
    giantHurt: (name: string, count: number, of: number) => `${name} 장갑판 파괴 ${count}/${of}`,
    yardFalls: '외벽 여러 곳 돌파당함', innerFalls: (place: string, side: string) => `${place} 방어 · ${side}`,
    wallCracks: '방벽 균열', wallCut: '광선이 방벽을 깎는 중', wallBreaks: (side: string) => `방벽 붕괴 · ${side}`,
    doorFalls: (name: string) => `${name} 닫히는 중`, doorWaits: '문이 닫히는 중 · 적이 밑으로 새어 들어옵니다', shutOut: '수문 밖 · 문은 다시 열 수 없습니다',
    lineFall: (line: string) => `${line}으로 후퇴`, lineReady: '적이 다시 몰려옵니다',
    wave: (count: number) => `웨이브 ${count}`, waveBeaten: (count: number) => `웨이브 ${count} 격퇴`,
    largePack: '대규모 적 접근',
    objectiveMet: '목표 달성', raid: (base: string) => `${base}에서 적 출격`, allyDrop: '아군 분대 낙하', allyReturn: (count: number) => `총공세 생존 아군 ${count}대 낙하`, allyReserve: (count: number) => `등대함 예비 기갑 ${count}대 낙하`, allyTank: '수송선이 대장갑 전차를 싣고 오는 중', baseDown: (base: string) => `${base} 파괴`,
    roofCracks: '지붕 붕괴 · 표시된 곳에 들어가지 마십시오', lineBreak: (wall: string) => `${wall} 돌파`, gatesShut: (count: number) => `아직 닫힌 관문 ${count}개`, gateOpen: (gate: string) => `${gate} 열림`, shieldDown: '보호막 파괴', coreBared: '핵 노출', surge: '적의 공세가 거세집니다',
    stage: { flood: '사방에서 몰려옵니다' }, fleet: '방주 도착', fleetStrike: (name: string) => `${name} 사용 가능`,
    dawnNear: '동이 튼다', dawn: '동이 텄다', nightWon: '미션 완료',
    wingUp: (name: string) => `${name} 도착`, wingLeave: (name: string) => `${name} 복귀`,
    convoyWaits: '폭격이 끝날 때까지 편대 대기', convoyFlees: (count: number) => `폭격 표시에 걸린 장갑차 ${count}대가 피하는 중`, convoyHalt: (place: string) => `길이 막힘 · ${place}`, heapsLeft: (count: number) => `남은 더미 ${count}개`, legQuiet: '구간 내 적 기지 파괴', convoyGo: '길 확보', convoyLost: '편대 전멸',
    supplyEnd: (name: string) => `${name} 종료`, domeDown: '방어막 파괴', truckSafe: '장갑차 도착', truckLost: '장갑차 파괴', reinforceGain: (count: number, left: number) => `예비 기갑 +${count} · ${left}대 남음`, mechSpent: (left: number) => (left > 1 ? `예비 기갑 ${left}대 남음` : left ? '예비 기갑 한 대 남음' : '마지막 예비 기갑'),
  },
};
