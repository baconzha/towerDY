// 卡表契约（§3.3，D8 冻结）：字段与文案由 GD 维护，数值由 GC 维护，CD 只读消费
// 文件拆分按 GD errata E8：GD 的 10 张初始卡在 cards.starter.ts，GC 的 20 张池卡在 cards.pool.ts
// 本文件只放契约类型与合并导出，避免双所有者改同一文件

import { STARTER_CARDS as STARTER_BASE, STARTER_DECK } from './cards.starter.base';
import { STARTER_UPGRADES } from './cards.starter';
import { POOL_CARDS as RAW_POOL_CARDS } from './cards.pool';
import { CARD_TEXT } from './cards.text';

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
  // 裁 C：文案外置到 data/card-text.csv，由 cards.ts 装配时注入；原始表可省略
  desc?: string;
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

// M-113：初始卡结构以 GD-03-cards.ts 为权威、升级数值以 GC 的 cards.starter.ts 为权威；
// CD 只同步这两个文件并合并，不先删其中的 desc（由 GD/GC 各自删除）
export const STARTER_CARDS: readonly CardDef[] = STARTER_BASE.map((card) => {
  const upgrade = Object.prototype.hasOwnProperty.call(STARTER_UPGRADES, card.id) ? STARTER_UPGRADES[card.id] : card.upgrade;
  // GD 权威表用 string[] 表达 keywords，契约侧收窄为 KeywordKey[]
  return { ...card, keywords: card.keywords as KeywordKey[], upgrade: upgrade as CardUpgrade | null | undefined };
});

// M-113：池卡表以 GC 的 cards.pool.ts 为权威，CD 不原地改该文件；
// 这里只叠加 GD 的 upgrade.desc（文案），GC 出新快照时可整体替换。
// C 方案（审核裁定）：文案唯一来源 data/card-text.csv → cards.text.ts
// 这里只做注入，不在 .ts 卡表里保留文案；缺失由 lint 报错
function withText(card: CardDef): CardDef {
  const desc = CARD_TEXT[`card.${card.id}`];
  if (!desc) throw new Error(`卡牌文案缺失（data/card-text.csv）: card.${card.id}`);
  const upgradeDesc = CARD_TEXT[`card.${card.id}.upgrade`];
  const upgrade = card.upgrade && upgradeDesc ? { ...card.upgrade, desc: upgradeDesc } : card.upgrade;
  return { ...card, desc, upgrade };
}

export const POOL_CARDS: readonly CardDef[] = RAW_POOL_CARDS.slice();

export const CARDS: readonly CardDef[] = [...STARTER_CARDS.map(withText), ...POOL_CARDS.map(withText)];

export { STARTER_DECK };
