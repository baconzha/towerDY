// 敌人意图（GD-05 契约）：loop 按数组循环，weighted 按权重用 battle 子流抽取
// B1 只实现 attack / multi / defend / buff / debuff / attack_debuff 六种结算；
// charge / special 属 CD-06 / CD-08 范围，遇到时显式抛错，不做假实现

import { nextFloat } from '../core/rng';
import { pushLog } from './log';
import type { ContentPack } from '../data/index';
import type { EnemyDef, IntentDef } from '../data/enemies';
import { withRng } from './rand';
import type { BattleState, EnemyState } from './types';

export interface IntentSelection {
  intent: IntentDef;
  index: number;
  // Q25：命中「无合规候选」时记录 debug，不阻塞战斗
  debug?: string;
}

export interface IntentProvider {
  next(state: BattleState, enemy: EnemyState, content: ContentPack): IntentSelection;
}

function enemyDef(enemy: EnemyState, content: ContentPack): EnemyDef {
  const def = content.enemies[enemy.defId];
  if (!def) throw new Error(`敌人表缺少 id: ${enemy.defId}`);
  return def;
}

// Q25：weighted 抽取若会让同 type 连续第 3 次，顺延到下一个不同类型；无候选时放行并记 debug
export function pickWeightedIntent(def: EnemyDef, rollUnit: number, recentTypes: readonly string[]): IntentSelection {
  const total = def.intents.reduce((sum, intent) => sum + (intent.weight ?? 0), 0);
  if (total <= 0) return { intent: def.intents[0], index: 0 };
  let roll = rollUnit * total;
  let picked = def.intents.length - 1;
  for (let i = 0; i < def.intents.length; i++) {
    roll -= def.intents[i].weight ?? 0;
    if (roll < 0) {
      picked = i;
      break;
    }
  }
  const lastType = recentTypes.length >= 2 ? recentTypes[recentTypes.length - 1] : undefined;
  const consecutive = lastType !== undefined && recentTypes[0] === lastType && def.intents[picked].type === lastType;
  if (!consecutive) return { intent: def.intents[picked], index: picked };
  for (let step = 1; step <= def.intents.length; step++) {
    const index = (picked + step) % def.intents.length;
    const candidate = def.intents[index];
    if ((candidate.weight ?? 0) > 0 && candidate.type !== lastType) {
      return { intent: candidate, index, debug: `q25:skip-same-type:${lastType}` };
    }
  }
  // 池内确无合规候选：允许命中，写 debug，不阻塞战斗
  return { intent: def.intents[picked], index: picked, debug: `q25:no-alternative:${lastType}` };
}

export const dataIntentProvider: IntentProvider = {
  next(state: BattleState, enemy: EnemyState, content: ContentPack): IntentSelection {
    const def = enemyDef(enemy, content);
    if (def.pattern === 'weighted') {
      const total = def.intents.reduce((sum, intent) => sum + (intent.weight ?? 0), 0);
      if (total <= 0) return { intent: def.intents[0], index: 0 };
      const rollUnit = withRng(state, 'battle', (cursor) => nextFloat(cursor));
      return pickWeightedIntent(def, rollUnit, enemy.recentTypes);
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
  // Q25：记录最近两次 type，供下一次 weighted 抽取判断是否连续第 3 次
  enemy.recentTypes = [...enemy.recentTypes, picked.intent.type].slice(-2);
  if (picked.debug) {
    pushLog(state, { turn: state.turn, kind: 'enemyAct', actor: enemy.id, note: picked.debug });
  }
}
