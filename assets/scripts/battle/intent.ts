// 敌人意图（GD-05 契约）：loop 按数组循环，weighted 按权重用 battle 子流抽取
// B1 只实现 attack / multi / defend / buff / debuff / attack_debuff 六种结算；
// charge / special 属 CD-06 / CD-08 范围，遇到时显式抛错，不做假实现

import { nextFloat } from '../core/rng';
import type { ContentPack } from '../data/index';
import type { EnemyDef, IntentDef } from '../data/enemies';
import { withRng } from './rand';
import type { BattleState, EnemyState } from './types';

export interface IntentSelection {
  intent: IntentDef;
  index: number;
}

export interface IntentProvider {
  next(state: BattleState, enemy: EnemyState, content: ContentPack): IntentSelection;
}

function enemyDef(enemy: EnemyState, content: ContentPack): EnemyDef {
  const def = content.enemies[enemy.defId];
  if (!def) throw new Error(`敌人表缺少 id: ${enemy.defId}`);
  return def;
}

export const dataIntentProvider: IntentProvider = {
  next(state: BattleState, enemy: EnemyState, content: ContentPack): IntentSelection {
    const def = enemyDef(enemy, content);
    if (def.pattern === 'weighted') {
      const total = def.intents.reduce((sum, intent) => sum + (intent.weight ?? 0), 0);
      if (total <= 0) return { intent: def.intents[0], index: 0 };
      let roll = withRng(state, 'battle', (cursor) => nextFloat(cursor)) * total;
      for (let i = 0; i < def.intents.length; i++) {
        roll -= def.intents[i].weight ?? 0;
        if (roll < 0) return { intent: def.intents[i], index: i };
      }
      const last = def.intents.length - 1;
      return { intent: def.intents[last], index: last };
    }
    const index = enemy.intentIndex % def.intents.length;
    return { intent: def.intents[index], index };
  },
};

// 揭示下一次意图：F4 / 战斗开始时调用，必须走同一入口保证玩家看到的 = 真实行动
export function refreshIntentInPlace(state: BattleState, enemy: EnemyState, content: ContentPack): void {
  const picked = dataIntentProvider.next(state, enemy, content);
  enemy.intent = picked.intent;
  const def = enemyDef(enemy, content);
  enemy.intentIndex = (picked.index + 1) % def.intents.length;
}
