// 遗物 hook 白名单（§3.3，8 个，D8 冻结）
// MVP 只允许这 8 个 hook；需要新 hook 的类型进 1.0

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

export interface HookContext {
  hook: HookName;
  turn: number;
  cardId?: string;
  targetId?: string;
  value?: number;
}

export type HookHandler = (ctx: HookContext) => void;

// B1 只做契约与派发记录；15 件遗物的实际效果在 CD-11 接入
export class HookBus {
  private handlers = new Map<HookName, HookHandler[]>();

  register(hook: HookName, handler: HookHandler): void {
    if (HOOK_WHITELIST.indexOf(hook) < 0) {
      throw new Error(`非法 hook: ${hook}（不在 8 个白名单内）`);
    }
    const list = this.handlers.get(hook) ?? [];
    list.push(handler);
    this.handlers.set(hook, list);
  }

  emitCtx(ctx: HookContext): void {
    const list = this.handlers.get(ctx.hook);
    if (!list) return;
    for (const handler of list) handler(ctx);
  }

  clear(): void {
    this.handlers.clear();
  }
}
