// 回合与普攻基线表（§3.3，GC 维护；CD 只读）
// 数值取自 §3.3 契约注释；errata E3/E4 新增两个字段/枚举，待 D8 冻结确认
// - blockDecay 增加 'turnStart'：玩家/敌人护甲在"自己回合开始"清空（GD-02 §5），'turnEnd' 会让护甲在敌人行动前失效
// - maxHandSize：手牌上限 10，抽牌超出部分直接进弃牌堆（GD-02 §7），否则 tactics/steady 变废牌

export type TargetRule = 'front' | 'lowestHp' | 'random';
export type BlockDecay = 'turnStart' | 'turnEnd' | 'none';

export interface PlayerDef {
  hp: number;
  energyPerTurn: number;
  handSize: number; // 每回合初始抽牌数
  drawPerTurn: number;
  maxHandSize: number; // 手牌上限（errata E4）
  baseAttack: number;
  autoAttackHits: number;
  targetRule: TargetRule;
  blockDecay: BlockDecay;
  // 首个玩家回合是否保留护甲（M-03：禁止在代码里写死"第 1 回合跳过"）
  firstTurnKeepBlock: boolean;
  // 起始金币，GC-01a 定稿 50（GC-04 经济表引用）
  startGold: number;
}

export const PLAYER: PlayerDef = {
  hp: 70,
  energyPerTurn: 3,
  handSize: 5,
  drawPerTurn: 5,
  maxHandSize: 10,
  baseAttack: 6,
  autoAttackHits: 1,
  targetRule: 'front',
  blockDecay: 'turnStart',
  firstTurnKeepBlock: true,
  startGold: 50,
};

export const PLAYER_FIELDS: readonly string[] = [
  'hp',
  'energyPerTurn',
  'handSize',
  'drawPerTurn',
  'maxHandSize',
  'baseAttack',
  'autoAttackHits',
  'targetRule',
  'blockDecay',
  'firstTurnKeepBlock',
  'startGold',
];

export const TARGET_RULES: readonly TargetRule[] = ['front', 'lowestHp', 'random'];
export const BLOCK_DECAYS: readonly BlockDecay[] = ['turnStart', 'turnEnd', 'none'];
