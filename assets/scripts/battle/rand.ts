// 战斗内随机游标读写：RNG 状态以 BattleState.rng 保存，复制状态即复制随机进度

import type { RngCursor, RngStream } from '../core/rng';
import type { BattleState } from './types';

export function withRng<T>(state: BattleState, stream: RngStream, fn: (cursor: RngCursor) => T): T {
  const cursor: RngCursor = { state: state.rng[stream] };
  const result = fn(cursor);
  state.rng[stream] = cursor.state;
  return result;
}
