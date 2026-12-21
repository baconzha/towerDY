// 战斗状态数据契约：全部为可序列化纯数据，resolve() 只在这套结构上做纯变换

import type { IntentDef } from '../data/enemies';
import type { StatusMap } from './status';

export type BattlePhase = 'PlayerTurn' | 'EnemyTurn' | 'Win' | 'Lose';

export interface DeckState {
  drawPile: string[];
  hand: string[];
  discardPile: string[];
  exhaustPile: string[];
}

// RNG 以"游标数字"存进状态，随状态复制即实现可回放
export interface BattleRngState {
  battle: number;
  reward: number;
  map: number;
  shop: number;
  event: number;
}

export interface CombatantState {
  id: string;
  name: string;
  hp: number;
  maxHp: number;
  block: number;
  statuses: StatusMap;
}

export interface PlayerState extends CombatantState {
  energy: number;
  maxEnergy: number;
  // power 牌的持续 buff：单条 buff 表达，回合开始各结算 1 次（M-11，不加数据字段）
}

export interface EnemyState extends CombatantState {
  defId: string;
  // 已展示的意图：玩家看到的就是下一步真实行动（GD-02 §2.4）
  intent: IntentDef;
  // loop 模式下一个循环位；weighted 模式不使用
  intentIndex: number;
  // charge 已执行、当前展示的是强化招预告；该招打完后游标跳过它（审核 charge 四条语义）
  chargedFinisher: boolean;
  // Q25：最近两次已选意图的 type（最多 2 条），用于运行期「同 type 不得连续第 3 次」
  recentTypes: string[];
}

export type BattleLogKind =
  | 'battleStart'
  | 'turnStart'
  | 'autoAttack'
  | 'cardPlay'
  | 'damage'
  | 'block'
  | 'status'
  | 'draw'
  | 'shuffle'
  | 'enemyAct'
  | 'turnEnd'
  | 'battleEnd'
  | 'reject';

export interface BattleLogEntry {
  turn: number;
  kind: BattleLogKind;
  actor?: string;
  target?: string;
  cardId?: string;
  value?: number;
  note?: string;
}

export interface BattleStats {
  damageDealt: number;
  damageTaken: number;
  cardsPlayed: number;
  autoAttacks: number;
  turnsPlayed: number;
}

export interface BattleState {
  seed: number;
  phase: BattlePhase;
  turn: number;
  // relic_hourglass：本回合打出的 attack 牌数；玩家回合开始重置，随战斗状态走，不用全局变量
  attacksPlayedThisTurn: number;
  player: PlayerState;
  enemies: EnemyState[];
  deck: DeckState;
  rng: BattleRngState;
  log: BattleLogEntry[];
  stats: BattleStats;
}

export function isAlive(unit: CombatantState): boolean {
  return unit.hp > 0;
}

export function aliveEnemies(state: BattleState): EnemyState[] {
  return state.enemies.filter(isAlive);
}
