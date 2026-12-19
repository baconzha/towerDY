// 伤害结算与胜负判定：state.ts 与 resolve.ts 共享，保证同一条伤害口径
// 时序（M-05/M-16）：护甲吸收 → 预判 hpLoss>0 → onHurt（可返回伤害修正）→ 扣 HP → 荆棘反伤 → onKill

import type { HookBus } from './hooks';
import { absorbDamage, getStatus } from './status';
import { pushLog } from './log';
import { aliveEnemies, isAlive, type BattleState, type CombatantState } from './types';

export type DamageSource = 'autoAttack' | 'card' | 'enemy' | 'thorns';

export interface DamageOptions {
  hooks?: HookBus;
  cardId?: string;
  attacker?: CombatantState;
  // 荆棘反伤自身不再触发荆棘，避免链式递归
  allowThorns?: boolean;
}

export function isPlayerUnit(state: BattleState, unit: CombatantState): boolean {
  return unit.id === state.player.id;
}

function recordLoss(state: BattleState, target: CombatantState, lost: number): void {
  if (isPlayerUnit(state, target)) state.stats.damageTaken += lost;
  else state.stats.damageDealt += lost;
}

// 护甲型伤害：护甲吸收后按 M-05 触发 onHurt，再扣 HP；随后触发荆棘与 onKill
export function dealDamageInPlace(
  state: BattleState,
  target: CombatantState,
  damage: number,
  source: DamageSource,
  options: DamageOptions = {},
): number {
  let absorb = absorbDamage(target.block, target.hp, damage);
  // onHurt 只属于玩家受伤（§3.3 hook 语义）；门槛 = 预判 hpLoss>0，被甲完全吸收不触发
  if (absorb.hpLost > 0 && options.hooks && isPlayerUnit(state, target)) {
    const patch = options.hooks.emit({
      hook: 'onHurt',
      turn: state.turn,
      targetId: target.id,
      actorId: options.attacker?.id,
      cardId: options.cardId,
      damage,
      blocked: absorb.blocked,
      hpLoss: absorb.hpLost,
    });
    if (patch.damageMultiplier !== 1 || patch.damageDelta !== 0) {
      const adjusted = Math.max(0, Math.floor(damage * patch.damageMultiplier + patch.damageDelta));
      absorb = absorbDamage(target.block, target.hp, adjusted);
    }
  }
  target.block -= absorb.blocked;
  target.hp -= absorb.hpLost;
  recordLoss(state, target, absorb.hpLost);
  pushLog(state, {
    turn: state.turn,
    kind: source === 'autoAttack' ? 'autoAttack' : 'damage',
    target: target.id,
    value: absorb.hpLost,
    cardId: options.cardId,
    note: `${source}:blocked=${absorb.blocked}`,
  });

  // 荆棘：同一时机按预判触发、走常规伤害公式吃护甲；反杀不取消敌人已宣布的攻击（M-05/M-10）
  const thorns = getStatus(target.statuses, 'thorns');
  if (absorb.hpLost > 0 && thorns > 0 && options.allowThorns !== false && options.attacker) {
    const attacker = options.attacker;
    if (isAlive(attacker) && attacker.id !== target.id) {
      const reflect = absorbDamage(attacker.block, attacker.hp, thorns);
      attacker.block -= reflect.blocked;
      attacker.hp -= reflect.hpLost;
      recordLoss(state, attacker, reflect.hpLost);
      pushLog(state, {
        turn: state.turn,
        kind: 'damage',
        target: attacker.id,
        value: reflect.hpLost,
        note: `thorns:blocked=${reflect.blocked}`,
      });
      if (!isAlive(attacker)) {
        options.hooks?.emit({ hook: 'onKill', turn: state.turn, targetId: attacker.id, actorId: target.id });
      }
    }
  }

  if (!isAlive(target)) {
    options.hooks?.emit({ hook: 'onKill', turn: state.turn, targetId: target.id, actorId: options.attacker?.id });
  }
  return absorb.hpLost;
}

// 中毒等"无视护甲"的伤害：不走伤害公式，也不触发 onHurt（毒伤不吃易伤/力量）
export function applyPureDamageInPlace(state: BattleState, target: CombatantState, damage: number): number {
  const lost = Math.min(target.hp, Math.max(0, damage));
  target.hp -= lost;
  recordLoss(state, target, lost);
  return lost;
}

// 胜负判定：玩家死亡优先（同帧双方致死判玩家负）；敌人全灭 → Win 并触发 onBattleWin
export function checkBattleEnd(state: BattleState, hooks?: HookBus): void {
  if (state.phase === 'Win' || state.phase === 'Lose') return;
  if (state.player.hp <= 0) {
    state.phase = 'Lose';
    pushLog(state, { turn: state.turn, kind: 'battleEnd', note: 'lose' });
    return;
  }
  if (aliveEnemies(state).length === 0) {
    state.phase = 'Win';
    pushLog(state, { turn: state.turn, kind: 'battleEnd', note: 'win' });
    // onBattleWin 可写 run.flags，跨战斗保留（M-06）
    hooks?.emit({ hook: 'onBattleWin', turn: state.turn });
  }
}
