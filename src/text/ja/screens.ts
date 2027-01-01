// The menus and everything else outside a battle in Japanese (ui/screens/, ui/loading.ts, ui/perf.ts, app/). Functions are sentences
// with a slot, so that each language sets its own particles, plurals and word order.

export default {
  back: '戻る', close: '閉じる', done: '決定', toTitle: 'タイトルへ戻る', next: '次へ',
  controls: '操作方法', settings: '設定', drop: '出撃',
  freePlay: 'フリーバトル', replay: '過ぎた夜', mainGun: '主兵装', strikes: '支援選択', strikeLevels: '支援強化', difficulty: '難易度',
  pickLoadout: '武器と支援を選ぶ', noMap: 'マップを描画できませんでした',
  seconds: (count: string | number) => `${count}秒`,
  points: (count: string | number) => `${count}点`,

  title: {
    start: 'ストーリーを始める', resume: 'つづきから', restart: 'はじめから', locked: 'ストーリーを最後まで見ると解放されます', headphones: 'ヘッドホン推奨',
    newer: (version: string) => `新しいバージョンがあります（${version}）`, toNewer: '開く',
    /** What each mode beside the story is about. */
    modes: { replay: 'ストーリーの夜を選んでもう一度プレイ', skirmish: '自分で選んだ戦場で、終わらない夜を' },
  },
  credits: {
    title: 'クレジット',
    /** What stands before and after the name of the author. */
    made: ['', 'が企画し、バランス、演出、地形、ストーリーなどの方針を決めました。自分で何度もプレイして直し、いただいた貴重なご意見も取り入れて仕上げました。コードの大部分は Claude Opus 5.6 で作り、OpenAI Astra 6.3 も併用しました。'],
    about: '趣味で作っているゲームなので、Titanfall 2 や Helldivers 2 など、面白いと感じたゲームの要素は全部詰め込んでいます。特に Helldivers 2 から大きなインスピレーションを受けました。',
    unofficial: '非公式・非商用のゲームで、上記のゲームの制作会社とは関係ありません。',
    newest: '最新バージョン', here: (version: string) => `現在のバージョンは ${version}`,
    source: 'GitHub', tell: 'バグ報告やアイデアは Issue にお寄せください。',
    license: 'ライセンス', terms: (name: string) => `非商用であれば、出典を明記して自由に使えます。（${name}）`,
    uses: 'ライブラリ・素材', song: 'nayruslove のハミング録音', notices: '一覧',
    thanks: 'スペシャルサンクス',
  },
  difficulties: { story: '敵が少なく、弱い', normal: '初めての方におすすめ', hard: '敵が硬く、特殊な敵が多い' },
  /** The table of controls: what each does, and how its keys are said around them. */
  keys: {
    rows: {
      look: '視点 · 照準', move: '移動', fire: '主兵装', rockets: 'ロケット', dash: 'ダッシュ', jump: 'ジャンプ', code: '支援コード', throw: 'ビーコン投擲',
      cancel: '要請取消', map: '全体マップ', pause: '一時停止', turnPage: 'ストーリーを進める', skip: 'ストーリーをスキップ',
      pick: '強化を選択（フリーバトル）', extract: '撤収を要請（フリーバトル）',
    },
    mouse: '<b>マウス</b>', leftClick: '<b>左クリック</b>', rightClick: '<b>右クリック</b>', click: '<b>クリック</b>',
    hold: (key: string) => `${key} 長押し`, afterCode: (key: string) => `コード入力後に${key}`,
  },
  pause: { title: '一時停止', resume: 'ゲームに戻る', restart: 'この夜をやり直す' },
  fail: { lost: { pilot: 'パイロットが倒れた', dam: 'ダムが決壊した', refuge: '避難所が破られた', convoy: '装甲車隊が全滅した' }, own: '自分が呼んだ爆撃に巻き込まれました', ownSite: '守るべき場所が自分の爆撃で崩れました', retry: '再挑戦', ease: '難易度を下げて再挑戦' },
  ending: {
    end: '終', opened: 'ほかのモードが解放されました',
  },

  benchmark: {
    auto: '性能測定', title: '性能測定', start: '測定開始',
    recommend: '最初に性能を測定することを強くおすすめします。',
    about: '大規模戦闘で平均 60 FPS を目標に、CPU 性能に合った敵・味方の数と、GPU 性能に合った画質をおすすめします。およそ2～4分かかります。',
    preparing: '測定の準備中', measuring: '性能を測定中', cancel: 'キャンセル', stopping: '測定を終了中',
    complete: '測定結果', average: '平均 FPS', crowd: '最も遅い4秒間の平均 FPS',
    trial: (round: number, settings: string) => `測定${round}回目 · ${settings}`,
    trialName: '測定時の設定', recommended: 'おすすめ設定',
    apply: 'おすすめ設定を適用', keep: '今の設定のまま',
    changeLater: '設定からいつでも変更できます。',
    failed: '測定が中断されました。設定からもう一度お試しください。',
  },

  options: {
    language: '言語', play: '操作', sensitivity: 'マウス感度', invertY: '上下反転', fullscreen: '出撃時に全画面表示',
    screen: '画面', fov: '視野角', quality: '画質', qualities: { low: '低', medium: '中', high: '高' },
    swarm: '敵と味方の数', swarmNote: 'カクつく場合は、敵と味方の数を減らすか画質を下げてください', reduceShake: '揺れ・点滅を抑える', perf: '性能表示',
    sound: 'サウンド', master: '全体音量', music: '音楽', weapons: '自分の武器', strikes: '爆撃', sfx: 'その他の効果音', ambience: '環境音',
    game: 'ゲーム', nextDifficulty: '次の出撃の難易度', allModes: 'すべてのモードを解放', teachAgain: 'ガイドを最初から表示', teachesAgain: 'ガイドが再び最初から表示されます',
  },

  story: { next: 'クリックまたは Space', stopped: '重要な選択です', skip: 'スキップ' },
  /** What the player did on the nights before, and what it brings for this one, on the screens before a mission: "deed: gain, gain" (story/consequences.ts). */
  mods: {
    deeds: { survivors: '第六夜を生き延びた味方', reserve: '灯台艦の予備機甲', trucks: (count: number) => `装甲車${count}台を護衛`, power: '発電所を防衛' },
    returned: (name: string, count: number) => `${name}${count}${name.endsWith('戦車') ? '両' : '機'}`,
    gains: {
      escort: (count: number) => `軽機甲${count}機が合流`, walkers: (count: number) => `重機甲${count}機が合流`, townSentries: (count: number) => `葦ノ関のタレットを${count}基追加`, trucks: (count: number) => `護衛する装甲車${count}台`,
    },
  },

  prep: {
    ground: '戦場', parts: 'パーツ', price: (count: number) => `パーツ ${count}`, short: (count: number) => `${count}不足`, max: '最大強化',
    shop: '整備所', abilities: '機体能力', upgrades: '機体強化', unlock: '支援を解放',
    pickMore: (count: number) => `支援をあと${count}つ選択`,
    reset: '購入をリセット', refund: (count: number) => `パーツ${count}を取り戻す`, nothingBought: '購入した項目なし',
  },
  cards: {
    damage: '威力', area: '範囲', ap: '貫通', stay: '持続', wait: '待ち時間',
    hit: '一発の威力', dps: '継続火力', range: '射程',
    story: 'ストーリー', closed: '今夜は使用不可', refunded: (count: number) => `パーツ${count}返却`,
    equipped: '装備中',
    armor: '敵の装甲',
  },
  free: {
    options: { biome: '地域', settlement: '降下地点の周辺', size: '広さ', weather: '天候', time: '時間帯' },
    seed: 'シード', newSeed: '新しいシード', reroll: '引き直す', code: 'シードコード', copyCode: 'コードをコピー', copied: 'シードコードをコピーしました',
    unnamed: '名もなき土地', impossible: 'この組み合わせではマップを作れません',
  },
  map: {
    nest: '巣', drawing: 'マップを描画中…', sealedGate: '封鎖されたゲート', gate: 'ゲート', way: '敵の進軍路', homes: '住宅・商店', blocks: '集合住宅・ビル', industry: '工場・倉庫',
    explosive: '爆発物', water: '水', trees: '木', start: '開始地点', protect: '防衛目標',
  },

  results: {
    title: '作戦結果', won: '成功', half: '一部成功', extracted: '撤収成功', endless: '終わらない夜',
    /** What the battle was about. */
    evacuated: '避難させた住民', leftBehind: '駅に残った住民',
    survived: '生存時間', building: '守り抜いた建物', buildingLost: '守っていた建物', collapsed: '崩壊', nests: '破壊した巣', lines: '守った防衛線',
    walls: '突破した防壁', base: '大規模拠点', baseStands: '健在', baseDown: '破壊', trucks: '到着した装甲車', boss: '山塊と巨像', bossDown: '撃破',
    score: 'スコア', newRecord: '新記録', previous: '前回の記録', best: '最高記録', wave: '到達ウェーブ', kills: '撃破数', gained: '獲得パーツ',
    fight: '戦闘記録', time: '経過時間', strikes: '要請した支援', byStrikes: '爆撃で撃破', byTurrets: 'タレットが撃破', byAllies: '味方が撃破', byEscorts: '航空援護が撃破',
    lostAllies: '失った味方', machines: (count: string | number) => `${count}機`, people: '犠牲者', persons: (count: number | string) => `${count.toLocaleString()}人`, ejects: '脱出', times: (count: string | number) => `${count}回`, wrecked: '壊した建物', caches: '見つけた補給品',
    ledger: 'パーツの内訳', copy: 'コピー', samePlace: '同じ場所でもう一度', setup: '設定を変える',
  },

  lock: 'クリックしてコックピットへ',
  loading: {
    failed: '降下の準備に失敗しました', back: '戻る', drop: 'クリックして降下',
    landing: '降下', // beside its mark on the drawing
    why: '戦場の読み込み中に問題が発生しました。もう一度試しても同じ場合は、ページを再読み込みするか、設定で画質を変えてください。',
    again: '再び準備中', redraw: '戦場を描き直しています',
    phases: {
      map: '地形を生成中', textures: 'テクスチャを適用中', terrain: '大地と水を配置中', sky: '空と天気を準備中',
      props: '建物と森を配置中', units: '部隊を配備中', shaders: '光と爆発の効果を準備中', sounds: 'サウンドを準備中',
    },
  },

  app: {
    newStrike: (name: string) => `新しい支援: ${name}`,
    noWebgl: 'このブラウザまたはグラフィック環境では 3D 表示（WebGL2）を使えません。最新の Chrome、Edge、Firefox でハードウェアアクセラレーションを有効にして、もう一度開いてください。',
  },

  /** The performance display and its text report. */
  perf: {
    copy: '性能記録をコピー', copied: '性能記録をコピーしました', byHand: '下のテキストを手動でコピーしてください', record: '性能記録',
    title: '灰の夜 性能記録', version: 'バージョン', quality: '画質', place: '場所', menu: 'メニュー',
    browser: 'ブラウザ', resolution: '解像度', screen: '画面', screenScale: '画面倍率', last: (seconds: string | number) => `直近${seconds}秒`,
    frame: 'フレーム', average: '平均', most: '最大', gpuTime: 'GPU 時間', unknown: '不明', draw: '描画', calls: (count: string | number) => `${count}回`,
    triangles: '三角形', shaders: (count: number) => `シェーダー ${count}個`, failedShaders: '失敗したシェーダー',
    hitches: 'カクつき', noHitches: 'なし', hitchCount: (count: number, ms: string | number) => `${count}回 · 最長 ${ms}ms`,
    loading: '読み込み', noLoading: '記録なし', stall: (ms: string | number) => `最長の停止 ${ms}ms`,
    sections: { sim: '計算', render: '描画準備', ui: '画面表示', audio: 'サウンド' },
    /** What a hitch is put down to, by the event before it. */
    notes: {
      explosion: '爆発', beacon: 'ビーコン', jet: '航空機', rail: '軌道砲撃', emp: '電磁爆発', field: '継続範囲', collapse: '建物の崩壊',
      wave: '敵の群れ', assault: '敵の大攻勢', bossArrive: '巨大な敵の出現', summon: '敵の召喚', extractArrive: '回収艇の到着', embark: '機体搭乗', eject: '脱出',
      truckLost: '装甲車の爆発', structureDown: '建物の破壊', lineFall: '防衛線の後退', lineBreak: '防壁の突破', gateOpen: 'ゲートの崩壊', furnaceDown: '動力炉の爆発', coreBared: '拠点の膜の消失', shieldDown: '拠点シールドの破壊',
      picksOffer: '強化の選択', pack: '敵の群れ', raid: '拠点からの襲撃', baseAlert: '拠点の発見', baseDown: '拠点の破壊', dawn: '夜明け',
      titanWarn: '山塊の予告', volley: '山塊の砲撃', giantHurt: '山塊の装甲板の破壊',
    },
  },
};
