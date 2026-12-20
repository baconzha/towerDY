/**
 * GC-01 · 初始 10 张卡的升级数据（**M-81 裁定允许 · E-13 收敛 · D16 冻结**）
 *
 * E-13 裁定（取代 M-94 的 `STARTER_NO_UPGRADE` 白名单方案）：
 *   - `CardDef.upgrade?: CardUpgrade | null`
 *   - `null` = 该卡**设计上不可升级**，与 `undefined`（= 未配置，lint 报错）区分；
 *   - 因此 `tactics` 用 `null`，**`STARTER_NO_UPGRADE` 白名单作废**，不再需要 lint 侧常量。
 *
 * 其余裁定：
 *   - 每卡最多升 1 次、一局最多 2 次升级（营火/事件合计）；
 *   - 不改 type / target / keywords —— 本文件只写 effects（数值），三类字段一律不出现；
 *   - 数值归 GC，升级版文案归 GD（`upgrade.desc`），D16 冻结后改值走变更单。
 *
 * 合并方式（GD）：并入 `data/cards.ts` 的 STARTER_CARDS（或由 cards.ts 按 id 引用本表）。
 * 判定：9 条全部落在 GC-01 §1.3 升级带内（0 费卡适用单列带 1.30–1.75，见 §3 规则 5）；
 *       三个算例见 GC-01 §8.1.1。
 */

import type { CardUpgrade } from './cards';

export const STARTER_UPGRADES: Record<string, CardUpgrade | null> = {
  // 1 费 6 伤 → 9 伤（1.50）：最稳的首升，任何敌人 +3 穿透
  strike: { effects: [{ kind: 'damage', value: 9 }], desc: '造成9点伤害。' },

  // 0 费 4 伤 → 5 伤（1.67，0 费带 1.30–1.75）
  quick_slash: { effects: [{ kind: 'damage', value: 5 }], desc: '造成5点伤害。' },

  // 1 费 2×3 → 3×3（1.50）：+1/段，力量协同同步变强
  sweep: { effects: [{ kind: 'damage', value: 3, hit: 3 }], desc: '造成3点伤害，共3次。' },

  // 1 费 4 伤+易伤1 → 5 伤+易伤1（1.50）：全表最低价值升级（总伤仅 +1），不建议升
  sunder: {
    effects: [
      { kind: 'damage', value: 5 },
      { kind: 'debuff', key: 'vulnerable', value: 1 },
    ],
    desc: '造成5点伤害，施加1层易伤。',
  },

  // 2 费 14 伤 → 18 伤（1.50）：易伤 1 层下实际 +6，有易伤源时优先升这张
  heavy_slash: { effects: [{ kind: 'damage', value: 18 }], desc: '造成18点伤害。' },

  // 1 费 5 甲 → 7 甲（1.17）：护甲卡升级幅度小于伤害卡（护甲不结转）
  defend: { effects: [{ kind: 'block', value: 7 }], desc: '获得7点护甲。' },

  // 2 费 10 甲 → 14 甲（1.17）：与池卡 bulwark_stance(12/16) 形成高费防御梯度
  iron_wall: { effects: [{ kind: 'block', value: 14 }], desc: '获得14点护甲。' },

  // 0 费 3 甲 → 4 甲（1.33）
  brace: { effects: [{ kind: 'block', value: 4 }], desc: '获得4点护甲。' },

  // 1 费 4 甲+抽1 → 6 甲+抽1（1.33）：每次受击省 2 HP，防御流最佳首升；抽牌数不升
  steady: {
    effects: [
      { kind: 'block', value: 6 },
      { kind: 'draw', value: 1 },
    ],
    desc: '获得6点护甲，抽1张牌。',
  },

  // E-13：0 费抽 2（1.33 倍）唯一不改 type/target 的升级是抽 3 = 2.00 倍，超 0 费带上限 1.75
  // → 设计上不可升级，用 null 显式表达（不是漏配）
  tactics: null,
};

/**
 * 初始 10 张的完整 id 清单（供 lint 交叉校验：STARTER_CARDS 的 id 集合必须与本数组一致，
 * 且每张卡都要在 STARTER_UPGRADES 里出现——要么是 CardUpgrade，要么是 null）。
 */
export const STARTER_IDS: string[] = [
  'strike', 'quick_slash', 'sweep', 'sunder', 'heavy_slash',
  'defend', 'iron_wall', 'brace', 'steady', 'tactics',
];
