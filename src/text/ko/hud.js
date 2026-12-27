// The HUD in Korean: what ui/hud/ and ui/mapview.js write over the view. Functions are sentences with a slot, so that each language
// sets its own particles, plurals and word order.

/** A name as the object of a sentence: 진료소를, 유도탑을. */
const withObject = (name) => name + ((name.charCodeAt(name.length - 1) - 0xac00) % 28 > 0 ? '을' : '를');

export default {
  seconds: (n) => `${n}초`,
  /** Where something is for the player. */
  dir: { ahead: '정면', right: '오른쪽', left: '왼쪽', behindRight: '오른쪽 뒤', behindLeft: '왼쪽 뒤', behind: '뒤쪽' },
  /** Compass points clockwise from north: as words in a sentence, and the four on the strip. */
  points: ['북', '북동', '동', '남동', '남', '남서', '서', '북서'],
  cardinal: ['북', '동', '남', '서'],
  ally: '아군 기갑',
  map: '전체 지도',
  mapClose: '키를 떼면 닫혀요',
  pause: '일시 정지',
  threat: { enemies: '적', levels: ['고요', '경계', '위험', '극심'] },

  /** How to take a base, by its size. */
  baseGuide: { small: '핵을 바로 쏘세요', medium: '뒤로 돌아가 치세요', large: '보호막을 깨고 화로 셋을 부수세요' },

  health: {
    mech: ['장갑 손상', '장갑 부족', '장갑 위험'], // by stage
    pilot: ['부상', '중상', '치명상'],
    advice: {
      served: '원 안에 머무르세요', station: '보급 기지로 가세요', call: '보급 기지를 호출하세요', recall: '기갑을 호출하세요',
      board: '기갑에 타세요', hide: '물러나서 숨으세요',
    },
  },

  status: {
    mode: { mech: '기갑 장갑', pilot: '조종사', dropping: '증원 기갑 낙하 중' },
    recall: '기갑 재호출', dropping: '낙하 중', ready: '준비 완료', callMech: '기갑을 호출하세요',
    served: '보급 중', overcharge: (s) => `과충전 ${s}초`, reinforce: '증원', respawn: (s) => `증원 낙하까지 ${s}초`,
    dash: '돌진', rockets: '로켓', rocketKey: '우클릭',
  },

  /** Beside the crosshair: the main gun and the rockets, under the lines that show how far they are loaded. */
  loads: { gun: '주무기', rockets: '로켓' },

  support: {
    ammo: (percent) => `탄약 ${percent}%`, armor: (percent) => ` · 장갑 ${percent}%`,
    kills: (n) => `처치 ${n}`, allies: (n) => `아군 기갑 ${n}대`, onTheWay: '오는 중',
    comingIn: (s) => `${s}초 뒤 도착`, timeLeft: (s) => `${s}초 남음`,
  },

  goals: {
    holdOut: '동이 틀 때까지 버티세요',
    /** The horde of free play and that of a night. */
    greatAssault: '대공세', lastAssault: '마지막 공세',
    prepare: (assault) => `${assault}에 대비하세요`, survive: (assault) => `${withObject(assault)} 막아 내세요`,
    protect: (building) => `${withObject(building)} 지키세요`, hold: (line) => `${withObject(line)} 지키세요`,
    nests: '둥지를 파괴하세요',
    takeLine: (line) => `${line}에 자리 잡으세요`, fallBack: (line) => `${line}으로 물러나세요`,
    regroup: '집결지로 모이세요', breakWall: (wall) => `${withObject(wall)} 돌파하세요`,
    baseShield: '기지의 보호막을 깨세요', baseFurnaces: '기지의 화로를 파괴하세요', baseCore: '기지의 핵을 파괴하세요',
    trucks: '피난 차량을 지키세요', boss: '산괴와 거상 떼를 쓰러뜨리세요', bossSoon: '거상 떼에 대비하세요',
    holdLanding: '착륙 지점을 지키세요', toLanding: '착륙 지점으로 가세요',
    wave: (n) => `${n}번째 웨이브를 막아 내세요`, waveSoon: (n) => `${n}번째 웨이브에 대비하세요`,
    dawn: '남은 적을 처리하세요', dawnBoss: (name) => `${withObject(name)} 쓰러뜨리세요`,
    bases: '적 기지 파괴', caches: '숨은 보급품 찾기',
  },
  panel: {
    main: '주 목표', sides: '보조 목표', contested: '적 점거', done: '완료', failed: '실패',
    underAttack: '공격받는 중', repairing: '수리 중', furnaces: (percent) => `화로 ${percent}%`,
    kills: (n) => `처치 ${n}`, score: (n) => `점수 ${n}`, newRecord: '신기록', best: (n) => `최고 ${n}`,
  },

  /** Labels in the world, on radar and map. */
  marks: {
    townGun: (gun) => `마을 ${gun}`, townGuns: '마을 방어포', mech: '기갑 탑승', respawn: '증원 낙하 지점',
    shield: (name, percent) => `${name} · 보호막 ${percent}%`,
    furnacesLeft: (name, n) => `${name} · 남은 화로 ${n}`,
    firing: (name) => `${name} 사격`, blowing: (name) => `${name} 폭발`,
    side: '보조 목표', straggler: '남은 적', fallBack: (line) => `${line}으로`, rally: '집결지',
    truck: '피난 차량', prey: '목표', landing: '착륙 지점', boarding: (percent) => `탑승 ${percent}%`,
    horde: '적 대군', pack: '적 무리',
    tank: '폭발 임박', flank: '측면 적', burrow: '땅속 적', lightning: '낙뢰',
  },

  /** Over the crosshair: how far a place is that fills while the player stands in it. */
  hold: {
    board: '철수선 탑승', crowd: (n) => `원 안의 적 ${n}기 처치`, paused: '멈춤', away: '원 안으로 돌아가면 이어져요', done: (name) => `${name} 완료`, failed: '시간 초과',
  },
  extract: {
    call: '철수선 호출', leaving: (left) => `이륙까지 ${left}`, inbound: (left) => `철수선 도착까지 ${left}`,
    inside: '착륙 지점 안', away: (metres) => `착륙 지점까지 ${metres}m`,
  },
  throwing: {
    onward: (far) => `${far}부터 앞으로`, range: '최대 거리', edge: '전장 끝', here: '여기에 낙하', at: (metres) => `${metres}m에 낙하`, click: '좌클릭',
  },
  picks: { title: '강화 선택', auto: (s) => `${s}초 뒤 자동 선택`, picked: '강화' },
  tray: { throw: '투척', ready: '준비', arrows: '방향키', cancel: '취소', strikes: '폭격' },
  titanUnknown: '정체불명',
  titan: (name) => `${name} 접근`,

  /** Banners and notices. */
  events: {
    parts: (n) => `부품 +${n}`, points: (n) => `${n}점`,
    recall: (percent) => `기갑 재호출 +${percent}%`, rocketsLoaded: '로켓 장전', overcharged: (s) => `주무기 ${s}초 과충전`,
    armor: (n) => `장갑 +${n}`, health: (n) => `체력 +${n}`, strikesSooner: (s) => `폭격 대기 ${s}초 단축`,
    cache: '보급품 발견', cacheWith: (gain) => `보급품 · ${gain}`, medkit: '수리 키트', intel: '정보',
    allyDown: (name) => `${name} 기능 정지`,
    turretEnd: { spent: '탄약 소진', lost: '파괴됨', replaced: '교체됨' },
    furnacesFirst: '화로부터 파괴하세요', shieldFirst: '보호막부터 깨세요', wallsFirst: '방어벽부터 돌파하세요', furnacesLeft: (n) => `남은 화로 ${n}개`,
    allGates: '모든 관문', manySides: '여러 방향',
    destroyed: (name) => `${name} 격파`, collapsed: (name) => `${name} 붕괴`, building: '건물',
    newRecord: '신기록',
    extractCall: '철수선 요청', extractArrive: '철수선 도착', extracted: '철수 완료', extractFail: '철수 실패',
    eject: '조종사 사출', reinforce: '증원 기갑 투하', embark: '기갑 탑승',
    bossArrive: (name, n) => (n > 1 ? `${name} ${n}기 출현` : `${name} 출현`), bossesLeft: (name, n) => `남은 ${name} ${n}기`,
    titan: '초대형 개체', titanIn: (dir, s) => `${dir} · ${s}초 뒤`,
    giantHurt: (name, n, of) => `${name} 장갑판 파괴 ${n}/${of}`,
    lineFall: (line) => `${line}으로 후퇴`, lineReady: '적이 다시 몰려와요',
    wave: (n) => `웨이브 ${n}`, waveBeaten: (n) => `웨이브 ${n} 격퇴`,
    coming: (name) => `${name} 접근`, comingMany: (name, n) => `${name} ${n}기 접근`, largePack: '대규모 적 접근',
    objectiveMet: '목표 달성', raid: (base) => `${base}에서 적 출격`, allyDrop: (n) => `아군 기갑 ${n}대 낙하`, allyTank: '수송선이 대장갑 전차를 싣고 오는 중', baseDown: '적 기지 파괴',
    lineBreak: (wall) => `${wall} 돌파`, gatesShut: (n) => `아직 닫힌 관문 ${n}개`, gateOpen: (gate) => `${gate} 열림`, shieldDown: '보호막 파괴', coreBared: '핵이 드러났어요', surge: '적의 공세가 거세져요',
    dawnNear: '동이 튼다', dawn: '동이 텄다',
    wingUp: (name) => `${name} 도착`, wingLeave: (name) => `${name} 복귀`,
    supplyEnd: (name) => `${name} 종료`, truckSafe: '차량 통과', truckLost: '차량 파괴', reinforceGain: (n) => `증원 +${n}`,
  },
};
