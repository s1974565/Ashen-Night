// The HUD in Japanese: what ui/hud/ and ui/mapview.ts write over the view. Functions are sentences with a slot, so that each language
// sets its own particles, plurals and word order.

export default {
  seconds: (count: string | number) => `${count}秒`,
  /** Where something is for the player. */
  dir: { ahead: '正面', right: '右', left: '左', behindRight: '右後方', behindLeft: '左後方', behind: '後方' },
  /** Compass points clockwise from north: as words in a sentence, and the four on the strip. */
  points: ['北', '北東', '東', '南東', '南', '南西', '西', '北西'],
  cardinal: ['北', '東', '南', '西'],
  ally: '味方機',
  map: '全体マップ',
  mapClose: 'キーを離すと閉じます',
  pause: '一時停止',
  threat: { enemies: '敵', levels: ['静寂', '警戒', '危険', '極限'] },

  /** How to take a base, by its size. */
  baseGuide: { small: 'コアを直接攻撃', medium: '先に装甲板を破壊', mother: '先に厚い装甲板を破壊', large: '先に外側の動力炉3基を破壊', brood: 'コアを直接攻撃', plated: '先に装甲板を破壊' },

  health: {
    mech: ['装甲損傷', '装甲低下', '大破寸前'], // by stage
    pilot: ['負傷', '重傷', '瀕死'],
  },

  status: {
    rocketBoost: (seconds: number, cut: number) => `ロケットリロード -${cut}% · ${seconds}秒`,
    invulnerable: (seconds: number, bonus: number) => `無敵 · 移動速度 +${bonus}% · ${seconds}秒`,
    mode: { mech: '機体装甲', pilot: 'パイロット', dropping: '新しい機体を投下中' },
    served: '補給中', overcharge: (seconds: string | number) => `高速リロード ${seconds}秒`, spares: '予備機', squads: '分隊補充', respawn: (seconds: string | number) => `機体の到着まで ${seconds}秒`,
    dash: 'ダッシュ', rockets: 'ロケット', rocketKey: '右クリック',
  },

  /** Beside the crosshair: the main gun and the rockets, under the lines that show how far they are loaded. */
  loads: { gun: '主兵装', rockets: 'ロケット' },

  support: {
    ammo: (percent: number) => `弾薬 ${percent}%`, hull: (percent: number) => `装甲 ${percent}%`, armor: (percent: number) => ` · 装甲 ${percent}%`,
    kills: (count: number) => `撃破 ${count}`, several: (name: string, count: number) => `${name} ${count}基`, allies: (count: number) => `味方 ${count}機`,
    comingIn: (seconds: string | number) => `${seconds}秒後に到着`, timeLeft: (seconds: string | number) => `残り${seconds}秒`,
  },

  goals: {
    holdOut: '夜明けまで持ちこたえる',
    /** The horde of free play and that of a night. */
    greatAssault: '大攻勢', lastAssault: '最後の攻勢',
    prepare: (assault: string) => `${assault}に備える`, survive: (assault: string) => `${assault}を阻止`,
    trains: (building: string) => `列車が出るまで${building}を防衛`,
    evacuated: (count: number | string, of: number | string) => `避難 ${count} / ${of}人`,
    plant: (count: number, of: number) => `残りの設備 ${count} / ${of}`,
    works: (percent: number) => `要塞化 ${percent}%`,
    protect: (building: string) => `${building}を防衛`, hold: (line: string) => `${line}を死守`,
    nests: '巣を破壊', signal: '救難信号を調査',
    takeLine: (line: string) => `${line}につく`, fallBack: (line: string) => `${line}へ後退`,
    roofFalls: '屋根崩落 · マークされた場所から離れてください', regroup: '集結地点に集合', breakWall: (wall: string) => `${wall}を突破`,
    baseShield: '拠点のシールドを破壊', baseFurnaces: '拠点の動力炉を破壊', baseCore: '拠点のコアを破壊', clearFlanks: '残った側面の巣を破壊',
    trucks: '装甲車隊を護衛', clearRoad: (place: string) => `ふさがれた道を突破 · ${place}`,
    /** The last night, by stage. */
    finale: { remnants: '葦ノ関に迫る残党を阻止', host: '巨像を阻止', flood: '最後まで持ちこたえる', relief: '艦隊とともに掃討' },
    toWall: '城壁へ移動', lookOut: '城壁から見渡す', tryStrike: (strike: string) => `マークされた群れに${strike}を要請`,
    holdLanding: '着陸地点を死守', toLanding: '着陸地点へ移動',
    wave: (count: number) => `ウェーブ${count}を阻止`, waveSoon: (count: number) => `ウェーブ${count}に備える`,
    liftSoon: 'まもなく輸送船が出発します', liftComing: '輸送船が接近中', liftWaits: '大型の敵を倒すと輸送船が降りてきます', toLift: '輸送船の下へ移動',
    dawn: '残りの敵を掃討', dawnBoss: (name: string) => `${name}を撃破`,
    positions: '防衛陣地を再起動', bases: '敵拠点を破壊', caches: '隠された補給品を探す',
  },
  /** The swarm's walls, a line for each: two columns of numbers, and what one has to do. */
  walls: { gates: '残りゲート', nests: '残りの巣', inner: '最終区域', rule: '防壁ごとにゲートを一つ突破 · 最後の防壁の先は巣をすべて破壊' },
  panel: {
    lost: (count: number) => `犠牲 ${count}`,
    waiting: '駅に残る住民', people: (count: number | string) => `${count}人`, dead: (count: number | string) => `死亡 ${count}人`,
    main: 'メイン目標', sides: 'サブ目標', done: '完了', failed: '失敗',
    underAttack: '被弾中', togo: (metres: number) => `門まで ${metres}m`,
    kills: (count: number) => `撃破 ${count}`, score: (count: string | number) => `スコア ${count}`, newRecord: '新記録', best: (count: string | number) => `最高 ${count}`,
  },

  /** Under the crosshair: the leaps a pilot in the air has left, and the call for a new mech. */
  reticle: { callMech: '機体を要請してください', mechsLeft: (count: number) => (count > 1 ? `予備機 残り${count}機` : count ? '最後の予備機' : ''), noMech: '予備機なし', noMechThen: '倒れると敗北', thrusts: (count: number, of: number) => `Space ジャンプ ${'●'.repeat(count)}${'○'.repeat(of - count)}` },

  /** Labels in the world, on radar and map. */
  marks: {
    escape: 'こちらへ退避', mech: '機体に搭乗', respawn: '機体の投下地点',
    shield: (name: string, percent: number) => `${name} · シールド ${percent}%`, dome: (left: number | string, percent: number) => `${left} · バリア ${percent}%`, scutes: (name: string, count: number) => `${name} · 装甲板 ${count}枚`,
    furnacesLeft: (name: string, count: number) => `${name} · 残り動力炉 ${count}`,
    firing: (name: string) => `${name}の射撃`, sweep: '門をなぎ払う光線', quake: '衝撃波 · ジャンプで回避', blowing: (name: string) => `${name}の爆発`,
    side: 'サブ目標', straggler: '残りの敵', stragglers: (count: number) => `残りの敵 ${count}`, fallBack: (line: string) => `${line}へ`, rally: '集結地点', wall: '城壁', doorWaits: '門の中へ · 今すぐ',
    trucks: '装甲車隊', landing: '着陸地点', lift: '輸送船', boarding: (percent: number) => `搭乗 ${percent}%`,
    horde: '敵の大群', pack: '敵の群れ',
    callBarrage: 'ここに集中砲火', callHere: 'ここに投げる', weak: '弱点', signal: '救難信号', train: (percent: number) => `避難列車 · ${percent}%`, tank: '爆発寸前', flank: '側面の敵', burrow: '地中の敵',
  },

  /** Over the crosshair: how far a place is that fills while the player stands in it. */
  hold: {
    board: '回収艇に搭乗', lift: '輸送船に搭乗', away: '円の中に戻ると再開します', done: (name: string) => `完了 · ${name}`, failed: '時間切れ',
  },
  skipRide: 'スキップ',
  extract: {
    call: '回収艇を要請', leaving: (left: string | number) => `離陸まで ${left}`, inbound: (left: string | number) => `回収艇の到着まで ${left}`,
    inside: '着陸地点の中', away: (metres: number) => `着陸地点まで ${metres}m`,
  },
  /** Whom of the player's own side a strike hits, in a list. */
  own: { you: '自分', ally: (count: number) => `味方${count}機`, turret: (count: number) => `タレット${count}基`, wall: '城壁' },
  throwing: {
    under: (whom: string) => `ここだと巻き込みます: ${whom}`,
    again: 'もう一度押すと要請 · X 取消',
    partly: '一部が遮られます · 左クリック',
    onward: (far: string | number) => `${far}から前方へ`, range: '最大距離', edge: '戦場の端', here: 'ここに投下', at: (metres: number) => `${metres}m先に投下`, click: '左クリック',
  },
  picks: { title: '強化を選択', auto: (seconds: string | number) => `${seconds}秒後に自動選択`, picked: '強化' },
  tray: { throw: '投擲', ready: '使用可', full: '上限', arrows: '方向キー', cancel: '取消', strikes: '支援' },

  /** Banners and notices. */
  events: {
    parts: (count: number) => `パーツ +${count}`, points: (count: string | number) => `${count}点`,
    rocketBoost: (seconds: number, cut: number) => `肩部ロケットのリロード時間 -${cut}% · ${seconds}秒`,
    medkit: (seconds: number, bonus: number) => `全回復 · ${seconds}秒間 無敵・移動速度 +${bonus}%`,
    cacheWith: (gain: string) => `補給品 · ${gain}`,
    cacheParts: (count: number) => `パーツ +${count}`,
    unbankedParts: (count: number) => `パーツ${count}個 · このモードでは保存されません`,
    positionLost: (name: string) => `${name}陥落`, scuteOff: (name: string, left: number) => `${name}の装甲板を破壊 · 残り${left}枚`, glandsLeft: (count: number) => `分泌腺を破壊 · 残り${count}個`,
    squadCancelled: '分隊要請を取消', squadsFull: '呼び出した分隊が上限に達しています',
    strikeCancelled: '爆撃中止', strikeCancelledWhy: '内側に作業員がいます', strikeCancelledStation: '駅構内に住民がいます', strikeCancelledConvoy: '車両に住民が乗っています', strikeCancelledRoof: '屋根に遮られて届きません', strikeCancelledLand: '山の斜面に遮られて届きません', strikeCancelledTied: '灯台艦が別の爆撃中で、射角が取れません', strikeCancelledHomes: '住民がいる場所です',
    strikeCancelledPlant: '発電設備がある場所です', plantLost: (name: string) => `${name}が破壊された`, strikeCancelledPlatform: 'ホームと線路は爆撃できません',
    outerWarn: (percent: number, dir: string) => `外壁 ${percent}% · ${dir}`, outerHole: (dir: string) => `外壁が破られた · ${dir}`, plantHit: (name: string) => `${name}に敵`, outerBroken: '外側の防衛線が崩壊', worksDone: '要塞化完了',
    strikeOverPeople: 'まだ避難が終わっていない場所です', trainLost: '避難列車が破壊された', lineBlocked: (count: number) => `${count}番線不通`,
    squadFill: (left: number) => (left ? `新しい分隊を投下 · 分隊補充 残り${left}回` : '最後の補充分隊を投下'), squadOut: '分隊補充なし · 次の分隊を準備中',
    squadReady: (left: number) => (left ? `分隊準備完了 · 分隊補充 残り${left}回` : '分隊準備完了 · すぐに投下'),
    turretEnd: { spent: '弾薬切れ', lost: '破壊された', felled: '破壊された', replaced: '入れ替え', own: '自分の攻撃で破壊' },
    furnacesFirst: '先に動力炉を破壊してください', shieldFirst: '先にシールドを破ってください', wallsFirst: '先に防壁を突破してください', fieldEdge: '戦場の端', furnacesLeft: (count: number) => `残り動力炉 ${count}基`, baseShield: '拠点シールド', fedBy: (count: number) => (count === 3 ? '三基の動力炉が' : count > 1 ? '残りの動力炉が' : '残り一基の動力炉が'), shieldLoses: (share: string | number, count: number) => `シールド ${share}%減少 · 残り動力炉 ${count}基`, feedCut: '動力炉をすべて破壊 · 残りのシールドを破ってください',
    allGates: 'すべての門', manySides: '複数の方角',
    destroyed: (name: string) => `${name}撃破`, collapsed: (name: string) => `${name}崩壊`, building: '建物',
    newRecord: '新記録',
    extractCall: '回収艇を要請', extractArrive: '回収艇到着', extracted: '撤収完了', extractFail: '撤収失敗',
    eject: 'パイロット脱出', ejectOwn: '自分の攻撃で機体破壊', ownFire: (whom: string) => `誤爆 · ${whom}`, reinforce: '新しい機体を投下', embark: '機体に搭乗',
    bossArrive: (name: string, count: number) => (count > 1 ? `${name}${count}体出現` : `${name}出現`), bossesLeft: (name: string, count: number) => `残りの${name} ${count}体`,
    giantHurt: (name: string, count: number, of: number) => `${name}の装甲板を破壊 ${count}/${of}`,
    yardFalls: '外壁が複数箇所で突破された', innerFalls: (place: string, side: string) => `${place}を防衛 · ${side}`,
    wallCracks: '城壁に亀裂', wallCut: '光線が城壁を削っています', wallBreaks: (side: string) => `城壁崩壊 · ${side}`,
    doorFalls: (name: string) => `${name} 閉門中`, doorWaits: '閉門中 · 敵が下から入り込んでいます', shutOut: '水門の外 · 門はもう開けられません',
    lineFall: (line: string) => `${line}へ後退`, lineReady: '敵が再び押し寄せてきます',
    wave: (count: number) => `ウェーブ${count}`, waveBeaten: (count: number) => `ウェーブ${count}撃退`,
    largePack: '敵の大群が接近',
    objectiveMet: '目標達成', raid: (base: string) => `${base}から敵が出撃`, allyDrop: '味方分隊降下', allyReturn: (count: number) => `第六夜を生き延びた味方${count}機が降下`, allyReserve: (count: number) => `灯台艦の予備機甲${count}機が降下`, allyTank: '輸送船が対装甲戦車を運んでいます', baseDown: (base: string) => `${base}破壊`,
    roofCracks: '屋根崩落 · マークされた場所に入らないでください', lineBreak: (wall: string) => `${wall}を突破`, gatesShut: (count: number) => `閉じたゲート 残り${count}`, gateOpen: (gate: string) => `${gate}が開いた`, shieldDown: 'シールド破壊', coreBared: 'コア露出', surge: '敵の攻勢が激しくなります',
    stage: { flood: '四方から押し寄せてきます' }, fleet: '方舟到着', fleetStrike: (name: string) => `${name} 使用可能`,
    dawnNear: '夜が明ける', dawn: '夜が明けた', nightWon: 'ミッション完了',
    wingUp: (name: string) => `${name}到着`, wingLeave: (name: string) => `${name}帰還`,
    convoyWaits: '爆撃が終わるまで車列待機', convoyFlees: (count: number) => `爆撃範囲の装甲車${count}台が退避中`, convoyHalt: (place: string) => `道がふさがれた · ${place}`, heapsLeft: (count: number) => `残りの障害物 ${count}個`, legQuiet: '区間内の敵拠点 制圧完了', convoyGo: '進路確保', convoyLost: '装甲車隊全滅',
    supplyEnd: (name: string) => `${name}終了`, domeDown: 'バリア消失', truckSafe: '装甲車到着', truckLost: '装甲車が破壊された', reinforceGain: (count: number, left: number) => `予備機 +${count} · 残り${left}機`, mechSpent: (left: number) => (left > 1 ? `予備機 残り${left}機` : left ? '予備機 残り1機' : '予備機なし · これが最後の機体'),
  },
};
