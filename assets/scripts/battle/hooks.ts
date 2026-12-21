// 遗物 hook 契约（8 个白名单，D8 冻结；按审核 M-05/M-06/M-07 裁定落地）
// - onHurt：护甲吸收后、扣 HP 前，门槛 = 预判 hpLoss>0；handler 只返回 patch，不改 state
// - onShopPrice：payload 带 isFirstPurchase
// - onBattleWin：可返回 flags，写 run.flags（跨战斗标记，不进永久存档）
// - 同一 hook 多个遗物按 relicOrder 升序串行

export type HookName =
  | 'onBattleStart'
  | 'onCardPlay'
  | 'onHurt'
  | 'onKill'
  | 'onTurnEnd'
  | 'onBattleWin'
  | 'onNodeEnter'
  | 'onShopPrice';

export const HOOK_WHITELIST: readonly HookName[] = [
  'onBattleStart',
  'onCardPlay',
  'onHurt',
  'onKill',
  'onTurnEnd',
  'onBattleWin',
  'onNodeEnter',
  'onShopPrice',
];

// handler 只返回补丁，不允许直接改战斗状态（M-07 patch-only）
export interface HookPatch {
  damageMultiplier?: number;
  damageDelta?: number;
  priceMultiplier?: number;
  priceDelta?: number;
  // 营火回血加成（GD-04 营火壶 campHealBonus:10），由节点层累加后加到基准回血
  campHealBonus?: number;
  flags?: Record<string, number>;
}

export interface HookContext {
  hook: HookName;
  turn: number;
  relicId?: string;
  actorId?: string;
  targetId?: string;
  cardId?: string;
  damage?: number;
  blocked?: number;
  hpLoss?: number;
  shopItemId?: string;
  price?: number;
  isFirstPurchase?: boolean;
}

export type HookHandler = (ctx: HookContext) => HookPatch | void;

export interface HookEntry {
  relicId: string;
  order: number;
  hook: HookName;
  handler: HookHandler;
}

export interface EmitResult {
  damageMultiplier: number;
  damageDelta: number;
  priceMultiplier: number;
  priceDelta: number;
  campHealBonus: number;
}

export class HookBus {
  private entries: HookEntry[] = [];
  private runFlags: Record<string, number> = {};

  register(relicId: string, order: number, hook: HookName, handler: HookHandler): void {
    if (HOOK_WHITELIST.indexOf(hook) < 0) throw new Error(`非法 hook: ${hook}（不在 8 个白名单内）`);
    this.entries.push({ relicId, order, hook, handler });
    // 稳定排序：order 相同按注册顺序
    this.entries.sort((a, b) => a.order - b.order);
  }

  // run.flags：跨战斗标记（M-06），不进永久存档
  get flags(): Readonly<Record<string, number>> {
    return this.runFlags;
  }

  setFlag(key: string, value: number): void {
    this.runFlags[key] = value;
  }

  getFlag(key: string): number {
    return this.runFlags[key] ?? 0;
  }

  emit(ctx: HookContext): EmitResult {
    const result: EmitResult = { damageMultiplier: 1, damageDelta: 0, priceMultiplier: 1, priceDelta: 0, campHealBonus: 0 };
    for (const entry of this.entries) {
      if (entry.hook !== ctx.hook) continue;
      const patch = entry.handler({ ...ctx, relicId: entry.relicId }) ?? {};
      if (patch.damageMultiplier !== undefined) result.damageMultiplier *= patch.damageMultiplier;
      if (patch.damageDelta !== undefined) result.damageDelta += patch.damageDelta;
      if (patch.priceMultiplier !== undefined) result.priceMultiplier *= patch.priceMultiplier;
      if (patch.priceDelta !== undefined) result.priceDelta += patch.priceDelta;
      if (patch.campHealBonus !== undefined) result.campHealBonus += patch.campHealBonus;
      if (patch.flags) {
        for (const key of Object.keys(patch.flags)) this.runFlags[key] = patch.flags[key];
      }
    }
    return result;
  }

  // 只清战斗内遗物实例，保留 run.flags（跨战斗）
  clear(): void {
    this.entries = [];
  }

  registeredCount(): number {
    return this.entries.length;
  }
}
