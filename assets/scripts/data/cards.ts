// 卡表契约（§3.3，D8 冻结）：字段与文案由 GD 维护，数值由 GC 维护，CD 只读消费
// 文件拆分按 GD errata E8：GD 的 10 张初始卡在 cards.starter.ts，GC 的 20 张池卡在 cards.pool.ts
// 本文件只放契约类型与合并导出，避免双所有者改同一文件

import { STARTER_CARDS, STARTER_DECK } from './cards.starter';
import { POOL_CARDS as RAW_POOL_CARDS } from './cards.pool';

export type CardType = 'attack' | 'skill' | 'power';
export type CardRarity = 'common' | 'uncommon' | 'rare';
export type CardTarget = 'enemy' | 'self' | 'none';
export type CardPool = 'starter' | 'common' | 'unlock';
export type KeywordKey = 'strength' | 'vulnerable' | 'weak' | 'poison';

// effects 只放数值与枚举，禁止函数、回调、字符串表达式
// hit = 总命中段数，缺省 1；每段独立走一次完整伤害公式（GD-02 §4.2 / errata E11）
export type Effect =
  | { kind: 'damage'; value: number; hit?: number }
  | { kind: 'block'; value: number }
  | { kind: 'draw'; value: number }
  | { kind: 'buff'; key: string; value: number }
  | { kind: 'debuff'; key: string; value: number };

export const EFFECT_KINDS: readonly Effect['kind'][] = ['damage', 'block', 'draw', 'buff', 'debuff'];

// 升级用内嵌字段，不做独立升级表（M-12 / M-30）；无该字段的卡不可升级
export interface CardUpgrade {
  cost?: number;
  effects?: Effect[];
  exhaust?: boolean;
  desc?: string; // 文案归 GD
}

export const UPGRADE_FIELDS: readonly string[] = ['cost', 'effects', 'exhaust', 'desc'];

export interface CardDef {
  id: string;
  name: string;
  desc: string;
  type: CardType;
  cost: number;
  rarity: CardRarity;
  target: CardTarget;
  effects: Effect[];
  // 仅用于卡面图标与检索，不参与结算（errata E10 / M-09）
  keywords: KeywordKey[];
  exhaust?: boolean;
  pool: CardPool;
  // E-13 三态：undefined 由 lint 报错；null = 设计上不可升；对象 = 可升
  upgrade?: CardUpgrade | null;
}

export const CARD_FIELDS: readonly string[] = [
  'id',
  'name',
  'desc',
  'type',
  'cost',
  'rarity',
  'target',
  'effects',
  'keywords',
  'exhaust',
  'pool',
  'upgrade',
];

export const CARD_TYPES: readonly CardType[] = ['attack', 'skill', 'power'];
export const CARD_RARITIES: readonly CardRarity[] = ['common', 'uncommon', 'rare'];
export const CARD_TARGETS: readonly CardTarget[] = ['enemy', 'self', 'none'];
export const CARD_POOLS: readonly CardPool[] = ['starter', 'common', 'unlock'];
export const KEYWORDS: readonly KeywordKey[] = ['strength', 'vulnerable', 'weak', 'poison'];

// M-113：池卡表以 GC 的 cards.pool.ts 为权威，CD 不原地改该文件；
// 这里只叠加 GD 的 upgrade.desc（文案），GC 出新快照时可整体替换。
// 来源：GD-03b-升级文案回填.md §1（20/20，数字均取自 GC 的 upgrade.effects）
const POOL_UPGRADE_DESC: Readonly<Record<string, string>> = {
  sunder_wave: '造成5点伤害，施加1层易伤。',
  armor_crush: '造成15点伤害，施加1层易伤。',
  shield_bash: '造成7点伤害，施加1层虚弱。',
  press: '造成11点伤害，施加3层虚弱。',
  venom_edge: '造成3点伤害，施加2层中毒。',
  toxic_thrust: '造成7点伤害，施加4层中毒。',
  quick_stab: '造成4点伤害。',
  double_cut: '造成4点伤害，共2次。',
  bone_break: '造成18点伤害。',
  execution: '造成34点伤害，消耗。',
  war_cry: '获得4点力量。',
  whetstone: '获得1点力量，6点护甲。',
  rage_breath: '获得3点力量，抽2张牌。',
  intimidate: '施加4层虚弱。',
  toxic_cloud: '施加7层中毒。',
  expose: '施加5层易伤。',
  bulwark_stance: '获得16点护甲。',
  second_wind: '获得7点护甲，抽1张牌。',
  feint: '抽1张牌，获得2点护甲。',
  war_plan: '抽4张牌。',
};

export const POOL_CARDS: readonly CardDef[] = RAW_POOL_CARDS.map((card) => {
  if (!card.upgrade) return card;
  const desc = POOL_UPGRADE_DESC[card.id];
  return desc ? { ...card, upgrade: { ...card.upgrade, desc } } : card;
});

export const CARDS: readonly CardDef[] = [...STARTER_CARDS, ...POOL_CARDS];

export { STARTER_CARDS, STARTER_DECK };
