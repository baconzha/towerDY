// 遗物 hook 属于 run 级会话，不进 BattleState，也不进 resolve() 参数
// 这样 resolve(state, play, content) 保持审核要求的三参签名，同时批量跑分不装配遗物

import type { HookBus } from './hooks';

let activeHooks: HookBus | undefined;

export function setBattleHooks(hooks?: HookBus): void {
  activeHooks = hooks;
}

export function getBattleHooks(): HookBus | undefined {
  return activeHooks;
}

export function clearBattleHooks(): void {
  activeHooks = undefined;
}
