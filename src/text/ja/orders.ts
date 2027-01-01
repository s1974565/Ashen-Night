// What one has to do, for the screens before a mission (ui/orders.ts): two or three short lines each, in the order they are done. A list, or a function of
// {place, trucks, walls, leaveFrom}: numbers come from there, never from here. Only what the story has told by then: no surprise of the night, no way it may go wrong, no weapon.
const WALLS = ({ walls }: { walls: number }) => [`${walls}重の防壁を突破`, '最後の防壁の先にある敵拠点をすべて破壊'];
const ROOF = [['厚い屋根', '崩れるまで爆撃は通りません。']];
const closed = (where: string) => [['爆撃禁止', where]];
const GATES = ['水門で灰の群れを阻止', '夜明けまで誘導塔を死守'];

export default {
  head: '目標',
  goals: {
    1: ['城壁で灰の群れを阻止', '夜明けまで葦ノ関を死守'],
    2: ({ place }: { place: string }) => (place === 'generator'
      ? ['発電所に迫る灰の群れを阻止', '夜明けまで発電設備を死守']
      : ['新里駅に迫る灰の群れを阻止', '夜明けまで避難列車を防衛']),
    3: ['すべての巣を破壊', '救難信号を調査'],
    4: GATES,
    5: ({ trucks }: { trucks: number }) => ['ふさがれた道を突破', `装甲車${trucks}台を門まで護衛`],
    6: WALLS,
    7: ['葦ノ関に迫る残党を阻止', '朝、方舟が来るまで持ちこたえる'],
    skirmish: ({ leaveFrom }: { leaveFrom: number }) => ['押し寄せるウェーブを阻止', `ウェーブ${leaveFrom}から撤収可能`],
    defence: GATES,
    breach: WALLS,
  },
  limitsHead: '制約',
  /** Of a strike that cannot be called there; parts: what went into it and has come back, if anything. */
  closed: (parts: number) => (parts ? `使用不可（パーツ${parts}返却）` : '使用不可'),
  /** Over what the nights before have brought (T.screens.mods). */
  rewardsHead: '前夜までの成果',
  /** How the nights before went, to pick for a night from the menu (story/results.ts): what each row is about and its options by name; one without a word here is a number (count). */
  results: {
    head: 'ストーリーの結果', record: '自分の記録', restore: '自分の記録に戻す', nothing: '成果なし', locked: 'ロック中の選択肢は、ストーリーで実際に選ぶと解放されます。', count: (count: number | string) => `${count}台`,
    rows: {
      place: ['目的地', { generator: '発電所', clinic: '新里駅' }] as const,
      station: ['新里駅', { held: '守った', lost: '守れなかった' }] as const,
      trucks: ['護衛した装甲車', {}] as const,
      survivors: ['第六夜を生き延びた味方', { none: 'なし', usual: 'ふつう', many: '多い', own: '自分の記録' }] as const,
      power: ['発電所', { held: '守った', lost: '守れなかった' }] as const,
    },
  },
  /** What binds the player besides, as [what, its rule], only where a mission has such a rule: by its id, a list or a function as above. */
  limits: {
    1: closed('村、避難所'),
    2: ({ place }: { place: string }) => closed(place === 'generator' ? '発電設備、作業場' : '駅構内'),
    3: [['濃い灰', 'ビーコンを投げてから支援が届くまでの時間が、50%延びます。']],
    5: closed('護送中の装甲車'),
    6: ROOF,
    breach: ROOF,
  },
};
