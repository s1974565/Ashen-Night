// The names and descriptions of the things in config/, Japanese, at the places where each thing stands in its constant (see worded()),
// and the names worldgen makes up.

const supportPost = (place: string) => ({ name: `${place}陣地を起動`, reward: { name: `${place}陣地が援護射撃を開始` } });

export default {
  title: '灰の夜',

  enemies: {
    mite: { name: 'ダニ' }, leaper: { name: '跳躍虫' }, beetle: { name: '甲虫' }, spitter: { name: '砲撃虫' }, bomber: { name: '自爆虫' },
    charger: { name: '突撃虫' }, flyer: { name: '羽虫' }, reaver: { name: '略奪虫' }, mortar: { name: '胞子嚢' }, brood: { name: '母虫' },
    heap: { name: '障害物' },
    nest: { name: '小さな巣' }, greatnest: { name: '大きな巣' }, mothernest: { name: '母巣' }, fortnest: { name: '要塞巣' },
    gland: { name: '分泌腺' }, thorn: { name: '棘の塔' }, furnace: { name: '動力炉' }, greatfurnace: { name: '大型動力炉' }, mine: { name: '火種地雷' }, colossus: { name: '巨像' }, massif: { name: '山塊' },
  },
  allies: {
    trooper: { name: '軽機甲' }, launcher: { name: '砲撃機甲' }, walker: { name: '重機甲' }, tank: { name: '対装甲戦車' },
  },

  abilities: {
    dash: { name: 'ダッシュ', key: 'Shift', desc: 'ダッシュ中はダメージを受けず、小型の敵を押しのけます。' },
    airJump: { name: '空中噴射', key: '空中でSpace', desc: '空中でもう一度跳び上がります。' },
    slam: { name: '衝撃着地', key: '着地時', desc: '着地時に周囲の敵を押しのけます。' },
    seeker: { name: '誘導ロケット', key: '右クリック', desc: 'ロケットが重装甲の敵を自動で追尾します。' },
  },
  weapons: {
    gatling: { name: 'ガトリング', desc: '連射が速く射程も長い標準武器です。重装甲は貫通できません。' },
    scatter: { name: '散弾砲', desc: '散弾を続けざまに放ちます。近いほど強く、離れると威力が大きく落ちます。' },
    piercing: { name: '貫通砲', desc: '遠距離からでも重装甲を撃ち抜き、一列に並んだ敵を貫きます。' },
    autocannon: { name: '機関砲', desc: '命中するか最大射程に達すると爆発します。近くに群がる敵に有効です。' },
  },
  upgrades: {
    armor: { name: '装甲強化', desc: '最大装甲 +15%' },
    cannon: { name: '砲身交換', desc: '主兵装ダメージ +10%' },
    uplink: { name: '軌道通信強化', desc: '支援クールダウン -6%' },
    rockets: { name: 'ロケット急速装填', desc: (now: string | number, next: string | number) => `肩部ロケットのリロード ${next ? `${now}秒 → ${next}秒` : `${now}秒`}` },
  },
  perks: {
    cannon: { name: '強化砲身', desc: '主兵装ダメージ +10%' },
    feeder: { name: '高速給弾機', desc: '主兵装の連射・リロード速度 +12%' },
    rockets: { name: 'ロケットポッド増設', desc: 'ロケット +2発' },
    uplink: { name: '軌道優先権', desc: '支援クールダウン -7%' },
    plating: { name: '追加装甲板', desc: '最大装甲 +15%、即時修理' },
    squad: { name: '軽機甲増員', desc: '軽機甲6機が合流、機甲分隊 +5機' },
    servo: { name: '駆動系強化', desc: '移動速度 +8%、ダッシュのクールダウン -20%' },
    scope: { name: '精密照準器', desc: '弱点ダメージ +35%' },
    reserve: { name: '予備機', desc: '予備機 +1' },
  },

  jobs: {
    sweep: { name: '掃討' }, hold: { name: '足止め' }, hunt: { name: '大型撃破' }, support: { name: '支援' },
  },
  calledTurrets: { gun: { name: 'ガトリングタレット' }, rocket: { name: 'ロケットタレット' } },
  strikes: {
    strafe: { name: '機銃掃射', desc: 'ビーコンを投げた方向に沿って、戦闘機が掃射します。重装甲にはダメージが小さくなります。' },
    cluster: { name: 'クラスター爆弾', desc: '空中で炸裂し、小型爆弾を広くばらまきます。重装甲は貫通できません。' },
    barrage: { name: '集中砲火', desc: '非常に広い範囲を焼け野原にします。大型の敵には効果が落ちます。' },
    napalm: { name: 'ナパーム', desc: '広い範囲をしばらく燃やします。素早い敵は炎を突っ切ります。' },
    sentry: { name: 'タレット投下', desc: '弾薬が尽きるまで射程内の敵を攻撃します。囲まれると簡単に壊されます。' },
    airstrike: { name: '爆撃機', desc: 'ビーコンを投げた方向に沿って大型爆弾を落とします。大型の敵に強く、範囲は狭めです。' },
    railgun: { name: 'レールガン', desc: '最も大きな敵を自動で狙い、続けて発射します。' },
    sunlance: { name: '太陽の槍', desc: '強力な光線が大型の敵を追いかけます。クールダウンは長めです。' },
    emp: { name: 'EMP弾', desc: '範囲内の敵を遅くし、装甲を一段階下げます。ダメージはほとんどありません。' },
    resupply: { name: '補給基地', desc: 'バリアを展開し、味方の修理とタレットの弾薬補給を行います。範囲内では、武器に応じてリロードか連射が速くなります。' },
    squad: { name: '機甲分隊', desc: '軽機甲と重機甲が合流して一緒に戦います。破壊されるまで残ります。同時に展開できるのは3分隊までです。' },
    wing: { name: '航空援護', desc: 'ドローン編隊がしばらく随伴し、周囲の敵の弱点を狙います。重装甲は貫通できません。' },
    armada: { name: '艦隊砲撃', desc: '方舟と新たに来た灯台艦二隻、航空編隊が、敵を一掃するまで攻撃します。要請できるのは一度だけです。' },
    mechdrop: { name: '機体投下', desc: '機体が破壊されるとすぐに要請できます。予備機を1機使います。' },
  },
  /** What a level of a strike's upgrade adds, by the trait it changes (STRIKE_GROWTH): (its `step`, the level it goes up from). */
  growth: {
    pass: '機銃掃射を1回追加',
    wait: (step: string) => `クールダウン ${step}`, bombers: (_: undefined, level: number) => ['横一列に3機', '後続1機', '後続2機'][level], life: (step: string) => `持続 ${step}`, pour: (step: string) => `持続 ${step}秒`, power: (step: string) => `火力 ${step}`, turrets: (guns: readonly ('gun' | 'rocket')[], level: number) => ({ gun: 'ガトリングタレットを1基追加', rocket: 'ロケットタレットを1基追加' })[guns[level]],
    cluster: ([bomblets, area]: readonly string[]) => `子爆弾 ${bomblets}、散布面積 ${area}`,
    radius: (step: string) => `半径 ${step}`, stay: ([radius, life]: readonly string[]) => `半径 ${radius}、持続 ${life}秒`, squad: ([light, gun, heavy]: readonly string[]) => `軽機甲 ${light}、砲撃機甲 ${gun}、重機甲 ${heavy}`, craft: ([craft, life]: readonly string[]) => `ドローン ${craft}機、持続 ${life}秒`,
  },

  structures: {
    refuge: { name: '避難所' }, generator: { name: '発電所' }, turbine: { name: '発電機' }, transformer: { name: '変圧器' }, train: { name: '列車' }, clinic: { name: '新里駅' }, truck: { name: '装甲車' },
  },
  townGun: { name: '防衛砲' }, turret: { name: '城壁砲' },
  defence: {
    lines: [
      { name: '第一防衛線', gates: [{ name: '川の水門' }, { name: '岩の水門' }] },
      { name: '第二防衛線', gates: [{ name: '早瀬の水門' }] },
      { name: '最終防衛線', gates: [{ name: '最後の水門' }] },
    ],
    core: { name: '誘導塔' },
    turrets: { siege: { name: '要塞砲' } },
  },
  breach: {
    lines: [
      { name: '外側の防壁', short: '外側', gates: [{ name: '左のゲート' }, { name: '中央のゲート' }, { name: '右のゲート' }] },
      { name: '中間の防壁', short: '中間', gates: [{ name: '左のゲート' }, { name: '右のゲート' }] },
      { name: '内側の防壁', short: '内側', gates: [{ name: '最後のゲート' }] },
    ],
    sizes: { small: { label: '小規模な巣' }, medium: { label: '中規模の巣' } },
  },
  bases: {
    small: { label: '小規模拠点' }, medium: { label: '中規模拠点' }, mother: { label: '母巣' }, large: { label: '大規模拠点' },
    brood: { label: '小さな巣穴' }, plated: { label: '大きな巣穴' }, // beside the convoy's road
  },
  /** Where the swarm has shut the convoy's road (CONVOY.blocks). */
  convoyBlocks: [{ name: '村の入口' }, { name: '橋の手前' }, { name: '川の向こう' }, { name: '放棄された車列' }, { name: '最後の峠' }],

  /** A base on the map, by its size and where it lies (0..3: north, south, east, west). */
  baseName(label: string, side: number) { return `${['北', '南', '東', '西'][side]}の${label}`; },

  /** brief: the rules of a mode, by which one picks it. A night of the story has its goals instead (orders.ts). */
  missions: {
    1: { title: '第一夜 · 葦ノ関の城壁' },
    2: { title: '第二夜 · 守るべきもの' },
    3: { title: '第四夜 · 巣' },
    4: { title: '第三夜 · ダム防衛' },
    5: { title: '第五夜 · 護送' },
    6: { title: '第六夜 · 突破' },
    7: { title: '最後の夜 · 灰の夜明け' },
    skirmish: { title: 'フリーバトル · 終わらない夜', brief: '予備機が尽きるまで持ちこたえます。' },
    defence: { title: '防衛線死守', brief: '夜が明けるまで誘導塔を守ります。水門が破られたら、次の防衛線へ後退します。' },
    breach: { title: '防壁突破', brief: 'ゲートのシールドを破り、内側の動力炉二基を壊すと、そのゲートが開きます。防壁ごとに一つ開ければ通れます。手前の巣を壊すと、押し寄せる敵が減ります。最後の防壁の先にある拠点は、すべて破壊しなければなりません。' },
  },
  difficulty: { story: { label: 'イージー' }, normal: { label: 'ノーマル' }, hard: { label: 'ハード' } },
  positions: {
    outpost: { name: '旧検問所' }, quarryWest: { name: '西の採掘場' }, quarryEast: { name: '東の採掘場' },
    rearPost: { name: '後方陣地' }, ridgeWest: { name: '西尾根陣地' }, ridgeEast: { name: '東尾根陣地' },
    northWest: { name: '北西高地陣地' }, northCrest: { name: '北山頂陣地' }, northEast: { name: '北東高地陣地' },
    westSpur: { name: '西崖陣地' }, eastSpur: { name: '東崖陣地' },
    bridgePost: { name: '第一道路陣地' },
    roadPost: { name: '第二道路陣地' },
  },
  sides: {
    outpost: { name: '旧検問所の電源を入れる', reward: { name: '検問所の機甲とタレットが起動' } },
    quarryWest: { name: '西の採掘場を起動', reward: { name: '西の採掘場の機甲とタレットが起動' } },
    quarryEast: { name: '東の採掘場を起動', reward: { name: '東の採掘場の機甲とタレットが起動' } },
    rearPost: { name: '後方陣地を起動', reward: { name: '後方陣地の機甲とタレットが起動' } },
    ridgeWest: supportPost('西尾根'), ridgeEast: supportPost('東尾根'),
    northWest: supportPost('北西高地'), northCrest: supportPost('北山頂'), northEast: supportPost('北東高地'),
    westSpur: supportPost('西崖'), eastSpur: supportPost('東崖'),
    bridgePost: supportPost('第一道路'),
    roadPost: supportPost('第二道路'),
    survivors: { name: '停止した軽機甲を再起動', reward: { name: '機甲14機が合流', some: '機甲{n}機が合流', none: '予備機を確保' } },
    beacon: { name: '防空標識灯を復旧', reward: { name: '集中砲火を1回追加', none: '支援クールダウン短縮' } },
    cache: { name: 'データを回収', reward: { name: 'パーツ +40' } },
  },
  salvage: {
    night: '生存報酬', kills: '倒した敵', caches: '補給箱', sides: 'サブ目標', bases: '破壊した敵拠点', giant: '山塊撃破',
  },

  /** The maps of the nights; those of free play are named by what stands on them. */
  maps: {
    nights: {
      1: { name: '葦ノ関要塞' }, 2: { name: '新里駅' }, 3: { name: '赤の峡谷' }, 5: { name: '葦ノ関への道' }, 7: { name: '葦ノ関要塞' },
    },
    defence: { name: '堰の谷' },
    complex: { name: '発電所' }, // the other place of the second night
    breach: { name: '旧露天鉱山' },
  },
  biomes: {
    ashplain: '灰の平原', township: '小都市', badlands: '荒野の峡谷', farmland: '田園', industrial: '工業地帯', metro: '大都市', frost: '雪原', hive: '虫の巣窟',
  },
  /** The choices of free play: {option: {value: word}}; the ground is one of biomes. */
  skirmish: {
    random: 'ランダム',
    settlement: { village: '村', farmstead: '農場', town: '小都市', city: '都市', industrial: '工業団地', outpost: '前哨基地', mining: '鉱山', ruins: '廃墟' },
    size: { small: '狭い', medium: 'ふつう', large: '広い' },
    weather: { clear: '晴れ', ash: '灰の雨', rain: '雨', snow: '雪', fog: '霧', storm: '嵐' },
    time: { dusk: '日暮れ', night: '真夜中', predawn: '夜明け前' },
  },
  /**
   * Place names: a root and an ending by kind of place. Every language has as many of each, so that a seed gives the same map in all.
   */
  places: {
    roots: ['葦沢', '松ヶ崎', '柳瀬', '銀嶺', '石神', '灰塚', '風間', '月見', '夕霞', '黒森', '赤岩', '白砂', '新田', '古里', '水無', '砂川', '鉄輪', '雲居',
      '霧沢', '星野', '榎田', '楢原', '栗林', '炭焼', '霜月', '沼尻', '早瀬', '鋼山', '赤土', '静川', '鳩沢', '鷲尾', '鶴巻', '杏沢',
      '梨木', '鈴鳴', '青葉', '灰谷', '灯野', '川辺', '桂木', '波立', 'つつじ野', '茅野', '白樺', '潮見', '墨沢', '熊沢'],
    /** What land of a biome is called. */
    regions: {
      ashplain: ['平原', '荒原', '台地'],
      township: ['盆地', '郷', '平'],
      badlands: ['峡谷', '渓谷', '荒野'],
      farmland: ['田園', '耕地', '平野'],
      industrial: ['工業地帯', '工業団地', '鉱山地帯'],
      metro: ['市街', '新市街', '都心'],
      frost: ['雪原', '高原', '氷原'],
      hive: ['巣窟', '巣穴', '大穴'],
    },
    join: (root: string, ending: string) => root + ending,
  },
};
