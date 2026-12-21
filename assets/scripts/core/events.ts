// 事件总线 + UI 契约：UI 只读快照、只发意图事件，不持有战斗状态（§3.2-3）

export type UiEventName =
  | 'ui:startRun'
  | 'ui:playCard'
  | 'ui:endTurn'
  | 'ui:pickReward'
  | 'ui:skipReward'
  | 'ui:enterNode'
  | 'ui:settingsChanged'
  | 'ui:reviveAd';

export interface UiEventPayload {
  'ui:startRun': { seed: number; characterId: string };
  'ui:playCard': { cardId: string; handIndex: number; targetEnemyId?: string };
  'ui:endTurn': Record<string, never>;
  'ui:pickReward': { cardId: string };
  'ui:skipReward': Record<string, never>;
  'ui:enterNode': { nodeIndex: number; nodeType: string };
  'ui:settingsChanged': { key: string; value: number | boolean | string };
  'ui:reviveAd': { result: 'success' | 'fail' | 'cancel' | 'timeout' };
}

// GD-09 埋点口径：ad_fail.reason 的频控计数规则
// no_fill = 广告库存未填充，广告未展示 → 不消耗频控次数；load_error 同理
// user_cancel / timeout = 已发起播放后失败 → 消耗频控次数
export const AD_FAIL_REASONS = ['no_fill', 'load_error', 'user_cancel', 'timeout'] as const;
export type AdFailReason = (typeof AD_FAIL_REASONS)[number];
export const AD_FAIL_COUNTS_TO_FREQUENCY_CAP: Readonly<Record<AdFailReason, boolean>> = {
  no_fill: false,
  load_error: false,
  user_cancel: true,
  timeout: true,
};

// 逻辑 → UI 的状态广播；UI 收到后自行重绘，不回写状态
export type StateEventName =
  | 'state:battle'
  | 'state:run'
  | 'state:scene'
  | 'state:toast';

type Handler<T> = (payload: T) => void;

export class EventBus<M extends object> {
  private handlers = new Map<keyof M, Set<Handler<unknown>>>();

  on<K extends keyof M>(name: K, handler: Handler<M[K]>): () => void {
    let set = this.handlers.get(name);
    if (!set) {
      set = new Set();
      this.handlers.set(name, set);
    }
    set.add(handler as Handler<unknown>);
    return () => this.off(name, handler);
  }

  off<K extends keyof M>(name: K, handler: Handler<M[K]>): void {
    this.handlers.get(name)?.delete(handler as Handler<unknown>);
  }

  emit<K extends keyof M>(name: K, payload: M[K]): void {
    const set = this.handlers.get(name);
    if (!set) return;
    // 复制一份，避免处理器内部增删监听导致遍历错乱
    for (const handler of Array.from(set)) (handler as Handler<M[K]>)(payload);
  }

  clear(): void {
    this.handlers.clear();
  }
}

export interface UiEvents extends UiEventPayload {}
export interface StateEvents {
  'state:battle': { phase: string; turn: number };
  'state:run': { nodeIndex: number; gold: number; hp: number };
  'state:scene': { scene: string };
  'state:toast': { text: string };
}

export const uiBus = new EventBus<UiEvents>();
export const stateBus = new EventBus<StateEvents>();
