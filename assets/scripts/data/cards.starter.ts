// GD-03 · 10 张初始卡（剑士 MVP）· 交付日 D5
// 字段与 B-分工案 §3.3 完全一致；数值为初值，GC-01 复核后覆盖（errata E6）
// 文案（name/desc/type/target/pool）归 GD，D20 冻结

import type { CardDef, CardPool, CardRarity, CardTarget, CardType, CardUpgrade, Effect, KeywordKey } from './cards';

interface StarterCardInput {
  id: string;
  name: string;
  desc: string;
  type: CardType;
  cost: number;
  effects: Effect[];
  pool: CardPool;
  target?: CardTarget;
  rarity?: CardRarity;
  keywords?: KeywordKey[];
  exhaust?: boolean;
}

function card(input: StarterCardInput): CardDef {
  return {
    id: input.id,
    name: input.name,
    desc: input.desc,
    type: input.type,
    cost: input.cost,
    rarity: input.rarity ?? 'common',
    target: input.target ?? 'none',
    effects: input.effects,
    keywords: input.keywords ?? [],
    exhaust: input.exhaust,
    pool: input.pool,
  };
}

const STARTER_CARD_BASE: readonly CardDef[] = [
  card({
    id: 'strike',
    name: '斩击',
    desc: '造成6点伤害。',
    type: 'attack',
    cost: 1,
    target: 'enemy',
    effects: [{ kind: 'damage', value: 6 }],
    pool: 'starter',
  }),
  card({
    id: 'quick_slash',
    name: '快斩',
    desc: '造成4点伤害。',
    type: 'attack',
    cost: 0,
    target: 'enemy',
    effects: [{ kind: 'damage', value: 4 }],
    pool: 'starter',
  }),
  card({
    id: 'sweep',
    name: '横扫',
    desc: '造成2点伤害，共3次。',
    type: 'attack',
    cost: 1,
    target: 'enemy',
    effects: [{ kind: 'damage', value: 2, hit: 3 }],
    pool: 'starter',
  }),
  card({
    id: 'sunder',
    name: '破甲',
    desc: '造成4点伤害，施加1层易伤。',
    type: 'attack',
    cost: 1,
    target: 'enemy',
    effects: [
      { kind: 'damage', value: 4 },
      { kind: 'debuff', key: 'vulnerable', value: 1 },
    ],
    keywords: ['vulnerable'],
    pool: 'starter',
  }),
  card({
    id: 'heavy_slash',
    name: '重斩',
    desc: '造成14点伤害。',
    type: 'attack',
    cost: 2,
    target: 'enemy',
    effects: [{ kind: 'damage', value: 14 }],
    pool: 'starter',
  }),
  card({
    id: 'defend',
    name: '格挡',
    desc: '获得5点护甲。',
    type: 'skill',
    cost: 1,
    target: 'self',
    effects: [{ kind: 'block', value: 5 }],
    pool: 'starter',
  }),
  card({
    id: 'iron_wall',
    name: '铁壁',
    desc: '获得10点护甲。',
    type: 'skill',
    cost: 2,
    target: 'self',
    effects: [{ kind: 'block', value: 10 }],
    pool: 'starter',
  }),
  card({
    id: 'brace',
    name: '应急',
    desc: '获得3点护甲。',
    type: 'skill',
    cost: 0,
    target: 'self',
    effects: [{ kind: 'block', value: 3 }],
    pool: 'starter',
  }),
  card({
    id: 'steady',
    name: '稳固',
    desc: '获得4点护甲，抽1张牌。',
    type: 'skill',
    cost: 1,
    target: 'self',
    effects: [
      { kind: 'block', value: 4 },
      { kind: 'draw', value: 1 },
    ],
    pool: 'starter',
  }),
  card({
    id: 'tactics',
    name: '战术',
    desc: '抽2张牌。',
    type: 'skill',
    cost: 0,
    target: 'none',
    effects: [{ kind: 'draw', value: 2 }],
    pool: 'starter',
  }),
];

// 初始牌组：10 张 = 5 攻击 + 4 防御 + 1 技能，无重复卡（便于跑分与图鉴对账）
// 战斗开始时用 rng(seed, 'battle') 洗牌
// GC-01 · 初始卡升级值（M-81 裁定允许升级，D16 冻结）
// 只写 effects：不改 type/target/keywords，每卡每局最多升 1 次（M-16）；文案由 GD 在 D20 冻结
export const STARTER_UPGRADES: Record<string, CardUpgrade> = {
  strike: { effects: [{ kind: 'damage', value: 9 }] },
  quick_slash: { effects: [{ kind: 'damage', value: 5 }] },
  sweep: { effects: [{ kind: 'damage', value: 3, hit: 3 }] },
  sunder: {
    effects: [
      { kind: 'damage', value: 5 },
      { kind: 'debuff', key: 'vulnerable', value: 1 },
    ],
  },
  heavy_slash: { effects: [{ kind: 'damage', value: 18 }] },
  defend: { effects: [{ kind: 'block', value: 7 }] },
  iron_wall: { effects: [{ kind: 'block', value: 14 }] },
  brace: { effects: [{ kind: 'block', value: 4 }] },
  steady: {
    effects: [
      { kind: 'block', value: 6 },
      { kind: 'draw', value: 1 },
    ],
  },
};

// 不可升级清单（M-81 的 tactics 例外：0 费抽 2 升抽 3 = 2.00 倍，超 0 费带 1.75 上限）
export const STARTER_NO_UPGRADE: readonly string[] = ['tactics'];

// 合并：有升级值的卡挂上 upgrade，tactics 保持无 upgrade（CD-13 据此置灰）
export const STARTER_CARDS: readonly CardDef[] = STARTER_CARD_BASE.map((cardDef) => {
  const upgrade = STARTER_UPGRADES[cardDef.id];
  return upgrade ? { ...cardDef, upgrade } : cardDef;
});

export const STARTER_DECK: readonly string[] = [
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
