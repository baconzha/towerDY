// 伤害结算与胜负判定：state.ts 与 resolve.ts 共享，保证同一条伤害口径

import { absorbDamage } from './status';
import { pushLog } from './log';
import { aliveEnemies, type BattleState, type CombatantState } from './types';

export type DamageSource = 'autoAttack' | 'card' | 'poison' | 'enemy';

export function isPlayerUnit(state: BattleState, unit: CombatantState): boolean {
  return unit.id === state.player.id;
}

// 有护甲走护甲，溢出扣血；中毒等"无视护甲"的伤害请直接调 applyPureDamageInPlace
export function dealDamageInPlace(
  state: BattleState,
  target: CombatantState,
  damage: number,
  source: DamageSource,
  cardId?: string,
): number {
  const result = absorbDamage(target.block, target.hp, damage);
  target.block = result.block;
  target.hp = result.hp;
  if (isPlayerUnit(state, target)) state.stats.damageTaken += result.hpLost;
  else state.stats.damageDealt += result.hpLost;
  pushLog(state, {
    turn: state.turn,
    kind: source === 'autoAttack' ? 'autoAttack' : 'damage',
    target: target.id,
    value: result.hpLost,
    cardId,
    note: `${source}:blocked=${result.blocked}`,
  });
  return result.hpLost;
}

export function applyPureDamageInPlace(state: BattleState, target: CombatantState, damage: number): number {
  const lost = Math.min(target.hp, Math.max(0, damage));
  target.hp -= lost;
  if (isPlayerUnit(state, target)) state.stats.damageTaken += lost;
  else state.stats.damageDealt += lost;
  return lost;
}

// 胜负判定：敌人全灭 → Win；玩家血量归零 → Lose；只从进行中的回合生效
export function checkBattleEnd(state: BattleState): void {
  if (state.phase === 'Win' || state.phase === 'Lose') return;
  if (state.player.hp <= 0) {
    state.phase = 'Lose';
    pushLog(state, { turn: state.turn, kind: 'battleEnd', note: 'lose' });
    return;
  }
  if (aliveEnemies(state).length === 0) {
    state.phase = 'Win';
    pushLog(state, { turn: state.turn, kind: 'battleEnd', note: 'win' });
  }
}
