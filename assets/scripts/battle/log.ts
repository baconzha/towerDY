// 战斗日志：只保留最近 MAX_LOG 条，避免长局与批量跑分时状态无限膨胀

import type { BattleLogEntry, BattleState } from './types';

export const MAX_LOG = 256;

export function pushLog(state: BattleState, entry: BattleLogEntry): void {
  state.log.push(entry);
  if (state.log.length > MAX_LOG) state.log.splice(0, state.log.length - MAX_LOG);
}
