/**
 * GC-01 · 20 张池卡（剑士 MVP）· 数值 D16 定稿 / 结构按 GD-03b（D9）
 *
 * 单一事实源（解 id 双源，见 GC-01 §9）：
 *   data/cards.ts       契约（CardDef/Effect/Keyword/CardUpgrade）+ 初始 10 张（GD 维护）
 *   data/cards.pool.ts  池卡 20 张（本文件：GC 写 cost/rarity/effects/keywords/upgrade，
 *                       GD 在 D16 回填 name/desc/type/target/pool；本文件已按 GD-03b 结构预填）
 *   data/index.ts       CARDS = [...STARTER_CARDS, ...POOL_CARDS] + 运行时 id 唯一性断言
 *
 * 三条不可协商：
 *   1. id 全局唯一，上线后永不复用；两文件不得出现同一 id（lint:data 校验）。
 *   2. 效果结构由 GD-03b 锁定；GC 只改数值，改结构须走变更单。
 *   3. desc 的数字必须与 effects 一致（本文件已按 effects 自动渲染，改数值必须同步改 desc）。
 */
import type { CardDef } from './cards';

export const POOL_CARDS: CardDef[] = [
  {
    id: 'sunder_wave',
    name: '碎甲',
    desc: '造成3点伤害，施加1层易伤。',
    type: 'attack',
    cost: 1,
    rarity: 'common',
    target: 'enemy',
    effects: [
      { kind: 'damage', value: 3 },
      { kind: 'debuff', key: 'vulnerable', value: 1 },
    ],
    keywords: ['vulnerable'],
    pool: 'common',
    upgrade: {
      effects: [
        { kind: 'damage', value: 5 },
        { kind: 'debuff', key: 'vulnerable', value: 1 },
      ],
      desc: '造成5点伤害，施加1层易伤。',
    },
  },
  {
    id: 'armor_crush',
    name: '卸甲',
    desc: '造成11点伤害，施加1层易伤。',
    type: 'attack',
    cost: 2,
    rarity: 'rare',
    target: 'enemy',
    effects: [
      { kind: 'damage', value: 11 },
      { kind: 'debuff', key: 'vulnerable', value: 1 },
    ],
    keywords: ['vulnerable'],
    pool: 'common',
    upgrade: {
      effects: [
        { kind: 'damage', value: 15 },
        { kind: 'debuff', key: 'vulnerable', value: 1 },
      ],
      desc: '造成15点伤害，施加1层易伤。',
    },
  },
  {
    id: 'shield_bash',
    name: '盾击',
    desc: '造成5点伤害，施加1层虚弱。',
    type: 'attack',
    cost: 1,
    rarity: 'common',
    target: 'enemy',
    effects: [
      { kind: 'damage', value: 5 },
      { kind: 'debuff', key: 'weak', value: 1 },
    ],
    keywords: ['weak'],
    pool: 'common',
    upgrade: {
      effects: [
        { kind: 'damage', value: 7 },
        { kind: 'debuff', key: 'weak', value: 1 },
      ],
      desc: '造成7点伤害，施加1层虚弱。',
    },
  },
  {
    id: 'press',
    name: '压制',
    desc: '造成8点伤害，施加3层虚弱。',
    type: 'attack',
    cost: 2,
    rarity: 'uncommon',
    target: 'enemy',
    effects: [
      { kind: 'damage', value: 8 },
      { kind: 'debuff', key: 'weak', value: 3 },
    ],
    keywords: ['weak'],
    pool: 'unlock',
    upgrade: {
      effects: [
        { kind: 'damage', value: 11 },
        { kind: 'debuff', key: 'weak', value: 3 },
      ],
      desc: '造成11点伤害，施加3层虚弱。',
    },
  },
  {
    id: 'venom_edge',
    name: '淬毒',
    desc: '造成2点伤害，施加2层中毒。',
    type: 'attack',
    cost: 1,
    rarity: 'common',
    target: 'enemy',
    effects: [
      { kind: 'damage', value: 2 },
      { kind: 'debuff', key: 'poison', value: 2 },
    ],
    keywords: ['poison'],
    pool: 'common',
    upgrade: {
      effects: [
        { kind: 'damage', value: 3 },
        { kind: 'debuff', key: 'poison', value: 2 },
      ],
      desc: '造成3点伤害，施加2层中毒。',
    },
  },
  {
    id: 'toxic_thrust',
    name: '毒刺',
    desc: '造成5点伤害，施加4层中毒。',
    type: 'attack',
    cost: 2,
    rarity: 'uncommon',
    target: 'enemy',
    effects: [
      { kind: 'damage', value: 5 },
      { kind: 'debuff', key: 'poison', value: 4 },
    ],
    keywords: ['poison'],
    pool: 'common',
    upgrade: {
      effects: [
        { kind: 'damage', value: 7 },
        { kind: 'debuff', key: 'poison', value: 4 },
      ],
      desc: '造成7点伤害，施加4层中毒。',
    },
  },
  {
    id: 'quick_stab',
    name: '快刺',
    desc: '造成3点伤害。',
    type: 'attack',
    cost: 0,
    rarity: 'common',
    target: 'enemy',
    effects: [{ kind: 'damage', value: 3 }],
    keywords: [],
    pool: 'common',
    upgrade: {
      effects: [{ kind: 'damage', value: 4 }],
      desc: '造成4点伤害。',
    },
  },
  {
    id: 'double_cut',
    name: '连斩',
    desc: '造成3点伤害，共2次。',
    type: 'attack',
    cost: 1,
    rarity: 'common',
    target: 'enemy',
    effects: [{ kind: 'damage', value: 3, hit: 2 }],
    keywords: [],
    pool: 'common',
    upgrade: {
      effects: [{ kind: 'damage', value: 4, hit: 2 }],
      desc: '造成4点伤害，共2次。',
    },
  },
  {
    id: 'bone_break',
    name: '碎骨',
    desc: '造成15点伤害。',
    type: 'attack',
    cost: 2,
    rarity: 'uncommon',
    target: 'enemy',
    effects: [{ kind: 'damage', value: 15 }],
    keywords: [],
    pool: 'common',
    upgrade: {
      effects: [{ kind: 'damage', value: 18 }],
      desc: '造成18点伤害。',
    },
  },
  {
    id: 'execution',
    name: '处决',
    desc: '造成28点伤害，消耗。',
    type: 'attack',
    cost: 3,
    rarity: 'rare',
    target: 'enemy',
    effects: [{ kind: 'damage', value: 28 }],
    keywords: [],
    exhaust: true,
    pool: 'common',
    upgrade: {
      effects: [{ kind: 'damage', value: 34 }],
      desc: '造成34点伤害，消耗。',
    },
  },
  {
    id: 'war_cry',
    name: '战吼',
    desc: '获得3点力量。',
    // M-93 / M-100：MVP 唯一 power 卡。语义三规则（CD 按此实现 + 2 条单测）：
    // ① effects 在打出瞬间结算一次，走与 skill 相同的结算路径；
    // ② 打出后离场，不进弃牌堆、不再被抽到（M-100 建议直接进 exhaust 区，零新增 zone）；
    // ③ 不周期性重复施加 —— M-11 的「回合开始结算 1 次」只适用于持续型 buff，不适用于「获得 N 点力量」。
    // 数值：DE 12.0 / 倍率 1.00，不因转 power 调整。
    type: 'power',
    cost: 2,
    rarity: 'uncommon',
    target: 'self',
    effects: [{ kind: 'buff', key: 'strength', value: 3 }],
    keywords: ['strength'],
    pool: 'common',
    upgrade: {
      effects: [{ kind: 'buff', key: 'strength', value: 4 }],
      desc: '获得4点力量。',
    },
  },
  {
    id: 'whetstone',
    name: '磨砺',
    desc: '获得1点力量，4点护甲。',
    type: 'skill',
    cost: 1,
    rarity: 'rare',
    target: 'self',
    effects: [
      { kind: 'buff', key: 'strength', value: 1 },
      { kind: 'block', value: 4 },
    ],
    keywords: ['strength'],
    pool: 'unlock',
    upgrade: {
      effects: [
        { kind: 'buff', key: 'strength', value: 1 },
        { kind: 'block', value: 6 },
      ],
      desc: '获得1点力量，6点护甲。',
    },
  },
  {
    id: 'rage_breath',
    name: '怒息',
    desc: '获得2点力量，抽2张牌。',
    type: 'skill',
    cost: 2,
    rarity: 'uncommon',
    target: 'self',
    effects: [
      { kind: 'buff', key: 'strength', value: 2 },
      { kind: 'draw', value: 2 },
    ],
    keywords: ['strength'],
    pool: 'common',
    upgrade: {
      effects: [
        { kind: 'buff', key: 'strength', value: 3 },
        { kind: 'draw', value: 2 },
      ],
      desc: '获得3点力量，抽2张牌。',
    },
  },
  {
    id: 'intimidate',
    name: '威吓',
    desc: '施加3层虚弱。',
    type: 'skill',
    cost: 1,
    rarity: 'common',
    target: 'enemy',
    effects: [{ kind: 'debuff', key: 'weak', value: 3 }],
    keywords: ['weak'],
    pool: 'common',
    upgrade: {
      effects: [{ kind: 'debuff', key: 'weak', value: 4 }],
      desc: '施加4层虚弱。',
    },
  },
  {
    id: 'toxic_cloud',
    name: '毒雾',
    desc: '施加6层中毒。',
    type: 'skill',
    cost: 2,
    rarity: 'uncommon',
    target: 'enemy',
    effects: [{ kind: 'debuff', key: 'poison', value: 6 }],
    keywords: ['poison'],
    pool: 'common',
    upgrade: {
      effects: [{ kind: 'debuff', key: 'poison', value: 7 }],
      desc: '施加7层中毒。',
    },
  },
  {
    id: 'expose',
    name: '破绽',
    desc: '施加4层易伤。',
    type: 'skill',
    cost: 2,
    rarity: 'rare',
    target: 'enemy',
    effects: [{ kind: 'debuff', key: 'vulnerable', value: 4 }],
    keywords: ['vulnerable'],
    pool: 'unlock',
    upgrade: {
      effects: [{ kind: 'debuff', key: 'vulnerable', value: 5 }],
      desc: '施加5层易伤。',
    },
  },
  {
    id: 'bulwark_stance',
    name: '铁壁架势',
    desc: '获得12点护甲。',
    type: 'skill',
    cost: 2,
    rarity: 'common',
    target: 'self',
    effects: [{ kind: 'block', value: 12 }],
    keywords: [],
    pool: 'common',
    upgrade: {
      effects: [{ kind: 'block', value: 16 }],
      desc: '获得16点护甲。',
    },
  },
  {
    id: 'second_wind',
    name: '再起',
    desc: '获得5点护甲，抽1张牌。',
    type: 'skill',
    cost: 1,
    rarity: 'common',
    target: 'self',
    effects: [
      { kind: 'block', value: 5 },
      { kind: 'draw', value: 1 },
    ],
    keywords: [],
    pool: 'common',
    upgrade: {
      effects: [
        { kind: 'block', value: 7 },
        { kind: 'draw', value: 1 },
      ],
      desc: '获得7点护甲，抽1张牌。',
    },
  },
  {
    id: 'feint',
    name: '佯攻',
    desc: '抽1张牌，获得1点护甲。',
    type: 'skill',
    cost: 0,
    rarity: 'common',
    target: 'self',
    effects: [
      { kind: 'draw', value: 1 },
      { kind: 'block', value: 1 },
    ],
    keywords: [],
    pool: 'common',
    upgrade: {
      effects: [
        { kind: 'draw', value: 1 },
        { kind: 'block', value: 2 },
      ],
      desc: '抽1张牌，获得2点护甲。',
    },
  },
  {
    id: 'war_plan',
    name: '谋定',
    desc: '抽3张牌。',
    type: 'skill',
    cost: 1,
    rarity: 'uncommon',
    target: 'self',
    effects: [{ kind: 'draw', value: 3 }],
    keywords: [],
    pool: 'common',
    upgrade: {
      effects: [{ kind: 'draw', value: 4 }],
      desc: '抽4张牌。',
    },
  },
];
