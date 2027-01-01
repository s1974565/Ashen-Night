// Radio chatter and tutorial hints, Japanese. A line is [speaker id, words]; when it is said: story/radio.ts.
// Who says it: Crane what the ship does (strikes, fire control and where it will not fire, squads, supplies, carriers), Dara our people and places (residents, trains, the convoy, walls, gates, the plant), Anvil danger, weak spots,
// hints and the player's own machine. Where two meet, whoever does it speaks. All wordings of one thing are one person's. Only a moment of the story may go to somebody else, and Dara is silent on night 3 once Mina's voice has been heard.
// Short and formal: what to do, what threatens, what has changed. Alarm may sound like it, and a word between friends has its place in the calm before a fight and after it, not in the thick of it.

/** Said on both of the breakthrough's battles: the night of the story and free play. */
const WALL_RULE = ['moru', 'どのゲートにもシールドがあります。まずそれを破り、内側の動力炉二基を破壊してください。攻撃の手を止めると、シールドは回復します。'] as const;
const WALL_BASES = ['moru', 'どの防壁にも、手前に巣があります。敵はそこから出てきます。'] as const;

export default {
  timed: {
    2: [
      ['moru', '黄色のマークが防衛目標です。そこへ向かう敵から倒してください。'],
    ],
    3: [
      ['moru', '大きな巣の位置を特定しました。マークをたどってください。'],
    ],
    4: [
      ['moru', '水門が破られたら、その防衛線は放棄します。後ろの防衛線まで下がってください。'],
    ],
    5: [
      ['dara', 'ソル、西から装甲車が来てる。東への道を切り開いて。'],
    ],
    6: [WALL_BASES, WALL_RULE],
    7: [
      ['dara', '一週間だけでいい、サイレンなしでぐっすり眠ってみたい。それがあたしの願いだよ。'],
    ],
    defence: [
      ['moru', '水門が破られたら後退してください。いちばん後ろの誘導塔を守りきれば大丈夫です。'],
    ],
    breach: [WALL_BASES, WALL_RULE],
  },
  // by event type or a key the HUD gives
  events: {
    bounce: ['moru', '弾が弾かれています。装甲の薄い背中を狙うか、ロケットを使ってください。'],
    rocketBounce: ['moru', 'ロケットが弾かれています。もっと強力な爆撃を要請するか、弱点を撃ってください。'],
    eject: ['moru', '脱出を確認。機体投下のコードを入力してください。'],
    colossusArrive: ['moru', '赤い円は巨像が踏む場所、長い帯は光線が通る場所です。避けてください。'],
    massifArrive: ['moru', '中央の光っている部分が弱点です。火力を集中してください。'],
    massifBounce: ['moru', '岩の部分は撃ち抜けません。胴体中央の光を狙ってください。'],
    colossusBounce: ['moru', '胴体は撃ち抜けません。頭の上で光る玉を狙ってください。'],
    volley_spore: ['moru', '胞子が降ってきます。赤い円の隙間へ逃げてください。'],
    volley_trail: ['moru', '爆発が一直線に続きます。横へ避けてください。'],
    volley_resin: ['moru', '燃える樹脂です。火が消えるまで踏まないでください。'],
    volley_husk: ['moru', '殻が割れると、中から幼体が出てきます。距離を取ってください。'],
    dawn: ['dara', '日が昇る！　残ったやつを片づければ終わりだよ。'],
    baseAlert: ['moru', 'あの拠点のコアを壊せば、そこからはもう出てきません。'],
    nestStirs: ['moru', '巣が膨らむと、すぐに敵があふれ出します。下がりながら撃ってください。'],
    shieldWear: ['moru', '敵のシールドです。破れるまで、内側は攻撃できません。爆撃も使ってください。'],
    trainIn: ['dara', '列車が入ってくる！　みんなが乗り終わるまで食い止めて！'], // at 새터 on night 2
    codeFail: ['moru', 'コードが違います。最初から入力し直してください。'],
    allySpawn: ['crane', '青い表示は味方です。爆撃の際は注意してください。'],
    resupplied: ['crane', '補給基地の中では、機体が修理され、リロードも速くなります。'],
    wingUp: ['crane', '航空援護が到着しました。長くはとどまれません。'],
    townGuns: ['dara', 'ここには防衛砲がある。きつくなったら、そのそばで戦って。'], // near a settlement that has some
    domeUp: ['crane', 'バリアの中に敵は入れません。中で戦ってください。'],
    emp: ['crane', '敵の動きが鈍り、殻も弱くなりました。今のうちに攻撃してください。'],
    sideHow: ['moru', '緑の円の中に立っているだけで大丈夫です。'],
    outpostOn: ['crane', '検問所が起動しました。敵がそちらに群がる間に、巣を叩いて離脱してください。'],
    quarryOn: ['crane', '採掘場の機甲が動き出しました。敵がそちらに気を取られている間に、巣を叩いて離脱してください。'],
    postOn: ['crane', '陣地が起動しました。敵がそちらに群がる隙に、巣を叩いて離脱してください。'],
    picksOffer: ['crane', '強化装備です。数字キーで一つ選んでください。'],
    extractCall: ['crane', '回収艇が出発しました。到着まで持ちこたえてください。'],
    extractArrive: ['crane', '回収艇、着陸。搭乗が終わるまで円の中にいてください。'],
    extractFail: ['crane', '回収艇が引き返しました。しばらくすれば、また要請できます。'],
    liftHere: ['crane', '輸送船が到着しました。真下まで来れば、すぐに収容します。'],
  },
  // in place of `events` on night 1
  eventsAtNight1: {
    dawn: ['dara', '日が昇る。……生きてる。あたしたち、生き残ったんだ。'],
    // the calm before: a look round on the wall, a few of the swarm, and a strike to try out
    villageLanded: ['dara', '来たね。城壁に上がってきて。ぐるっと見ておくといいよ。'],
    wallReached: ['dara', 'やつらが上ってくるのは、下に見えるあの道だけ。'],
    fewComing: [
      ['moru', '城壁の下、少数が接近中です。'],
      ['dara', '今夜はあれで全部だよ。肩の力を抜いて。みんな方舟に乗れるって、バスで歌って大騒ぎしてる。'],
    ],
    tryStrafing: ['crane', '前方の群れに、機銃掃射を要請してみてください。ビーコンを投げるだけです。'],
    strafingDone: ['dara', 'いいね。今夜はみんな早く寝られそうだ。'],
    // More than anybody has ever seen; why tonight is not known before the fourth night. In the order in which they come.
    massSeen: [
      ['dara', '待って。あれは何？'],
      ['moru', '地平線が敵で埋まっています。数えきれません！'],
    ],
    peopleFlee: ['dara', '住民を避難させて！　荷物は捨てて、早く！'],
    manGuns: ['dara', '要塞砲を動かして！　全門！'], // right after the sirens
    gunsWake: ['crane', '要塞砲、射撃開始。遠くの敵は砲が引き受けます。ソルは城壁の前を守ってください。'],
    wallHolds: [
      ['moru', '敵が減りません。後ろから次々に押し寄せてきます。'],
      ['moru', 'いつもなら、とっくに引き揚げているはずです。なぜ今夜に限って違うのか、わかりません。'],
    ],
    chargersRam: ['dara', '突撃虫が城壁に体当たりしてる！'],
    // the first colossus: nobody alive has seen one, but the old records have its name
    giantSeen: [
      ['moru', '大型の熱源が接近。巨像です。記録の中にしかいなかった敵です。'],
      ['dara', 'あんなにでかいの？'],
      ['crane', '要塞砲、巨像に火力を集中！'],
    ],
    // the player's rounds glance off it, and some seconds later the weak spot, whose mark comes with the words
    shellsBounce: ['moru', '胴体に当たった弾が、すべて弾かれています！'],
    weakSpotSeen: ['dara', 'ソル、あいつの頭の上に光る玉が見える？　あそこには殻がない。あれを撃って！'],
    colossusBounce: null, // those two speak
    giantAims: ['moru', '巨像の口に光が集まっています。避けてください、ソル！'],
    wallCracks: ['dara', 'あの距離から城壁を切り裂いてる！'],
    wallWorn: ['dara', '城壁にひびが入った！　もうすぐ崩れる！'], // the first piece that is about to go, whatever wore it
    giantMarked: ['crane', '巨像の位置をマークしました。足元に集中砲火を要請してください。'],
    giantFallsToStrike: ['crane', '命中。巨像が倒れます。'],
    giantFallsToGuns: ['crane', '要塞砲が巨像を仕留めました。'],
    giantFallsToYou: ['dara', 'あんたが仕留めたの？　やったね、ソル！'],
    colossusArrive: null, // those above speak
    // the rampart of 갈대목, which has never been broken
    wallBreaks: [
      ['dara', '城壁が崩れた！　中に入ってくる！'],
      ['dara', '守備隊、持ち場を死守！　ソル、あの穴をふさいで！'],
    ],
    lastBus: ['dara', '最後のバスが出るよ。'], // once the wall is broken: these flee
    yardFalls: ['dara', 'あちこち破られた！　奥に入り込むやつから倒して！'],
    innerFalls: ['dara', '避難所にはまだ人がいるんだ！　あそこまで行かせないで！'],
    structureDown: ['dara', '避難所が破られた！　ソル、そこから逃げて！'],
    otherPosts: [
      ['crane', 'ほかの陣地も突破されました。すべて同じ時刻です。'],
      ['moru', 'ここだけではなかったのですね。日が昇るまで持ちこたえてください。'],
    ],
  },
  /**
   * Night 2. At the station: {left} people still wait for a train; at the power complex the night buys the time to fortify it. What may happen more
   * than once is in `react` (strikeAsk and its kin).
   */
  eventsAtNight2: {
    dawn: null, // how the place stands decides it (events/goals.ts)
    dawnStation: ['dara', '日が昇ったよ。やつらが引いていく。駅はまだ立ってる。'],
    dawnWorks: ['dara', '日が昇ったよ。やつらが引いていく。灯りもまだついてる。'],
    dawnFallen: ['dara', '日が昇ったよ。やつらが引いていく。'],
    evacStart: ['dara', '列車はどんどん出してる。まだ{left}人残ってる。'],
    evacHalf: ['dara', '半分は出られた。あと{left}人。'],
    evacDone: ['dara', '最後の列車が出たよ。ホームは空っぽだ。'],
    trainHit: ['dara', '列車がやられてる！　長くは持たない！'],
    trainLost: ['dara', '列車がやられた……住民が乗ってたのに。'],
    trainLostEmpty: ['dara', '列車が一本やられた。空の列車だったけど。'],
    peopleHunted: ['dara', 'やつらが住民のほうへ行く！　止めて！'],
    stationBroken: [ // the barricades around it: from here on strikes fall inside as well, but never on the platforms and the tracks
      ['dara', 'やつらが駅に入ってくる！　みんな逃げて！'],
      ['crane', 'これより、バリケードの内側も爆撃します。'],
    ],
    // the power complex: the outer line stands, inside it crews still build, and no strike falls there until that line is broken; on its machinery none ever does
    complexStart: ['dara', '中はまだ工事中。作業員がいるから、爆撃は外側だけにして。'],
    worksGun: ['dara', '中にタレットを一基立てた。どんどん増やしていくよ。'],
    worksDone: ['dara', '工事が終わった！　これでなんとか持ちこたえられる！'],
    outerBroken: [
      ['dara', '外側が破られた！　作業員は避難して！'],
      ['crane', 'これより、内側も爆撃します。'],
    ],
    crewLost: ['dara', '作業員がやられてる！　あいつらから先に倒して！'],
  },
  /**
   * Night 3: the ash over the canyon is shut to the ship, and human voices call for help from inside it (`signal`), several of them. All are one insect's, Echo's, that sits in a house of the
   * deserted village; where, nobody can tell until the last nest has fallen.
   */
  eventsAtNight3: {
    postStopped: ['moru', 'ソル、陣地が一つ沈黙しました。ほかの陣地も長くは持たないでしょう。'],
    postDry: ['crane', '弾の切れたタレットのそばに、補給基地を要請してください。また撃てるようになります。'],
    postsFalling: ['crane', 'さらに二つの陣地が沈黙しました。ソル、急いで巣を叩いてください。このままでは押し切られます。'],
    // 〈ザザッ〉: noise on a signal out of the ash, read but never to be spoken by a voice
    dawn: null, // the night ends with what is found
    // on the way down to the closed ash
    ashVoice: ['signal', '……ここに、人がいます……〈ザザッ〉……聞こえますか？'],
    ashBeacons: [
      ['crane', '灰のせいで、上からは見えません。巣にビーコンを投げてください。'],
      ['crane', '着陸地点の後ろに陣地があります。緑の円の中に立てば、機甲とタレットが起動します。'],
    ],
    // on the ground: each voice as it is heard for the first time, faint; all of them from the same place
    signal1: [
      ['signal', '誰かいますか？　〈ザザッ〉……ここです。人がいます。'],
      ['moru', '北からの信号です。巣の雑音のせいで、位置は特定できません。'],
    ],
    signal2: [
      ['signal', '助けてください。足をけがして、動けないんです……〈ザザッ〉……動けないんです。'],
      ['moru', '先ほどとは別人ですが、息づかいがまったく同じです。'],
    ],
    signal3: [
      ['signal', 'ママ。マ、ママ……〈ザザッ〉……ここにいるよ。暗いよ……'],
      ['dara', '……この声。ミナの声だ。'],
      ['moru', '夕方に聞いたものと、途切れるところまで同じです。'],
      ['crane', '……ダラ？'], // no answer
    ],
    signalMasked: ['moru', '巣はすべて崩れました。まだ敵の音に信号が埋もれています。残りの敵を片づけてください。'],
    signalLeft: [
      ['moru', '……静かになりました。信号がはっきり受信できます。'],
      ['crane', '北の村です。ソル、マップにマークした家を確認してください。'],
    ],
    signalNear: ['signal', 'ママ……ここにいるよ。暗いよ……'],
    signalFound: [
      ['moru', '人間ではありません。手のひらほどの虫が一匹です。'],
      ['echo', '……ママはどこ？'],
      ['crane', 'あれが……しゃべった？　ソル、今すぐ撃ち殺してください！'],
      ['dara', '待って。……ミナの声をどこで聞いたのか、聞き出さないと。'],
      ['sol', '私が連れて帰ります。'],
      ['sol', '……おいで。とりあえず乗って。'],
      ['echo', '……どこ行くの？'],
      ['sol', '灯台艦。しっかりつかまってて。'],
    ],
    nestPlates: ['moru', '大きな巣です。先に外側の装甲板をはがしてください。ロケットを使えば早く済みます。'],
    motherSeen: ['moru', '丘ほどもある巣です。ほかの巣はすべて、あそこから生まれたようです。'],
    // it wears from outside, slowly; each gland that dies takes a quarter of it
    motherShield: ['moru', 'シールドです。中に入って周囲の分泌腺を壊せば、より早く消えます。'],
    giantNear: [
      ['moru', '巨像がこちらへ来ます。'],
      ['crane', '上からは見えません。ビーコンを投げてくれれば、そこを撃ちます。'],
    ],
    giantMore: ['moru', '灰の中から、巨像がもう一体出てきます。'],
  },
  // night 4: the first 산괴, of which the records have a single sighting
  eventsAtNight4: {
    colossusArrive: ['moru', '巨像です。赤い円と長い帯を避けてください。'],
    titanWarn: [
      ['dara', '待って、あれ……山が動いてる。なんなの、あれ！？'],
      ['moru', '山塊です。偵察記録に、一度だけ記載があります。こちらへ来ます。'],
    ],
    massifArrive: [
      ['dara', 'あんなの、どうやって止めろっていうの！'],
      ['moru', '中央の光っている部分が弱点です。火力を集中してください。'],
    ],
    massifBounce: ['moru', '殻が厚く、すべて弾かれます。中央の光を狙ってください。'],
    massifDown: ['dara', '倒れた……あれが倒れた！　ソル、あんた、何を仕留めたかわかってる？'],
    coreDown: [
      ['dara', 'ダムが決壊した！　低いところにいる人は、全員高い場所へ避難して！'],
      ['dara', 'ソル、とにかくそこから離れて！'],
    ],
  },
  // night 5: the carriers, what lies over their road, and the bases beside it
  eventsAtConvoy: {
    dawn: ['dara', '最後の一台が入ったよ。……お疲れさま、ソル。'],
    convoyGateClosing: ['dara', '全部入った。門を閉めるよ。'],
    roadBase: ['moru', '道沿いの拠点から敵が出てきます。拠点を破壊してください。'],
    convoyHalt: ['dara', '道がふさがれてる！　あれをどけないと、一台も通れない！'],
    legQuiet: ['moru', 'この区間の拠点はすべて破壊しました。道の両側を警戒してください。'],
    convoyLast: ['dara', 'もうふさがってる場所はない。門まで一気に走って！'],
    escortReinforced: ['crane', '{name}で生き残った機甲が、車列に合流します。'],
    escortThin: ['crane', 'ソル、護衛の機甲がかなり減っています。車列を守ってください。'],
    escortCritical: ['dara', 'ソル、護衛がもうほとんど残ってない！　このままじゃ持たない！'],
    carrierIn: ['dara', '着いた！　あと少しだよ！'], // the first through the gate, with others still on the road
    // the first three that are lost, while others are still on the road; of more nobody speaks
    carrierLost1: [
      ['dara', 'だめ……！　……くそっ。'],
      ['crane', '……一台を失いました。残りの車両を守ってください。'],
    ],
    carrierLost2: ['crane', '……また一台、止まりました。振り返らずに進んでください。'],
    carrierLost3: [
      ['dara', 'くそっ……知った顔が乗ってたのに。'],
      ['crane', '……名前は私が書き留めておきます。残りの車両をお願いします。'],
    ],
    convoyLost: ['crane', '装甲車隊の信号が……一つもありません。'],
  },
  // where the player's side holds the gates (night 4 and the defence)
  eventsAtGates: {
    dawn: ['dara', '日が昇った！　塔はまだ立ってる。'],
    gateStruck: ['dara', '一撃で門がひしゃげた！　あいつから倒して！'],
    coreDown: ['dara', '塔の光が消えた……大丈夫。また建て直せばいい。あんたは生きて帰ってきて。'],
    pilotDown: ['crane', '回収艇が向かっています。もう少しだけ耐えてください、ソル。'],
  },
  // night 6: the base over the mine has fallen, something deep below screams, and far away something answers
  eventsAtNight6: {
    roofFirst: ['crane', '崩れました！　記録は正しかったんです。これで、あの中まで爆撃が届きます。'], // Crane had only guessed that it would
    titanWarn: ['moru', '地面が割れます。山塊です！'],
    dropView: [
      ['crane', 'あれが大穴です。……思っていたより、ずっと大きいですね。'],
      ['moru', '見えているのは屋根だけです。すべて、あの下にあります。'],
    ],
    scream: [
      ['moru', '地の底から音がします。拠点の音ではありません。'],
      ['dara', '地面が……泣いてるみたい。'],
      ['crane', '待ってください。遠くで何かが応えました。'],
    ],
  },
  // where the swarm holds them (night 6 and the breakthrough)
  eventsAtWalls: {
    baseAlert: ['moru', 'あの巣のコアを壊せば、そこからはもう出てきません。'],
    dawn: ['dara', '拠点が沈黙した！　もう上がってきて、ソル。'],
    titanWarn: ['moru', '山塊です。今回は、あの殻を撃ち抜ける戦車があります。'],
    titanAgain: ['moru', '遠くから、山塊がもう一体来ます。'],
    // the shell over the pit: a piece of it comes down with each wall, and stops every strike until then
    roofFirst: ['crane', '入口の上の屋根が崩れました。これで、あの中まで爆撃が届きます。'],
    roofCracks: ['moru', '屋根にひびが入っています。マークされた場所から離れてください！'],
    roofBlocks: ['crane', '屋根に阻まれました。先に、前方のゲートの動力炉を破壊してください。'],
    roofLast: ['crane', '拠点の真上が開きました！　ありったけ要請してください、ソル！'],
  },
  // the last night, in the order of its beats
  eventsAtLast: {
    // colossi side by side, and more behind them
    lastColossi: [
      ['moru', '地平線に巨像です。一体や二体ではありません。'],
      ['dara', '本拠地は壊したのに、あいつらはどこから出てくるの！'],
      ['crane', 'もっと深いところから上がってきています！'],
    ],
    colossusArrive: null, // lastColossi speaks
    // every nest of the planet
    lastFlood: [
      ['crane', 'すべての巣が目を覚ましました。ハランじゅうの敵がここへ来ます！'],
      ['moru', 'ゆうべのあの音は、助けを呼ぶ声だったのですね。'],
    ],
    titanWarn: ['moru', '山塊が二体です！　巨像と一緒に来ます、ソル！'],
    massifArrive: null, // titanWarn speaks
    // overrun, and nowhere to go
    lastStand: [
      ['crane', 'もう持ちません！　後退してください！'],
      ['dara', '後退って、どこへ？　ここを抜かれたら後がない！　後ろはもう街なんだよ！'],
      ['moru', 'では、ここで踏みとどまります。最後まで一緒です、ソル。'],
      ['crane', '方舟から応答がありません。呼び続けています。もう少しだけ耐えてください！'],
    ],
    // nobody listens to Echo at first, then all of them do, and it changes nothing
    plea: [
      ['dara', '破られる！　もう止められない！'],
      ['dara', 'クレイン、爆撃をもっと増やせないの？'],
      ['crane', 'これが限界です！　これ以上は速くできません！'],
      ['echo', 'うた、うたえるよ。'],
      ['dara', 'え？　今なんの話をしてるの！'],
      ['moru', '今は緊急事態です。あとで聞きます。'],
    ],
    lullaby: ['echo', 'きいたら、みんな、ねむくなるよ。'],
    lullabyCharge: [
      ['crane', '敵の動きが止まりました！'],
      ['dara', '今だ！　全員、撃て！'],
    ],
    lullabyEnd: [
      ['dara', 'やつらが目を覚ます！　コダマ、もう歌えないの？'],
      ['echo', 'むり。のど、青くなっちゃった。'],
      ['dara', '青くなった？　いったい何を言ってるの！'],
      ['crane', 'なんとか、もう一度だけ眠らせる方法はありませんか？'],
      ['echo', 'ない。のど、青くなったんだってば。'],
    ],
    stillComing: ['moru', '後ろから次々に来ます。終わりが見えません。'],
    gunLost: ['dara', 'タレットが全部やられる！　このままじゃ持たない！'],
    // Crane calls out to all of Haran
    fleetCall: [
      ['crane', 'ハラン全域に告げます。こちら灯台艦。方舟が来ます。'],
      ['crane', 'たった今、応答がありました！　もうすぐそこです！'],
    ],
    fleetSeen: ['dara', '街の上に光が……あれが全部、一隻の船なの？'],
    fleetArrive: [
      ['crane', '方舟です！　私たちの信号を受けて、夜どおし全速力で来てくれました！'],
      ['moru', '灯台艦三隻が、十二年ぶりにそろいましたね。大物はレールガンに任せてください。'],
    ],
    // the great bombardment
    bombardReady: ['crane', '方舟と二隻の灯台艦、砲撃準備完了です。ビーコンを投げてください、ソル。'],
    bombard: ['moru', '衝撃に備えてください。非常に大きな爆発が来ます。'],
    dawn: ['dara', '日が昇る。ソル、日が昇ったよ！'],
  },
  // by enemy type; one that is not here is not announced
  firstSeen: {
    beetle: ['moru', '甲虫は正面が硬い敵です。背中を撃つか、ロケットを使ってください。'],
    charger: ['moru', '突撃虫は、地面の赤い帯に沿って突進してきます。横へ避けてください。'],
    furnace: ['moru', '動力炉は、胴のまわりで燃えている穴が弱点です。'],
    mine: ['moru', '地面に火種地雷があります。離れたところから撃って爆破してください。'],
  },
  // {strike} and {code}: the name and the arrows of the strike to call
  tutorial: [
    '<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> 移動 · <b>マウス</b> 視点 · <b>左クリック</b> 射撃',
    '光る<b>弱点</b>を撃つ',
    '<kbd>Space</kbd> ジャンプ · 空中でもう一度押すと二段ジャンプ',
    '<b>方向キー</b>で{strike}を要請 · {code}',
    '<b>左クリック</b>で地面に投げる · <kbd>X</kbd> 取消',
    '着弾地点から離れる',
  ],
  rocketHint: '<b>右クリック</b> 肩部ロケット', // once, when the first machine with a thick shell is near
  abilityHints: {
    dash: '<kbd>Shift</kbd> ダッシュ · 短時間無敵',
    airJump: '空中で<kbd>Space</kbd>をもう一度押すと高く跳び上がります',
    slam: '高く跳んで着地すると、群れを押しのけます',
    seeker: 'ロケットが重装甲の敵を追尾するようになりました',
  },
  // {side} is a compass point, {dir} the way to turn
  react: {
    tankWarn: [['moru', '貯蔵タンクが過熱しています。離れてください！']],
    flank: [
      ['moru', '{dir}から敵が回り込んでいます。'],
      ['moru', '{dir}に注意。敵が回り込んできます。'],
    ],
    // by mission
    horde: {
      1: [['crane', '{side}側は一面、敵です。爆撃はすべて準備できています。']],
      2: [['moru', '{side}側は一面、敵です。']],
      4: [['moru', '谷の果てまで、すべて敵です。水門の前を守ってください。']],
      5: [['moru', '野原一面、敵です。']],
      6: [['moru', '拠点を失った敵が、すべて押し寄せてきます。']],
      defence: [['moru', 'すべての水門に敵が押し寄せてきます。']],
      breach: [['moru', '拠点を失った敵が、一斉に来ます。']],
      default: [['moru', '{side}側は一面、敵です。']],
    },
    // no word of how many are left: more may have come by the time it is said
    bossDown: [
      ['moru', '巨像撃破。'],
      ['moru', '巨像が倒れました。'],
      ['moru', '巨像を仕留めました。'],
    ],
    // night 2, once the outer line is broken: a strike is to fall where people are, so Crane asks back; then it is called off, or called all the same
    strikeAsk: [
      ['crane', 'まだ避難が終わっていない場所です、ソル。本当に要請しますか？'],
      ['crane', 'そこはまだ避難中です。本当に要請しますか？'],
    ],
    strikeOff: [
      ['crane', '了解しました。爆撃を中止します。'],
      ['crane', '爆撃を中止しました。別の場所を指定してください。'],
    ],
    strikeSirens: [
      ['crane', '……了解しました。サイレンを鳴らします。全員、逃げてください！'],
      ['crane', '爆撃が来ます！　全員、逃げてください！'],
    ],
    strikeHitPeople: [['dara', '住民に当たった！　衛生兵、早く！']],
    strikeMissedPeople: [['dara', 'みんな逃げられた。けが人はいないよ。']],
    // the same night at the power complex: a strike inside the outer line is not flown at all; and one that hit the crew after that line broke
    strikeDenied: [
      ['crane', '内側に作業員がいます。爆撃を中止します。'],
      ['crane', '内側はまだ工事中です。爆撃を中止します。'],
    ],
    strikeDeniedStation: [ // the same at the station
      ['crane', '駅構内に住民がいます。爆撃を中止します。'],
      ['crane', '駅構内はまだ避難中です。爆撃を中止します。'],
    ],
    strikeDeniedPlatform: [ // after the line broke, all night
      ['crane', 'ホームに住民がいます。爆撃を中止します。'],
      ['crane', 'ホームと線路は撃てません。爆撃を中止します。'],
    ],
    strikeDeniedConvoy: [ // on the carriers of the convoy, all night
      ['crane', '車両に住民が乗っています。爆撃を中止します。'],
      ['crane', '装甲車に近すぎます。爆撃を中止します。'],
    ],
    convoyWaits: [['dara', 'この先に爆撃が来るね。終わるまで車列を止めておくよ。']], // the player's own strike lies across the road
    convoyFlees: [ // some of them are on ground that a strike is marked for, and get off it
      ['dara', 'ここに落ちる！　みんな散って！'],
      ['dara', 'マークが車に近すぎる！　どいて！'],
    ],
    strikeDeniedHomes: [ // on the town or the shelter of the first night, all night
      ['crane', '住民のいる場所です。爆撃を中止します。'],
      ['crane', '住民に近すぎます。爆撃を中止します。'],
    ],
    strikeDeniedPlant: [ // on the machinery of the power complex, all night
      ['crane', '発電設備のある場所です。爆撃を中止します。'],
      ['crane', '発電設備に近すぎます。爆撃を中止します。'],
    ],
    strikeDeniedRoof: [ // most of it would go off on the swarm's roof, wherever the ship hangs
      ['crane', '屋根に阻まれます。爆撃を中止します。'],
      ['crane', '屋根の下なので届きません。爆撃を中止します。'],
    ],
    strikeDeniedLand: [ // most of it would go off on a slope or a dam, wherever the ship hangs
      ['crane', '山の斜面に阻まれます。爆撃を中止します。'],
      ['crane', '山の斜面に遮られて届きません。爆撃を中止します。'],
    ],
    strikeDeniedTied: [ // the roof or a slope is in the way from where the ship hangs, and what it is about keeps it there
      ['crane', '射撃中のため、位置を変えられません。爆撃を中止します。'],
      ['crane', '今は射角が取れません。爆撃を中止します。'],
    ],
    strikeDeniedFull: [ // as many squads of the player's stand as may
      ['crane', '灯台艦が指揮できる機甲の数が上限に達しています。今はこれ以上送れません。'],
      ['crane', 'まだ上限です。空きが出たら送ります。'],
    ],
    shipJump: [['crane', 'ここからは射角が取れません。位置を変えます。']], // the roof bars the way from where the ship hangs: it jumps to another place first
    plantHit: [
      ['dara', 'やつらが設備に取りついた！　引きはがして！'],
      ['dara', 'また設備に取りつかれた！　そいつらから片づけて！'],
    ],
    plantLost: [['dara', '設備が一つやられた！　これ以上失ったら発電所が止まる！']],
    plantLast: [['dara', 'あと一つ失ったら終わりだ！　設備を最優先で守って！']], // one more, and the night is lost
    // the player's own strike has hit the player, or a gate, a building or a carrier ({name}); and the crew of the power complex
    ownSelf: [['crane', '今のは私たちの爆撃です。近すぎます！']],
    ownSite: [['crane', '爆撃が{name}に当たりました！　もっと離して要請してください！']],
    strikeHitCrew: [['dara', '作業員に当たった！　あたしたちの爆撃だよ！']],
    trainLostAgain: [['dara', 'また列車がやられた！']],
    // squads that replace a fallen one: none is ready; and tanks
    allyTank: [['crane', '支援戦車、準備完了。今から降ろします。']], // each that follows the first
    squadNone: [['crane', '今は送れる分隊がありません。もう少しだけ耐えてください。']],
    // the fleet is there and waits, again and again
    beaconWanted: [['crane', '艦隊がビーコンを待っています。投げてください、ソル。'], ['crane', 'ソル、ビーコンです。投げれば、艦隊が総攻撃をかけます。']],
    gunEmpty: [['crane', '弾の切れたタレットがあります。その場所に補給基地を要請すれば、弾が補充されます。']],
    // one for each line, in order
    lineFall: [
      ['crane', '第二防衛線まで下がってください。'],
      ['crane', 'ここも放棄します。後ろに、もう一つ防衛線があります。'],
      ['dara', 'もう後ろには誘導塔しかない。そこで最後まで踏ん張ろう！'],
    ],
    shutOut: [['dara', 'ソル、なんで飛び降りたの？　その門はもう開けられないよ！']],
    // one for each wall, in order
    lineBreak: [
      ['crane', 'これからは、味方がここに降下します。敵の攻勢も激しくなるはずです。'],
      ['moru', '防壁を二つ突破しました。ですが、地面が揺れています。何か大きなものが来るようです。'],
      ['moru', '最後の防壁が開きました。中央の要塞巣と両側の巣を、すべて破壊してください。'],
    ],
    shieldDown: [['moru', 'シールドが破れました。次は動力炉を破壊してください。']],
    // the player keeps at the shield of the last base while furnaces feed it
    shieldFed: [
      ['moru', '{feeds}シールドを維持しています。先に動力炉を狙ってください。'],
      ['crane', 'シールドではなく動力炉です、ソル！　一つ止めるたびに、シールドが大きく削れます。'],
      ['dara', 'シールドばかり撃ってもきりがない。動力炉から壊して！'],
    ],
    coreBared: [['moru', 'コアが露出しました。ありったけ撃ち込んでください！']],
    burrow: [['moru', '地中から敵が上がってきます。土煙から離れてください。']],
    // by zone kind
    zone: {
      city: [['crane', '高い建物は爆撃で倒せます。下敷きにならないよう注意してください。']],
      industrial: [['moru', '赤い貯蔵タンクがたくさんあります。撃つと爆発します。']],
      river: [['moru', '水の中では動きが遅くなります。橋を渡ってください。']],
    },
  },
} as const;
