/**
 * GD-03 · 10 张初始卡（剑士 MVP）· 交付日 D5
 *
 * 用途：CD-03（牌堆/抽牌/能量/弃牌/洗牌 + 自动普攻）可直接消费；CD-04 resolve() 按 effects 纯数值结算。
 * 字段与 `B-分工案` §3.3 CardDef / Effect 完全一致，未新增字段。
 *
 * 合并说明（给 CD）：
 *   1. 若 `data/cards.ts` 已由 CD-01/CD-02 建立，请删除本文件顶部「契约副本」段，改为
 *      `import type { CardDef } from './cards';`，并从 cards.ts 统一导出接口。
 *   2. `STARTER_DECK` 是新增的**数据常量**（非字段变更），CD-03 需要初始牌组构成；
 *      若 CD 已在别处定义牌组，以 CD 为准，本常量作废。
 *
 * 数值归属：`cost` / `rarity` / `effects` / `keywords` 的最终值由 GC-01（骨架 D6–D11 / 定稿 D13–D16）复核并覆盖，
 *   三张卡（sunder / iron_wall / tactics）的现行值已按 RV 裁定 M-20~M-22 落定，不再回退。
 *   冻结口径：卡表 / Effect / 8 hook / 意图契约合并为「冻结包 v0」，冻结日 **D12**（CN-001，见 M-13），非原 D8。
 * 文案归属：`name` / `desc` / `type` / `target` / `pool` 由 GD 维护，D20 冻结（§3.4）。
 * 升级（M-81 已允许）：9 张按 GC `STARTER_UPGRADES` 并入；`tactics` 的 0 费升级超带、待审，暂不提供 `upgrade`（营火置灰）。
 * 池卡（20 张）：文案见 `GD-03b-池卡文案表.md`，数值由 GC-01 写入 `cards.pool.ts`，本文件不含池卡。
 */

// ============ 契约副本（以 §3.3 为准，合并时删除） ============

export type CardType = 'attack' | 'skill' | 'power';
export type CardRarity = 'common' | 'uncommon' | 'rare';
export type CardTarget = 'enemy' | 'self' | 'none';
export type CardPool = 'starter' | 'common' | 'unlock';

export type Effect =
  | { kind: 'damage'; value: number; hit?: number }
  | { kind: 'block'; value: number }
  | { kind: 'draw'; value: number }
  | { kind: 'buff'; key: string; value: number }
  | { kind: 'debuff'; key: string; value: number };

export interface CardUpgrade {
  cost?: number;          // M-12：升级可改费用（如池卡 war_spirit 类）
  effects?: Effect[];
  exhaust?: boolean;
  desc?: string;          // GD 维护，必须与 effects 数字一致（M-40）
}

export interface CardDef {
  id: string;
  name: string;
  desc: string;
  type: CardType;
  cost: number;
  rarity: CardRarity;
  target: CardTarget;
  effects: Effect[];
  keywords: string[];
  exhaust?: boolean;
  pool: CardPool;
  upgrade?: CardUpgrade | null;  // E-13 / CN-007：null 表示「明确不可升级」，缺省表示「未配置」
}

// ============ 10 张初始卡 ============

export const STARTER_CARDS: CardDef[] = [
  {
    id: 'strike',
    name: '斩击',
    desc: '造成6点伤害。',
    type: 'attack',
    cost: 1, // GC-01 复核
    rarity: 'common',
    target: 'enemy',
    effects: [{ kind: 'damage', value: 6 }],
    keywords: [],
    pool: 'starter',
    upgrade: {
      effects: [{ kind: 'damage', value: 9 }],
      desc: '造成9点伤害。',
    },
  },
  {
    id: 'quick_slash',
    name: '快斩',
    desc: '造成4点伤害。',
    type: 'attack',
    cost: 0, // 0 费起手，用于验证「0 费牌」类遗物与费用边界
    rarity: 'common',
    target: 'enemy',
    effects: [{ kind: 'damage', value: 4 }],
    keywords: [],
    pool: 'starter',
    upgrade: {
      effects: [{ kind: 'damage', value: 5 }],
      desc: '造成5点伤害。',
    },
  },
  {
    id: 'sweep',
    name: '横扫',
    desc: '造成2点伤害，共3次。',
    type: 'attack',
    cost: 1, // GC-01 复核
    rarity: 'common',
    target: 'enemy',
    effects: [{ kind: 'damage', value: 2, hit: 3 }], // 逐段结算，见规则书 §4.2
    keywords: [],
    pool: 'starter',
    upgrade: {
      effects: [{ kind: 'damage', value: 3, hit: 3 }],
      desc: '造成3点伤害，共3次。',
    },
  },
  {
    id: 'sunder',
    name: '破甲',
    desc: '造成4点伤害，施加1层易伤。',
    type: 'attack',
    cost: 1, // M-20 裁定：1 费 4 伤 + 易伤 1
    rarity: 'common',
    target: 'enemy',
    effects: [
      { kind: 'damage', value: 4 },
      { kind: 'debuff', key: 'vulnerable', value: 1 },
    ],
    keywords: ['vulnerable'],
    pool: 'starter',
    upgrade: {
      effects: [
        { kind: 'damage', value: 5 },
        { kind: 'debuff', key: 'vulnerable', value: 1 },
      ],
      desc: '造成5点伤害，施加1层易伤。',
    },
  },
  {
    id: 'heavy_slash',
    name: '重斩',
    desc: '造成14点伤害。',
    type: 'attack',
    cost: 2, // GC-01 复核
    rarity: 'common',
    target: 'enemy',
    effects: [{ kind: 'damage', value: 14 }],
    keywords: [],
    pool: 'starter',
    upgrade: {
      effects: [{ kind: 'damage', value: 18 }],
      desc: '造成18点伤害。',
    },
  },
  {
    id: 'defend',
    name: '格挡',
    desc: '获得5点护甲。',
    type: 'skill', // §3.3 无 defend 枚举，防御牌统一 type='skill'（见 errata E2）
    cost: 1,
    rarity: 'common',
    target: 'self',
    effects: [{ kind: 'block', value: 5 }],
    keywords: [],
    pool: 'starter',
    upgrade: {
      effects: [{ kind: 'block', value: 7 }],
      desc: '获得7点护甲。',
    },
  },
  {
    id: 'iron_wall',
    name: '铁壁',
    desc: '获得10点护甲。',
    type: 'skill',
    cost: 2, // M-21 裁定：2 费 10 甲，对齐 2 费护甲基准
    rarity: 'common',
    target: 'self',
    effects: [{ kind: 'block', value: 10 }],
    keywords: [],
    pool: 'starter',
    upgrade: {
      effects: [{ kind: 'block', value: 14 }],
      desc: '获得14点护甲。',
    },
  },
  {
    id: 'brace',
    name: '应急',
    desc: '获得3点护甲。',
    type: 'skill',
    cost: 0,
    rarity: 'common',
    target: 'self',
    effects: [{ kind: 'block', value: 3 }],
    keywords: [],
    pool: 'starter',
    upgrade: {
      effects: [{ kind: 'block', value: 4 }],
      desc: '获得4点护甲。',
    },
  },
  {
    id: 'steady',
    name: '稳固',
    desc: '获得4点护甲，抽1张牌。',
    type: 'skill',
    cost: 1, // GC-01 复核
    rarity: 'common',
    target: 'self',
    effects: [
      { kind: 'block', value: 4 },
      { kind: 'draw', value: 1 },
    ],
    keywords: [],
    pool: 'starter',
    upgrade: {
      effects: [
        { kind: 'block', value: 6 },
        { kind: 'draw', value: 1 },
      ],
      desc: '获得6点护甲，抽1张牌。',
    },
  },
  {
    id: 'tactics',
    name: '战术',
    desc: '抽2张牌。',
    type: 'skill',
    cost: 0, // M-22 裁定：0 费抽 2（全表最低费倍率的补偿）
    rarity: 'common',
    target: 'none',
    effects: [{ kind: 'draw', value: 2 }],
    keywords: [],
    pool: 'starter',
    upgrade: null, // E-13：0 费抽 3 超带，明确不可升级；营火置灰。不再用白名单表达
  },
];

/**
 * 初始牌组（10 张 = 5 攻击 + 4 防御 + 1 技能，不含重复卡，便于跑分与图鉴对账）。
 * CD-03：按此顺序作为牌组初始序列，战斗开始时用 rng(seed,'battle') 洗牌。
 */
export const STARTER_DECK: string[] = [
  'strike',
  'quick_slash',
  'sweep',
  'sunder',
  'heavy_slash',
  'defend',
  'iron_wall',
  'brace',
  'steady',
  'tactics',
];

/**
 * E-13（CN-007）：不再使用 `STARTER_NO_UPGRADE` 白名单。
 * 「不可升级」用 `upgrade: null` 表达（见 `tactics`），lint:data 只需判「有对象 / 为 null」两种情况。
 */

